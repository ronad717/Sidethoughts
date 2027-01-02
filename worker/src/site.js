// Notifications, feedback, site settings, holidays, mod team chat, streaks and game saves.
import { findSession, activeBan } from "./identity.js";

const now = () => new Date().toISOString();
const day = (offset = 0) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);
const reply = (status, body) => ({ status, body });
const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export async function handleSite(request, env, pathname, ip) {
  const db = env.DB;
  const me = await findSession(db, request);
  if (!me) return reply(401, { error: "not signed in" });
  const { method } = request;
  const staff = !!(me.is_creator || me.is_moderator);
  const input = method === "POST" ? ((await request.json().catch(() => null)) ?? {}) : {};
  const [, , area, id, action] = pathname.split("/");
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
  const one = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  const ok = reply(200, { saved: true });

  if (area === "notifications") {
    if (method === "GET") return reply(200, { notifications: await all("SELECT id, content, created_at, read FROM notifications WHERE account_id = ? ORDER BY created_at DESC LIMIT 50", me.id) });
    if (method === "POST" && id === "read") {
      for (const n of (Array.isArray(input.ids) ? input.ids : []).slice(0, 50))
        await run("UPDATE notifications SET read = 1 WHERE id = ? AND account_id = ?", String(n), me.id);
      return ok;
    }
  }

  if (area === "feedback") {
    if (method === "GET") {
      if (!me.is_creator) return reply(403, { error: "creator only" });
      return reply(200, { feedback: await all("SELECT id, username, content, created_at FROM feedback ORDER BY created_at DESC LIMIT 100") });
    }
    const content = String(input.content ?? "").trim();
    if (method !== "POST" || !content || content.length > 5000) return reply(400, { error: "feedback must be 1 to 5000 characters" });
    const since = new Date(Date.now() - 3600_000).toISOString();
    if ((await one("SELECT count(*) AS n FROM feedback WHERE account_id = ? AND created_at > ?", me.id, since)).n >= 5) return reply(429, { error: "too much feedback, try later" });
    await run("INSERT INTO feedback (id, account_id, username, content, created_at) VALUES (?, ?, ?, ?, ?)", crypto.randomUUID(), me.id, me.username, content, now());
    return reply(201, { sent: true });
  }

  if (area === "site") {
    if (method === "GET" && !id) {
      const s = await one("SELECT announcement, site_agent_config FROM site_settings WHERE id = 1");
      const holiday = await one("SELECT * FROM holidays WHERE enabled = 1 AND ? BETWEEN start_date AND end_date ORDER BY end_date LIMIT 1", day());
      return reply(200, { announcement: s?.announcement ?? "", config: JSON.parse(s?.site_agent_config ?? "{}"), holiday });
    }
    if (!me.is_creator) return reply(403, { error: "creator only" });
    await run("INSERT OR IGNORE INTO site_settings (id) VALUES (1)");
    if (!id && method === "POST") {
      if (input.config !== undefined && (typeof input.config !== "object" || !input.config || Array.isArray(input.config) || JSON.stringify(input.config).length > 50_000))
        return reply(400, { error: "invalid website configuration" });
      if (typeof input.announcement === "string") await run("UPDATE site_settings SET announcement = ?, updated_at = ? WHERE id = 1", input.announcement.slice(0, 5000), now());
      if (input.config !== undefined) await run("UPDATE site_settings SET site_agent_config = ?, updated_at = ? WHERE id = 1", JSON.stringify(input.config), now());
      return ok;
    }
    if (id === "notes") {
      if (method === "GET") return reply(200, { notes: (await one("SELECT creator_notes FROM site_settings WHERE id = 1")).creator_notes });
      await run("UPDATE site_settings SET creator_notes = ?, updated_at = ? WHERE id = 1", String(input.notes ?? "").slice(0, 50_000), now());
      return ok;
    }
    if (id === "holidays") {
      if (method === "GET") return reply(200, { holidays: await all("SELECT * FROM holidays ORDER BY start_date") });
      if (method === "DELETE" && action) { await run("DELETE FROM holidays WHERE id = ?", action); return ok; }
      if (method === "POST" && action) { await run("UPDATE holidays SET enabled = ? WHERE id = ?", input.enabled === true ? 1 : 0, action); return ok; }
      if (method === "POST") {
        const name = String(input.name ?? "").trim();
        if (!name || !isDate(input.startDate) || !isDate(input.endDate) || input.endDate < input.startDate) return reply(400, { error: "a name and valid dates are needed" });
        await run("INSERT INTO holidays (id, name, emoji, description, start_date, end_date, accent_color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          crypto.randomUUID(), name, String(input.emoji ?? "").trim() || "✨", String(input.description ?? "").trim() || null, input.startDate, input.endDate, String(input.accentColor ?? "").trim() || null, now());
        return reply(201, { added: true });
      }
    }
  }

  if (area === "team") {
    if (method === "GET" && id === "members") return reply(200, { members: await all("SELECT id, username, is_creator, is_moderator FROM accounts WHERE is_creator = 1 OR is_moderator = 1 ORDER BY is_creator DESC, username") });
    if (method === "GET") {
      if (!staff) return reply(403, { error: "staff only" });
      return reply(200, { messages: await all("SELECT id, username, content, created_at FROM mod_team_messages ORDER BY created_at DESC LIMIT 100") });
    }
    // As on the current site, anyone can write to the team; only staff can read.
    const content = String(input.content ?? "").trim();
    if (method !== "POST" || !content || content.length > 3000) return reply(400, { error: "message must be 1 to 3000 characters" });
    if (!me.is_creator && (await activeBan(db, me.id, ip))) return reply(403, { error: "banned" });
    const since = new Date(Date.now() - 60_000).toISOString();
    if (!staff && (await one("SELECT count(*) AS n FROM mod_team_messages WHERE account_id = ? AND created_at > ?", me.id, since)).n >= 3) return reply(429, { error: "slow down" });
    await run("INSERT INTO mod_team_messages (id, account_id, username, content, created_at) VALUES (?, ?, ?, ?, ?)", crypto.randomUUID(), me.id, me.username, content, now());
    return reply(201, { sent: true });
  }

  if (area === "streak") {
    let bumped = false;
    if (method === "POST") {
      // One statement, so two open tabs cannot count the same day twice.
      bumped = !!(await one(
        `INSERT INTO login_streaks (account_id, current_streak, longest_streak, last_login_date) VALUES (?1, 1, 1, ?2)
         ON CONFLICT (account_id) DO UPDATE SET
           current_streak = CASE WHEN last_login_date = ?3 THEN current_streak + 1 ELSE 1 END,
           longest_streak = max(longest_streak, CASE WHEN last_login_date = ?3 THEN current_streak + 1 ELSE 1 END),
           last_login_date = ?2
         WHERE last_login_date IS NOT ?2 RETURNING account_id`, me.id, day(), day(-1)));
    }
    const s = await one("SELECT current_streak, longest_streak FROM login_streaks WHERE account_id = ?", me.id);
    return reply(200, { current: s?.current_streak ?? 0, longest: s?.longest_streak ?? 0, flair: me.flair, bumped });
  }

  if (area === "games") {
    if (method === "GET") {
      const saves = await all("SELECT slug, data, updated_at FROM game_saves WHERE account_id = ?", me.id);
      return reply(200, { saves: saves.map((s) => ({ ...s, data: JSON.parse(s.data) })) });
    }
    if (method === "POST" && id && id.length <= 60) {
      if (action === "play") { await run("INSERT OR IGNORE INTO game_plays (account_id, slug) VALUES (?, ?)", me.id, id); return ok; }
      const data = JSON.stringify(input.data ?? {});
      if (data.length > 50_000) return reply(400, { error: "save is too large" });
      await run("INSERT INTO game_saves (id, account_id, slug, data, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (account_id, slug) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
        crypto.randomUUID(), me.id, id, data, now());
      return ok;
    }
  }
  return reply(404, { error: "not found" });
}
