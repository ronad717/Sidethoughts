// Run from worker/: node --experimental-sqlite --test test/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";

// Minimal stand-in for the D1 API, backed by in-memory SQLite.
function d1() {
  const db = new DatabaseSync(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort())
    db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const prepare = (sql) => {
    let args = [];
    const q = {
      bind: (...a) => ((args = a), q),
      first: async () => db.prepare(sql).get(...args) ?? null,
      run: async () => db.prepare(sql).run(...args),
    };
    return q;
  };
  return { prepare, raw: db };
}
const call = async (env, path, { method = "POST", token, ip = "203.0.113.1", body, origin } = {}) => {
  const headers = { "CF-Connecting-IP": ip };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (origin) headers.Origin = origin;
  const r = await worker.fetch(new Request(`https://x${path}`, { method, headers, body: body && JSON.stringify(body) }), env);
  return { status: r.status, body: r.status === 403 && origin ? null : await r.json() };
};

test("visitor keeps the same identity on the same device", async () => {
  const env = { DB: d1() };
  const a = await call(env, "/v1/visitor");
  assert.equal(a.status, 201);
  const b = await call(env, "/v1/visitor", { token: a.body.token });
  assert.equal(b.body.account.username, a.body.account.username);
  assert.equal((await call(env, "/v1/me", { method: "GET", token: "0".repeat(64) })).status, 401);
});

test("legacy code works once and never for staff", async () => {
  const env = { DB: d1() };
  env.DB.raw.exec("INSERT INTO accounts (id, account_number, username) VALUES ('u','1111111111','old-name'); INSERT INTO accounts (id, account_number, username, is_creator) VALUES ('c','2222222222','owner',1)");
  const first = await call(env, "/v1/visitor", { body: { legacyCode: "1111111111" } });
  assert.equal(first.body.account.username, "old-name");
  const again = await call(env, "/v1/visitor", { body: { legacyCode: "1111111111" } });
  assert.notEqual(again.body.account.id, "u");
  const staff = await call(env, "/v1/visitor", { body: { legacyCode: "2222222222" } });
  assert.equal(staff.body.account.is_creator, false);
});

test("IP ban blocks new identities, and creation is rate limited", async () => {
  const env = { DB: d1() };
  const a = await call(env, "/v1/visitor");
  env.DB.raw.prepare("INSERT INTO bans (id, account_id, reason, lift_at, ip) VALUES ('b', ?, 'x', '2999-01-01T00:00:00.000Z', '203.0.113.1')").run(a.body.account.id);
  assert.equal((await call(env, "/v1/visitor")).status, 403);
  let last;
  for (let i = 0; i < 11; i++) last = await call(env, "/v1/visitor", { ip: "198.51.100.7" });
  assert.equal(last.status, 429);
});

test("unknown origins are refused", async () => {
  assert.equal((await call({ DB: d1(), ALLOWED_ORIGINS: "https://ok.example" }, "/v1/visitor", { origin: "https://evil.example" })).status, 403);
});
