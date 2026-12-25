import { addDays, localNow } from "./dates";
import { isPushEndpoint, unb64url } from "./push";
import { runReminders, snoozeMinute } from "./reminders";
import * as v from "./validate";

const COOKIE = "__Host-sessione";
const MAX_BODY = 8192;

interface User { id: string; name: string; tz: string; goal: number; hour: number; levels: string; excluded: string }

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
const fail = (status: number, error: string) => json({ error }, status);

export async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const sessionCookie = (token: string, age = 400 * 86400) =>
  `${COOKIE}=${token}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

const readToken = (req: Request) =>
  req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

async function activate(env: Env, body: v.Body): Promise<Response> {
  if (!v.isCode(body.code)) return fail(400, "codice");
  const used = await env.DB.prepare(
    "UPDATE invites SET used_at = ? WHERE code_hash = ? AND used_at IS NULL RETURNING user_id",
  ).bind(Date.now(), await sha256(body.code)).first<{ user_id: string }>();
  if (!used) return fail(410, "codice");
  const token = crypto.randomUUID() + crypto.randomUUID();
  // A new link moves the app to a new phone: the old one is signed out.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(used.user_id),
    env.DB.prepare("DELETE FROM push_subs WHERE user_id = ?").bind(used.user_id),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id) VALUES (?, ?)").bind(await sha256(token), used.user_id),
  ]);
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(token) });
}

async function state(env: Env, user: User, today: string, token: string): Promise<Response> {
  const [days, feelings, reminder] = await env.DB.batch<Record<string, string | number | null>>([
    env.DB.prepare("SELECT date, minutes FROM days WHERE user_id = ?").bind(user.id),
    env.DB.prepare("SELECT date, mood, entries, note FROM feelings WHERE user_id = ?").bind(user.id),
    env.DB.prepare("SELECT snooze_min FROM reminders WHERE user_id = ? AND date = ?").bind(user.id, today),
  ]);
  return json({
    today, name: user.name, goal: user.goal, hour: user.hour,
    levels: JSON.parse(user.levels), excluded: JSON.parse(user.excluded),
    days: Object.fromEntries((days?.results ?? []).map((d) => [d.date, d.minutes ?? 0])),
    feelings: Object.fromEntries((feelings?.results ?? []).map((f) =>
      [f.date, { mood: f.mood, entries: JSON.parse(String(f.entries)), note: f.note }])),
    snooze: reminder?.results[0]?.snooze_min ?? null,
    vapidKey: env.VAPID_PUBLIC_KEY,
  }, 200, { "set-cookie": sessionCookie(token) });
}

async function api(req: Request, env: Env, path: string): Promise<Response> {
  let body: v.Body = {};
  if (req.method !== "GET") {
    // Requiring JSON makes other sites need a CORS preflight, which is never granted.
    if (!req.headers.get("content-type")?.startsWith("application/json")) return fail(415, "formato");
    if (Number(req.headers.get("content-length") ?? MAX_BODY + 1) > MAX_BODY) return fail(413, "troppo lungo");
    try {
      const parsed: unknown = await req.json();
      if (!v.isBody(parsed)) return fail(400, "formato");
      body = parsed;
    } catch { return fail(400, "formato"); }
  }
  const route = `${req.method} ${path}`;
  if (route === "POST /api/activate") return activate(env, body);

  const token = readToken(req);
  const user = token ? await env.DB.prepare(
    "SELECT u.* FROM users u JOIN sessions s ON s.user_id = u.id WHERE s.token_hash = ?",
  ).bind(await sha256(token)).first<User>() : null;
  if (!token || !user) return fail(401, "accesso");
  const { date: today, minute } = localNow(new Date(), user.tz);

  switch (route) {
    case "GET /api/state": return state(env, user, today, token);
    case "PUT /api/day": {
      if (!v.isDate(body.date) || body.date > today || body.date < addDays(today, -7)) return fail(400, "data");
      if (body.done === false) {
        await env.DB.prepare("DELETE FROM days WHERE user_id = ? AND date = ?").bind(user.id, body.date).run();
        return json({ ok: true });
      }
      if (body.done !== true || !(body.minutes === null || v.isInt(body.minutes, 1, 180))) return fail(400, "durata");
      await env.DB.prepare(
        `INSERT INTO days (user_id, date, minutes) VALUES (?, ?, ?)
         ON CONFLICT (user_id, date) DO UPDATE SET minutes = excluded.minutes`,
      ).bind(user.id, body.date, body.minutes).run();
      return json({ ok: true });
    }
    case "PUT /api/feeling": {
      // The page sends its own date, so a page left open overnight cannot write on the wrong day.
      if (body.date !== today) return fail(409, "data");
      if (!v.isFeeling(body)) return fail(400, "sensazione");
      await env.DB.prepare(
        `INSERT INTO feelings (user_id, date, mood, entries, note) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (user_id, date) DO UPDATE SET mood = excluded.mood, entries = excluded.entries, note = excluded.note`,
      ).bind(user.id, today, body.mood, JSON.stringify(body.entries), body.note).run();
      return json({ ok: true });
    }
    case "PUT /api/settings": {
      if (!v.isInt(body.goal, 1, 7) || !v.isInt(body.hour, 6, 20)) return fail(400, "scelte");
      await env.DB.prepare("UPDATE users SET goal = ?, hour = ? WHERE id = ?").bind(body.goal, body.hour, user.id).run();
      return json({ ok: true });
    }
    case "PUT /api/guide": {
      if (!v.isLevels(body.levels) || !v.isExercises(body.excluded)) return fail(400, "esercizi");
      await env.DB.prepare("UPDATE users SET levels = ?, excluded = ? WHERE id = ?")
        .bind(JSON.stringify(body.levels), JSON.stringify(body.excluded), user.id).run();
      return json({ ok: true });
    }
    case "POST /api/snooze": {
      const at = snoozeMinute(minute, user.hour);
      if (at === null) return fail(409, "tardi");
      const phone = await env.DB.prepare("SELECT 1 FROM push_subs WHERE user_id = ?").bind(user.id).first();
      if (!phone) return fail(412, "notifiche");
      const done = await env.DB.prepare(
        `INSERT INTO reminders (user_id, date, snooze_min) VALUES (?, ?, ?)
         ON CONFLICT (user_id, date) DO UPDATE SET snooze_min = excluded.snooze_min WHERE snooze_min IS NULL`,
      ).bind(user.id, today, at).run();
      return done.meta.changes ? json({ snooze: at }) : fail(409, "già rimandato");
    }
    case "PUT /api/push": {
      const { endpoint, p256dh, auth } = body;
      if (typeof endpoint !== "string" || endpoint.length > 1000 || !isPushEndpoint(endpoint) ||
        !v.isKey(p256dh, 65, unb64url) || !v.isKey(auth, 16, unb64url)) return fail(400, "notifiche");
      await env.DB.batch([
        env.DB.prepare("DELETE FROM push_subs WHERE user_id = ?").bind(user.id),
        env.DB.prepare("INSERT OR REPLACE INTO push_subs (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)")
          .bind(endpoint, user.id, p256dh, auth),
      ]);
      return json({ ok: true });
    }
    case "DELETE /api/me": {
      if (body.confirm !== true) return fail(400, "conferma");
      await env.DB.batch(["days", "feelings", "push_subs", "reminders", "invites", "sessions"].map((t) =>
        env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(user.id))
        .concat(env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id)));
      return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) });
    }
    default: return fail(404, "non trovato");
  }
}

/** iPhone opens an installed app at start_url, so the invite code travels there. */
function manifest(url: URL): Response {
  const code = url.searchParams.get("c");
  return new Response(JSON.stringify({
    id: "/", name: "Buongiorno stretching", short_name: "Stretching", lang: "it", display: "standalone", scope: "/",
    start_url: v.isCode(code) ? `/?c=${code}` : "/", background_color: "#fffaf3", theme_color: "#ffd49c",
    icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })),
  }), { headers: { "content-type": "application/manifest+json", "cache-control": "no-store" } });
}

async function page(req: Request, env: Env, url: URL): Promise<Response> {
  const res = await env.ASSETS.fetch(new Request(new URL("/", url), { method: req.method }));
  const code = url.searchParams.get("c");
  const out = new HTMLRewriter().on('link[rel="manifest"]', {
    element(el) { if (v.isCode(code)) el.setAttribute("href", `/manifest.webmanifest?c=${code}`); },
  }).transform(res);
  const headers = new Headers(out.headers);
  headers.set("cache-control", "no-store");
  headers.set("referrer-policy", "no-referrer");
  headers.set("x-robots-tag", "noindex");
  headers.set("x-content-type-options", "nosniff");
  headers.set("content-security-policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  headers.delete("etag");
  return new Response(out.body, { status: out.status, headers });
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith("/api/")) return await api(req, env, url.pathname);
      if (url.pathname === "/manifest.webmanifest") return manifest(url);
      if (url.pathname === "/") return await page(req, env, url);
      return await env.ASSETS.fetch(req);
    } catch (e) {
      console.error(JSON.stringify({ event: "request_failed", path: url.pathname, error: String(e) }));
      return fail(500, "errore");
    }
  },
  async scheduled(controller, env): Promise<void> {
    await runReminders(env, new Date(controller.scheduledTime));
  },
} satisfies ExportedHandler<Env>;
