import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";
import { service } from "../tgcloud/lib/service.js";
import { chat } from "../tgcloud/lib/chat.js";

const sqlitedb = new DatabaseSync(":memory:");
sqlitedb.exec(
  "CREATE TABLE orders_dot_v1 (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, body TEXT NOT NULL)",
);
const keys = new Map();
globalThis.odMock = {
  kv: {
    get: (k) => keys.get(k),
    add: (k, v) => {
      if (!keys.has(k)) keys.set(k, v);
    },
  },
  db: {
    get: ([stmt, params]) => sqlitedb.prepare(stmt).get(...params),
    run: ([stmt, params]) => ({
      rowsAffected: sqlitedb.prepare(stmt).run(...params).changes,
    }),
  },
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "sdk" || specifier === "sdk/db")
      return {
        shortCircuit: true,
        url:
          "data:text/javascript," +
          encodeURIComponent(
            'export const {kv,db}=globalThis.odMock; export const sql=(parts,...args)=>[parts.join("?"),args]',
          ),
      };
    return nextResolve(specifier, context);
  },
});
const { storage } = await import("../tgcloud/lib/store.js");
test("SQLite storage, chat, approval, backup and recovery", async () => {
  const store = await storage();
  const call = (uid, a) => service(store, uid, a);
  const t = await call(42, { type: "get" });
  const owner = (type, props) => call(42, { type, team: t.id, ...props });
  await owner("member", { op: "add", label: "Participant", rev: 0 });
  const { invite } = await owner("invite", {
    member: "m2",
    op: "invite",
    rev: 1,
  });
  await call(43, { type: "join", code: invite, label: "Guest" });
  const pending = await owner("get");
  await owner("approve", {
    request: pending.requests[0].id,
    accept: true,
    rev: 3,
    op: "approve",
  });
  assert.equal((await call(43, { type: "get", team: t.id })).me, "m2");
  await assert.rejects(call(43, { type: "backup", team: t.id }));
  const { body } = await owner("backup");
  assert.ok(!body.includes("Participant"));
  await assert.rejects(call(43, { type: "restore", body }));
  const restored = await owner("restore", { body });
  assert.equal(restored.members[1].linked, false);
  assert.equal(restored.members[1].label, "Participant");
  assert.notEqual(t.id, restored.id);
  assert.ok(
    !JSON.stringify(
      sqlitedb.prepare("select * from orders_dot_v1").all(),
    ).includes("Participant"),
  );
  const messages = [];
  await chat(
    { sendMessage: (m) => messages.push(m) },
    store,
    { id: 42 },
    "/balance",
    "msg1",
    "orderdotbot",
  );
  assert.equal(messages[0].chat_id, 42);
  const say = async (text, op) =>
    chat(
      { sendMessage: (m) => messages.push(m) },
      store,
      { id: 42 },
      text,
      op,
      "orderdotbot",
    );
  await say("/new 20 USD m1,m2=6 Demo", "m2");
  const callback =
    messages.at(-1).reply_markup.inline_keyboard[0][0].callback_data;
  assert.match(callback, /^saveOrder /);
  await say("/" + callback, "m3");
  await say("/" + callback, "m4");
  const saved = await call(42, { type: "get" });
  assert.equal(saved.orders.length, 1);
  assert.equal(saved.orders[0].shares.m1, 1400);
  assert.equal(saved.orders[0].shares.m2, 600);
  await say("/done " + saved.orders[0].id, "m5");
  assert.equal((await call(42, { type: "get" })).orders[0].status, "done");
  const a = await store.read("team/" + t.id);
  await store.write("team/" + t.id, a.version, a.value);
  await assert.rejects(store.write("team/" + t.id, a.version, a.value));
  keys.clear();
  await assert.rejects(storage());
});
