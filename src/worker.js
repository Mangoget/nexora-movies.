
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });

async function signToken(secret, payload) {
  const data = btoa(JSON.stringify(payload));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(data)
  );
  return data + "." + btoa(String.fromCharCode(...new Uint8Array(sig)));
}

async function verifyToken(token, secret) {
  try {
    const [data, signature] = token.split(".");
    const payload = JSON.parse(atob(data));
    if (payload.exp < Date.now()) return false;

    const expected = await signToken(secret, payload);
    return expected === token;
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (path.startsWith("/api/")) {
      try {
        if (path === "/api/movies" && method === "GET") {
          const result = await env.DB.prepare(
            "SELECT * FROM movies ORDER BY created_at DESC"
          ).all();
          return json({ success: true, movies: result.results });
        }

        if (path === "/api/admin/login" && method === "POST") {
          const body = await request.json();

          if (!env.ADMIN_PASSWORD || !env.ADMIN_SECRET) {
            return json({ error: "Admin not configured" }, 500);
          }

          if (body.password !== env.ADMIN_PASSWORD) {
            return json({ error: "Invalid password" }, 401);
          }

          const token = await signToken(env.ADMIN_SECRET, {
            exp: Date.now() + 12 * 60 * 60 * 1000
          });

          return json({ success: true, token });
        }

        if (path.startsWith("/api/admin/")) {
          const auth = request.headers.get("Authorization") || "";
          const token = auth.replace(/^Bearer\s+/i, "");

          if (!await verifyToken(token, env.ADMIN_SECRET || "")) {
            return json({ error: "Unauthorized" }, 401);
          }

          if (path === "/api/admin/movies" && method === "POST") {
            const movie = await request.json();

            if (!movie.title || !movie.year || !movie.language ||
                !movie.poster || !movie.link) {
              return json({ error: "Required fields missing" }, 400);
            }

            const id = crypto.randomUUID();

            await env.DB.prepare(`
              INSERT INTO movies
              (id,title,year,language,genre,poster,description,link)
              VALUES (?,?,?,?,?,?,?,?)
            `).bind(
              id,
              movie.title,
              String(movie.year),
              movie.language,
              movie.genre || "",
              movie.poster,
              movie.description || "",
              movie.link
            ).run();

            return json({ success: true, id }, 201);
          }

          const match = path.match(/^\/api\/admin\/movies\/([^/]+)$/);

          if (match && method === "DELETE") {
            await env.DB.prepare(
              "DELETE FROM movies WHERE id = ?"
            ).bind(match[1]).run();

            return json({ success: true });
          }
        }

        return json({ error: "API route not found" }, 404);
      } catch (error) {
        return json({ error: "Server error" }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
            
