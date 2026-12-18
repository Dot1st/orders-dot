import { service } from "./service.js";
import { fmt, amount, check, convert, quote, latin } from "./money.js";
const help =
  "Orders.Dot  •  دفتر درآمد تیم\n\nمحاسبهٔ سریع برای چهار نفر\n/calc 21 USD 4\nبا کارمزد درصدی یا ثابت\n/calc 150 EUR 3 5%\n/calc 150 EUR 3 2.5\nتبدیل با نرخ دستی\n/fx 12 USD IRT 100000\n\n/balance ماندهٔ حساب‌ها\n/orders فهرست سفارش‌ها\n/add o2 300K ثبت آورده\n/pay m2 USD 5 پیش‌نمایش پرداخت\n\nبرای ثبت سفارش، تسویهٔ چندارزی و مدیریت تیم، داشبورد را باز کن.";
export function calculate(text) {
  let [, value, c, count, fee = "0"] = latin(text).split(/\s+/);
  c = c?.toUpperCase();
  if (text.startsWith("/fx")) {
    let to = count?.toUpperCase();
    return fmt(convert(amount(value, c), c, to, fee), to) + " " + to;
  }
  check(
    Number.isInteger(+count) && +count >= 1 && +count <= 100,
    "تعداد بین ۱ تا ۱۰۰ باشد",
  );
  const people = Array.from({ length: +count }, (_, i) => "m" + i);
  let q = quote({
    gross: value,
    currency: c,
    people,
    fees: [{ percent: fee.endsWith("%"), value: fee.replace(/%$/, "") }],
  });
  return (
    "خالص " +
    fmt(q.net, c) +
    " " +
    c +
    "\n" +
    [...new Set(Object.values(q.shares))]
      .map(
        (n) =>
          Object.values(q.shares).filter((s) => s === n).length +
          " نفر × " +
          fmt(n, c) +
          " " +
          c,
      )
      .join("\n")
  );
}
export async function chat(api, store, user, text, op, username) {
  let uid = user.id,
    cmd = text.split(" ")[0],
    call = (a) => service(store, uid, a);
  let home = "https://t.me/" + username + "?startapp";
  let kb = [
    [{ text: "داشبورد و سفارش جدید", url: home }],
    [
      { text: "مانده‌ها", callback_data: "balance" },
      { text: "سفارش‌ها", callback_data: "orders" },
    ],
    [{ text: "راهنما و محاسبه", callback_data: "help" }],
  ];
  const send = (s, keys = kb) =>
    api.sendMessage({
      chat_id: uid,
      text: s.slice(0, 4000),
      reply_markup: { inline_keyboard: keys },
    });
  try {
    if (cmd === "/calc" || cmd === "/fx") return await send(calculate(text));
    if (cmd === "/privacy")
      return await send(
        "دفتر هر تیم شامل نام‌های انتخابی، شناسهٔ اعضای متصل، سفارش‌ها و سابقهٔ تسویه است. اطلاعات کارت و رمز وارد نکنید. برای درخواست حذف داده از /delete استفاده کنید. نرخ مرجع بدون ارسال مشخصات تیم دریافت می‌شود.",
      );
    if (text.startsWith("/start join_")) {
      await call({
        type: "join",
        code: text.slice(12),
        label: user.first_name || "عضو",
      });
      return await send("درخواست برای تأیید مالک تیم ثبت شد.");
    }
    if (
      !["/balance", "/orders", "/add", "/pay", "/confirm", "/delete"].includes(
        cmd,
      )
    )
      return await send(help);
    let t = await call({ type: "get" });
    let [, id, c, v, rev, team] = latin(text).split(/\s+/);
    if (cmd === "/delete") {
      const record = "privacy/requests";
      const prior = await store.read(record);
      await store.write(record, prior.version, {
        ...prior.value,
        [uid]: Date.now(),
      });
      return await send(
        "درخواست حذف ثبت شد. کد پیگیری همان شناسهٔ تلگرام شماست. برای پیگیری خصوصی با گردانندهٔ این بات تماس بگیر.\n" +
          uid,
      );
    }
    if (cmd === "/add") {
      await call({ type: "addCash", team: t.id, id, value: c, rev: t.rev, op });
      return await send("آورده ثبت شد.");
    }
    if (cmd === "/pay" || cmd === "/confirm") {
      check(
        t.owner &&
          /^m\d+$/.test(id) &&
          /^\d{1,12}(\.\d{1,2})?$/.test(v) &&
          v.length < 15,
        "نمونه‌ٔ پرداخت /pay m2 USD 5",
      );
      let a = {
        type: "previewPay",
        member: id,
        from: c,
        to: c,
        value: v,
        method: "پرداخت دستی",
        team: t.id,
        op,
        rev: t.rev,
      };
      if (cmd === "/confirm") {
        check(t.rev === Number(rev) && team === t.id, "پیش‌نمایش منقضی شده");
        await call({ ...a, type: "pay" });
        return await send("پرداخت خارج از بات ثبت شد.");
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
          "\nمانده بعد از ثبت " +
          fmt(p.after, c) +
          " " +
          c,
        [[{ text: "پرداخت کرده‌ام، ثبت کن", callback_data: data }], ...kb],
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
                  open: "باز",
                  done: "منتظر وصول",
                  received: "وصول شده",
                  cancelled: "لغو",
                }[o.status],
            )
            .join("\n") || "سفارشی وجود ندارد."),
      );
    let lines = [];
    for (let m of t.members)
      for (let currency of ["EUR", "USD", "IRT", "IRR"]) {
        let n = t.orders
          .filter((o) => o.currency === currency)
          .reduce((sum, o) => sum + (o.left?.[m.id] || 0), 0);
        if (n)
          lines.push(
            m.id + " · " + m.label + "   " + fmt(n, currency) + " " + currency,
          );
      }
    return await send(
      t.title + "\n" + (lines.join("\n") || "ماندهٔ قابل پرداختی نیست."),
    );
  } catch (e) {
    return send(
      /^[آ-ی]/.test(e.message) ? e.message : "انجام نشد، دوباره بررسی کن.",
    );
  }
}
