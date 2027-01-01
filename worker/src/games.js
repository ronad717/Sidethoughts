// Chess, trivia duels, achievements and visitor analytics.
import { findSession, activeBan } from "./identity.js";

const now = () => new Date().toISOString();
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const reply = (status, body) => ({ status, body });

// [question, options, index of the right answer]
const BANK = [
  ["Which planet is known as the Red Planet?", "Venus|Mars|Jupiter|Saturn", 1],
  ["How many strings does a standard guitar have?", "4|5|6|7", 2],
  ["What is the largest ocean on Earth?", "Atlantic|Indian|Arctic|Pacific", 3],
  ["Which animal is known as the King of the Jungle?", "Tiger|Lion|Elephant|Bear", 1],
  ["How many continents are there?", "5|6|7|8", 2],
  ["What color do you get mixing blue and yellow?", "Purple|Orange|Green|Brown", 2],
  ["Which fruit is famous for keeping the doctor away?", "Banana|Apple|Grape|Mango", 1],
  ["What's the fastest land animal?", "Lion|Cheetah|Horse|Ostrich", 1],
  ["How many sides does a hexagon have?", "5|6|7|8", 1],
  ["Which gas do plants absorb from the air?", "Oxygen|Nitrogen|Carbon dioxide|Hydrogen", 2],
  ["What's the smallest prime number?", "0|1|2|3", 2],
  ["Which instrument has 88 keys?", "Guitar|Piano|Violin|Flute", 1],
  ["What do bees make?", "Silk|Honey|Wax only|Milk", 1],
  ["How many hearts does an octopus have?", "1|2|3|4", 2],
  ["Which season comes right after spring?", "Winter|Summer|Autumn|Fall equinox", 1],
  ["What shape is a stop sign?", "Triangle|Hexagon|Octagon|Square", 2],
  ["Which is the closest star to Earth?", "Proxima Centauri|The Sun|Sirius|Polaris", 1],
  ["How many legs does a spider have?", "6|8|10|12", 1],
  ["What's the main ingredient in guacamole?", "Tomato|Avocado|Onion|Lime", 1],
  ["Which country is home to the kangaroo?", "South Africa|Australia|Brazil|India", 1],
];
const pick = () => [...BANK].sort(() => Math.random() - 0.5).slice(0, 8).map(([q, o, a]) => ({ q, options: o.split("|"), a }));

export async function handleGames(request, env, pathname, ip) {
  const db = env.DB;
  const me = await findSession(db, request);
  if (!me) return reply(401, { error: "not signed in" });
  const { method } = request;
  const input = method === "POST" ? ((await request.json().catch(() => null)) ?? {}) : {};
  const [, , area, id, action] = pathname.split("/");
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
  const one = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  const notify = (to, message) => run("INSERT INTO notifications (id, account_id, content, created_at) VALUES (?, ?, ?, ?)", crypto.randomUUID(), to, message, now());
  const ok = reply(200, { saved: true });

  if (area === "chess" || area === "trivia") {
    const table = `${area}_matches`;
    const stamp = `last_${area}_invite_at`;
    if (method === "GET") {
      const matches = await all(`SELECT * FROM ${table} WHERE (host_id = ?1 OR guest_id = ?1) ${area === "chess" ? "AND status IN ('pending','active')" : ""} ORDER BY updated_at DESC LIMIT 30`, me.id);
      for (const m of matches) {
        m.is_host = m.host_id === me.id;
        if (area === "chess") m.board = JSON.parse(m.board);
        else {
          // Answers stay hidden until both people have finished.
          m.questions = JSON.parse(m.questions).map(({ a, ...q }) => (m.status === "done" ? { ...q, a } : q));
          m.host_answers = JSON.parse(m.host_answers);
          m.guest_answers = JSON.parse(m.guest_answers);
          if (m.status !== "done") m[m.is_host ? "guest_answers" : "host_answers"] = [];
        }
      }
      return reply(200, { matches });
    }
    if (method !== "POST") return reply(404, { error: "not found" });
    if (!me.is_creator && (await activeBan(db, me.id, ip))) return reply(403, { error: "banned" });
    if (!id) {
      const other = await one("SELECT id, username FROM accounts WHERE id = ?", String(input.toId));
      if (!other || other.id === me.id) return reply(400, { error: "unknown user" });
      if (await one("SELECT 1 FROM blocks WHERE (blocker_id = ?1 AND blocked_id = ?2) OR (blocker_id = ?2 AND blocked_id = ?1)", me.id, other.id)) return reply(403, { error: "you cannot invite this user" });
      const open = await one(`SELECT id FROM ${table} WHERE status IN ('pending','active') AND ((host_id = ?1 AND guest_id = ?2) OR (host_id = ?2 AND guest_id = ?1))`, me.id, other.id);
      if (open) return reply(200, { id: open.id });
      if (me[stamp] && me[stamp] > ago(3600_000)) return reply(429, { error: `you can only send one ${area} invite per hour` });
      const match = crypto.randomUUID();
      const extra = area === "trivia" ? JSON.stringify(pick()) : null;
      await run(`INSERT INTO ${table} (id, host_id, guest_id, host_username, guest_username, created_at, updated_at${extra ? ", questions" : ""}) VALUES (?, ?, ?, ?, ?, ?, ?${extra ? ", ?" : ""})`,
        match, me.id, other.id, me.username, other.username, now(), now(), ...(extra ? [extra] : []));
      await run(`UPDATE accounts SET ${stamp} = ? WHERE id = ?`, now(), me.id);
      await notify(other.id, `${me.username} invited you to ${area === "chess" ? "a game of chess" : "a trivia duel"}.`);
      return reply(201, { id: match });
    }
    const m = await one(`SELECT * FROM ${table} WHERE id = ? AND (host_id = ? OR guest_id = ?)`, id, me.id, me.id);
    if (!m) return reply(404, { error: "no such match" });
    const host = m.host_id === me.id;
    if (action === "respond") {
      if (host || m.status !== "pending") return reply(403, { error: "not your invite" });
      await run(`UPDATE ${table} SET status = ?, updated_at = ? WHERE id = ?`, input.accept === true ? "active" : "declined", now(), id);
      if (input.accept === true) {
        await run(`UPDATE accounts SET ${stamp} = NULL WHERE id = ?`, m.host_id);
        await notify(m.host_id, `${m.guest_username} accepted your ${area} invite.`);
      }
      return ok;
    }
    if (area === "chess" && action === "end") {
      await run("UPDATE chess_matches SET status = 'done', updated_at = ? WHERE id = ?", now(), id);
      return ok;
    }
    if (m.status !== "active") return reply(409, { error: "match is not active" });
    if (area === "chess" && action === "move") {
      const board = JSON.stringify(input.board ?? null);
      if (m.turn !== (host ? "w" : "b")) return reply(409, { error: "not your turn" });
      if (!Array.isArray(input.board) || board.length > 5000 || !["w", "b"].includes(input.turn) || !["active", "done"].includes(input.status)) return reply(400, { error: "invalid move" });
      await run("UPDATE chess_matches SET board = ?, turn = ?, status = ?, updated_at = ? WHERE id = ?", board, input.turn, input.status, now(), id);
      return ok;
    }
    if (area === "trivia" && action === "answer") {
      const questions = JSON.parse(m.questions);
      const { question, answer } = input;
      if (!Number.isInteger(question) || !questions[question] || ![0, 1, 2, 3].includes(answer)) return reply(400, { error: "invalid answer" });
      const column = host ? "host_answers" : "guest_answers";
      // One statement, so each question can be answered only once.
      const saved = await one(`UPDATE trivia_matches SET ${column} = json_set(${column}, '$[#]', ?), updated_at = ? WHERE id = ? AND json_array_length(${column}) = ? RETURNING host_answers, guest_answers`, answer, now(), id, question);
      if (!saved) return reply(409, { error: "already answered or out of order" });
      const both = [JSON.parse(saved.host_answers), JSON.parse(saved.guest_answers)];
      if (both.every((list) => list.length >= questions.length)) {
        const score = (list) => questions.filter((q, i) => list[i] === q.a).length;
        await run("UPDATE trivia_matches SET status = 'done', host_score = ?, guest_score = ? WHERE id = ?", score(both[0]), score(both[1]), id);
        await notify(m.host_id, `Your trivia duel with ${m.guest_username} is finished — see who won!`);
        await notify(m.guest_id, `Your trivia duel with ${m.host_username} is finished — see who won!`);
      }
      return ok;
    }
  }

  if (area === "achievements") {
    if (method === "POST") {
      const s = await one(`SELECT
        (SELECT count(*) FROM messages WHERE account_id = ?1) AS messages,
        (SELECT count(*) FROM game_plays WHERE account_id = ?1) AS games,
        (SELECT count(*) FROM friend_requests WHERE (from_id = ?1 OR to_id = ?1) AND status = 'accepted') AS friends,
        (SELECT count(*) FROM kindness_notes WHERE account_id = ?1) AS notes,
        (SELECT coalesce(max(hearts), 0) FROM kindness_notes WHERE account_id = ?1) AS hearts,
        EXISTS (SELECT 1 FROM messages WHERE account_id = ?1 AND substr(created_at, 12, 2) < '05') AS night`, me.id);
      // Journals live on the device, so these counts come from the browser. They only award badges.
      const local = input.local ?? {};
      const met = {
        first_message: s.messages >= 1, night_owl: !!s.night, game_explorer: s.games >= 3, game_enthusiast: s.games >= 8,
        friend_maker: s.friends >= 1, social_butterfly: s.friends >= 5, kind_soul: s.notes >= 1, kindness_regular: s.notes >= 10, beloved_note: s.hearts >= 5,
        first_diary_entry: local.diary >= 1, prompt_explorer: local.prompts >= 5, prompt_master: local.prompts >= 20,
        time_traveler: local.capsules >= 1, mood_tracker: local.moods >= 7,
      };
      for (const key of Object.keys(met).filter((k) => met[k]))
        await run("INSERT OR IGNORE INTO account_achievements (account_id, achievement_key, earned_at) VALUES (?, ?, ?)", me.id, key, now());
    }
    return reply(200, { achievements: await all("SELECT achievement_key, earned_at FROM account_achievements WHERE account_id = ? ORDER BY earned_at", me.id) });
  }

  // The page calls this when opened and every few minutes, to record visit time.
  if (area === "visit" && method === "POST") {
    const session = String(input.sessionId ?? "").slice(0, 64);
    if (!session) return reply(400, { error: "missing session" });
    const country = request.cf?.country ?? null;
    const key = `${me.id}:${session}`;
    const known = await one("UPDATE site_sessions SET last_seen = ? WHERE id = ? RETURNING id", now(), key);
    if (!known) {
      await run("INSERT INTO site_sessions (id, fingerprint, country, started_at, last_seen) VALUES (?, ?, ?, ?, ?)", key, me.id, country, now(), now());
      await run("INSERT INTO site_visits (id, fingerprint, country, first_at, last_at) VALUES (?1, ?1, ?2, ?3, ?3) ON CONFLICT (fingerprint) DO UPDATE SET visit_count = visit_count + 1, last_at = ?3, country = coalesce(?2, country)", me.id, country, now());
    }
    return ok;
  }

  if (area === "analytics" && method === "GET") {
    if (!me.is_creator) return reply(403, { error: "creator only" });
    const totals = await one(`SELECT
      (SELECT count(*) FROM site_visits) AS unique_visitors,
      (SELECT coalesce(sum(visit_count), 0) FROM site_visits) AS total_visits,
      (SELECT count(*) FROM site_visits WHERE last_at > ?1) AS visitors_24h,
      (SELECT count(*) FROM site_visits WHERE visit_count > 1) AS returning_visitors,
      (SELECT coalesce(avg(min(unixepoch(last_seen) - unixepoch(started_at), 7200)), 0) FROM site_sessions WHERE last_seen > started_at) AS average_time_seconds,
      (SELECT count(*) FROM accounts) AS total_accounts,
      (SELECT count(*) FROM accounts WHERE created_at > ?2) AS accounts_7d,
      (SELECT count(*) FROM messages) AS stored_messages,
      (SELECT count(*) FROM dms) AS total_dms,
      (SELECT count(*) FROM bans WHERE active = 1 AND lift_at > ?3) AS active_bans,
      (SELECT count(*) FROM reports WHERE status = 'open') AS open_reports,
      (SELECT count(*) FROM ban_appeals WHERE status = 'pending' AND archived = 0) AS pending_appeals,
      (SELECT count(*) FROM feedback) AS feedback_total`, ago(86400_000), ago(7 * 86400_000), now());
    const countries = await all("SELECT coalesce(country, 'Unknown') AS country, count(*) AS visitors FROM site_visits GROUP BY 1 ORDER BY 2 DESC LIMIT 30");
    const daily = await all("SELECT substr(first_at, 1, 10) AS day, count(*) AS visitors FROM site_visits WHERE first_at > ? GROUP BY 1 ORDER BY 1", ago(14 * 86400_000));
    return reply(200, { ...totals, countries, daily });
  }
  return reply(404, { error: "not found" });
}
