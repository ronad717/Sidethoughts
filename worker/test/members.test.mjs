import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/router.js";

test("rooms, profiles and account edits", async () => {
  const db = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
  const env = {
    ROOMS: { idFromName: (n) => n, get: () => ({ fetch: async () => new Response("2") }) },
    DB: { prepare: (sql) => {
      let args = [];
      const q = {
        bind: (...a) => ((args = a), q),
        first: async () => db.prepare(sql).get(...args) ?? null,
        all: async () => ({ results: db.prepare(sql).all(...args) }),
        run: async () => db.prepare(sql).run(...args),
      };
      return q;
    } },
  };
  const call = async (path, token, body) => {
    const headers = { "CF-Connecting-IP": "203.0.113.1", ...(token && { Authorization: `Bearer ${token}` }) };
    const r = await worker.fetch(new Request(`https://x/v1/${path}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) }), env);
    return { status: r.status, ...(await r.json()) };
  };
  const a = await call("visitor", null, {}), b = await call("visitor", null, {});

  assert.equal((await call("rooms", a.token)).rooms[0].online, 2);
  assert.equal((await call("account", a.token, { username: "quiet fox", pronouns: "she/her" })).status, 200);
  assert.equal((await call("account", b.token, { username: "Quiet Fox" })).status, 409);
  assert.equal((await call("account", b.token, { username: "Creator" })).status, 400);
  assert.equal((await call("account", b.token, { textColor: "#ff5fa2" })).status, 403);
  const { member } = await call(`members/${a.account.id}`, b.token);
  assert.equal(member.username, "quiet fox");
  assert.equal(member.ip, undefined);
});
