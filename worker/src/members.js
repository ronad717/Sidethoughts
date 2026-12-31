// Room list with online counts, public member profiles and account edits.
import { findSession, activeBan } from "./identity.js";
import { hasSlur } from "./rules.js";

const reply = (status, body) => ({ status, body });
// Each colour unlocks 5 streak days after the one before it, starting at day 5.
const COLORS = ("ff5fa2 ffe066 40e0d0 ffffff 60a5fa 4c6ef5 ef4444 e11d48 ffb3c6 ffd1dc a2d2ff 22c55e 86efac 22d3ee ffb997 " +
  "fb923c a855f7 d8b4fe cbd5e1 facc15 fb7185 2dd4bf 818cf8 f472b6 a3e635 fbbf24 38bdf8 c084fc f87171").split(" ").map((c) => `#${c}`);

// Counts are reused for 15 seconds, so many visitors do not wake every room.
let cached = { at: 0, env: null, rooms: null };

async function listRooms(env) {
  if (cached.env === env && Date.now() - cached.at < 15_000) return cached.rooms;
  const { results } = await env.DB.prepare("SELECT slug, name, emoji, description, rotating FROM custom_rooms WHERE visible = 1 ORDER BY created_at").all();
  const rooms = await Promise.all([{ slug: "chat", name: "chat" }, { slug: "vent", name: "vent" }, ...results].map(async (room) => {
    const res = await env.ROOMS.get(env.ROOMS.idFromName(room.slug)).fetch(`https://room/count/${encodeURIComponent(room.slug)}`);
    return { ...room, online: Number(await res.text()) };
  }));
  cached = { at: Date.now(), env, rooms };
  return rooms;
}

async function editAccount(db, me, input) {
  const changes = {};
  if (input.username !== undefined) {
    const name = String(input.username).trim();
    const staff = me.is_creator || me.is_moderator;
    if (name.length < 3 || name.length > 30) return reply(400, { error: "username length invalid" });
    if (!me.is_creator && hasSlur(name.replace(/[\d_]+/g, " "))) return reply(400, { error: "that username is not allowed" });
    if (!staff && /^(creator|developer|admin|mod\b|moderator|mod[-_])/i.test(name)) return reply(400, { error: "that username is reserved" });
    if (await db.prepare("SELECT 1 FROM accounts WHERE lower(username) = lower(?) AND id <> ?").bind(name, me.id).first())
      return reply(409, { error: "username already taken" });
    changes.username = name;
  }
  if (input.pronouns !== undefined) {
    const pronouns = String(input.pronouns).trim().toLowerCase();
    if (!["", "she/her", "he/him"].includes(pronouns)) return reply(400, { error: "pronouns must be she/her or he/him" });
    changes.pronouns = pronouns || null;
  }
  if (input.textColor !== undefined) {
    const color = String(input.textColor).toLowerCase();
    if (color && !me.is_creator) {
      const step = COLORS.indexOf(color);
      if (step < 0) return reply(400, { error: "unknown or unlisted color" });
      const streak = await db.prepare("SELECT longest_streak FROM login_streaks WHERE account_id = ?").bind(me.id).first();
      if ((streak?.longest_streak ?? 0) < (step + 1) * 5) return reply(403, { error: "that color is not unlocked yet" });
    }
    changes.text_color = color || null;
  }
  const columns = Object.keys(changes);
  if (columns.length)
    await db.prepare(`UPDATE accounts SET ${columns.map((c) => `${c} = ?`)} WHERE id = ?`).bind(...Object.values(changes), me.id).run();
  return reply(200, { saved: true });
}

export async function handleMembers(request, env, pathname, ip) {
  const db = env.DB;
  const me = await findSession(db, request);
  if (!me) return reply(401, { error: "not signed in" });
  const [, , area, id] = pathname.split("/");
  if (area === "rooms" && request.method === "GET") return reply(200, { rooms: await listRooms(env) });
  if (area === "members" && id && request.method === "GET") {
    // Never include age, birth date, IP address or account number.
    const member = await db.prepare("SELECT id, username, pronouns, bio, flair, text_color, is_creator, is_moderator, created_at FROM accounts WHERE id = ?").bind(id).first();
    return member ? reply(200, { member }) : reply(404, { error: "no such member" });
  }
  if (area === "account" && request.method === "POST") {
    if (!me.is_creator && (await activeBan(db, me.id, ip))) return reply(403, { error: "banned" });
    return editAccount(db, me, (await request.json().catch(() => null)) ?? {});
  }
  return reply(404, { error: "not found" });
}
