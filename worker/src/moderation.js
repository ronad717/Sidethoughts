// Reports, strikes, bans and appeals. IP addresses are never returned.
import { findSession, activeBan } from "./identity.js";

const now = () => new Date().toISOString();
const reply = (status, body) => ({ status, body });
const notify = (db, id, text) => db.prepare("INSERT INTO notifications (id, account_id, content, created_at) VALUES (?, ?, ?, ?)")
  .bind(crypto.randomUUID(), id, text, now()).run();
const ban = (db, target, reason, by, liftAt, ip) => db.prepare(
  "INSERT INTO bans (id, account_id, reason, banned_by, lift_at, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
  .bind(crypto.randomUUID(), target, reason, by, liftAt, ip, now()).run();
async function lift(db, banId) {
  const row = await db.prepare("UPDATE bans SET active = 0, lift_at = ? WHERE id = ? AND active = 1 RETURNING account_id").bind(now(), banId).first();
  if (row) await db.prepare("UPDATE accounts SET strikes = 0 WHERE id = ?").bind(row.account_id).run();
  return row;
}

export async function handleModeration(request, env, pathname, ip) {
  const db = env.DB;
  const me = await findSession(db, request);
  if (!me) return reply(401, { error: "not signed in" });
  const { method } = request;
  const input = method === "POST" ? ((await request.json().catch(() => null)) ?? {}) : {};
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
  const thread = async (appeals) => Promise.all(appeals.map(async (a) => ({
    ...a, messages: await all("SELECT author, is_creator, content, created_at FROM ban_appeal_messages WHERE appeal_id = ? ORDER BY created_at", a.id),
  })));
  const [, , area, a, b] = pathname.split("/");

  // Banned people can still read and file their own appeals.
  if (area === "appeals") {
    if (method === "GET") return reply(200, { appeals: await thread(await all("SELECT * FROM ban_appeals WHERE account_id = ? ORDER BY created_at DESC", me.id)) });
    const content = String(input.content ?? "").trim();
    if (!content || content.length > 3000) return reply(400, { error: "appeal must be 1 to 3000 characters" });
    const own = await db.prepare("SELECT id FROM bans WHERE id = ? AND account_id = ? AND active = 1").bind(String(input.banId), me.id).first();
    if (!own) return reply(404, { error: "no such ban" });
    if (await db.prepare("SELECT 1 FROM ban_appeals WHERE ban_id = ? AND status = 'pending'").bind(own.id).first())
      return reply(409, { error: "an appeal is already waiting" });
    await db.prepare("INSERT INTO ban_appeals (id, ban_id, account_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), own.id, me.id, me.username, content, now()).run();
    return reply(201, { sent: true });
  }

  if (!me.is_creator && !me.is_moderator) return reply(403, { error: "staff only" });
  if (method !== "GET" && !me.is_creator && (await activeBan(db, me.id, ip))) return reply(403, { error: "banned" });
  // The creator cannot be targeted, and only the creator can act on a moderator.
  const targetOf = async (id) => {
    const t = await db.prepare("SELECT id, ip, is_creator, is_moderator FROM accounts WHERE id = ?").bind(String(id)).first();
    return t && !t.is_creator && (me.is_creator || !t.is_moderator) ? t : null;
  };

  if (a === "reports") {
    if (method === "GET") return reply(200, { reports: await all(
      "SELECT r.*, e.messages AS evidence FROM reports r LEFT JOIN report_evidence e ON e.report_id = r.id ORDER BY r.created_at DESC LIMIT 100") });
    if (method === "POST" && ["open", "dismissed", "actioned"].includes(input.status)) {
      await db.prepare("UPDATE reports SET status = ? WHERE id = ?").bind(input.status, b).run();
      return reply(200, { saved: true });
    }
  }

  if (a === "bans") {
    if (method === "GET") return reply(200, { bans: await all(
      "SELECT b.id, b.account_id, a.username, b.reason, b.banned_by, b.lift_at, b.active, b.created_at FROM bans b JOIN accounts a ON a.id = b.account_id ORDER BY b.created_at DESC LIMIT 200") });
    if (method === "POST") {
      const t = await targetOf(input.accountId);
      const until = Date.parse(input.liftAt);
      const reason = String(input.reason ?? "").trim().slice(0, 500);
      if (!t) return reply(403, { error: "you cannot ban this account" });
      if (!reason || !(until > Date.now())) return reply(400, { error: "a reason and a future end time are needed" });
      await ban(db, t.id, reason, me.username, new Date(until).toISOString(), t.ip);
      return reply(201, { banned: true });
    }
    if (method === "DELETE") return (await lift(db, b)) ? reply(200, { lifted: true }) : reply(404, { error: "no active ban" });
  }

  if (a === "strikes" && method === "POST") {
    const t = await targetOf(b);
    if (!t) return reply(403, { error: "you cannot change strikes for this account" });
    const sql = { add: "strikes + 1", remove: "max(0, strikes - 1)", reset: "0" }[input.change];
    if (!sql) return reply(400, { error: "unknown change" });
    if (input.change === "add" && (await activeBan(db, t.id, null))) return reply(409, { error: "user is already banned" });
    const { strikes } = await db.prepare(`UPDATE accounts SET strikes = ${sql} WHERE id = ? RETURNING strikes`).bind(t.id).first();
    if (input.change === "add" && strikes >= 3) await ban(db, t.id, "auto: 3 strikes", "system", new Date(Date.now() + 3600_000).toISOString(), null);
    return reply(200, { strikes });
  }

  if (a === "appeals") {
    if (method === "GET") return reply(200, { appeals: await thread(await all("SELECT * FROM ban_appeals ORDER BY created_at DESC LIMIT 50")) });
    const appeal = await db.prepare("SELECT * FROM ban_appeals WHERE id = ?").bind(b).first();
    if (!appeal) return reply(404, { error: "appeal not found" });
    if (input.archive === true) {
      await db.prepare("UPDATE ban_appeals SET archived = 1 WHERE id = ?").bind(b).run();
    } else if (typeof input.approve === "boolean") {
      await db.prepare("UPDATE ban_appeals SET status = ?, replied_by = coalesce(replied_by, ?), replied_at = coalesce(replied_at, ?) WHERE id = ?")
        .bind(input.approve ? "approved" : "denied", me.username, now(), b).run();
      if (input.approve) await lift(db, appeal.ban_id);
      await notify(db, appeal.account_id, input.approve ? "Your ban appeal was approved and your ban was lifted." : "Your ban appeal was denied. The ban remains active.");
    } else {
      const text = String(input.reply ?? "").trim().slice(0, 3000);
      if (!text) return reply(400, { error: "reply is required" });
      await db.prepare("INSERT INTO ban_appeal_messages (id, appeal_id, author, is_creator, content, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), b, me.username, me.is_creator, text, now()).run();
      await db.prepare("UPDATE ban_appeals SET moderator_reply = ?, replied_by = ?, replied_at = ? WHERE id = ?").bind(text, me.username, now(), b).run();
      await notify(db, appeal.account_id, "A moderator replied to your ban appeal. Open the ban screen to read the reply.");
    }
    return reply(200, { saved: true });
  }
  return reply(404, { error: "not found" });
}
