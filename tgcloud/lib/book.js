import { netBook, netLimit } from "./net.js";
import {
  check,
  amount,
  fmt,
  quote,
  charges,
  allocate,
  convert,
  quantity,
  receipt,
  scale,
} from "./money.js";
export function name(s) {
  check(
    typeof s === "string" && s.trim().length && s.length <= 80,
    "Enter a name",
  );
  return s.trim();
}
export function fresh(id, owner, title) {
  return {
    id,
    title: name(title),
    owner,
    rev: 0,
    seq: 1,
    members: [{ id: "m1", label: "Me", uid: owner, rights: [] }],
    orders: [],
    events: [],
    invites: [],
    requests: [],
    visible: [],
    ops: [],
  };
}
const find = (list, id) => {
  let item = list.find((x) => x.id === id);
  check(item, "Entry not found");
  return item;
};
export function actor(t, uid) {
  let member = t.members.find((m) => m.uid === uid);
  check(member && uid, "Access denied");
  return member;
}
export function balance(t, o, id) {
  let payments = t.events
    .filter((e) => e.member === id && !e.reversed && !e.pending)
    .flatMap((e) => e.parts)
    .filter((p) => p.order === o.id);
  return o.status === "received"
    ? (o.final[id] || 0) - payments.reduce((a, p) => a + p.value, 0)
    : 0;
}

const defaultRights = ["create", "edit", "done", "cancel"];
function permissions(m) {
  return m.customRights || m.rights?.length ? m.rights : defaultRights;
}
function recalculate(o) {
  const mode = o.data.split;
  if (!["liveCash", "liveTime"].includes(mode)) return;
  const values = mode === "liveTime" ? o.minutes : o.progress;
  const weights = o.data.people.map((id) => values?.[id] || 0);
  const amounts = weights.some(Boolean)
    ? allocate(o.calc.net, weights)
    : weights;
  o.calc.shares = Object.fromEntries(
    o.data.people.map((id, i) => [id, amounts[i]]),
  );
  o.calc.remaining = weights.some(Boolean) ? 0 : o.calc.net;
}
export function view(t, uid) {
  let me = actor(t, uid),
    owner = t.owner === uid;
  let visible = (k) => owner || t.visible.includes(k);
  const members = t.members.map((m) => ({
    id: m.id,
    label: m.profile || m.label,
    telegramId: m.uid,
    isOwner: m.uid === t.owner,
    linked: !!m.uid,
    ...(owner ? { rights: permissions(m) } : {}),
  }));
  const orders = t.orders
    .filter(
      (o) =>
        o.status !== "deleted" &&
        (owner ||
          o.receiver === me.id ||
          o.data.people.includes(me.id) ||
          o.by === me.id),
    )
    .map((o) => {
      const own = o.data.people.includes(me.id),
        editable =
          ((owner || o.by === me.id) &&
            ["done", "received"].includes(o.status)) ||
          (o.status === "open" &&
            o.by === me.id &&
            (owner || permissions(me).includes("edit")));
      const collects = owner || o.receiver === me.id;
      let out = {
        id: o.id,
        title: o.data.title,
        receiver: o.receiver,
        canCollect: collects,
        status: o.status,
        currency: o.currency,
        original: o.data.currency,
        target: o.target,
        progress: Object.values(o.progress).reduce((a, b) => a + b, 0),
        created: o.created,
        received: o.received,
        editable,
        canManage: me.id === o.by,
        creator: o.by,
        split: o.data.split || "equal",
        participants: o.data.people,
        cashBy: o.progress,
        minutesBy: o.minutes || {},
        logs: (o.logs || []).slice(-50),
        own,
      };
      if (own || owner) {
        let ids = visible("others") ? o.data.people : [me.id];
        out.shares = Object.fromEntries(
          ids.map((id) => [id, (o.final || o.calc.shares)[id]]),
        );
        out.left = Object.fromEntries(ids.map((id) => [id, balance(t, o, id)]));
      }
      if (own || owner)
        for (let k of ["net", "gross", "fees"])
          if (visible(k))
            out[k] =
              k === "fees"
                ? o.calc.fees.map(({ label, cost, mode }) => ({
                    label,
                    cost,
                    mode,
                  }))
                : o.calc[k];
      if (editable) out.data = { ...o.data, receiver: o.receiver };
      if (collects) {
        out.gross = o.calc.gross;
        out.receipt = o.receipt;
      }
      if (editable && o.status === "received") {
        out.receipt = o.receipt;
        out.shares = o.final;
      }
      if (o.by === me.id) out.unassigned = o.unassigned;
      if (owner)
        Object.assign(out, {
          progressBy: o.progress,
          remaining: o.calc.remaining,
          receipt: o.receipt,
          unassigned: o.unassigned,
          excluded: o.excluded,
        });
      return out;
    });
  return {
    id: t.id,
    title: t.title,
    rev: t.rev,
    owner,
    me: me.id,
    rights: permissions(me),
    visible: t.visible,
    members,
    orders,
    epoch: t.epoch || 0,
    pairs: netBook(t).filter(
      (r) => owner || [r.payer, r.member].includes(me.id),
    ),
    audit: (t.audit || [])
      .filter((x) => owner || x.by === me.id || x.people.includes(me.id))
      .map(({ people, ...x }) => x),
    events: t.events
      .filter((e) => owner || e.member === me.id || e.payer === me.id)
      .map((e) =>
        owner
          ? e
          : {
              id: e.id,
              at: e.at,
              payer: e.payer,
              pending: e.pending,
              confirmedBy: e.confirmedBy,
              confirmedAt: e.confirmedAt,
              method: e.method,
              rate: e.rate,
              source: e.source,
              total: e.total,
              fees: e.fees,
              additional: e.additional,
              member: e.member,
              from: e.from,
              to: e.to,
              base: e.base,
              net: e.net,
              reversed: e.reversed,
              parts: e.parts,
            },
      ),
    requests: owner ? t.requests : [],
  };
}
function collection(t, a) {
  let rows = a.ids.map((id) => find(t.orders, id));
  check(
    rows.length &&
      new Set(a.ids).size === rows.length &&
      rows.every(
        (o) => o.status === "done" && o.data.currency === rows[0].data.currency,
      ),
    "Choose delivered orders in the same currency",
  );
  let r = a.receipt,
    from = rows[0].data.currency,
    to = r ? r.to : from;
  let weights = rows.flatMap((o) => [
    ...Object.values(o.calc.shares),
    o.calc.remaining,
    o.calc.gross - o.calc.net,
  ]);
  let total = rows.reduce((s, o) => s + o.calc.gross, 0);
  let values = rows.flatMap((o) => [
    ...Object.values(o.calc.shares),
    o.calc.remaining,
    0,
  ]);
  if (r) {
    check(typeof r.source === "string" || typeof r.source === "number");
    check(!r.fee || r.before, "Enter the amount before fees");
    check(r.basis === "gross" || r.basis === "net");
    if (r.basis === "net") {
      weights = values;
      total = rows.reduce((s, o) => s + o.calc.net, 0);
    }
    check(
      total === amount(r.source, from),
      "The selected total must match your withdrawal",
    );
    values = allocate(receipt(total, from, to, r), weights);
  }
  let index = 0;
  return rows.map((o) => {
    let shares = Object.fromEntries(
      Object.keys(o.calc.shares).map((id) => [id, values[index++]]),
    );
    return {
      id: o.id,
      currency: to,
      shares,
      unassigned: values[index++],
      excluded: values[index++],
    };
  });
}
export function payout(t, a) {
  find(t.members, a.member);
  scale(a.from);
  scale(a.to);
  const payer = a.payer || t.members.find((m) => m.uid === t.owner).id;
  const debt = netLimit(t, payer, a.member, a.from);
  check(debt?.available, "No payable balance for this pair");
  const selected = debt.items
    .filter((x) => x.value > 0 && (!a.ids?.length || a.ids.includes(x.id)))
    .map((x) => ({ ...find(t.orders, x.id), due: x.value }));
  if (a.ids?.length)
    check(selected.length === a.ids.length, "Balances changed");
  const cap = Math.min(
    debt.available,
    selected.reduce((sum, o) => sum + o.due, 0),
  );
  let base = a.value ? amount(a.value, a.from) : cap;
  check(
    base > 0 && base <= cap && Number.isSafeInteger(cap),
    "Amount exceeds the balance",
  );
  let left = base,
    parts = [];
  for (let o of selected) {
    if (!left) break;
    let value = Math.min(o.due, left);
    parts.push({ order: o.id, value, currency: a.from });
    left -= value;
  }
  let converted = a.ratio
    ? receipt(base, a.from, a.to, a.ratio)
    : convert(base, a.from, a.to, a.rate);
  let additional = [];
  if (a.additional?.length) {
    check(
      a.from === a.to &&
        Array.isArray(a.additional) &&
        new Set(a.additional).size === a.additional.length,
    );
    for (const id of a.additional) {
      const old = find(t.orders, id),
        value = netLimit(t, payer, a.member, old.currency)?.items.find(
          (x) => x.id === id,
        )?.value;
      const limit = netLimit(t, payer, a.member, old.currency)?.available || 0;
      check(
        value +
          additional
            .filter((x) => x.from === old.currency)
            .reduce((s, x) => s + x.value, 0) <=
          limit,
        "Prior balance already covered",
      );
      check(value > 0 && old.currency !== a.to, "Previous balance changed");
      const ref = selected.find(
        (o) =>
          o.receipt &&
          o.data.currency === old.currency &&
          o.receipt.to === a.to,
      );
      check(
        ref &&
          selected.every(
            (o) => JSON.stringify(o.receipt) === JSON.stringify(ref.receipt),
          ),
        "Select one withdrawal",
      );
      const convertedOld = receipt(
        value,
        old.currency,
        a.to,
        ref.receipt,
        true,
      );
      additional.push({
        order: id,
        from: old.currency,
        value,
        converted: convertedOld,
        receipt: ref.receipt,
      });
      converted += convertedOld;
      parts.push({ order: id, value, currency: old.currency });
    }
  }
  check(Number.isSafeInteger(converted));
  const result = charges(converted, a.to, a.fees, true);
  check(result.net > 0, "The payout must be positive");
  return {
    from: a.from,
    to: a.to,
    payer,
    member: a.member,
    method: name(a.method),
    base,
    parts,
    converted,
    additional,
    ...result,
    after: cap - base,
    rate: a.rate,
    source: a.source,
    ratio: a.ratio,
  };
}
export function mutate(t, uid, a, now = Date.now(), token = "") {
  let me = actor(t, uid),
    owner = t.owner === uid;
  let can = (key) => owner || permissions(me).includes(key);
  let next = (prefix) => prefix + ++t.seq;

  const asPayer = () => {
    const payer = a.payer || me.id;
    check(
      owner || payer === me.id,
      "Only the payer or owner can report payment",
    );
    return payout(t, { ...a, payer });
  };
  const asCollector = () => {
    check(Array.isArray(a.ids) && a.ids.length);
    const receiver = find(t.orders, a.ids[0]).receiver;
    check(
      receiver && a.ids.every((id) => find(t.orders, id).receiver === receiver),
      "Select orders with the same receiver. Set missing receivers first.",
    );
    check(
      owner || receiver === me.id,
      "Only the receiver or owner can confirm",
    );
    return collection(t, a);
  };
  if (a.type === "previewPay") return asPayer();
  if (a.type === "previewCollect") return asCollector();
  if (a.type === "previewChange") {
    check(["save", "deleteOrder", "undoReceipt"].includes(a.change));
    const tmp = JSON.parse(JSON.stringify(t));
    mutate(tmp, uid, { ...a, type: a.change, op: "preview-" + t.rev }, now);
    const before = netBook(t),
      after = netBook(tmp);
    const pairs = [...before, ...after].filter(
      (r) => owner || [r.payer, r.member].includes(me.id),
    );
    const diffs = [];
    for (const r of pairs) {
      const key = [r.payer, r.member].sort().join("/") + "/" + r.c;
      if (diffs.some((d) => d.key === key)) continue;
      const val = (rows) => {
        const x = rows.find(
          (y) => [y.payer, y.member].sort().join("/") + "/" + y.c === key,
        );
        return x ? (x.payer === r.payer ? x.total : -x.total) : 0;
      };
      if (val(before) !== val(after))
        diffs.push({
          key,
          payer: r.payer,
          member: r.member,
          c: r.c,
          before: val(before),
          after: val(after),
        });
    }
    const o = find(tmp.orders, a.id);
    return {
      diffs,
      final: o.status === "received" ? o.final : null,
      currency: o.currency,
      pending: t.events.some(
        (e) =>
          e.pending && !e.reversed && e.parts.some((p) => p.order === a.id),
      ),
    };
  }
  function audit(o, kind) {
    (t.audit ??= []).push({
      kind,
      order: o.id,
      title: o.data.title,
      by: me.id,
      people: [...o.data.people, o.receiver],
      at: now,
    });
  }
  check(typeof a.type === "string");
  check(typeof a.op === "string" && a.op.length > 0 && a.op.length <= 90);
  if (t.ops.includes(uid + "/" + a.op)) return { duplicate: true };
  check(a.rev === t.rev, "This ledger changed. Refresh and review it");
  if (["deleteOrder", "undoReceipt"].includes(a.type)) {
    const o = find(t.orders, a.id);
    check((owner || o.by === me.id) && o.status !== "deleted", "Not allowed");
    check(a.type === "deleteOrder" || o.status === "received");
    if (!o.receiver && o.status === "received")
      check(
        owner && a.receiver && find(t.members, a.receiver),
        "Confirm the previous receiver first",
      );
    if (!o.receiver) o.receiver = a.receiver || o.by;
    for (const e of t.events)
      if (!e.payer && e.parts.some((p) => p.order === o.id))
        e.payer = t.members.find((m) => m.uid === t.owner).id;
    audit(o, a.type);
    o.status = a.type === "deleteOrder" ? "deleted" : "done";
    if (o.status === "done") {
      delete o.final;
      delete o.received;
      delete o.receipt;
      delete o.unassigned;
      o.currency = o.data.currency;
    }
  } else if (a.type === "confirmPayment") {
    let e = find(t.events, a.id);
    check(
      e.pending && !e.reversed && (owner || me.id === e.member),
      "Payment unavailable",
    );
    e.pending = false;
    e.confirmedBy = me.id;
    e.confirmedAt = now;
  } else if (a.type === "pay") {
    const e = asPayer();
    const pending = !owner || a.pending === true;

    t.events.push({
      ...e,
      id: next("p"),
      at: now,
      reportedBy: me.id,
      pending,
      ...(!pending ? { confirmedBy: me.id, confirmedAt: now } : {}),
    });
  } else if (a.type === "groupInvite") {
    check(token);
    t.invites = t.invites.filter((i) => i.until > now && i.issuer !== me.id);
    t.invites.push({
      token,
      member: null,
      issuer: me.id,
      until: now + 86400000,
    });
  } else if (a.type === "save") {
    let o = a.id ? find(t.orders, a.id) : null;
    check(
      o
        ? o.status === "open"
          ? can("edit") && o.by === me.id
          : ["done", "received"].includes(o.status) && (owner || o.by === me.id)
        : can("create"),
      "You cannot change this order",
    );
    let d = a.data;
    const receiver = d.receiver || o?.receiver || o?.by || me.id;
    find(t.members, receiver);
    if (o?.status === "received" && !o.receiver)
      check(owner, "The owner must verify the legacy receiver first");
    const created = !o;
    if (o) audit(o, "edit");

    name(d.title);
    if (a.aliases) {
      check(
        owner &&
          !o &&
          Array.isArray(a.aliases) &&
          a.aliases.length === d.people.length &&
          a.aliases.length <= 100,
      );
      let fixed = {};
      let people = a.aliases.map((entry, i) => {
        let member = entry.id ? find(t.members, entry.id) : null;
        if (!member) {
          const label = name(entry.label);
          check(
            !t.members.some(
              (m) => m.label.toLowerCase() === label.toLowerCase(),
            ),
            "Name already exists. Select that member instead.",
          );
          member = { id: next("m"), label, rights: [] };
          t.members.push(member);
        }
        if (d.fixed?.[d.people[i]] != null)
          fixed[member.id] = d.fixed[d.people[i]];
        return member.id;
      });
      d = { ...d, people, fixed };
    }
    check(
      [
        "equal",
        "lines",
        "hold",
        "manual",
        "liveCash",
        "liveTime",
        undefined,
      ].includes(d.split),
    );
    check(d.people.every((id) => t.members.some((m) => m.id === id)));
    if (!owner && created)
      check(d.people.includes(me.id), "Include yourself in the order");
    let calc = quote(d),
      target = d.target ? quantity(d.target) : 0;
    if (d.split === "liveCash") check(target > 0, "Set a cash target first");
    if (!o) {
      o = {
        id: next("o"),
        by: me.id,
        status: "open",
        progress: {},
        created: now,
      };
      t.orders.push(o);
    }

    if (created && a.initial) {
      for (const [i, id] of d.people.entries()) {
        const row = a.initial[i];
        if (!row) continue;
        for (const kind of ["cash", "minutes"]) {
          if (!row[kind] || row[kind] === "0") continue;
          const total = quantity(row[kind]);
          if (kind === "minutes") check(total <= 525600);
          const dest = kind === "cash" ? o.progress : (o.minutes ??= {});
          dest[id] = total;
          (o.logs ??= []).push({
            member: id,
            kind,
            before: 0,
            total,
            at: now,
            by: me.id,
          });
        }
      }
    }
    for (const map of [o.progress, o.minutes || {}])
      for (const id of Object.keys(map))
        if (!d.people.includes(id)) delete map[id];
    check(
      Object.values(o.progress).reduce((x, y) => x + y, 0) <= target,
      "Contributions exceed target",
    );
    const old = o.calc;
    const received = o.status === "received";
    if (received) {
      check(
        o.data.currency === d.currency,
        "Undo receipt before changing currency",
      );
      for (const e of t.events)
        if (!e.payer && e.parts.some((p) => p.order === o.id))
          e.payer = t.members.find((m) => m.uid === t.owner).id;
    }
    Object.assign(o, { data: d, receiver, calc, target });
    recalculate(o);
    if (!received) o.currency = d.currency;
    else {
      if (d.split === "liveCash")
        check(
          Object.values(o.progress).reduce((x, y) => x + y, 0) === target,
          "Cash must match target",
        );
      if (d.split === "liveTime")
        check(Object.values(o.minutes || {}).some(Boolean), "No time recorded");
      if (
        JSON.stringify(old.shares) !== JSON.stringify(calc.shares) ||
        old.net !== calc.net ||
        old.gross !== calc.gross
      ) {
        const amounts = [...Object.values(calc.shares), calc.remaining];
        let total = calc.net;
        if (o.receipt) {
          const locked =
            Object.values(o.final).reduce((a, b) => a + b, 0) +
            (o.unassigned || 0);
          total =
            old.net === calc.net
              ? locked
              : receipt(calc.net, d.currency, o.currency, o.receipt, true);
        }
        const values = total ? allocate(total, amounts) : amounts;
        o.unassigned = values.at(-1);
        o.final = Object.fromEntries(
          Object.keys(calc.shares).map((id, i) => [id, values[i]]),
        );
      }
    }
  } else if (["done", "cancel", "addCash", "logTime"].includes(a.type)) {
    const o = find(t.orders, a.id);
    check(o.status === "open", "This order is closed");
    if (a.type === "addCash" || a.type === "logTime") {
      const id = me.id,
        time = a.type === "logTime";
      check(!a.member || a.member === id, "Only log your own work");
      check(o.data.people.includes(id), "You are not on this order");
      const values = time ? (o.minutes ??= {}) : o.progress;
      if (time) check(/^\d+$/.test(String(a.value)), "Use whole minutes");
      const n = a.replace && String(a.value) === "0" ? 0 : quantity(a.value);
      const previous = values[id] || 0,
        nextValue = a.replace ? n : previous + n;
      check(Number.isSafeInteger(nextValue));
      if (time) check(nextValue <= 525600, "Check the number of minutes");
      else
        check(
          o.target &&
            Object.values(values).reduce((x, y) => x + y, 0) -
              previous +
              nextValue <=
              o.target,
          "This exceeds the cash target",
        );
      values[id] = nextValue;
      (o.logs ??= []).push({
        member: id,
        kind: time ? "minutes" : "cash",
        before: previous,
        total: nextValue,
        at: now,
      });
      recalculate(o);
    } else {
      check(
        can(a.type) && o.by === me.id,
        "Only the order creator can manage it",
      );
      if (a.type === "done") {
        if (o.data.split === "liveCash")
          check(
            Object.values(o.progress).reduce((x, y) => x + y, 0) === o.target,
            "Log the full target before delivery",
          );
        if (o.data.split === "liveTime")
          check(
            Object.values(o.minutes || {}).some(Boolean),
            "Log playing time before delivery",
          );
      }
      o.status = a.type === "done" ? "done" : "cancelled";
    }
  } else {
    check(
      owner || a.type === "allocate" || a.type === "collect",
      "Only the owner can do this",
    );
    switch (a.type) {
      case "member":
        t.members.push({ id: next("m"), label: name(a.label), rights: [] });
        break;
      case "access": {
        let m = find(t.members, a.member);
        check(m.uid !== uid);
        check(Array.isArray(a.rights) && Array.isArray(a.visible));
        m.rights = a.rights;
        m.customRights = true;
        t.visible = a.visible;
        break;
      }
      case "invite": {
        let m = find(t.members, a.member);
        check(!m.uid && token);
        t.invites = t.invites.filter((i) => i.member !== m.id && i.until > now);
        t.invites.push({ member: m.id, token, until: now + 86400000 });
        break;
      }
      case "approve": {
        const req = find(t.requests, a.request);
        if (a.accept) {
          check(!t.members.some((m) => m.uid === req.uid));
          let m;
          if (req.member || a.linkTo) {
            m = find(t.members, req.member || a.linkTo);
            check(!m.uid, "Member already linked");
          } else {
            m = { id: next("m"), label: req.label, rights: [] };
            t.members.push(m);
          }
          m.uid = req.uid;
          m.profile = req.label;
          t.invites = t.invites.filter((i) => i.member !== m.id);
          t.requests = t.requests.filter(
            (x) => x.member !== m.id && x.uid !== req.uid,
          );
        } else t.requests = t.requests.filter((x) => x.id !== req.id);
        break;
      }
      case "allocate": {
        const o = find(t.orders, a.id);
        check(
          o.status === "received" &&
            o.unassigned > 0 &&
            o.by === me.id &&
            can("edit"),
          "No remaining balance",
        );
        const entries = Object.entries(a.shares);
        check(entries.length > 0);
        for (let [member, value] of entries) {
          check(o.data.people.includes(member));
          const n = amount(value, o.currency);
          check(n > 0 && n <= o.unassigned, "Amount exceeds the remainder");
          o.unassigned -= n;
          o.final[member] += n;
        }
        break;
      }
      case "collect": {
        let rows = asCollector();
        const group = next("r");
        for (let row of rows) {
          let o = find(t.orders, row.id);
          Object.assign(o, {
            status: "received",
            group,
            confirmedBy: me.id,
            currency: row.currency,
            final: row.shares,
            receipt: a.receipt,
            unassigned: row.unassigned,
            excluded: row.excluded,
            received: now,
          });
        }
        break;
      }
      case "reverse": {
        let e = find(t.events, a.id);
        check(!e.reversed);
        e.reversed = { at: now, reason: name(a.reason) };
        break;
      }
      default:
        check(false);
    }
  }
  t.rev++;
  t.ops.push(uid + "/" + a.op);
  t.ops = t.ops.slice(-100);
  return {};
}
export function join(t, uid, token, label, now = Date.now()) {
  let i = t.invites.find((i) => i.token === token && i.until > now);
  check(
    i && !t.members.some((m) => m.uid === uid),
    "This invitation is invalid or expired",
  );
  check(
    !t.requests.some((r) => r.uid === uid),
    "Your request is already pending",
  );
  t.requests.push({
    id: "j" + ++t.seq,
    member: i.member,
    uid,
    label: name(label),
  });
  if (i.member) t.invites = t.invites.filter((x) => x !== i);
  t.rev++;
}
