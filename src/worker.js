
const COOKIE = "nexora_admin";
const SESSION_SECONDS = 28800;
const TG_ADMIN_ID = "5493606186";

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });

const enc = s => new TextEncoder().encode(s);

function b64url(b) {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function un64(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}

async function mac(v, s) {
  const k = await crypto.subtle.importKey(
    "raw", enc(s),
    { name: "HMAC", hash: "SHA-256" },
    false, ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc(v)));
}

async function makeSession(s) {
  const p = b64url(enc(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS
  })));
  return p + "." + b64url(await mac(p, s));
}

async function validSession(r, s) {
  const c = r.headers.get("Cookie") || "";
  const t = c.split(";")
    .map(x => x.trim())
    .find(x => x.startsWith(COOKIE + "="))
    ?.slice(COOKIE.length + 1);

  if (!t || !s) return false;

  const a = t.split(".");
  if (a.length !== 2) return false;

  try {
    const x = await mac(a[0], s);
    const y = un64(a[1]);

    if (x.length !== y.length) return false;

    let d = 0;
    for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];

    return d === 0 &&
      JSON.parse(new TextDecoder().decode(un64(a[0]))).exp >
      Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

const cookie = (v, n = SESSION_SECONDS) =>
  `${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${n}`;

const sameOrigin = r =>
  !r.headers.get("Origin") ||
  r.headers.get("Origin") === new URL(r.url).origin;

async function body(r) {
  try { return await r.json(); }
  catch { return null; }
}

function isNowShortUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === "nowshort.com" || host.endsWith(".nowshort.com");
  } catch { return false; }
}

async function shortenWithNowShort(env, destinationUrl) {
  if (!env.NOWSHORT_API_TOKEN) throw Error("NOWSHORT_API_TOKEN secret is missing.");
  if (isNowShortUrl(destinationUrl)) return destinationUrl;
  const endpoint = new URL("https://nowshort.com/api");
  endpoint.searchParams.set("api", env.NOWSHORT_API_TOKEN);
  endpoint.searchParams.set("url", destinationUrl);
  const response = await fetch(endpoint.toString(), { method: "GET", headers: { Accept: "application/json" } });
  if (!response.ok) throw Error(`NowShort API returned HTTP ${response.status}.`);
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch { data = raw.trim(); }
  const shortUrl = typeof data === "string" ? data : (data?.shortenedUrl || data?.shortened_url || data?.url || "");
  if ((typeof data === "object" && data?.status && data.status !== "success") || !shortUrl) throw Error("NowShort did not return a valid shortened URL.");
  let parsed;
  try { parsed = new URL(String(shortUrl)); } catch { throw Error("NowShort returned an invalid short URL."); }
  if (!["https:", "http:"].includes(parsed.protocol)) throw Error("NowShort returned an unsupported URL.");
  return parsed.href;
}

function cleanMovie(m) {
  const o = {};

  for (const k of [
    "title", "year", "language", "genre",
    "poster", "description", "link"
  ]) {
    o[k] = String(m?.[k] ?? "").trim();
  }

  if (!o.title || !o.poster || !o.link) {
    throw Error("Title, poster URL and viewing link are required.");
  }

  for (const k of ["poster", "link"]) {
    let u;
    try { u = new URL(o[k]); }
    catch { throw Error(`${k} must be a valid URL.`); }

    if (!["https:", "http:"].includes(u.protocol)) {
      throw Error("Only HTTP or HTTPS URLs are accepted.");
    }
  }

  o.year ||= String(new Date().getFullYear());
  o.language ||= "Other";

  return o;
}

async function tg(e, method, payload = {}) {
  if (!e.MG_FILTER_BOT_TOKEN) {
    throw Error("MG_FILTER_BOT_TOKEN secret is missing.");
  }

  const r = await fetch(
    `https://api.telegram.org/bot${e.MG_FILTER_BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }
  );

  const d = await r.json();

  if (!r.ok || !d.ok) {
    throw Error(d.description || "Telegram API error");
  }

  return d.result;
}

async function tgMessage(e, chatId, text) {
  return tg(e, "sendMessage", {
    chat_id: chatId,
    text,
    disable_web_page_preview: true
  });
}

function safeText(s, max = 180) {
  return String(s || "").replace(/[<>&]/g, "").slice(0, max);
}

async function setTelegramState(e, userId, chatId, state, data = {}) {
  await e.DB.prepare(`
    INSERT INTO telegram_user_state
      (user_id, chat_id, state, data_json, updated_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      chat_id=excluded.chat_id,
      state=excluded.state,
      data_json=excluded.data_json,
      updated_at=CURRENT_TIMESTAMP
  `).bind(
    String(userId),
    String(chatId),
    state,
    JSON.stringify(data)
  ).run();
}

async function getTelegramState(e, userId) {
  return e.DB.prepare(
    "SELECT state,data_json FROM telegram_user_state WHERE user_id=?"
  ).bind(String(userId)).first();
}

async function clearTelegramState(e, userId) {
  await e.DB.prepare(
    "DELETE FROM telegram_user_state WHERE user_id=?"
  ).bind(String(userId)).run();
}

function parseMovieMessage(text) {
  const labels = {
    "movie name": "title",
    "title": "title",
    "poster url": "poster",
    "poster": "poster",
    "year": "year",
    "release year": "year",
    "language": "language",
    "genre": "genre",
    "description": "description",
    "viewing link": "link",
    "authorized viewing link": "link",
    "link": "link"
  };

  const result = {};
  const lines = String(text || "").split(/\r?\n/);

  for (const line of lines) {
    const pos = line.indexOf(":");
    if (pos < 1) continue;

    const label = line.slice(0, pos).trim().toLowerCase();
    const key = labels[label];

    if (key) result[key] = line.slice(pos + 1).trim();
  }

  return result;
}

async function publishTelegramMovie(e, chatId, userId) {
  const state = await getTelegramState(e, userId);

  if (!state || state.state !== "movie_draft") {
    return tgMessage(e, chatId, "No movie draft found. Send /add first.");
  }

  let movie;

  try {
    movie = cleanMovie(JSON.parse(state.data_json || "{}"));
  } catch (err) {
    return tgMessage(e, chatId, "Movie details incomplete: " + err.message);
  }

  const duplicate = await e.DB.prepare(`
    SELECT id FROM movies
    WHERE LOWER(title)=LOWER(?) AND year=?
    LIMIT 1
  `).bind(movie.title, movie.year).first();

  if (duplicate) {
    return tgMessage(
      e, chatId,
      "This movie already exists in NEXORA. No duplicate was added."
    );
  }

  const originalLink = movie.link;
  try { movie.link = await shortenWithNowShort(e, movie.link); }
  catch (err) { return tgMessage(e, chatId, "Short link creation failed. Movie was not published. " + safeText(err.message, 220)); }

  const id = crypto.randomUUID();

  await e.DB.prepare(`
    INSERT INTO movies
      (id,title,year,language,genre,poster,description,link,original_link)
    VALUES (?,?,?,?,?,?,?,?,?)
  `).bind(
    id,
    movie.title,
    movie.year,
    movie.language,
    movie.genre,
    movie.poster,
    movie.description,
    movie.link,
    originalLink
  ).run();

  await clearTelegramState(e, userId);

  return tgMessage(
    e,
    chatId,
    "✅ Movie published successfully!\n\n" +
    `Title: ${safeText(movie.title)}\n` +
    `Year: ${safeText(movie.year)}\n` +
    `Language: ${safeText(movie.language)}\n\n` +
    "NEXORA database updated."
  );
}

function parseVariantName(fileName) {
  const raw = String(fileName || "").replace(/\.(mkv|mp4|avi|mov)$/i, "").replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
  const quality = (raw.match(/\b(2160p|4k|1080p|720p|480p|360p)\b/i) || [])[1] || "Unknown";
  const languages = ["Kannada","Hindi","Tamil","Telugu","Malayalam","English"].filter(x => new RegExp("\\b"+x+"\\b","i").test(raw));
  return { quality: quality.toUpperCase(), languages };
}

async function publishBatchMovie(e, chatId, userId, draft) {
  const title=String(draft.title||"").trim(), poster=String(draft.poster||"").trim();
  const year=String(draft.year||new Date().getFullYear());
  const files=Array.isArray(draft.files)?draft.files:[];
  const variantLinks=draft.variantLinks||{};
  if(!title||!poster||!files.length) return tgMessage(e,chatId,"Missing title, poster or MKV files.");
  try { new URL(poster); } catch { return tgMessage(e,chatId,"Poster URL is invalid."); }
  const variants=files.map(fileName=>({fileName,...parseVariantName(fileName)}));
  const missing=[...new Set(variants.filter(v=>!variantLinks[v.quality]).map(v=>v.quality))];
  if(missing.length) return tgMessage(e,chatId,"Add a separate Linkmark share URL for each quality using:\n/variant 480P https://t.me/linkmark01bot?start=...\nMissing: "+missing.join(", "));
  const duplicate=await e.DB.prepare("SELECT id FROM movies WHERE LOWER(title)=LOWER(?) AND year=? LIMIT 1").bind(title,year).first();
  if(duplicate) return tgMessage(e,chatId,"This title/year already exists. No duplicate created.");
  const prepared=[];
  try {
    for(const quality of [...new Set(variants.map(v=>v.quality))]) {
      const original=String(variantLinks[quality]||"").trim();
      const parsed=new URL(original);
      if(parsed.protocol!=="https:"||parsed.hostname!=="t.me"||!parsed.pathname.startsWith("/linkmark01bot")) throw Error("Invalid Linkmark URL for "+quality);
      prepared.push({quality,original,short:await shortenWithNowShort(e,original)});
    }
  } catch(err) { return tgMessage(e,chatId,"Link validation/NowShort failed. Nothing published: "+safeText(err.message,160)); }
  const links=Object.fromEntries(prepared.map(x=>[x.quality,x]));
  const languages=[...new Set(variants.flatMap(v=>v.languages))];
  const id=crypto.randomUUID(), first=prepared[0];
  await e.DB.prepare("INSERT INTO movies (id,title,year,language,genre,poster,description,link,original_link) VALUES (?,?,?,?,?,?,?,?,?)")
    .bind(id,title,year,languages.join(", ")||"Other",String(draft.genre||""),poster,String(draft.description||""),first.short,first.original).run();
  for(let i=0;i<variants.length;i++) {
    const v=variants[i], link=links[v.quality];
    await e.DB.prepare("INSERT INTO movie_variants (id,movie_id,file_name,quality,languages,position,link,original_link) VALUES (?,?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(),id,v.fileName,v.quality,v.languages.join(", "),i,link.short,link.original).run();
  }
  await clearTelegramState(e,userId);
  return tgMessage(e,chatId,"✅ Published "+title+" ("+year+")\n"+variants.length+" variants\n"+prepared.map(x=>x.quality+" → "+x.short).join("\n"));
}
async function telegramMovieUpdate(update, e) {
  const m = update.message;
  if (!m?.chat?.id || !m?.from?.id) return;
  const chatId=String(m.chat.id), userId=String(m.from.id);
  const text=String(m.text||m.caption||"").trim();
  if (userId!==TG_ADMIN_ID) return tgMessage(e,chatId,"⛔ You are not authorized.");
  if (m.chat.type!=="private") return tgMessage(e,chatId,"Use this bot in private chat.");
  if (text==="/start"||text==="/help") return tgMessage(e,chatId,
    "NEXORA BATCH MANAGER\n\n/batch - Start movie grouping\n/title Movie Name\n/year 2026\n/poster https://...\n/link https://t.me/linkmark01bot?start=...\n/genre Action, Drama\n/description Movie details\n/done - Publish\n/cancel - Cancel\n\nForward each MKV file message here. Filenames are used to detect quality and languages.");
  if (text==="/batch") {
    await setTelegramState(e,userId,chatId,"movie_batch",{files:[]});
    return tgMessage(e,chatId,"Batch started. Forward the MKV messages here. Then send /title, /year, /poster and the Linkmark share URL with /link. Finally /done.");
  }
  if (text==="/cancel") { await clearTelegramState(e,userId); return tgMessage(e,chatId,"Batch cancelled."); }
  const current=await getTelegramState(e,userId);
  if (!current||current.state!=="movie_batch") return tgMessage(e,chatId,"Send /batch first.");
  let draft={}; try { draft=JSON.parse(current.data_json||"{}"); } catch {}
  const fileName=m.document?.file_name||m.video?.file_name;
  if (fileName) {
    draft.files=Array.isArray(draft.files)?draft.files:[];
    if (!draft.files.includes(String(fileName))) draft.files.push(String(fileName).slice(0,300));
    await setTelegramState(e,userId,chatId,"movie_batch",draft);
    return tgMessage(e,chatId,"Added: "+safeText(fileName,160)+"\nTotal variants: "+draft.files.length);
  }
  const variantCommand=text.match(/^\/variant\s+(2160P|4K|1080P|720P|480P|360P)\s+(https:\/\/\S+)$/i);
  if (variantCommand) {
    draft.variantLinks=draft.variantLinks||{};
    draft.variantLinks[variantCommand[1].toUpperCase()]=variantCommand[2].trim();
    await setTelegramState(e,userId,chatId,"movie_batch",draft);
    return tgMessage(e,chatId,"Saved separate "+variantCommand[1].toUpperCase()+" download link.");
  }
  const command=text.match(/^\/(title|year|poster|genre|description)\s+([\s\S]+)$/i);
  if (command) {
    draft[command[1].toLowerCase()]=command[2].trim();
    await setTelegramState(e,userId,chatId,"movie_batch",draft);
    return tgMessage(e,chatId,"Saved "+command[1]+". Files collected: "+(draft.files||[]).length+".");
  }
  if (text==="/done") return publishBatchMovie(e,chatId,userId,draft);
  return tgMessage(e,chatId,"Use /title, /year, /poster, /link and /done. Forward MKV files while batch is active.");
}

// NEXORA Poster Maker: Telegram-hosted image streamed through this Worker (no R2).
async function posterTg(env, method, payload = {}) {
  if (!env.NEXORA_POSTER_BOT_TOKEN) throw Error("NEXORA_POSTER_BOT_TOKEN secret missing.");
  const res = await fetch(`https://api.telegram.org/bot${env.NEXORA_POSTER_BOT_TOKEN}/${method}`, {
    method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw Error(data.description || "Telegram API error");
  return data.result;
}
async function posterBotUpdate(update, env, origin) {
  const m = update.message;
  if (!m?.chat?.id || !m?.from?.id) return;
  const chatId = String(m.chat.id);
  if (String(m.from.id) !== TG_ADMIN_ID || m.chat.type !== "private") return;
  const text = String(m.text || "").trim();
  if (text === "/start" || text === "/help") {
    return posterTg(env, "sendMessage", {chat_id:chatId,
      text:"NEXORA POSTER MAKER\n\nSend a poster as a Telegram photo or image document. I will reply with a direct image URL for NEXORA Admin."});
  }
  const photo = m.photo?.length ? m.photo[m.photo.length - 1] : null;
  const doc = m.document && /^image\/(jpeg|png|webp|gif)$/i.test(m.document.mime_type || "") ? m.document : null;
  const file = photo || doc;
  if (!file?.file_id) {
    return posterTg(env, "sendMessage", {chat_id:chatId,text:"Please send a poster as a photo or image file."});
  }
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS poster_links (
    short_id TEXT PRIMARY KEY,
    file_id TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`).run();
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const bytes = new Uint8Array(7);
  crypto.getRandomValues(bytes);
  const shortId = Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
  await env.DB.prepare("INSERT INTO poster_links (short_id,file_id) VALUES (?,?)")
    .bind(shortId, file.file_id).run();
  const posterUrl = `${origin}/p/${shortId}`;
  return posterTg(env, "sendMessage", {chat_id:chatId,
    text:`✅ Poster URL created:\n${posterUrl}\n\nCopy this into NEXORA Admin → Poster URL.`});
}
async function serveTelegramPoster(fileId, env) {
  if (!env.NEXORA_POSTER_BOT_TOKEN) return new Response("Poster bot is not configured.", {status:503});
  if (!fileId || fileId.length > 1024) return new Response("Invalid poster ID.", {status:400});
  const metaRes = await fetch(`https://api.telegram.org/bot${env.NEXORA_POSTER_BOT_TOKEN}/getFile?file_id=${encodeURIComponent(fileId)}`);
  const meta = await metaRes.json();
  if (!metaRes.ok || !meta.ok || !meta.result?.file_path) return new Response("Poster not found.", {status:404});
  const imageRes = await fetch(`https://api.telegram.org/file/bot${env.NEXORA_POSTER_BOT_TOKEN}/${meta.result.file_path}`);
  if (!imageRes.ok || !imageRes.body) return new Response("Could not load poster.", {status:502});
  const ext = (meta.result.file_path.split(".").pop() || "").toLowerCase();
  const types = {jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif"};
  return new Response(imageRes.body, {headers:{
    "Content-Type":types[ext] || "application/octet-stream",
    "Cache-Control":"public, max-age=86400",
    "X-Content-Type-Options":"nosniff"
  }});
}

async function handleApi(r, e, u) {
  const p = u.pathname;
  const method = r.method;

  if (p === "/api/session" && method === "GET") {
    return json({
      authenticated: await validSession(r, e.SESSION_SECRET)
    });
  }

  if (p === "/api/login" && method === "POST") {
    if (!sameOrigin(r)) return json({ error: "Invalid request origin." }, 403);

    const d = await body(r);

    if (!e.ADMIN_PASSWORD || !e.SESSION_SECRET) {
      return json({ error: "Admin secrets are not configured." }, 503);
    }

    const a = new Uint8Array(await crypto.subtle.digest(
      "SHA-256", enc(String(d?.password || ""))
    ));

    const b = new Uint8Array(await crypto.subtle.digest(
      "SHA-256", enc(e.ADMIN_PASSWORD)
    ));

    let x = 0;
    for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i];

    if (x) return json({ error: "Incorrect password." }, 401);

    return json(
      { ok: true },
      200,
      { "Set-Cookie": cookie(await makeSession(e.SESSION_SECRET)) }
    );
  }

  if (p === "/api/logout" && method === "POST") {
    return json({ ok: true }, 200, {
      "Set-Cookie": cookie("", 0)
    });
  }

  if (p === "/api/movies" && method === "GET") {
    const { results } = await e.DB.prepare(`
      SELECT id,title,year,language,genre,poster,description,link
      FROM movies ORDER BY created_at DESC
    `).all();
    const movies = results || [];
    for (const movie of movies) {
      const variants = await e.DB.prepare(
        "SELECT file_name,quality,languages,link FROM movie_variants WHERE movie_id=? ORDER BY position"
      ).bind(movie.id).all();
      movie.variants = variants.results || [];
    }
    return json({ movies });
  }

  if (p === "/api/config" && method === "GET") {
    const row = await e.DB.prepare(
      "SELECT value FROM settings WHERE key='telegram'"
    ).first();

    return json({ telegram: row?.value || "https://t.me/" });
  }

  if (!await validSession(r, e.SESSION_SECRET)) {
    return json({ error: "Please sign in again." }, 401);
  }

  if (!sameOrigin(r)) {
    return json({ error: "Invalid request origin." }, 403);
  }

  if (p === "/api/telegram/filter-webhook" && method === "POST") {
    if (!e.MG_FILTER_BOT_TOKEN || !e.MG_FILTER_WEBHOOK_SECRET) {
      return json({ error: "Telegram bot token or webhook secret is missing." }, 503);
    }

    const webhook = new URL(
      "/telegram/filter-webhook", u.origin
    ).href;

    await tg(e, "setWebhook", {
      url: webhook,
      secret_token: e.MG_FILTER_WEBHOOK_SECRET,
      allowed_updates: ["message"]
    });

    return json({ ok: true, webhook });
  }


  if (p === "/api/telegram/poster-webhook" && method === "POST") {
    if (!e.NEXORA_POSTER_BOT_TOKEN || !e.NEXORA_POSTER_WEBHOOK_SECRET)
      return json({error:"Poster bot token or webhook secret is missing."},503);
    const webhook = new URL("/telegram/poster-webhook", u.origin).href;
    const result = await fetch(`https://api.telegram.org/bot${e.NEXORA_POSTER_BOT_TOKEN}/setWebhook`, {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({url:webhook,secret_token:e.NEXORA_POSTER_WEBHOOK_SECRET,allowed_updates:["message"]})
    }).then(x=>x.json());
    if (!result.ok) return json({error:result.description || "Could not set poster webhook."},502);
    return json({ok:true,webhook});
  }

  if (p === "/api/movies" && method === "POST") {
    const d = await body(r);
    let movie;

    try {
      movie = cleanMovie(d);
    } catch (err) {
      return json({ error: err.message }, 400);
    }

    const originalLink = movie.link;
    try { movie.link = await shortenWithNowShort(e, movie.link); }
    catch (err) { return json({ error: "Short link creation failed: " + err.message }, 502); }

    const id = crypto.randomUUID();

    await e.DB.prepare(`
      INSERT INTO movies
        (id,title,year,language,genre,poster,description,link,original_link)
      VALUES (?,?,?,?,?,?,?,?,?)
    `).bind(
      id, movie.title, movie.year, movie.language,
      movie.genre, movie.poster, movie.description, movie.link, originalLink
    ).run();

    return json({ ok: true, id, shortLink: movie.link }, 201);
  }

  const match = p.match(/^\/api\/movies\/([a-f0-9-]+)$/i);

  if (match && method === "PUT") {
    const d = await body(r);
    let movie;

    try {
      movie = cleanMovie(d);
    } catch (err) {
      return json({ error: err.message }, 400);
    }

    const originalLink = movie.link;
    try { movie.link = await shortenWithNowShort(e, movie.link); }
    catch (err) { return json({ error: "Short link creation failed: " + err.message }, 502); }

    const result = await e.DB.prepare(`
      UPDATE movies
      SET title=?,year=?,language=?,genre=?,poster=?,
          description=?,link=?,original_link=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).bind(
      movie.title, movie.year, movie.language, movie.genre,
      movie.poster, movie.description, movie.link, originalLink, match[1]
    ).run();

    return result.meta?.changes
      ? json({ ok: true })
      : json({ error: "Movie not found." }, 404);
  }

  if (match && method === "DELETE") {
    const result = await e.DB.prepare(
      "DELETE FROM movies WHERE id=?"
    ).bind(match[1]).run();

    return result.meta?.changes
      ? json({ ok: true })
      : json({ error: "Movie not found." }, 404);
  }

  if (p === "/api/config" && method === "PUT") {
    const d = await body(r);
    let value;

    try {
      value = new URL(String(d?.telegram || "")).href;
    } catch {
      return json({ error: "Enter a valid channel URL." }, 400);
    }

    if (!["http:", "https:"].includes(new URL(value).protocol)) {
      return json({ error: "Only HTTP or HTTPS accepted." }, 400);
    }

    await e.DB.prepare(`
      INSERT INTO settings(key,value)
      VALUES('telegram',?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value
    `).bind(value).run();

    return json({ ok: true });
  }

  return json({ error: "API route not found." }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);


    if (url.pathname.startsWith("/p/")) {
      if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed.",{status:405});
      try {
        const shortId = url.pathname.slice(3);
        if (!/^[A-Za-z0-9]{7}$/.test(shortId)) return new Response("Poster not found.",{status:404});
        const row = await env.DB.prepare("SELECT file_id FROM poster_links WHERE short_id=?").bind(shortId).first();
        if (!row?.file_id) return new Response("Poster not found.",{status:404});
        const response = await serveTelegramPoster(row.file_id,env);
        return request.method === "HEAD" ? new Response(null,{status:response.status,headers:response.headers}) : response;
      } catch (err) {
        console.error("Short poster link error:",err);
        return new Response("Poster service error.",{status:502});
      }
    }

    if (url.pathname.startsWith("/poster/")) {
      if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed.",{status:405});
      try {
        const fileId = decodeURIComponent(url.pathname.slice("/poster/".length));
        const response = await serveTelegramPoster(fileId,env);
        return request.method === "HEAD" ? new Response(null,{status:response.status,headers:response.headers}) : response;
      } catch (err) {
        console.error("Poster proxy error:",err);
        return new Response("Poster service error.",{status:502});
      }
    }
    if (url.pathname === "/telegram/poster-webhook" && request.method === "POST") {
      if (!env.NEXORA_POSTER_WEBHOOK_SECRET ||
          request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.NEXORA_POSTER_WEBHOOK_SECRET)
        return new Response("Forbidden",{status:403});
      try {
        await posterBotUpdate(await request.json(),env,url.origin);
        return new Response("OK");
      } catch (err) {
        console.error("Poster bot webhook error:",err);
        return new Response("Webhook error",{status:500});
      }
    }

    if (
      url.pathname === "/telegram/filter-webhook" &&
      request.method === "POST"
    ) {
      if (
        !env.MG_FILTER_WEBHOOK_SECRET ||
        request.headers.get("X-Telegram-Bot-Api-Secret-Token") !==
        env.MG_FILTER_WEBHOOK_SECRET
      ) {
        return new Response("Forbidden", { status: 403 });
      }

      try {
        const update = await request.json();
        await telegramMovieUpdate(update, env);
        return new Response("OK");
      } catch (err) {
        console.error("Telegram webhook error:", err);
        return new Response("Webhook error", { status: 500 });
      }
    }

    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        console.error("API error:", err);
        return json({
          error: "Server error. Check Worker logs and D1 setup."
        }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
