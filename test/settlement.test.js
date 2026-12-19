import test from "node:test";
import assert from "node:assert/strict";
import { fresh, view, mutate } from "../tgcloud/lib/book.js";
import { netBook } from "../tgcloud/lib/net.js";
import { service } from "../tgcloud/lib/service.js";
function fixture() {
  const t = fresh("a".repeat(24), 1, "A");
  for (let i = 2; i <= 3; i++)
    t.members.push({ id: "m" + i, label: "P" + i, uid: i, rights: [] });
  t.seq = 3;
  const send = (a, uid = 1) =>
    mutate(t, uid, { rev: t.rev, op: "op" + t.rev, ...a });
  const add = (receiver, participant, gross, currency = "USD") => {
    const data = {
      title: "Test",
      receiver,
      people: [participant],
      gross,
      currency,
    };
    send({ type: "save", data });
    const id = t.orders.at(-1).id;
    send({ type: "done", id });
    send({ type: "collect", ids: [id] }, Number(receiver.slice(1)));
    return id;
  };
  return { t, send, add };
}
const payment = {
  type: "pay",
  from: "USD",
  to: "USD",
  member: "m2",
  method: "Transfer",
};
test("reciprocal balances, pending reservation, owner override and duplicate confirmation", () => {
  const { t, send, add } = fixture();
  add("m1", "m2", 10);
  add("m2", "m1", 4);
  add("m2", "m1", 3, "EUR");
  assert.equal(netBook(t)[0].available, 600);
  assert.throws(() => send({ ...payment, value: 7 }));
  send({ ...payment, pending: true });
  assert.equal(netBook(t)[0].available, 0);
  assert.throws(() => send(payment));
  const a = { type: "confirmPayment", id: t.events[0].id };
  assert.throws(() => send(a, 3));
  send(a, 2);
  assert.throws(() => send(a));
  assert.deepEqual(
    netBook(t).map((r) => r.total),
    [300],
  );
  assert.equal(view(t, 3).pairs.length, 0);
});
test("receipt owner, order author, payer and recipient have distinct privileges", () => {
  const { t, send } = fixture();
  let data = {
    title: "A",
    currency: "USD",
    gross: 10,
    people: ["m2"],
    receiver: "m3",
  };
  send({ type: "save", data }, 2);
  const id = t.orders.at(-1).id;
  send({ type: "done", id }, 2);
  assert.throws(() => send({ type: "collect", ids: [id] }, 2));
  send({ type: "collect", ids: [id] }, 3);
  send(payment, 3);
  assert.ok(t.events[0].pending);
  const change = { type: "save", id, data: { ...data, gross: 8 } };
  assert.throws(() => send(change, 3));
  send(change, 2);
  assert.equal(t.events[0].base, 1000);
  send({ type: "confirmPayment", id: t.events[0].id });
  assert.equal(netBook(t)[0].payer, "m2");
  assert.equal(netBook(t)[0].total, 200);
  send({ type: "deleteOrder", id }, 1);
  assert.equal(netBook(t)[0].total, 1000);
  assert.equal(view(t, 1).orders.length, 0);
});
test("a payment spanning two orders survives removing just one", () => {
  const { t, send, add } = fixture();
  const id = add("m1", "m2", 10);
  add("m1", "m2", 15);
  send(payment);
  assert.equal(netBook(t).length, 0);
  const r = send({ type: "previewChange", change: "deleteOrder", id });
  assert.equal(Math.abs(r.diffs[0].after), 1000);
  assert.equal(netBook(t).length, 0);
  send({ type: "deleteOrder", id });
  assert.equal(netBook(t)[0].total, 1000);
  assert.equal(t.events[0].base, 2500);
});
test("initial contributions stay with the selected members and receiver keeps own share", () => {
  const { t, send } = fixture();
  send({
    type: "save",
    data: {
      title: "run",
      currency: "USD",
      gross: 30,
      people: ["m2", "m1"],
      split: "liveCash",
      target: "3M",
    },
    initial: [{ cash: "2M" }, { cash: "1M" }],
  });
  const id = t.orders[0].id;
  send({ type: "done", id });
  send({ type: "collect", ids: [id] });
  assert.equal(netBook(t).length, 1);
  assert.equal(netBook(t)[0].total, 2000);
});
test("reset needs owner, matching snapshot and code, keeps membership and isolates teams", async () => {
  const { t, send, add } = fixture();
  add("m1", "m2", 9);
  send(payment);
  const map = new Map([
    ["team/" + t.id, { version: 1, value: t }],
    ["team/other", { version: 1, value: 42 }],
  ]);
  const store = {
    personal: () => t.id,
    read: async (k) => structuredClone(map.get(k) || { version: 0 }),
    write: async (k, v, value) => map.set(k, { version: v + 1, value }),
    backup: async (u, x) => JSON.stringify(x),
    restore: (u, x) => JSON.parse(x),
  };
  const call = (a, u = 1) => service(store, u, { team: t.id, ...a });
  const b = await call({ type: "resetPreview" });
  const reset = {
    type: "resetFinance",
    rev: t.rev,
    body: b.body,
    confirm: "RESET aaaaaa",
  };
  await assert.rejects(call(reset, 2));
  await assert.rejects(call({ ...reset, confirm: "wrong" }));
  await call({ type: "draft", rev: t.rev, data: { example: true } });
  const r = await call(reset);
  assert.equal(r.state.orders.length, 0);
  assert.equal(r.state.events.length, 0);
  assert.equal(r.state.members.length, 3);
  assert.equal(map.get("team/other").value, 42);
  assert.deepEqual(await call({ type: "readDraft" }), {});
  await assert.rejects(call(reset));
});
