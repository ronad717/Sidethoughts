// Posts, Kindness Wall, feature polls and daily prompt suggestions. Author IDs are never returned.
import { findSession, activeBan } from "./identity.js";

const now = () => new Date().toISOString();
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const reply = (status, body) => ({ status, body });
const text = (value, max) => {
  const clean = String(value ?? "").trim();
  return clean.length >= 1 && clean.length <= max ? clean : null;
};

export async function handleCommunity(request, env, pathname, ip) {
  const db = env.DB;
  const me = await findSession(db, request);
  if (!me) return reply(401, { error: "not signed in" });
  const { method } = request;
  const staff = !!(me.is_creator || me.is_moderator);
  if (!me.is_creator && (await activeBan(db, me.id, ip))) return reply(403, { error: "you cannot use this while banned" });
  const input = method === "POST" ? ((await request.json().catch(() => null)) ?? {}) : {};
  const [, , area, id, action] = pathname.split("/");
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
  const one = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  const recent = async (table, ms) => (await one(`SELECT count(*) AS n FROM ${table} WHERE account_id = ? AND created_at > ?`, me.id, ago(ms))).n;

  if (area === "posts") {
    if (method === "GET" && !id) {
      const posts = await all(
        `SELECT p.id, p.body, p.created_at,
           (SELECT count(*) FROM community_post_reactions r WHERE r.post_id = p.id) AS support_count,
           (SELECT count(*) FROM community_post_replies r WHERE r.post_id = p.id) AS reply_count,
           EXISTS (SELECT 1 FROM community_post_reactions r WHERE r.post_id = p.id AND r.account_id = ?) AS supported
         FROM community_posts p WHERE p.hidden_at IS NULL ORDER BY p.created_at DESC LIMIT 50`, me.id);
      for (const post of posts)
        post.replies = post.reply_count ? (await all("SELECT id, body, created_at FROM community_post_replies WHERE post_id = ? ORDER BY created_at DESC LIMIT 3", post.id)).reverse() : [];
      return reply(200, { posts });
    }
    if (method === "GET" && id === "reports") {
      if (!staff) return reply(403, { error: "staff only" });
      return reply(200, { reports: await all("SELECT r.id, r.post_id, p.body, r.reason, r.created_at FROM community_post_reports r JOIN community_posts p ON p.id = r.post_id WHERE r.resolved_at IS NULL ORDER BY r.created_at LIMIT 100") });
    }
    if (method !== "POST") return reply(404, { error: "not found" });
    if (!id) {
      const body = text(input.body, 1000);
      if (!body) return reply(400, { error: "posts must be 1 to 1000 characters" });
      if ((await recent("community_posts", 60_000)) >= 3) return reply(429, { error: "please wait a moment before posting again" });
      await run("INSERT INTO community_posts (id, account_id, body, created_at) VALUES (?, ?, ?, ?)", crypto.randomUUID(), me.id, body, now());
      return reply(201, { posted: true });
    }
    if (action === "hide") {
      if (!staff) return reply(403, { error: "staff only" });
      await run("UPDATE community_posts SET hidden_at = ? WHERE id = ?", input.hide === false ? null : now(), id);
      await run("UPDATE community_post_reports SET resolved_at = ?, resolved_by = ? WHERE post_id = ? AND resolved_at IS NULL", now(), me.id, id);
      return reply(200, { saved: true });
    }
    if (!(await one("SELECT 1 FROM community_posts WHERE id = ? AND hidden_at IS NULL", id))) return reply(404, { error: "post not found" });
    if (action === "support") {
      const removed = await one("DELETE FROM community_post_reactions WHERE post_id = ? AND account_id = ? RETURNING post_id", id, me.id);
      if (!removed) await run("INSERT INTO community_post_reactions (post_id, account_id, created_at) VALUES (?, ?, ?)", id, me.id, now());
      return reply(200, { supported: !removed });
    }
    if (action === "reply") {
      const body = text(input.body, 500);
      if (!body) return reply(400, { error: "replies must be 1 to 500 characters" });
      if ((await recent("community_post_replies", 60_000)) >= 10) return reply(429, { error: "please wait a moment" });
      await run("INSERT INTO community_post_replies (id, post_id, account_id, body, created_at) VALUES (?, ?, ?, ?, ?)", crypto.randomUUID(), id, me.id, body, now());
      return reply(201, { replied: true });
    }
    if (action === "report") {
      const reason = text(input.reason, 500);
      if (!reason) return reply(400, { error: "please enter a report reason" });
      if (await one("SELECT 1 FROM community_post_reports WHERE post_id = ? AND reporter_id = ? AND resolved_at IS NULL", id, me.id)) return reply(200, { reported: true });
      await run("INSERT INTO community_post_reports (id, post_id, reporter_id, reason, created_at) VALUES (?, ?, ?, ?, ?)", crypto.randomUUID(), id, me.id, reason, now());
      return reply(201, { reported: true });
    }
  }

  if (area === "kindness") {
    if (method === "GET") return reply(200, { notes: await all(
      "SELECT n.id, n.content, n.hearts, n.created_at, EXISTS (SELECT 1 FROM kindness_hearts h WHERE h.note_id = n.id AND h.account_id = ?) AS hearted FROM kindness_notes n WHERE n.hidden = 0 ORDER BY n.created_at DESC LIMIT 100", me.id) });
    if (method === "POST" && !id) {
      const content = text(input.content, 500);
      if (!content) return reply(400, { error: "notes must be 1 to 500 characters" });
      if ((await recent("kindness_notes", 600_000)) >= 3) return reply(429, { error: "you can post up to 3 notes every 10 minutes" });
      await run("INSERT INTO kindness_notes (id, account_id, content, created_at) VALUES (?, ?, ?, ?)", crypto.randomUUID(), me.id, content, now());
      return reply(201, { posted: true });
    }
    if (method === "POST" && action === "hide") {
      if (!staff) return reply(403, { error: "staff only" });
      await run("UPDATE kindness_notes SET hidden = 1 WHERE id = ?", id);
      return reply(200, { saved: true });
    }
    if (method === "POST" && action === "heart") {
      if (!(await one("SELECT 1 FROM kindness_notes WHERE id = ? AND hidden = 0", id))) return reply(404, { error: "note not found" });
      const removed = await one("DELETE FROM kindness_hearts WHERE note_id = ? AND account_id = ? RETURNING note_id", id, me.id);
      if (!removed) await run("INSERT INTO kindness_hearts (note_id, account_id) VALUES (?, ?)", id, me.id);
      await run("UPDATE kindness_notes SET hearts = (SELECT count(*) FROM kindness_hearts WHERE note_id = ?1) WHERE id = ?1", id);
      return reply(200, { hearted: !removed });
    }
  }

  if (area === "polls") {
    if (method === "GET") {
      const polls = await all("SELECT id, title, description, created_at FROM feature_polls ORDER BY created_at DESC LIMIT 20");
      for (const poll of polls)
        poll.options = await all(
          `SELECT o.id, o.label, o.position, count(v.account_id) AS vote_count, coalesce(max(v.account_id = ?), 0) AS voted_by_me
           FROM feature_poll_options o LEFT JOIN feature_poll_votes v ON v.option_id = o.id WHERE o.poll_id = ? GROUP BY o.id ORDER BY o.position`, me.id, poll.id);
      return reply(200, { polls });
    }
    if (method === "POST" && id && action === "vote") {
      const option = String(input.optionId);
      if (!(await one("SELECT 1 FROM feature_poll_options WHERE id = ? AND poll_id = ?", option, id))) return reply(404, { error: "no such option" });
      await run("INSERT INTO feature_poll_votes (poll_id, option_id, account_id, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (poll_id, account_id) DO UPDATE SET option_id = excluded.option_id, created_at = excluded.created_at", id, option, me.id, now());
      return reply(200, { voted: true });
    }
    if (!me.is_creator) return reply(403, { error: "creator only" });
    if (method === "DELETE" && id) {
      await run("DELETE FROM feature_polls WHERE id = ?", id);
      return reply(200, { deleted: true });
    }
    if (method === "POST" && !id) {
      const title = text(input.title, 120);
      const description = text(input.description, 1000);
      const options = Array.isArray(input.options) ? input.options.map((o) => (typeof o === "string" ? text(o, 100) : null)) : [];
      const unique = new Set(options.map((o) => o?.toLowerCase())).size;
      if (!title || !description || options.length < 2 || options.length > 8 || options.includes(null) || unique !== options.length)
        return reply(400, { error: "a poll needs a title, a description and 2 to 8 different options" });
      const pollId = crypto.randomUUID();
      // A batch saves the poll and its options together or not at all.
      await db.batch([
        db.prepare("INSERT INTO feature_polls (id, creator_id, title, description, created_at) VALUES (?, ?, ?, ?, ?)").bind(pollId, me.id, title, description, now()),
        ...options.map((label, i) => db.prepare("INSERT INTO feature_poll_options (id, poll_id, label, position) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), pollId, label, i)),
      ]);
      return reply(201, { id: pollId });
    }
  }

  if (area === "prompts") {
    if (method === "GET" && !id) return reply(200, { prompts: await all("SELECT prompt_index, content FROM daily_prompt_suggestions WHERE status = 'approved' ORDER BY prompt_index") });
    if (method === "POST" && !id) {
      const content = text(input.content, 250);
      if (!content || content.length < 3) return reply(400, { error: "suggestions must be 3 to 250 characters" });
      if ((await one("SELECT count(*) AS n FROM daily_prompt_suggestions WHERE account_id = ? AND status = 'pending'", me.id)).n >= 5)
        return reply(429, { error: "you already have 5 pending suggestions" });
      await run("INSERT INTO daily_prompt_suggestions (id, account_id, username, content, created_at) VALUES (?, ?, ?, ?, ?)", crypto.randomUUID(), me.id, me.username, content, now());
      return reply(201, { sent: true });
    }
    if (!staff) return reply(403, { error: "staff only" });
    if (method === "GET" && id === "pending") return reply(200, { suggestions: await all("SELECT id, username, content, created_at FROM daily_prompt_suggestions WHERE status = 'pending' ORDER BY created_at") });
    if (method === "POST" && ["approved", "denied"].includes(input.decision)) {
      // The built-in prompt list uses numbers 0 to 117, so additions start at 118.
      const done = await one(
        `UPDATE daily_prompt_suggestions SET status = ?1, reviewed_at = ?2, reviewed_by = ?3,
           prompt_index = CASE WHEN ?1 = 'approved' THEN (SELECT max(117, coalesce(max(prompt_index), 117)) + 1 FROM daily_prompt_suggestions) END
         WHERE id = ?4 AND status = 'pending' RETURNING account_id`, input.decision, now(), me.id, id);
      if (!done) return reply(409, { error: "already reviewed or not found" });
      if (input.decision === "approved")
        await run("INSERT INTO notifications (id, account_id, content, created_at) VALUES (?, ?, ?, ?)", crypto.randomUUID(), done.account_id,
          "Your daily prompt suggestion was approved and added to Daily Prompts. Thank you for contributing!", now());
      return reply(200, { saved: true });
    }
  }
  return reply(404, { error: "not found" });
}
