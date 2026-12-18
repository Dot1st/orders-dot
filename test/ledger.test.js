import test from "node:test";
import assert from "node:assert/strict";
import {
  amount,
  convert,
  allocate,
  quote,
  charges,
  quantity,
  receipt,
} from "../tgcloud/lib/money.js";
import { view, mutate, fresh, join } from "../tgcloud/lib/book.js";
import { calculate } from "../tgcloud/lib/chat.js";
import { lock, unlock, keyFor } from "../tgcloud/lib/vault.js";
import { service } from "../tgcloud/lib/service.js";
const members = ["m1", "m2", "m3"];
function team() {
  let t = fresh("123", 1, "Test");
  for (let label of ["B", "C"]) op(t, { type: "member", label });
  return t;
}
const op = (t, a, uid = 1) =>
  mutate(t, uid, { op: "op" + t.rev, rev: t.rev, ...a }, 100, "token");
function order(t, gross, more = {}) {
  op(t, {
    type: "save",
    data: { currency: "USD", title: "O", people: members, gross, ...more },
  });
  let id = t.orders.at(-1).id;
  op(t, { type: "done", id });
  return id;
}
test("Persian input and two pricing scales", () => {
  assert.equal(amount("۱٬۲۰۰٬۰۰۰", "IRT"), 1200000);
  assert.equal(quantity("۶٫۵ mil"), 6500000);
  assert.equal(
    quote({
      currency: "IRT",
      lines: [{ qty: "10000K", unit: 1000, price: "480" }],
      people: [...members, "m4"],
    }).shares.m1,
    1200000,
  );
  assert.equal(
    quote({
      currency: "USD",
      lines: [{ qty: "2M", unit: 1000000, price: "3.97575" }],
      people: members,
    }).gross,
    795,
  );
  assert.match(calculate("/calc 21 USD 4"), /5.25/);
  assert.match(calculate("/calc 150 EUR 3 5%"), /47.50/);
});
test("receipt pooled cents and alignment", () => {
  assert.deepEqual(allocate(1001, [2, 1, 2]), [401, 200, 400]);
  for (let i = 0; i < 2000; i++)
    assert.equal(
      allocate(i, [432, 32, 1, 6]).reduce((a, b) => a + b),
      i,
    );
  assert.throws(() =>
    receipt(5800, "USD", "EUR", {
      source: 58,
      before: 47,
      fee: 0.51,
      net: 46.4,
    }),
  );
});
test("fee handling and exact rates", () => {
  let fee = { value: "0.63", currency: "EUR", rate: 120000 };
  assert.equal(charges(1200000, "IRT", [fee]).net, 1124400);
  assert.equal(
    charges(1200000, "IRT", [{ ...fee, mode: "included" }]).net,
    1200000,
  );
  assert.equal(
    charges(1200000, "IRT", [{ ...fee, mode: "sender" }], true).total,
    1275600,
  );
  assert.equal(convert(1200000, "IRT", "IRR"), 12000000);
  assert.throws(() => convert(1, "USD", "EUR", "0"));
  assert.throws(() => amount("-12", "USD"));
});
test("mixed order, manual shares and remainder", () => {
  let q = quote({
    gross: "30",
    currency: "USD",
    people: members,
    split: "lines",
    lines: [
      { basis: "percent", price: 40, people: ["m1"] },
      { basis: "percent", price: 60, people: ["m2", "m3"] },
    ],
    fees: [{ percent: true, value: 10 }],
  });
  assert.deepEqual(q.shares, { m1: 1080, m2: 810, m3: 810 });
  assert.equal(
    quote({
      currency: "USD",
      people: members,
      gross: "21",
      split: "hold",
      fixed: { m2: "6" },
    }).remaining,
    1500,
  );
});
test("one withdrawal for three orders, manual exception, older liability", () => {
  let t = team(),
    ids = [
      order(t, 21, { fixed: { m2: 6 } }),
      order(t, 30, { fees: [{ value: 15 }] }),
      order(t, 7, { people: ["m1", "m2"] }),
    ];
  assert.equal(view(t, 1).orders[0].left.m2, 0);
  let r = {
    source: 58,
    to: "EUR",
    net: 46.4,
    before: 47,
    fee: 0.6,
    basis: "gross",
  };
  op(t, { type: "collect", ids, receipt: r });
  let sum = t.orders.reduce((v, o) => v + o.final.m2, 0);
  assert.equal(sum, 1160);
  assert.equal(receipt(1600, "USD", "EUR", r) + sum, 2440);
  let old = order(t, 16, { people: ["m2"] });
  op(t, { type: "collect", ids: [old] });
  let data = {
    member: "m2",
    from: "EUR",
    to: "EUR",
    method: "manual",
    ids,
    additional: [old],
  };
  assert.equal(op(t, { type: "previewPay", ...data }).net, 2440);
  op(t, { type: "pay", ...data });
  assert.ok(view(t, 1).orders.every((o) => o.left.m2 === 0));
});
test("partial, double click, stale client, reversal and owner authorization", () => {
  let t = team(),
    id = order(t, 60);
  op(t, { type: "collect", ids: [id] });
  let a = {
    type: "pay",
    member: "m2",
    value: 7,
    from: "USD",
    to: "USD",
    method: "cash",
    op: "stable",
    rev: t.rev,
  };
  op(t, a);
  op(t, a);
  assert.equal(t.events.length, 1);
  assert.equal(view(t, 1).orders[0].left.m2, 1300);
  assert.throws(() => op(t, { ...a, op: "retry" }));
  op(t, { type: "reverse", reason: "correction", id: t.events[0].id });
  assert.equal(view(t, 1).orders[0].left.m2, 2000);
  assert.throws(() => view(t, 99));
  op(t, { type: "invite", member: "m2" });
  join(t, 2, "token", "B", 101);
  assert.throws(() => view(t, 2));
  op(t, { type: "approve", request: t.requests[0].id, accept: true });
  let v = view(t, 2);
  assert.equal(v.orders[0].net, undefined);
  assert.equal(v.orders[0].shares.m1, undefined);
  assert.throws(() => op(t, { ...a, rev: t.rev }, 2));
});
test("vault authenticates record key and version", () => {
  const key = "ab".repeat(32),
    nonce = "03".repeat(24),
    id = keyFor(key, "test"),
    data = { text: "پرداخت 🔑" };
  let encrypted = lock(key, id, nonce, data);
  assert.deepEqual(unlock(key, id, encrypted), data);
  assert.throws(() => unlock(key, id + "2", encrypted));
});
test("compare and swap rejects a racing second write", async () => {
  let db = new Map(),
    storage = {
      personal: () => "a".repeat(24),
      read: async (k) => structuredClone(db.get(k) || { version: 0 }),
      write: async (k, v, value) => {
        assert.equal(db.get(k)?.version || 0, v);
        db.set(k, { version: v + 1, value });
      },
    };
  await service(storage, 1, { type: "get" });
  let result = await Promise.allSettled(
    [1, 2].map((i) =>
      service(storage, 1, {
        type: "member",
        label: "B",
        op: String(i),
        rev: 0,
      }),
    ),
  );
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
});
