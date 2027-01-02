// One Durable Object per room: live messages, presence and the 30-message limit.
import { findSession, activeBan } from "./identity.js";
import { REACTIONS, hasSlur, isGifUrl } from "./rules.js";

export const KEEP = 30;
const PRUNE_EVERY = 10;
const MESSAGE_GAP_MS = 7000;
const GIF_LIMIT = 5;
const GIF_WINDOW_MS = 15 * 60_000;

const now = () => new Date().toISOString();
const isStaff = (a) => !!(a.is_creator || a.is_moderator);
const wire = ({ hidden_by_ban, ...m }) => ({
  ...m, is_creator: !!m.is_creator, is_moderator: !!m.is_moderator, reactions: JSON.parse(m.reactions),
});
const send = (ws, data) => { try { ws.send(JSON.stringify(data)); } catch { /* socket already gone */ } };

export class ChatRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.db = env.DB;
    this.queue = Promise.resolve();
    if (typeof WebSocketRequestResponsePair !== "undefined")
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request) {
    const room = decodeURIComponent(new URL(request.url).pathname.split("/")[3]);
    const ip = request.headers.get("CF-Connecting-IP");
    const sameIp = this.ctx.getWebSockets().filter((s) => s.deserializeAttachment()?.ip === ip);
    if (sameIp.length >= 20) return new Response("Too many connections", { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ room, ip });
    return new Response(null, { status: 101, webSocket: client });
  }

  // Handle one event at a time, so rate limits and reactions cannot race.
  webSocketMessage(ws, raw) {
    this.queue = this.queue.then(() => this.handle(ws, raw)).catch((e) => {
      console.error("chat error", e.message);
      send(ws, { type: "error", error: "something went wrong" });
    });
    return this.queue;
  }

  webSocketClose(ws) { return this.presence(ws); }
  webSocketError(ws) { return this.presence(ws); }

  presence(leaving) {
    const open = this.ctx.getWebSockets().filter((s) => s !== leaving && s.deserializeAttachment()?.token);
    const count = new Set(open.map((s) => s.deserializeAttachment().accountId)).size;
    open.forEach((s) => send(s, { type: "presence", count }));
  }

  session(token) {
    return findSession(this.db, new Request("https://do", { headers: { Authorization: `Bearer ${token}` } }));
  }

  async broadcast(room, data) {
    for (const s of this.ctx.getWebSockets()) {
      const { token } = s.deserializeAttachment() ?? {};
      if (!token) continue;
      // Re-check staff on every mod room delivery so removal takes effect at once.
      if (room === "mod") {
        const a = await this.session(token);
        if (!a || !isStaff(a)) { s.close(4003, "not allowed"); continue; }
      }
      send(s, data);
    }
  }

  async history(room) {
    const q = room === "mod"
      ? this.db.prepare(`SELECT * FROM mod_messages WHERE hidden_by_ban = 0 ORDER BY created_at DESC, rowid DESC LIMIT ${KEEP}`)
      : this.db.prepare(`SELECT * FROM messages WHERE room = ? AND hidden_by_ban = 0 ORDER BY created_at DESC, rowid DESC LIMIT ${KEEP}`).bind(room);
    return (await q.all()).results.reverse().map(wire);
  }

  async handle(ws, raw) {
    const state = ws.deserializeAttachment();
    if (typeof raw !== "string" || raw.length > 8000) return ws.close(1009, "too large");
    let input;
    try { input = JSON.parse(raw); } catch { return ws.close(1003, "bad message"); }
    const token = state.token ?? (input?.type === "auth" ? input.token : null);
    const me = token && (await this.session(token));
    const table = state.room === "mod" ? "mod_messages" : "messages";
    if (!me || (state.room === "mod" && !isStaff(me))) return ws.close(4003, "not allowed");

    if (!state.token) {
      ws.serializeAttachment({ ...state, token, accountId: me.id });
      send(ws, { type: "history", messages: await this.history(state.room) });
      return this.presence();
    }

    const fail = (error) => send(ws, { type: "error", error });
    if (!me.is_creator && (await activeBan(this.db, me.id, state.ip))) return fail("you are banned");

    if (input.type === "send") return this.post(ws, me, state, input, table, fail);

    const msg = await this.db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(String(input.messageId)).first();
    if (!msg || (state.room !== "mod" && msg.room !== state.room)) return fail("message not found");

    if (input.type === "react" && REACTIONS.includes(input.emoji)) {
      const reactions = JSON.parse(msg.reactions);
      const had = reactions[input.emoji]?.includes(me.id);
      for (const key of Object.keys(reactions)) {
        reactions[key] = reactions[key].filter((id) => id !== me.id);
        if (!reactions[key].length) delete reactions[key];
      }
      if (!had) (reactions[input.emoji] ??= []).push(me.id);
      await this.db.prepare(`UPDATE ${table} SET reactions = ? WHERE id = ?`).bind(JSON.stringify(reactions), msg.id).run();
      return this.broadcast(state.room, { type: "update", message: wire({ ...msg, reactions: JSON.stringify(reactions) }) });
    }

    if (input.type === "delete" && me.is_creator) {
      await this.db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(msg.id).run();
      return this.broadcast(state.room, { type: "delete", id: msg.id });
    }

    if (input.type === "report" && state.room !== "mod") {
      const reason = String(input.reason ?? "").trim().slice(0, 1000);
      if (!reason) return fail("a reason is needed");
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { n } = await this.db.prepare("SELECT count(*) AS n FROM reports WHERE reporter_id = ? AND created_at > ?").bind(me.id, since).first();
      if (n >= 5) return fail("too many reports, try later");
      const id = crypto.randomUUID();
      const target = await this.db.prepare("SELECT username FROM accounts WHERE id = ?").bind(msg.account_id).first();
      // Keep the surrounding conversation, so pruning cannot erase it.
      const context = await this.history(state.room);
      if (!context.some((m) => m.id === msg.id)) context.unshift(wire(msg));
      await this.db.prepare("INSERT INTO reports (id, reporter_id, reported_id, reporter_username, reported_username, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(id, me.id, msg.account_id, me.username, target?.username ?? msg.username, reason, now()).run();
      await this.db.prepare("INSERT INTO report_evidence (report_id, room, messages, created_at) VALUES (?, ?, ?, ?)")
        .bind(id, state.room, JSON.stringify(context), now()).run();
      return send(ws, { type: "reported" });
    }
    return fail("not allowed");
  }

  async post(ws, me, state, input, table, fail) {
    const content = typeof input.content === "string" ? input.content.trim() : "";
    const gif = input.gifUrl ?? null;
    if (gif ? content || !isGifUrl(gif) : !content) return fail("invalid message");
    if (content.length > 3000 || (!me.is_creator && content.split(/\s+/).length > 300)) return fail("message is too long");

    if (content && !me.is_creator) {
      const extra = (await this.db.prepare("SELECT word FROM slur_words").all()).results.map((r) => r.word);
      if (hasSlur(content, extra)) {
        const lift = new Date();
        lift.setFullYear(lift.getFullYear() + 10);
        await this.db.prepare("INSERT INTO bans (id, account_id, reason, banned_by, lift_at, ip, created_at) VALUES (?, ?, 'slur detected', 'system', ?, ?, ?)")
          .bind(crypto.randomUUID(), me.id, lift.toISOString(), state.ip, now()).run();
        return fail("you are banned");
      }
    }

    if (!isStaff(me)) {
      const last = await this.db.prepare(
        `SELECT created_at FROM ${table} WHERE account_id = ? AND room = ? ORDER BY created_at DESC LIMIT 1`,
      ).bind(me.id, state.room).first();
      if (last && Date.now() - Date.parse(last.created_at) < MESSAGE_GAP_MS) return fail("slow down");
      if (gif) {
        const key = `gif:${me.id}`;
        const recent = ((await this.ctx.storage.get(key)) ?? []).filter((t) => Date.now() - t < GIF_WINDOW_MS);
        if (recent.length >= GIF_LIMIT) return fail("only 5 GIFs every 15 minutes");
        await this.ctx.storage.put(key, [...recent, Date.now()]);
      }
    }

    // Reply details and badges come from the database, never from the browser.
    const reply = input.replyToId
      ? (await this.history(state.room)).find((m) => m.id === input.replyToId)
      : null;
    const row = {
      id: crypto.randomUUID(), account_id: me.id, username: me.username, content: content || null, gif_url: gif,
      is_creator: me.is_creator, is_moderator: me.is_moderator, reactions: "{}", created_at: now(),
      reply_to_id: reply?.id ?? null, reply_username: reply?.username ?? null,
      reply_snippet: reply ? (reply.content ?? "[gif]").slice(0, 120) : null,
      text_color: me.text_color, pronouns: me.pronouns, font_family: me.font_family,
      ...(table === "messages" ? { room: state.room, flair: me.flair } : {}),
    };
    const cols = Object.keys(row);
    await this.db.prepare(`INSERT INTO ${table} (${cols}) VALUES (${cols.map(() => "?")})`).bind(...Object.values(row)).run();
    await this.broadcast(state.room, { type: "message", message: wire(row) });

    // Mod chat is a staff record and is not pruned.
    if (table !== "messages") return;
    const count = ((await this.ctx.storage.get("sincePrune")) ?? 0) + 1;
    if (count < PRUNE_EVERY) return this.ctx.storage.put("sincePrune", count);
    await this.db.prepare(
      `DELETE FROM messages WHERE room = ?1 AND id IN (SELECT id FROM messages WHERE room = ?1 ORDER BY created_at DESC, rowid DESC LIMIT -1 OFFSET ${KEEP})`,
    ).bind(state.room).run();
    await this.ctx.storage.put("sincePrune", 0);
  }
}
