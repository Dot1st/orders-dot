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
    .filter((e) => e.member === id && !e.reversed)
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
    .filter((o) => owner || o.data.people.includes(me.id) || o.by === me.id)
    .map((o) => {
      const own = o.data.people.includes(me.id),
        editable =
          o.by === me.id &&
          (owner || permissions(me).includes("edit")) &&
          o.status === "open";
      let out = {
        id: o.id,
        title: o.data.title,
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
      if (editable) out.data = o.data;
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
    events: t.events
      .filter((e) => owner || e.member === me.id)
      .map((e) =>
        owner
          ? e
          : {
              id: e.id,
              at: e.at,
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
  let selected = t.orders.filter(
    (o) =>
      o.currency === a.from &&
      balance(t, o, a.member) > 0 &&
      (!a.ids?.length || a.ids.includes(o.id)),
  );
  check(selected.length, "No outstanding balance");
  if (a.ids?.length)
    check(selected.length === a.ids.length, "Balances changed");
  let cap = selected.reduce((v, o) => v + balance(t, o, a.member), 0);
  let base = a.value ? amount(a.value, a.from) : cap;
  check(
    base > 0 && base <= cap && Number.isSafeInteger(cap),
    "Amount exceeds the balance",
  );
  let left = base,
    parts = [];
  for (let o of selected) {
    if (!left) break;
    let value = Math.min(balance(t, o, a.member), left);
    parts.push({ order: o.id, value });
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
        value = balance(t, old, a.member);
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
      parts.push({ order: id, value });
    }
  }
  check(Number.isSafeInteger(converted));
  const result = charges(converted, a.to, a.fees, true);
  check(result.net > 0, "The payout must be positive");
  return {
    from: a.from,
    to: a.to,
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
  if (a.type === "previewPay" || a.type === "previewCollect") {
    check(owner);
    return a.type === "previewPay" ? payout(t, a) : collection(t, a);
  }
  check(typeof a.type === "string");
  check(typeof a.op === "string" && a.op.length > 0 && a.op.length <= 90);
  if (t.ops.includes(uid + "/" + a.op)) return { duplicate: true };
  check(a.rev === t.rev, "This ledger changed. Refresh and review it");
  if (a.type === "groupInvite") {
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
      o ? can("edit") && o.status === "open" && o.by === me.id : can("create"),
      "You cannot change this order",
    );
    let d = a.data;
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
    if (!owner)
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
    check(
      [...Object.keys(o.progress), ...Object.keys(o.minutes || {})].every(
        (id) => d.people.includes(id),
      ) && Object.values(o.progress).reduce((x, y) => x + y, 0) <= target,
      "Contributions conflict with these changes",
    );
    Object.assign(o, { data: d, calc, target, currency: d.currency });
    recalculate(o);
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
    check(owner || a.type === "allocate", "Only the owner can do this");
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
        let rows = collection(t, a);
        for (let row of rows) {
          let o = find(t.orders, row.id);
          Object.assign(o, {
            status: "received",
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
      case "pay": {
        let e = payout(t, a);
        t.events.push({ ...e, id: next("p"), at: now });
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
