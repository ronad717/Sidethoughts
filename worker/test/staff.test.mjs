import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";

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
  const env = { DB, CREATOR_PASSPHRASE: "correct horse battery staple" };
  const call = async (method, path, { token, body, ip = "203.0.113.1" } = {}) => {
    const headers = { "CF-Connecting-IP": ip };
    if (token) headers.Authorization = `Bearer ${token}`;
    const r = await worker.fetch(new Request(`https://x${path}`, { method, headers, body: body && JSON.stringify(body) }), env);
    return { status: r.status, body: await r.json() };
  };
  const login = (passphrase, ip) => call("POST", "/v1/staff/login", { body: { passphrase }, ip });
  return { db, env, call, login };
}

test("creator signs in with the secret; guessing is limited", async () => {
  const { call, login } = setup();
  const good = await login("correct horse battery staple");
  assert.equal(good.status, 201);
  assert.equal((await call("GET", "/v1/me", { token: good.body.token })).body.account.is_creator, true);
  for (let i = 0; i < 5; i++) assert.equal((await login("nope", "198.51.100.9")).status, 401);
  assert.equal((await login("correct horse battery staple", "198.51.100.9")).status, 429);
});

test("invites work once and removal revokes access at once", async () => {
  const { call, login } = setup();
  const boss = (await login("correct horse battery staple")).body.token;
  const { code } = (await call("POST", "/v1/staff/invites", { token: boss })).body;
  const mod = await call("POST", "/v1/staff/redeem", { body: { code } });
  assert.equal(mod.status, 201);
  assert.equal((await call("POST", "/v1/staff/redeem", { body: { code } })).status, 401);
  assert.equal((await call("POST", "/v1/staff/invites", { token: mod.body.token })).status, 403);
  const [{ id }] = (await call("GET", "/v1/staff/moderators", { token: boss })).body.moderators;
  assert.equal((await call("DELETE", `/v1/staff/moderators/${id}`, { token: boss })).status, 200);
  assert.equal((await call("GET", "/v1/me", { token: mod.body.token })).status, 401);
});

test("creator session expires and sign-in is off without a secret", async () => {
  const { db, env, call, login } = setup();
  const boss = (await login("correct horse battery staple")).body.token;
  db.exec("UPDATE device_sessions SET created_at = '2000-01-01T00:00:00.000Z'");
  assert.equal((await call("GET", "/v1/me", { token: boss })).status, 401);
  env.CREATOR_PASSPHRASE = "";
  assert.equal((await login("")).status, 503);
});
