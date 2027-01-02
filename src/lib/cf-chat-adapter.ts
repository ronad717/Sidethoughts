// Stands in for `supabase` and `useSession` inside ChatRoom.tsx on preview builds only
// (see vite.config.ts), so the chat screen runs on Cloudflare without being edited.
import { useEffect, useState } from "react";
import { toast } from "sonner";

const API = "https://sidethoughts-api-staging.ronad717.workers.dev";
const VISITOR = "st_cf_visitor_token";
const STAFF = "st_cf_staff_token";
const AGE = "st_cf_age";

type Row = any;
type Result = { data: any; error: { message: string } | null };
type Room = {
  ws?: WebSocket;
  messages: Row[];
  loaded: boolean;
  ready: Promise<void>;
  markReady: () => void;
  handlers: Record<string, (payload: Row) => void>;
  waiter?: (result: Result) => void;
  queue: Promise<unknown>;
  ping?: ReturnType<typeof setInterval>;
  closed: boolean;
};

const fail = (message: string): Result => ({ data: null, error: { message } });
const done = (data: any = null): Result => ({ data, error: null });

let token = "";
let account: Row = null;
let pending: Promise<Row> | null = null;

async function identify() {
  const staff = localStorage.getItem(STAFF);
  let profile: Row = null;
  if (staff) {
    const res = await fetch(`${API}/v1/me`, { headers: { Authorization: `Bearer ${staff}` } });
    if (res.ok) {
      token = staff;
      profile = (await res.json()).account;
    } else if (res.status === 401) localStorage.removeItem(STAFF);
    else throw new Error("Could not reach the server");
  }
  if (!profile) {
    const saved = localStorage.getItem(VISITOR);
    const res = await fetch(`${API}/v1/visitor`, { method: "POST", headers: saved ? { Authorization: `Bearer ${saved}` } : {} });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Could not reach the server");
    token = data.token ?? saved;
    localStorage.setItem(VISITOR, token);
    profile = data.account;
  }
  const age = localStorage.getItem(AGE);
  account = { ...profile, account_number: "cloudflare", age: age ? Number(age) : null, font_family: null };
  return account;
}

// One shared sign-in, retried if it failed.
const signIn = () => (pending ??= identify().catch((e) => { pending = null; throw e; }));

export function useSession() {
  const [current, setCurrent] = useState<Row>(account);
  const refresh = async () => {
    pending = null;
    setCurrent(await signIn());
  };
  useEffect(() => {
    signIn().then(setCurrent).catch((e: Error) => toast.error(e.message));
  }, []);
  return { account: current, refresh };
}

async function call(path: string, method = "GET", body?: object): Promise<Result> {
  try {
    await signIn();
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return res.ok ? done(data) : fail(data.error ?? "Request failed");
  } catch (e) {
    return fail((e as Error).message);
  }
}

const rooms = new Map<string, Room>();
let active = "chat";

// Tell the screen what changed after a full reload, such as after a ban.
function replace(room: Room, next: Row[]) {
  const before = new Map(room.messages.map((m) => [m.id, m]));
  const after = new Set(next.map((m) => m.id));
  for (const id of before.keys()) if (!after.has(id)) room.handlers.DELETE?.({ old: { id } });
  for (const m of next) {
    if (!before.has(m.id)) room.handlers.INSERT?.({ new: m });
    else if (JSON.stringify(before.get(m.id)) !== JSON.stringify(m)) room.handlers.UPDATE?.({ new: m });
  }
}

function receive(room: Room, data: Row) {
  let result: Result | null = null;
  if (data.type === "history") {
    replace(room, data.messages);
    room.messages = data.messages;
    room.loaded = true;
    room.markReady();
  } else if (data.type === "message") {
    room.messages = [...room.messages, data.message].slice(-30);
    room.handlers.INSERT?.({ new: data.message });
    if (data.message.account_id === account?.id) result = done(data.message);
  } else if (data.type === "update") {
    room.messages = room.messages.map((m) => (m.id === data.message.id ? data.message : m));
    room.handlers.UPDATE?.({ new: data.message });
    result = done();
  } else if (data.type === "delete") {
    room.messages = room.messages.filter((m) => m.id !== data.id);
    room.handlers.DELETE?.({ old: { id: data.id } });
    result = done();
  } else if (data.type === "reported") result = done();
  else if (data.type === "error") {
    if (room.waiter) result = fail(data.error);
    else toast.error(data.error);
  }
  if (result) room.waiter?.(result);
}

async function open(name: string, room: Room) {
  try {
    await signIn();
    if (room.closed) return;
    const ws = new WebSocket(`${API.replace("https", "wss")}/v1/rooms/${encodeURIComponent(name)}/socket`);
    room.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "auth", token }));
      room.ping = setInterval(() => ws.send("ping"), 30_000);
    };
    ws.onmessage = (event) => { if (event.data !== "pong") receive(room, JSON.parse(event.data)); };
    ws.onclose = (event) => {
      clearInterval(room.ping);
      if (!room.closed && event.code !== 4003) setTimeout(() => open(name, room), 3000);
    };
  } catch {
    if (!room.closed) setTimeout(() => open(name, room), 5000);
  }
}

function connect(name: string) {
  active = name;
  let room = rooms.get(name);
  if (!room) {
    let markReady = () => {};
    const ready = new Promise<void>((resolve) => { markReady = resolve; });
    room = { messages: [], loaded: false, ready, markReady, handlers: {}, queue: Promise.resolve(), closed: false };
    rooms.set(name, room);
    void open(name, room);
  }
  return room;
}

function disconnect(name: string) {
  const room = rooms.get(name);
  if (!room) return;
  room.closed = true;
  clearInterval(room.ping);
  room.ws?.close();
  rooms.delete(name);
}

const timeout = <T,>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

// One request at a time per room, so each reply matches its request.
function request(name: string, payload: object): Promise<Result> {
  const room = connect(name);
  const next = room.queue.then(async () => {
    await Promise.race([room.ready, timeout(8000, null)]);
    if (room.ws?.readyState !== 1) return fail("You are not connected. Please try again.");
    const reply = new Promise<Result>((resolve) => { room.waiter = resolve; });
    room.ws.send(JSON.stringify(payload));
    const result = await Promise.race([reply, timeout(8000, fail("The server did not reply."))]);
    room.waiter = undefined;
    return result;
  });
  room.queue = next;
  return next;
}

async function newestFirst(name: string): Promise<Result> {
  const room = connect(name);
  await Promise.race([room.ready, timeout(8000, null)]);
  return room.loaded ? done([...room.messages].reverse()) : { data: null, error: null };
}

const post = (v: Row) => ({ type: "send", content: v.content ?? undefined, gifUrl: v.gif_url ?? undefined, replyToId: v.reply_to_id ?? undefined });

async function rpc(name: string, args: Row): Promise<Result> {
  switch (name) {
    case "list_mod_messages": return newestFirst("mod");
    case "send_mod_message": return request("mod", post({ content: args._content, gif_url: args._gif_url, reply_to_id: args._reply_to_id }));
    case "toggle_reaction": return request(active, { type: "react", messageId: args._message_id, emoji: args._emoji });
    case "delete_message": return request(active, { type: "delete", messageId: args._message_id });
    case "get_account_bio": {
      const res = await call(`/v1/members/${args._target_id}`);
      return res.error ? res : done([res.data.member]);
    }
    case "set_age_from_birthdate": {
      const pad = (n: number) => String(n).padStart(2, "0");
      const res = await call("/v1/profile", "POST", { birthdate: `${args._birth_year}-${pad(args._birth_month)}-${pad(args._birth_day)}` });
      if (res.error) return res;
      localStorage.setItem(AGE, String(res.data.age));
      return done(res.data.age);
    }
    case "send_friend_request": {
      const res = await call("/v1/friends/requests", "POST", { toId: args._to_id });
      if (res.error?.message === "already friends") return fail("already-friends");
      if (res.error?.message.startsWith("both people") && account?.age != null) return fail("target-no-age");
      return res;
    }
    case "send_chess_invite": return call("/v1/chess", "POST", { toId: args._to_id });
    case "create_ban": return call("/v1/mod/bans", "POST", { accountId: args._target_id, reason: args._reason, liftAt: args._lift_at });
    case "add_strike":
    case "remove_strike": {
      const res = await call(`/v1/mod/strikes/${args._target_id}`, "POST", { change: name === "add_strike" ? "add" : "remove" });
      return res.error ? res : done(res.data.strikes);
    }
    // Presence comes from the open connection. Member ages and streaks are not served yet.
    default: return done();
  }
}

function from(table: string) {
  let room = "chat";
  const query: Row = {
    select: () => query,
    eq: (column: string, value: string) => { if (column === "room") room = value; return query; },
    order: () => query,
    limit: () => query,
    then: (resolve: (r: Result) => unknown, reject?: (e: unknown) => unknown) =>
      (table === "messages" ? newestFirst(room)
        : call("/v1/blocks").then((res) => (res.error ? res : done(res.data.blocks)))).then(resolve, reject),
    insert: async (v: Row): Promise<Result> => {
      if (table === "messages") return request(v.room, post(v));
      if (table === "blocks") return call("/v1/blocks", "POST", { userId: v.blocked_id });
      const message = [...(rooms.get(active)?.messages ?? [])].reverse().find((m) => m.account_id === v.reported_id);
      const res = message ? await request(active, { type: "report", messageId: message.id, reason: v.reason }) : fail("That message is no longer available.");
      // The screen does not check this result, so show a failure here.
      if (res.error) toast.error(res.error.message);
      return res;
    },
  };
  return query;
}

function channel(id: string) {
  const name = id.replace(/^room:/, "");
  disconnect("mod");
  const room = connect(name);
  const chain: Row = {
    name,
    on: (_type: string, filter: { event: string }, handler: (payload: Row) => void) => { room.handlers[filter.event] = handler; return chain; },
    subscribe: () => chain,
  };
  return chain;
}

export const supabase = { rpc, from, channel, removeChannel: (c: { name: string }) => disconnect(c.name) };
