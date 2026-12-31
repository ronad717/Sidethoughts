import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { ChatRoom } from "../src/chat.js";
import { sha256 } from "../src/identity.js";

async function setup(room = "chat") {
  const db = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
  const DB = { prepare: (sql) => {
    let args = [];
    const q = {
      bind: (...a) => ((args = a), q),
      first: async () => db.prepare(sql).get(...args) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...args) }),
      run: async () => db.prepare(sql).run(...args),
    };
    return q;
  } };
  const sockets = [], store = new Map();
  const ctx = { getWebSockets: () => sockets, storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v) } };
  const chat = new ChatRoom(ctx, { DB });
  const join = async (id, staff = 0) => {
    const token = id.padEnd(64, "0").replace(/[^0-9a-f]/g, "a");
    db.prepare("INSERT INTO accounts (id, account_number, username, is_creator) VALUES (?, ?, ?, ?)").run(id, id, id, staff);
    db.prepare("INSERT INTO device_sessions (token_hash, account_id, created_at) VALUES (?, ?, '2999-01-01T00:00:00.000Z')").run(await sha256(token), id);
    let state = { room, ip: "203.0.113.1" };
    const ws = { got: [], closed: null, send: (d) => ws.got.push(JSON.parse(d)), close: (c) => (ws.closed = c),
      serializeAttachment: (s) => (state = s), deserializeAttachment: () => state };
    ws.do = (m) => chat.webSocketMessage(ws, JSON.stringify(m));
    sockets.push(ws);
    await ws.do({ type: "auth", token });
    return ws;
  };
  const count = (sql) => db.prepare(sql).get().n;
  return { db, join, count };
}

test("each room keeps a bounded history and other rooms are untouched", async () => {
  const { db, join, count } = await setup();
  const boss = await join("boss", 1);
  db.exec("INSERT INTO messages (id, account_id, username, content, room) VALUES ('v','boss','boss','x','vent')");
  for (let i = 0; i < 45; i++) await boss.do({ type: "send", content: `m${i}` });
  assert.equal(count("SELECT count(*) n FROM messages WHERE room = 'chat'"), 35);
  for (let i = 45; i < 50; i++) await boss.do({ type: "send", content: `m${i}` });
  assert.equal(count("SELECT count(*) n FROM messages WHERE room = 'chat'"), 30);
  assert.equal(count("SELECT count(*) n FROM messages WHERE room = 'vent'"), 1);
});

test("badges come from the server and visitors are rate limited", async () => {
  const { join } = await setup();
  const v = await join("visitor");
  await v.do({ type: "send", content: "hello", is_creator: true });
  await v.do({ type: "send", content: "again" });
  assert.equal(v.got.find((e) => e.type === "message").message.is_creator, false);
  assert.equal(v.got.at(-1).error, "slow down");
});

test("reports keep evidence; visitors cannot delete or enter mod chat", async () => {
  const { join, count } = await setup();
  const a = await join("alice"), b = await join("bob");
  await a.do({ type: "send", content: "hello" });
  const id = a.got.find((e) => e.type === "message").message.id;
  await b.do({ type: "delete", messageId: id });
  assert.equal(b.got.at(-1).error, "not allowed");
  await b.do({ type: "report", messageId: id, reason: "test" });
  assert.equal(count("SELECT count(*) n FROM report_evidence"), 1);
  const mod = await setup("mod");
  assert.equal((await mod.join("eve")).closed, 4003);
});

test("a slur bans the sender and blocks further messages", async () => {
  const { join, count } = await setup();
  const v = await join("visitor");
  await v.do({ type: "send", content: "dick" });
  await v.do({ type: "send", content: "hi" });
  assert.equal(count("SELECT count(*) n FROM bans"), 1);
  assert.equal(count("SELECT count(*) n FROM messages"), 0);
});

test("visitors get 5 GIFs per 15 minutes, 7 seconds apart", async () => {
  const { db, join } = await setup();
  const v = await join("visitor");
  const gif = { type: "send", gifUrl: "https://media.giphy.com/media/vFKqnCdLPNOKc/giphy.gif" };
  for (let i = 0; i < 6; i++) {
    await v.do(gif);
    db.exec("UPDATE messages SET created_at = '2000-01-01T00:00:00.000Z'");
  }
  assert.equal(v.got.filter((e) => e.type === "message").length, 5);
  assert.equal(v.got.at(-1).error, "only 5 GIFs every 15 minutes");
});
