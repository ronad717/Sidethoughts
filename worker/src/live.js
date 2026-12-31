// Chat room with live moderation: open chats update after a ban, and strikes are explained.
import { ChatRoom } from "./chat.js";

export async function refreshRooms(env, except) {
  if (!env.ROOMS) return;
  const { results } = await env.DB.prepare("SELECT slug FROM custom_rooms WHERE visible = 1").all();
  const rooms = ["chat", "vent", ...results.map((r) => r.slug)].filter((room) => room !== except);
  await Promise.allSettled(rooms.map((room) =>
    env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(`https://room/refresh/${encodeURIComponent(room)}`)));
}

export class LiveRoom extends ChatRoom {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
  }

  // Outside requests always arrive as /v1/rooms/..., so they cannot reach /refresh or /count.
  async fetch(request) {
    const [, action, room] = new URL(request.url).pathname.split("/");
    if (action === "count") {
      const open = this.ctx.getWebSockets().map((s) => s.deserializeAttachment()?.accountId).filter(Boolean);
      return new Response(String(new Set(open).size));
    }
    if (action !== "refresh") return super.fetch(request);
    await this.refresh(decodeURIComponent(room));
    return new Response("ok");
  }

  async refresh(room) {
    const open = this.ctx.getWebSockets().filter((s) => s.deserializeAttachment()?.token);
    if (!open.length) return;
    await this.broadcast(room, { type: "history", messages: await this.history(room) });
  }

  async post(ws, me, state, input, table, fail) {
    if (!me.is_creator && me.strikes >= 3 && table === "messages")
      return fail("you have 3 or more strikes and cannot send messages");
    let banned = false;
    await super.post(ws, me, state, input, table, (error) => { banned = error === "you are banned"; fail(error); });
    if (banned) {
      await this.refresh(state.room);
      await refreshRooms(this.env, state.room);
    }
  }
}
