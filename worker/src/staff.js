// Creator sign-in with a secret passphrase; moderators join by one-time invite.
import { sha256, newToken, findSession, issueToken } from "./identity.js";

const MIN_PASSPHRASE = 20;
const MAX_FAILURES = 5;
const now = () => new Date().toISOString();
const reply = (status, body) => ({ status, body });

// Compares fixed-length hashes without stopping at the first difference.
const same = (a, b) => [...a].reduce((diff, c, i) => diff | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

async function creatorAccount(db) {
  const found = await db.prepare("SELECT id FROM accounts WHERE is_creator = 1 ORDER BY created_at LIMIT 1").first();
  if (found) return found.id;
  const id = crypto.randomUUID();
  await db.prepare("INSERT INTO accounts (id, account_number, username, is_creator, is_anonymous, created_at) VALUES (?, ?, 'creator', 1, 0, ?)")
    .bind(id, `staff:${id}`, now()).run();
  return id;
}

async function login(db, env, request, ip) {
  const secret = env.CREATOR_PASSPHRASE ?? "";
  if (secret.length < MIN_PASSPHRASE) return reply(503, { error: "creator sign-in is not set up" });
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  // Record the attempt before checking it, so parallel guesses all count.
  await db.prepare("INSERT INTO login_failures (ip, created_at) VALUES (?, ?)").bind(ip, now()).run();
  const { n } = await db.prepare("SELECT count(*) AS n FROM login_failures WHERE ip = ? AND created_at > ?").bind(ip, since).first();
  if (n > MAX_FAILURES) return reply(429, { error: "too many attempts, try later" });
  const input = await request.json().catch(() => ({}));
  if (!same(await sha256(String(input?.passphrase ?? "")), await sha256(secret))) return reply(401, { error: "wrong passphrase" });
  await db.prepare("DELETE FROM login_failures WHERE ip = ?").bind(ip).run();
  return reply(201, { token: await issueToken(db, await creatorAccount(db)) });
}

async function redeem(db, request) {
  const input = await request.json().catch(() => ({}));
  const used = await db.prepare("UPDATE moderator_invites SET used_at = ? WHERE code_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING code_hash")
    .bind(now(), await sha256(String(input?.code ?? "")), now()).first();
  if (!used) return reply(401, { error: "invite is invalid, used or expired" });
  // Always a new account, so a removed moderator's identifier is never reused.
  const id = crypto.randomUUID();
  await db.prepare("INSERT INTO accounts (id, account_number, username, is_moderator, is_anonymous, created_at) VALUES (?, ?, ?, 1, 0, ?)")
    .bind(id, `staff:${id}`, `mod-${id.slice(0, 8)}`, now()).run();
  return reply(201, { token: await issueToken(db, id) });
}

export async function handleStaff(request, env, pathname, ip) {
  const db = env.DB;
  const { method } = request;
  if (method === "POST" && pathname === "/v1/staff/login") return login(db, env, request, ip);
  if (method === "POST" && pathname === "/v1/staff/redeem") return redeem(db, request);

  // Everything below is for the creator only.
  const me = await findSession(db, request);
  if (!me?.is_creator) return reply(403, { error: "creator only" });

  if (method === "POST" && pathname === "/v1/staff/invites") {
    const code = newToken();
    const expires = new Date(Date.now() + 86400_000).toISOString();
    await db.prepare("INSERT INTO moderator_invites (code_hash, expires_at) VALUES (?, ?)").bind(await sha256(code), expires).run();
    return reply(201, { code, expires_at: expires });
  }
  if (method === "GET" && pathname === "/v1/staff/moderators") {
    const { results } = await db.prepare("SELECT id, username, created_at FROM accounts WHERE is_moderator = 1 ORDER BY created_at").all();
    return reply(200, { moderators: results });
  }
  const target = /^\/v1\/staff\/moderators\/([0-9a-f-]{1,40})$/.exec(pathname)?.[1];
  if (method === "DELETE" && target) {
    // The account row stays as a record; its access and sessions end now.
    const removed = await db.prepare("UPDATE accounts SET is_moderator = 0 WHERE id = ? AND is_moderator = 1 RETURNING id").bind(target).first();
    if (!removed) return reply(404, { error: "no such moderator" });
    await db.prepare("UPDATE device_sessions SET revoked_at = ? WHERE account_id = ?").bind(now(), target).run();
    return reply(200, { removed: target });
  }
  if (method === "POST" && pathname === "/v1/staff/logout-all") {
    await db.prepare("UPDATE device_sessions SET revoked_at = ? WHERE account_id = ?").bind(now(), me.id).run();
    return reply(200, { signed_out: true });
  }
  return reply(404, { error: "not found" });
}
