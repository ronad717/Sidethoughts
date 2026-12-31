// Friends, direct messages, blocks and the profile settings they depend on.
import { findSession, activeBan } from "./identity.js";
import { isGifUrl } from "./rules.js";

const now = () => new Date().toISOString();
const reply = (status, body) => ({ status, body });
const isStaff = (a) => !!(a.is_creator || a.is_moderator);
const PAIR = "((from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1))";

const blocked = (db, a, b) => db.prepare(
  "SELECT 1 FROM blocks WHERE (blocker_id = ?1 AND blocked_id = ?2) OR (blocker_id = ?2 AND blocked_id = ?1)").bind(a, b).first();
const friends = (db, a, b) => db.prepare(`SELECT 1 FROM friend_requests WHERE status = 'accepted' AND ${PAIR}`).bind(a, b).first();
const find = (db, id) => db.prepare("SELECT * FROM accounts WHERE id = ?").bind(id).first();
const notify = (db, id, text) => db.prepare("INSERT INTO notifications (id, account_id, content, created_at) VALUES (?, ?, ?, ?)")
  .bind(crypto.randomUUID(), id, text, now()).run();

// Adults and minors cannot connect. Staff are exempt.
function ageProblem(a, b) {
  if (isStaff(a) || isStaff(b)) return null;
  if (a.age == null || b.age == null) return "both people need to enter their age first";
  return (a.age >= 18) === (b.age >= 18) ? null : "community guideline: age gap not allowed";
}

async function profile(db, me, ip, input) {
  if (typeof input.dmsConsent === "boolean")
    await db.prepare("UPDATE accounts SET dms_consent = ? WHERE id = ?").bind(Number(input.dmsConsent), me.id).run();
  if (input.birthdate === undefined) return reply(200, { saved: true });
  const dob = new Date(`${input.birthdate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.birthdate) || Number.isNaN(+dob) || dob.toISOString().slice(0, 10) !== input.birthdate)
    return reply(400, { error: "invalid date of birth" });
  const today = now().slice(0, 10);
  const age = Number(today.slice(0, 4)) - dob.getUTCFullYear() - (today.slice(5) < input.birthdate.slice(5) ? 1 : 0);
  if (age < 0 || age > 120) return reply(400, { error: "invalid date of birth" });
  if (age < 13 && !me.is_creator) {
    const lift = new Date();
    lift.setFullYear(lift.getFullYear() + 10);
    await db.prepare("INSERT INTO bans (id, account_id, reason, banned_by, lift_at, ip, created_at) VALUES (?, ?, 'age under 13', 'system', ?, ?, ?)")
      .bind(crypto.randomUUID(), me.id, lift.toISOString(), ip, now()).run();
    return reply(403, { error: "banned" });
  }
  if (me.age != null && me.age !== age && !me.age_edit_available) return reply(409, { error: "age cannot be changed once set" });
  await db.prepare("UPDATE accounts SET age = ?, date_of_birth = ?, age_edit_available = 0 WHERE id = ?").bind(age, input.birthdate, me.id).run();
  return reply(200, { saved: true, age });
}

export async function handleSocial(request, env, pathname, ip) {
  const db = env.DB;
  const me = await findSession(db, request);
  if (!me) return reply(401, { error: "not signed in" });
  const { method } = request;
  if (method !== "GET" && !me.is_creator && (await activeBan(db, me.id, ip))) return reply(403, { error: "banned" });
  const input = method === "POST" ? ((await request.json().catch(() => null)) ?? {}) : {};
  const [, , area, a, b] = pathname.split("/");
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;

  if (area === "profile" && method === "POST") return profile(db, me, ip, input);

  if (area === "friends" && !a && method === "GET") {
    return reply(200, { friends: await all(
      `SELECT a.id, a.username,
         (SELECT count(*) FROM dms d WHERE d.sender_id = a.id AND d.recipient_id = ?1 AND d.read = 0) AS unread,
         coalesce((SELECT max(created_at) FROM dms d WHERE (d.sender_id = a.id AND d.recipient_id = ?1) OR (d.sender_id = ?1 AND d.recipient_id = a.id)), f.updated_at) AS last_at,
         (SELECT max(lift_at) FROM bans b WHERE b.account_id = a.id AND b.active = 1 AND b.lift_at > ?2) AS banned_until
       FROM friend_requests f JOIN accounts a ON a.id = CASE WHEN f.from_id = ?1 THEN f.to_id ELSE f.from_id END
       WHERE f.status = 'accepted' AND (f.from_id = ?1 OR f.to_id = ?1) ORDER BY last_at DESC`, me.id, now()) });
  }

  if (area === "friends" && a === "requests") {
    if (method === "GET") return reply(200, { requests: await all(
      `SELECT r.id, r.from_id, f.username AS from_username, r.to_id, t.username AS to_username, r.status, r.created_at
       FROM friend_requests r JOIN accounts f ON f.id = r.from_id JOIN accounts t ON t.id = r.to_id
       WHERE r.from_id = ?1 OR r.to_id = ?1 ORDER BY r.created_at DESC LIMIT 200`, me.id) });

    if (method === "POST" && !b) {
      const other = await find(db, String(input.toId));
      if (!other || other.id === me.id) return reply(400, { error: "unknown user" });
      if (await blocked(db, me.id, other.id)) return reply(403, { error: "you cannot add this user" });
      const problem = ageProblem(me, other);
      if (problem) return reply(403, { error: problem });
      if (await friends(db, me.id, other.id)) return reply(409, { error: "already friends" });
      if (await db.prepare(`SELECT 1 FROM friend_requests WHERE status = 'pending' AND ${PAIR}`).bind(me.id, other.id).first())
        return reply(409, { error: "a request is already waiting" });
      await db.prepare(`INSERT INTO friend_requests (id, from_id, to_id, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
        ON CONFLICT (from_id, to_id) DO UPDATE SET status = 'pending', updated_at = ?4`).bind(crypto.randomUUID(), me.id, other.id, now()).run();
      await notify(db, other.id, `${me.username} sent you a friend request.`);
      return reply(201, { sent: true });
    }

    if (method === "POST") {
      const req = await db.prepare("SELECT * FROM friend_requests WHERE id = ? AND to_id = ? AND status = 'pending'").bind(b, me.id).first();
      if (!req) return reply(404, { error: "no such request" });
      const other = await find(db, req.from_id);
      const accept = input.accept === true;
      if (accept && (!other || ageProblem(me, other) || (await blocked(db, me.id, other.id)))) return reply(403, { error: "you cannot add this user" });
      await db.prepare("UPDATE friend_requests SET status = ?, updated_at = ? WHERE id = ?").bind(accept ? "accepted" : "denied", now(), req.id).run();
      if (accept) {
        await notify(db, me.id, `You and ${other.username} can now message each other through the DMs section.`);
        await notify(db, other.id, `${me.username} accepted your friend request. You can now message each other through the DMs section.`);
      }
      return reply(200, { accepted: accept });
    }
  }

  if (area === "dms" && a) {
    if (method === "GET") return reply(200, { messages: (await all(
      "SELECT * FROM dms WHERE (sender_id = ?1 AND recipient_id = ?2) OR (sender_id = ?2 AND recipient_id = ?1) ORDER BY created_at DESC, rowid DESC LIMIT 200", me.id, a)).reverse() });
    if (method === "POST" && b === "read") {
      await db.prepare("UPDATE dms SET read = 1 WHERE recipient_id = ? AND sender_id = ? AND read = 0").bind(me.id, a).run();
      return reply(200, { read: true });
    }
    if (method === "POST" && !b) {
      const other = await find(db, a);
      if (!other || !other.dms_consent) return reply(403, { error: "recipient has DMs off" });
      if (!(await friends(db, me.id, a))) return reply(403, { error: "you must be friends to message" });
      if ((await blocked(db, me.id, a)) || ageProblem(me, other)) return reply(403, { error: "you cannot message this user" });
      const content = typeof input.content === "string" ? input.content.trim() : "";
      const gif = input.gifUrl ?? null;
      if (gif ? content || !isGifUrl(gif) : !content) return reply(400, { error: "invalid message" });
      if (content.length > 3000 || content.split(/\s+/).length > 300) return reply(400, { error: "message is too long" });
      const { n } = await db.prepare("SELECT count(*) AS n FROM dms WHERE sender_id = ? AND created_at > ?").bind(me.id, new Date(Date.now() - 60_000).toISOString()).first();
      if (n >= 30) return reply(429, { error: "slow down" });
      const id = crypto.randomUUID();
      await db.prepare("INSERT INTO dms (id, sender_id, recipient_id, sender_username, content, gif_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(id, me.id, a, me.username, content || null, gif, now()).run();
      return reply(201, { id });
    }
  }

  if (area === "blocks") {
    if (method === "GET") return reply(200, { blocks: await all("SELECT id, blocked_id, blocked_username, created_at FROM blocks WHERE blocker_id = ? ORDER BY created_at DESC", me.id) });
    if (method === "POST") {
      const other = await find(db, String(input.userId));
      if (!other || other.id === me.id) return reply(400, { error: "unknown user" });
      await db.prepare("INSERT OR IGNORE INTO blocks (id, blocker_id, blocked_id, blocked_username, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), me.id, other.id, other.username, now()).run();
      return reply(201, { blocked: true });
    }
    if (method === "DELETE" && a) {
      await db.prepare("DELETE FROM blocks WHERE id = ? AND blocker_id = ?").bind(a, me.id).run();
      return reply(200, { unblocked: true });
    }
  }
  return reply(404, { error: "not found" });
}
