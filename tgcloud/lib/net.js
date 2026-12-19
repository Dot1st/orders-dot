import { check } from "./money.js";
// A signed entry records who owes whom, independently of later edits to the order.
// Never offset different pairs, currencies, or unconfirmed payments.
export function netBook(t) {
  const pairs = new Map(),
    orders = new Map(t.orders.map((o) => [o.id, o]));
  function entry(from, to, c, n, id, pending = false) {
    if (!n || from === to || !from || !to) return;
    let [a, b] = [from, to].sort(),
      key = [a, b, c].join(":");
    if (!pairs.has(key))
      pairs.set(key, { a, b, c, net: 0, waiting: {}, items: new Map() });
    let r = pairs.get(key);
    if (pending) {
      r.waiting[to] = (r.waiting[to] || 0) + n;
      return;
    }
    let delta = from === a ? n : -n;
    r.net += delta;
    check(Number.isSafeInteger(r.net), "Balance out of range");
    r.items.set(id, (r.items.get(id) || 0) + delta);
  }
  for (let o of t.orders)
    if (o.status === "received" && o.receiver)
      for (let [id, value] of Object.entries(o.final))
        entry(o.receiver, id, o.currency, value, o.id);
  for (let e of t.events) {
    if (e.reversed) continue;
    for (let p of e.parts) {
      let o = orders.get(p.order);
      if (!e.payer && !o?.receiver) continue;
      const payer = e.payer || o.receiver;
      const currency =
        p.currency ||
        e.additional?.find((x) => x.order === p.order)?.from ||
        e.from;
      if (e.pending) entry(payer, e.member, currency, p.value, p.order, true);
      else entry(e.member, payer, currency, p.value, p.order);
    }
  }
  return [...pairs.values()]
    .filter((r) => r.net || Object.keys(r.waiting).length)
    .map((r) => {
      let payer = r.net >= 0 ? r.a : r.b,
        member = payer === r.a ? r.b : r.a;
      const total = Math.abs(r.net);
      const available = r.waiting[payer]
        ? 0
        : Math.max(0, total - (r.waiting[member] || 0));
      return {
        payer,
        member,
        c: r.c,
        total,
        available,
        items: [...r.items]
          .filter(([_, v]) => v)
          .map(([id, v]) => ({
            id,
            title: orders.get(id)?.data.title || id,
            value: payer === r.a ? v : -v,
          })),
      };
    });
}
export function netLimit(t, payer, member, c) {
  return netBook(t).find(
    (r) => r.payer === payer && r.member === member && r.c === c,
  );
}
