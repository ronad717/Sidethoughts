import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/router.js";

test("friends, DMs, age rules and blocking", async () => {
  const db = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
  const env = { DB: { prepare: (sql) => {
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
  const join = async (born) => {
    const v = await call("visitor", null, {});
    await call("profile", v.token, { birthdate: born, dmsConsent: true });
    return { t: v.token, id: v.account.id };
  };
  const a = await join("1990-01-01"), b = await join("1992-05-05"), kid = await join("2012-01-01");

  assert.equal((await call(`dms/${b.id}`, a.t, { content: "hi" })).status, 403);
  assert.equal((await call("friends/requests", a.t, { toId: kid.id })).status, 403);
  assert.equal((await call("friends/requests", a.t, { toId: b.id })).status, 201);
  const [req] = (await call("friends/requests", b.t)).requests;
  assert.equal((await call(`friends/requests/${req.id}`, a.t, { accept: true })).status, 404);
  assert.equal((await call(`friends/requests/${req.id}`, b.t, { accept: true })).status, 200);
  assert.equal((await call(`dms/${b.id}`, a.t, { content: "hi" })).status, 201);
  assert.equal((await call("friends", b.t)).friends[0].unread, 1);
  assert.equal((await call(`dms/${a.id}`, kid.t)).messages.length, 0);
  await call("blocks", b.t, { userId: a.id });
  assert.equal((await call(`dms/${b.id}`, a.t, { content: "again" })).status, 403);

  const young = await join("2020-01-01");
  assert.equal((await call("friends/requests", young.t, { toId: b.id })).status, 403);
  assert.equal(db.prepare("SELECT count(*) n FROM bans WHERE reason = 'age under 13'").get().n, 1);
});
