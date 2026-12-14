const COOKIE = "nexora_admin";
const SESSION_SECONDS = 60 * 60 * 8;

function json(data, status=200, headers={}) {
  return new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers}});
}
function b64url(bytes) {
  let s=""; for (const b of bytes) s+=String.fromCharCode(b);
  return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function fromB64url(s) {
  s=s.replace(/-/g,"+").replace(/_/g,"/");
  while(s.length%4)s+="=";
  const raw=atob(s); return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
async function hmac(value, secret) {
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value)));
}
async function makeSession(secret) {
  const payload=b64url(new TextEncoder().encode(JSON.stringify({exp:Math.floor(Date.now()/1000)+SESSION_SECONDS})));
  return payload+"."+b64url(await hmac(payload,secret));
}
async function validSession(request, secret) {
  const cookie=request.headers.get("Cookie")||"";
  const token=cookie.split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
  if(!token||!secret)return false;
  const parts=token.split("."); if(parts.length!==2)return false;
  try {
    const expected=await hmac(parts[0],secret), actual=fromB64url(parts[1]);
    if(expected.length!==actual.length)return false;
    let diff=0;for(let i=0;i<expected.length;i++)diff|=expected[i]^actual[i];
    if(diff!==0)return false;
    const payload=JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    return Number(payload.exp)>Math.floor(Date.now()/1000);
  } catch { return false; }
}
function cookie(value,maxAge=SESSION_SECONDS) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function sameOrigin(request) {
  const origin=request.headers.get("Origin");
  return !origin || origin===new URL(request.url).origin;
}
async function body(request) {
  try { return await request.json(); } catch { return null; }
}
function cleanMovie(m) {
  const fields=["title","year","language","genre","poster","description","link"];
  const out={};
  for(const k of fields)out[k]=String(m?.[k]??"").trim();
  if(!out.title||!out.poster||!out.link)throw new Error("Title, poster URL and authorized viewing link are required.");
  for(const k of ["poster","link"]) {
    let u;try{u=new URL(out[k]);}catch{throw new Error("Poster and viewing links must be valid URLs.");}
    if(u.protocol!=="https:"&&u.protocol!=="http:")throw new Error("Only HTTP or HTTPS links are accepted.");
  }
  if(!out.year)out.year=String(new Date().getFullYear());
  if(!out.language)out.language="Other";
  return out;
}
async function handleApi(request,env,url) {
  const path=url.pathname, method=request.method;
  if(path==="/api/session"&&method==="GET")return json({authenticated:await validSession(request,env.SESSION_SECRET)});
  if(path==="/api/login"&&method==="POST") {
    if(!sameOrigin(request))return json({error:"Invalid request origin."},403);
    const data=await body(request);
    if(!env.ADMIN_PASSWORD||!env.SESSION_SECRET)return json({error:"Admin secrets are not configured."},503);
    const supplied=String(data?.password||"");
    const a=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(supplied));
    const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.ADMIN_PASSWORD));
    const aa=new Uint8Array(a),bb=new Uint8Array(b);let diff=0;for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];
    if(diff!==0)return json({error:"Incorrect password."},401);
    const token=await makeSession(env.SESSION_SECRET);
    return json({ok:true},200,{"Set-Cookie":cookie(token)});
  }
  if(path==="/api/logout"&&method==="POST")return json({ok:true},200,{"Set-Cookie":cookie("",0)});
  if(path==="/api/movies"&&method==="GET") {
    const {results}=await env.DB.prepare("SELECT id,title,year,language,genre,poster,description,link FROM movies ORDER BY created_at DESC").all();
    return json({movies:results||[]});
  }
  if(path==="/api/config"&&method==="GET") {
    const row=await env.DB.prepare("SELECT value FROM settings WHERE key='telegram'").first();
    return json({telegram:row?.value||"https://t.me/"});
  }
  if(!(await validSession(request,env.SESSION_SECRET)))return json({error:"Please sign in again."},401);
  if(!sameOrigin(request))return json({error:"Invalid request origin."},403);
  if(path==="/api/movies"&&method==="POST") {
    const data=await body(request);if(!data)return json({error:"Invalid JSON body."},400);
    let m;try{m=cleanMovie(data)}catch(e){return json({error:e.message},400)}
    const id=crypto.randomUUID();
    await env.DB.prepare("INSERT INTO movies (id,title,year,language,genre,poster,description,link) VALUES (?,?,?,?,?,?,?,?)").bind(id,m.title,m.year,m.language,m.genre,m.poster,m.description,m.link).run();
    return json({ok:true,id},201);
  }
  const movieMatch=path.match(/^\/api\/movies\/([a-f0-9-]+)$/i);
  if(movieMatch&&method==="PUT") {
    const data=await body(request);if(!data)return json({error:"Invalid JSON body."},400);
    let m;try{m=cleanMovie(data)}catch(e){return json({error:e.message},400)}
    const result=await env.DB.prepare("UPDATE movies SET title=?,year=?,language=?,genre=?,poster=?,description=?,link=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(m.title,m.year,m.language,m.genre,m.poster,m.description,m.link,movieMatch[1]).run();
    if(!result.meta?.changes)return json({error:"Movie not found."},404);
    return json({ok:true});
  }
  if(movieMatch&&method==="DELETE") {
    const result=await env.DB.prepare("DELETE FROM movies WHERE id=?").bind(movieMatch[1]).run();
    if(!result.meta?.changes)return json({error:"Movie not found."},404);
    return json({ok:true});
  }
  if(path==="/api/config"&&method==="PUT") {
    const data=await body(request);let value;try{value=new URL(String(data?.telegram||"")).href}catch{return json({error:"Enter a valid channel URL."},400)}
    if(!["http:","https:"].includes(new URL(value).protocol))return json({error:"Only HTTP or HTTPS links are accepted."},400);
    await env.DB.prepare("INSERT INTO settings (key,value) VALUES ('telegram',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(value).run();
    return json({ok:true});
  }
  return json({error:"API route not found."},404);
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.pathname.startsWith("/api/")) {
      try { return await handleApi(request,env,url); }
      catch(e) { return json({error:"Server error. Check Worker logs and D1 setup."},500); }
    }
    return env.ASSETS.fetch(request);
  }
};
