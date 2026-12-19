import { splitMessage } from "./split.js";
import { service } from "./service.js";
import { fmt, amount, check, convert, quote, latin } from "./money.js";
const help =
  "Split an order in seconds.\n\nSend three numbers: millions, price per million, people.\n\n7m 4.46 6\n\nAdd a fee at the end if needed: 7m 4.46 6 5%\n\nFor time or cash contributions, tap Split an order.";
const guide =
  "Orders.Dot  •  Team ledger\n\nSplit a payment four ways\n/calc 21 USD 4\nPercentage or fixed fee\n/calc 150 EUR 3 5%\n/calc 150 EUR 3 2.5\nConvert at a custom rate\n/fx 12 USD IRT 100000\n\n/members List members\n/new 21 USD m1,m2=6,m3\n/done o4 Mark delivered\n/balance Balances\n/orders Orders\n/add o2 300K Log contribution\n/pay m2 USD 5 Preview payment\n\nOpen the dashboard to manage orders, payouts and your team.";
export function calculate(text) {
  let [, value, c, count, fee = "0"] = latin(text).split(/\s+/);
  c = c?.toUpperCase();
  if (text.startsWith("/fx")) {
    let to = count?.toUpperCase();
    return fmt(convert(amount(value, c), c, to, fee), to) + " " + to;
  }
  check(
    Number.isInteger(+count) && +count >= 1 && +count <= 100,
    "Choose between 1 and 100 people",
  );
  const people = Array.from({ length: +count }, (_, i) => "m" + i);
  let q = quote({
    gross: value,
    currency: c,
    people,
    fees: [{ percent: fee.endsWith("%"), value: fee.replace(/%$/, "") }],
  });
  return (
    "Net " +
    fmt(q.net, c) +
    " " +
    c +
    "\n" +
    [...new Set(Object.values(q.shares))]
      .map(
        (n) =>
          Object.values(q.shares).filter((s) => s === n).length +
          " people × " +
          fmt(n, c) +
          " " +
          c,
      )
      .join("\n")
  );
}
export async function chat(api, store, user, text, op, botId) {
  let uid = user.id,
    cmd = text.split(" ")[0],
    call = (a) => service(store, uid, a, user);
  let home = "https://app" + botId + ".tgcloud.ai/";
  let kb = [
    [{ text: "Split an order", web_app: { url: home } }],
    [
      { text: "Balances", callback_data: "balance" },
      { text: "Orders", callback_data: "orders" },
    ],
    [{ text: "Quick guide", callback_data: "help" }],
  ];
  const send = (s, keys = kb) =>
    api.sendMessage({
      chat_id: uid,
      text: s.slice(0, 4000),
      reply_markup: { inline_keyboard: keys },
    });
  try {
    if (cmd === "/help") return await send(guide);
    if (
      cmd === "/run" ||
      /^\d+(?:[.,]\d+)?(?:m|mil|k)?\s+\d/i.test(latin(text))
    )
      return await send(splitMessage(text));
    if (cmd === "/calc" || cmd === "/fx") return await send(calculate(text));
    if (cmd === "/privacy")
      return await send(
        "Your team ledger stores names, linked IDs, orders and payment history. Never enter card details or passwords. Use /delete to request deletion. Exchange rates are fetched without team information.",
      );
    if (text.startsWith("/start join_")) {
      await call({
        type: "join",
        code: text.slice(12),
        label: user.first_name || "Member",
      });
      return await send(
        "Request sent. After approval, open Split an order and choose the team at the top.",
      );
    }
    if (
      ![
        "/members",
        "/new",
        "/saveOrder",
        "/done",
        "/balance",
        "/orders",
        "/add",
        "/pay",
        "/confirm",
        "/delete",
      ].includes(cmd)
    )
      return await send(help);
    let t = await call({ type: "get" });
    let [, id, c, v, rev, team] = latin(text).split(/\s+/);
    if (cmd === "/members")
      return await send(
        t.title +
          "\n" +
          t.members.map((m) => m.id + " · " + m.label).join("\n"),
      );
    if (cmd === "/done") {
      await call({ type: "done", team: t.id, id, op, rev: t.rev });
      return await send(
        "Delivery saved. The owner must confirm receipt separately.",
      );
    }
    if (cmd === "/new") {
      check(t.owner || t.rights.includes("create"), "You cannot create orders");
      check(v && c, "Example /new 21 USD m1,m2=6,m3");
      let people = [],
        fixed = {};
      for (const token of v.split(/,(?=m\d+)/)) {
        let [member, value, ...tail] = token.split("=");
        check(
          !tail.length && t.members.some((m) => m.id === member),
          "Look up member IDs with /members first",
        );
        people.push(member);
        if (value) fixed[member] = value;
      }
      const data = {
        title: latin(text).split(/\s+/).slice(4).join(" ") || "Quick order",
        currency: c.toUpperCase(),
        gross: id,
        people,
        fixed,
        split: "equal",
      };
      const q = quote(data);
      const nonce = (await store.random()).slice(0, 12);
      const path = "pending/" + uid;
      const old = await store.read(path);
      await store.write(path, old.version, {
        data,
        nonce,
        team: t.id,
        rev: t.rev,
        until: Date.now() + 900000,
      });
      return await send(
        t.title +
          " · " +
          data.title +
          "\n" +
          people
            .map(
              (m) =>
                t.members.find((x) => x.id === m).label +
                " · " +
                fmt(q.shares[m], data.currency) +
                " " +
                data.currency,
            )
            .join("\n"),
        [[{ text: "Save order", callback_data: "saveOrder " + nonce }], ...kb],
      );
    }
    if (cmd === "/saveOrder") {
      const pending = (await store.read("pending/" + uid)).value;
      check(
        pending?.nonce === id &&
          pending.team === t.id &&
          pending.until > Date.now() &&
          pending.rev === t.rev,
        "Preview expired",
      );
      const r = await call({
        type: "save",
        team: t.id,
        op,
        rev: t.rev,
        data: pending.data,
      });
      return await send("Order saved · " + r.state.orders.at(-1).id);
    }
    if (cmd === "/delete") {
      const record = "privacy/requests";
      const prior = await store.read(record);
      await store.write(record, prior.version, {
        ...prior.value,
        [uid]: Date.now(),
      });
      return await send(
        "Deletion requested. Use your Telegram ID as a reference. Contact the bot operator privately to follow up.\n" +
          uid,
      );
    }
    if (cmd === "/add") {
      await call({ type: "addCash", team: t.id, id, value: c, rev: t.rev, op });
      const next = (await call({ type: "get", team: t.id })).orders.find(
        (x) => x.id === id,
      );
      return await send(
        "Contribution saved. Total " +
          next.progress +
          " of " +
          next.target +
          " · Remaining " +
          (next.target - next.progress),
      );
    }
    if (cmd === "/pay" || cmd === "/confirm") {
      v = v?.replace(",", ".");
      check(
        /^m\d+$/.test(id) && /^\d{1,12}(\.\d{1,2})?$/.test(v) && v.length < 15,
        "Example /pay m2 USD 5",
      );
      let a = {
        type: "previewPay",
        member: id,
        from: c,
        to: c,
        value: v,
        method: "Manual payment",
        team: t.id,
        op,
        rev: t.rev,
      };
      if (cmd === "/confirm") {
        check(t.rev === Number(rev) && team === t.id, "Preview expired");
        await call({ ...a, type: "pay" });
        return await send(
          t.owner ? "Payment recorded." : "Awaiting confirmation.",
        );
      }
      let p = await call(a);
      let data = ["confirm", id, c, v, t.rev, t.id].join(" ");
      check(data.length <= 64);
      return await send(
        t.members.find((m) => m.id === id).label +
          " · " +
          fmt(p.base, c) +
          " " +
          c +
          "\nRemaining balance " +
          fmt(p.after, c) +
          " " +
          c,
        [[{ text: "I paid this amount", callback_data: data }], ...kb],
      );
    }
    if (cmd === "/orders")
      return await send(
        t.title +
          "\n" +
          (t.orders
            .slice(-20)
            .reverse()
            .map(
              (o) =>
                o.id +
                " · " +
                o.title +
                " · " +
                {
                  open: "Open",
                  done: "Awaiting receipt",
                  received: "Received",
                  cancelled: "Cancelled",
                }[o.status],
            )
            .join("\n") || "No orders yet."),
      );
    const label = (id) => t.members.find((m) => m.id === id)?.label || id;
    const lines = t.pairs.map(
      (r) =>
        label(r.payer) +
        " → " +
        label(r.member) +
        " · " +
        fmt(r.total, r.c) +
        " " +
        r.c +
        (r.available !== r.total
          ? " (available " + fmt(r.available, r.c) + ")"
          : ""),
    );
    for (let e of t.events.filter((x) => x.pending && !x.reversed))
      lines.push(
        "Pending · " +
          label(e.payer) +
          " → " +
          label(e.member) +
          " · " +
          fmt(e.net, e.to) +
          " " +
          e.to,
      );
    return await send(
      t.title + "\n" + (lines.join("\n") || "No outstanding balances."),
    );
  } catch (e) {
    return send(
      e.publicMessage ? e.message : "Unable to complete this request.",
    );
  }
}
