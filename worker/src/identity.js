// Session and ban lookups shared by the HTTP routes and chat.
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
export const newToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));

// The creator signs in again after 30 days. Moderators stay signed in until removed.
const STAFF_SESSION_MS = 30 * 86400_000;

export async function findSession(db, request) {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!token) return null;
  const account = await db.prepare(
    "SELECT a.* FROM device_sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ? AND s.revoked_at IS NULL " +
      "AND (a.is_creator = 0 OR s.created_at > ?)",
  ).bind(await sha256(token), new Date(Date.now() - STAFF_SESSION_MS).toISOString()).first();
  // Keep the address current, so bans follow people whose IP changes.
  const ip = request.headers.get("CF-Connecting-IP");
  if (account && ip && ip !== account.ip) {
    await db.prepare("UPDATE accounts SET ip = ? WHERE id = ?").bind(ip, account.id).run();
    account.ip = ip;
  }
  return account;
}

export const activeBan = (db, accountId, ip) => db.prepare(
  "SELECT id, reason, lift_at FROM bans WHERE active = 1 AND lift_at > ? AND (account_id = ? OR ip = ? OR id IN (SELECT ban_id FROM ban_ips WHERE ip = ?)) ORDER BY lift_at DESC LIMIT 1",
).bind(new Date().toISOString(), accountId, ip, ip).first();

export async function issueToken(db, accountId) {
  const token = newToken();
  await db.prepare("INSERT INTO device_sessions (token_hash, account_id, created_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), accountId, new Date().toISOString()).run();
  return token;
}
