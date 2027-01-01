import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/router.js";

test("posts, kindness notes, polls and prompts", async () => {
  const db = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
  const env = { CREATOR_PASSPHRASE: "correct horse battery staple", DB: {
    batch: async (list) => Promise.all(list.map((q) => q.run())),
    prepare: (sql) => {
      let args = [];
      const q = {
        bind: (...a) => ((args = a), q),
        first: async () => db.prepare(sql).get(...args) ?? null,
        all: async () => ({ results: db.prepare(sql).all(...args) }),
        run: async () => db.prepare(sql).run(...args),
      };
      return q;
    },
  } };
  const call = async (path, token, body, method = body ? "POST" : "GET") => {
    const headers = { "CF-Connecting-IP": "203.0.113.1", ...(token && { Authorization: `Bearer ${token}` }) };
    const r = await worker.fetch(new Request(`https://x/v1/${path}`, { method, headers, body: body && JSON.stringify(body) }), env);
    return { status: r.status, ...(await r.json()) };
  };
  const boss = (await call("staff/login", null, { passphrase: env.CREATOR_PASSPHRASE })).token;
  const v = (await call("visitor", null, {})).token;

  await call("posts", v, { body: "hello" });
  const [post] = (await call("posts", v)).posts;
  assert.equal(post.account_id, undefined);
  await call(`posts/${post.id}/reply`, boss, { body: "hi" });
  await call(`posts/${post.id}/support`, boss, {});
  const [seen] = (await call("posts", v)).posts;
  assert.equal(seen.support_count, 1);
  assert.equal(seen.replies.length, 1);

  await call("kindness", v, { content: "you matter" });
  const [note] = (await call("kindness", v)).notes;
  await call(`kindness/${note.id}/heart`, v, {});
  assert.equal((await call("kindness", v)).notes[0].hearts, 1);

  const poll = { title: "t", description: "d", options: ["a", "b"] };
  assert.equal((await call("polls", v, poll)).status, 403);
  assert.equal((await call("polls", boss, poll)).status, 201);
  const [p] = (await call("polls", v)).polls;
  await call(`polls/${p.id}/vote`, v, { optionId: p.options[0].id });
  await call(`polls/${p.id}/vote`, v, { optionId: p.options[1].id });
  assert.deepEqual((await call("polls", v)).polls[0].options.map((o) => o.vote_count), [0, 1]);

  await call("prompts", v, { content: "What made you smile?" });
  const [s] = (await call("prompts/pending", boss)).suggestions;
  await call(`prompts/${s.id}`, boss, { decision: "approved" });
  assert.equal((await call("prompts", v)).prompts[0].prompt_index, 118);
});
