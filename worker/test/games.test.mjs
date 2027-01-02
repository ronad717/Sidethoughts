import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/router.js";

test("trivia, chess, achievements and analytics", async () => {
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
  const a = await call("visitor", null, {}), b = await call("visitor", null, {});

  const { id } = await call("trivia", a.token, { toId: b.account.id });
  await call(`trivia/${id}/respond`, b.token, { accept: true });
  assert.equal((await call("trivia", a.token)).matches[0].questions[0].a, undefined);
  for (let i = 0; i < 8; i++) for (const p of [a, b]) assert.equal((await call(`trivia/${id}/answer`, p.token, { question: i, answer: 1 })).status, 200);
  assert.equal((await call(`trivia/${id}/answer`, a.token, { question: 0, answer: 2 })).status, 409);
  assert.equal((await call("trivia", a.token)).matches[0].status, "done");

  const chess = await call("chess", a.token, { toId: b.account.id });
  await call(`chess/${chess.id}/respond`, b.token, { accept: true });
  assert.equal((await call(`chess/${chess.id}/move`, b.token, { board: [], turn: "w", status: "active" })).status, 409);

  assert.equal((await call("achievements", a.token, { local: { diary: 1 } })).achievements[0].achievement_key, "first_diary_entry");
  await call("visit", a.token, { sessionId: "s1" });
  assert.equal((await call("analytics", a.token)).status, 403);
  assert.equal((await call("analytics", boss)).unique_visitors, 1);
});
