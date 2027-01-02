import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/router.js";

test("settings, feedback, team messages, streaks and saves", async () => {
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
  const call = async (path, token, body) => {
    const headers = { "CF-Connecting-IP": "203.0.113.1", ...(token && { Authorization: `Bearer ${token}` }) };
    const r = await worker.fetch(new Request(`https://x/v1/${path}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) }), env);
    return { status: r.status, ...(await r.json()) };
  };
  const boss = (await call("staff/login", null, { passphrase: env.CREATOR_PASSPHRASE })).token;
  const v = (await call("visitor", null, {})).token;

  assert.equal((await call("site", v, { announcement: "x" })).status, 403);
  await call("site", boss, { announcement: "hello" });
  assert.equal((await call("site", v)).announcement, "hello");
  await call("feedback", v, { content: "nice" });
  assert.equal((await call("feedback", v)).status, 403);
  assert.equal((await call("feedback", boss)).feedback.length, 1);
  await call("team", v, { content: "help" });
  assert.equal((await call("team", v)).status, 403);
  assert.equal((await call("streak", v, {})).bumped, true);
  assert.equal((await call("streak", v, {})).bumped, false);
  await call("games/garden", v, { data: { level: 2 } });
  assert.equal((await call("games", v)).saves[0].data.level, 2);
  assert.equal((await call("games", boss)).saves.length, 0);
});
