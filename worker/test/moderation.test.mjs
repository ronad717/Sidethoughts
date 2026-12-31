import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/router.js";

test("strikes, bans and appeals", async () => {
  const db = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
  const env = { CREATOR_PASSPHRASE: "correct horse battery staple", DB: { prepare: (sql) => {
    let args = [];
    const q = {
      bind: (...a) => ((args = a), q),
      first: async () => db.prepare(sql).get(...args) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...args) }),
      run: async () => db.prepare(sql).run(...args),
    };
    return q;
  } } };
  const call = async (path, token, body, method = body ? "POST" : "GET") => {
    const headers = { "CF-Connecting-IP": "203.0.113.1", ...(token && { Authorization: `Bearer ${token}` }) };
    const r = await worker.fetch(new Request(`https://x/v1/${path}`, { method, headers, body: body && JSON.stringify(body) }), env);
    return { status: r.status, ...(await r.json()) };
  };
  const boss = (await call("staff/login", null, { passphrase: env.CREATOR_PASSPHRASE })).token;
  const v = await call("visitor", null, {});
  const id = v.account.id;
  const say = () => db.prepare("INSERT INTO messages (id, account_id, username, content, room) VALUES (?, ?, 'v', 'hi', 'chat')").run(crypto.randomUUID(), id);
  say();

  assert.equal((await call("mod/bans", v.token)).status, 403);
  for (let i = 0; i < 3; i++) await call(`mod/strikes/${id}`, boss, { change: "add" });
  assert.throws(say, /three strikes/);
  assert.equal(db.prepare("SELECT hidden_by_ban h FROM messages").get().h, 1);
  const [ban] = (await call("mod/bans", boss)).bans;
  assert.equal(ban.ip, undefined);
  assert.equal((await call("appeals", v.token, { banId: ban.id, content: "sorry" })).status, 201);
  const [appeal] = (await call("mod/appeals", boss)).appeals;
  assert.equal((await call(`mod/appeals/${appeal.id}`, boss, { approve: true })).status, 200);
  assert.equal(db.prepare("SELECT hidden_by_ban h FROM messages").get().h, 0);
  say();
});
