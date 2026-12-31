import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { LiveRoom } from "../src/live.js";
import { findSession, activeBan, sha256 } from "../src/identity.js";

function setup() {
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
  return { db, DB };
}
const token = "a".repeat(64);
const addUser = async (db) => {
  db.exec("INSERT INTO accounts (id, account_number, username, ip) VALUES ('u', 'u', 'u', '1.1.1.1')");
  db.prepare("INSERT INTO device_sessions (token_hash, account_id, created_at) VALUES (?, 'u', 'now')").run(await sha256(token));
};

test("an IP ban follows the account to a new address", async () => {
  const { db, DB } = setup();
  await addUser(db);
  db.exec("INSERT INTO bans (id, account_id, reason, lift_at, ip) VALUES ('b', 'u', 'x', '2999-01-01T00:00:00.000Z', '1.1.1.1')");
  await findSession(DB, new Request("https://x", { headers: { Authorization: `Bearer ${token}`, "CF-Connecting-IP": "2.2.2.2" } }));
  assert.ok(await activeBan(DB, null, "1.1.1.1"));
  assert.ok(await activeBan(DB, null, "2.2.2.2"));
});

test("open chats drop banned messages and strikes are explained", async () => {
  const { db, DB } = setup();
  await addUser(db);
  db.exec("INSERT INTO messages (id, account_id, username, content, room) VALUES ('m', 'u', 'u', 'hi', 'chat')");
  const got = [];
  let state = { room: "chat", ip: "1.1.1.1", token, accountId: "u" };
  const ws = { send: (d) => got.push(JSON.parse(d)), close: () => {}, deserializeAttachment: () => state, serializeAttachment: (s) => (state = s) };
  const room = new LiveRoom({ getWebSockets: () => [ws], storage: { get: async () => undefined, put: async () => {} } }, { DB });
  db.exec("UPDATE accounts SET strikes = 3");
  await room.webSocketMessage(ws, JSON.stringify({ type: "send", content: "hello" }));
  assert.match(got.at(-1).error, /strikes/);
  db.exec("INSERT INTO bans (id, account_id, reason, lift_at) VALUES ('b', 'u', 'x', '2999-01-01T00:00:00.000Z')");
  await room.fetch(new Request("https://room/refresh/chat"));
  assert.deepEqual(got.at(-1), { type: "history", messages: [] });
});
