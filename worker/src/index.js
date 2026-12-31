// Visitor identity. The browser holds only a random token; D1 holds only its hash.
import { sha256, newToken, findSession, activeBan } from "./identity.js";
import { generateUsername } from "./rules.js";
export { ChatRoom } from "./chat.js";

const HOURLY_ACCOUNTS_PER_IP = 10;

const publicProfile = (a) => ({
  id: a.id, username: a.username, pronouns: a.pronouns, bio: a.bio, flair: a.flair,
  text_color: a.text_color, font_family: a.font_family, strikes: a.strikes,
  is_creator: !!a.is_creator, is_moderator: !!a.is_moderator,
});

async function issueToken(db, accountId) {
  const token = newToken();
  await db.prepare("INSERT INTO device_sessions (token_hash, account_id, created_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), accountId, new Date().toISOString()).run();
  return token;
}

// One-time swap of an old account number. Staff can never be taken over this way.
async function exchangeLegacyCode(db, code) {
  if (typeof code !== "string" || !/^\d{10,20}$/.test(code)) return null;
  return db.prepare(
    "UPDATE accounts SET account_number = ? WHERE account_number = ? AND is_creator = 0 AND is_moderator = 0 RETURNING *",
  ).bind(`migrated:${crypto.randomUUID()}`, code).first();
}

async function freeUsername(db) {
  for (let i = 0; i < 5; i++) {
    const name = generateUsername();
    if (!(await db.prepare("SELECT 1 FROM accounts WHERE username = ?").bind(name).first())) return name;
  }
  return `anonymous-${crypto.randomUUID().slice(0, 8)}`;
}

async function joinRoom(request, env, path) {
  const room = decodeURIComponent(path);
  const known = ["chat", "vent", "mod"].includes(room) ||
    (await env.DB.prepare("SELECT 1 FROM custom_rooms WHERE slug = ? AND visible = 1").bind(room).first());
  if (!known) return new Response("No such room", { status: 404 });
  if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
  return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
}

async function handle(request, env) {
  const { pathname } = new URL(request.url);
  const db = env.DB;
  // Set by Cloudflare, so the browser cannot choose it.
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip) return { status: 400, body: { error: "missing client address" } };

  if (request.method === "GET" && pathname === "/v1/me") {
    const account = await findSession(db, request);
    if (!account) return { status: 401, body: { error: "not signed in" } };
    return { body: { account: publicProfile(account), ban: account.is_creator ? null : await activeBan(db, account.id, ip) } };
  }

  if (request.method === "POST" && pathname === "/v1/visitor") {
    const existing = await findSession(db, request);
    if (existing) return { body: { account: publicProfile(existing), ban: existing.is_creator ? null : await activeBan(db, existing.id, ip) } };

    const input = await request.json().catch(() => ({}));
    let account = await exchangeLegacyCode(db, input?.legacyCode);
    if (!account) {
      const ban = await activeBan(db, null, ip);
      if (ban) return { status: 403, body: { error: "banned", ban } };
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { n } = await db.prepare("SELECT count(*) AS n FROM accounts WHERE ip = ? AND created_at > ?").bind(ip, since).first();
      if (n >= HOURLY_ACCOUNTS_PER_IP) return { status: 429, body: { error: "too many new visitors, try later" } };
      const id = crypto.randomUUID();
      account = await db.prepare(
        "INSERT INTO accounts (id, account_number, username, ip, created_at) VALUES (?, ?, ?, ?, ?) RETURNING *",
      ).bind(id, `device:${id}`, await freeUsername(db), ip, new Date().toISOString()).first();
    }
    const token = await issueToken(db, account.id);
    return { status: 201, body: { token, account: publicProfile(account), ban: await activeBan(db, account.id, ip) } };
  }

  return { status: 404, body: { error: "not found" } };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").filter(Boolean);
    if (origin && !allowed.includes(origin)) return new Response("Forbidden", { status: 403 });
    const room = /^\/v1\/rooms\/([^/]+)\/socket$/.exec(new URL(request.url).pathname)?.[1];
    if (room) return joinRoom(request, env, room);
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    if (origin) {
      headers["Access-Control-Allow-Origin"] = origin;
      headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
      headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    }
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const { status = 200, body } = await handle(request, env);
    return Response.json(body, { status, headers });
  },
};
