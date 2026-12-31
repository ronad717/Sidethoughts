// Session and ban lookups shared by the HTTP routes and chat.
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
export const newToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));

// The creator signs in again after 30 days. Moderators stay signed in until removed.
const STAFF_SESSION_MS = 30 * 86400_000;

export async function findSession(db, request) {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!token) return null;
  return db.prepare(
    "SELECT a.* FROM device_sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ? AND s.revoked_at IS NULL " +
      "AND (a.is_creator = 0 OR s.created_at > ?)",
  ).bind(await sha256(token), new Date(Date.now() - STAFF_SESSION_MS).toISOString()).first();
}

export const activeBan = (db, accountId, ip) => db.prepare(
  "SELECT id, reason, lift_at FROM bans WHERE active = 1 AND lift_at > ? AND (account_id = ? OR ip = ?) ORDER BY lift_at DESC LIMIT 1",
).bind(new Date().toISOString(), accountId, ip).first();

export async function issueToken(db, accountId) {
  const token = newToken();
  await db.prepare("INSERT INTO device_sessions (token_hash, account_id, created_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), accountId, new Date().toISOString()).run();
  return token;
}
