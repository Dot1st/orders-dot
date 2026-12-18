import { service } from "../tgcloud/lib/service.js";
import {
  amount,
  fmt,
  check,
  units,
  quote,
  charges,
  convert,
  latin,
} from "../tgcloud/lib/money.js";
const $ = (id) => document.getElementById(id),
  root = $("screen"),
  dialog = $("dialog");
const demo =
  ["localhost", "127.0.0.1"].includes(location.hostname) ||
  location.protocol === "file:";
const random = () => crypto.randomUUID().replaceAll("-", "");
const sandbox = {
  backup: async (uid, data) => JSON.stringify(data),
  restore: (uid, body) => JSON.parse(body),
  personal: () => "a".repeat(24),
  random,
  read: async (key) =>
    JSON.parse(localStorage.getItem("od.demo." + key) || '{"version":0}'),
  write: async (key, version, value) => {
    const k = "od.demo." + key;
    check(
      (JSON.parse(localStorage.getItem(k))?.version || 0) === version,
      "حساب تغییر کرد",
    );
    localStorage.setItem(k, JSON.stringify({ version: version + 1, value }));
  },
};
let t,
  page = "home",
  active,
  editId,
  action,
  draft = "",
  timer,
  serial = 0;
async function api(a) {
  if (demo) {
    if (a.type === "rate") {
      check(
        ["USD", "EUR"].includes(a.from) &&
          ["USD", "EUR"].includes(a.to) &&
          a.from !== a.to,
        "نرخ این مسیر را دستی وارد کن",
      );
      const [r] = await (
        await fetch(
          "https://api.frankfurter.dev/v2/rates?base=" +
            a.from +
            "&quotes=" +
            a.to +
            "&providers=ECB",
        )
      ).json();
      check(
        r?.rate && Date.now() - Date.parse(r.date) < 432000000,
        "نرخ قدیمی است",
      );
      return { rate: r.rate, source: "ECB · " + r.date };
    }
    return service(sandbox, 1, a);
  }
  return new Promise((ok, fail) =>
    window.Telegram.WebApp.Serverless.call("ledger", a, (err, r) =>
      err ? fail(err) : ok(r),
    ),
  );
}
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const btn = (a, s, cl = "") =>
  '<button type="button" class="' +
  cl +
  '" data-act="' +
  esc(a) +
  '">' +
  s +
  "</button>";
const input = (id, s, v = "", num = false, ph = "") =>
  "<label>" +
  s +
  '<input autocomplete="off" ' +
  (num ? 'inputmode="decimal"' : "") +
  ' id="' +
  id +
  '" maxlength="80" placeholder="' +
  esc(ph) +
  '" value="' +
  esc(v) +
  '"></label>';
const opts = (map, v) =>
  Object.entries(map)
    .map(
      ([k, s]) =>
        '<option value="' +
        esc(k) +
        '" ' +
        (k === v ? "selected" : "") +
        ">" +
        esc(s) +
        "</option>",
    )
    .join("");
const sel = (id, s, map, v) =>
  "<label>" +
  s +
  '<select id="' +
  id +
  '">' +
  opts(map, v) +
  "</select></label>";
const box = (group, id, s, yes = false) =>
  '<label class="choice"><input type="checkbox" name="' +
  group +
  '" value="' +
  esc(id) +
  '" ' +
  (yes ? "checked" : "") +
  ">" +
  esc(s) +
  "</label>";
const currencies = {
  USD: "دلار USD",
  EUR: "یورو EUR",
  IRT: "تومان IRT",
  IRR: "ریال IRR",
};
const currency = (id, s, v = "USD") => sel(id, s, currencies, v);
const row = (...values) => '<div class="row">' + values.join("") + "</div>";
const spread = (s, v) =>
  '<div class="spread"><span>' + s + "</span>" + v + "</div>";
const money = (n, c) =>
  "<bdi>" +
  Number(fmt(n, c)).toLocaleString("en-US", {
    minimumFractionDigits: ["USD", "EUR"].includes(c) ? 2 : 0,
    maximumFractionDigits: 2,
  }) +
  " " +
  c +
  "</bdi>";
const card = (s) => "<article>" + s + "</article>",
  hero = (s, v, x = "") =>
    '<article class="hero">' +
    s +
    "<strong>" +
    v +
    "</strong>" +
    x +
    "</article>";
const val = (id) => $(id)?.value.trim() || "";
const checked = (key) =>
  Array.from(
    document.querySelectorAll('input[name="' + key + '"]:checked'),
    (el) => el.value,
  );
const members = () => Object.fromEntries(t.members.map((m) => [m.id, m.label]));
const who = (id) => esc(members()[id]) + " <small>" + esc(id) + "</small>";
const actions = (...a) => '<div class="actions">' + a.join("") + "</div>";
const can = (k) => t.owner || t.rights.includes(k);
const summary = (shares, c) =>
  Object.entries(shares)
    .map(([id, n]) => spread(who(id), money(n, c)))
    .join("");
const list = (arr, f) => arr.map(f).join("");
const title = (s) => "<h1>" + s + "</h1>";
const statuses = {
  open: "در حال انجام",
  done: "در انتظار وصول",
  received: "وصول شده",
  cancelled: "لغو شده",
};
const tabs = {
  home: ["خانه", "M3 10L12 3 21 10V21H15V14H9V21H3Z"],
  orders: ["سفارش‌ها", "M5 3H19V21H5ZM9 8H15M9 12H15M9 16H13"],
  calc: [
    "محاسبه",
    "M4 3H20V21H4ZM8 7H16M8 12H9M12 12H13M16 12H17M8 16H9M12 16H13M16 16H17",
  ],
  balances: ["تسویه", "M20 6H4V20H20ZM4 6L17 2V6M20 11H14V15H20"],
  team: [
    "تیم",
    "M3 20Q3 13 10 13T17 20M14 7A4 4 0 1 1 6 7A4 4 0 1 1 14 7M17 6Q22 9 17 12M18 14Q22 15 22 20",
  ],
};
function toast(s) {
  clearTimeout(timer);
  $("toast").hidden = false;
  $("toast").textContent = s;
  timer = setTimeout(() => ($("toast").hidden = true), 4200);
}
function modal(html, fn, label = "تأیید") {
  action = fn;
  dialog.innerHTML =
    html +
    '<div id="issue"></div>' +
    actions(btn("close", "برگشت"), fn ? btn("yes", label, "primary") : "");
  if (!dialog.open) dialog.showModal();
}
async function load(id) {
  t = await api({ type: "get", team: id });
  $("teams").innerHTML = opts(
    Object.fromEntries(t.teams.map((x) => [x.id, x.title])),
    t.id,
  );
  $("teams").disabled = false;
}
async function save(a, dest = page) {
  let r = await api({ ...a, team: t.id, op: random(), rev: t.rev });
  let teams = t.teams,
    bot = t.bot;
  t = r.state;
  t.teams = teams;
  t.bot = bot;
  dialog.close();
  if (a.type === "save") draft = false;
  go(dest);
  toast("ثبت شد");
  return r;
}
function balances() {
  let all = [];
  for (let m of t.members)
    for (let c of units) {
      const rows = t.orders.filter(
        (o) => o.currency === c && o.left?.[m.id] > 0,
      );
      if (rows.length)
        all.push({
          id: m.id,
          c,
          rows,
          n: rows.reduce((s, o) => s + o.left[m.id], 0),
        });
    }
  return all;
}
function receiptForm() {
  return (
    title("تأیید وصول") +
    card(
      "<h2>سفارش‌های تحویل‌شده</h2>" +
        list(
          t.orders.filter((o) => o.status === "done"),
          (o) =>
            box(
              "collect",
              o.id,
              o.title + " · " + fmt(o.gross, o.original) + " " + o.original,
              active === o.id,
            ),
        ) +
        "<p>برای برداشت مشترک، سفارش‌هایی با ارز یکسان انتخاب کن.</p>" +
        box("hasReceipt", "yes", "رسید تبدیل ارز یا برداشت دارم") +
        '<section id="fields" hidden>' +
        sel("basis", "مبنای برداشت", {
          gross: "کل سفارش‌ها قبل از کسری داخلی",
          net: "خالص بعد از کارمزد سفارش",
        }) +
        row(
          input("source", "مبلغ برداشت", "", true),
          currency("destination", "ارز دریافتی", "EUR"),
        ) +
        row(
          input("before", "قبل از کارمزد", "", true),
          input("cost", "کارمزد رسید", "", true),
        ) +
        input("net", "خالص واریزی", "", true) +
        "<p>کارمزد این رسید قبلاً کسر شده و دوباره کم نمی‌شود.</p></section>" +
        btn("previewCollect", "بررسی سهم‌ها", "primary"),
    )
  );
}
function order(o) {
  let header = spread(
    "<b>" + esc(o.title) + "</b> · " + o.id,
    '<span class="badge">' + statuses[o.status] + "</span>",
  );
  let body =
    o.net != null ? spread("خالص سفارش", money(o.net, o.original)) : "";
  if (o.target)
    body +=
      '<progress style="width:100%" value="' +
      o.progress +
      '" max="' +
      o.target +
      '"></progress>' +
      spread(
        "پیشرفت " + Math.floor((100 * o.progress) / o.target) + "٪",
        "<bdi>" + o.progress + " / " + o.target + "</bdi>",
      );
  if (o.shares) body += summary(o.shares, o.currency);
  if (o.unassigned || o.remaining)
    body += spread(
      "اختصاص‌نیافته",
      o.unassigned != null
        ? money(o.unassigned, o.currency)
        : money(o.remaining, o.original),
    );
  if (o.receipt)
    body += spread(
      "خالص کل رسید",
      money(amount(o.receipt.net, o.receipt.to), o.receipt.to),
    );
  if (o.progressBy && o.target && o.net != null)
    body +=
      "<details><summary>مشارکت خصوصی</summary>" +
      list(Object.entries(o.progressBy), ([id, n]) =>
        spread(
          who(id) + " · " + n,
          money(Math.round((n / o.target) * o.net), o.original),
        ),
      ) +
      "</details>";
  if (o.gross != null || o.fees?.length)
    body +=
      "<details><summary>جزئیات مالی</summary>" +
      (o.gross != null ? spread("ناخالص", money(o.gross, o.original)) : "") +
      list(o.fees || [], (f) =>
        spread(esc(f.label || "کارمزد"), money(f.cost, o.original)),
      ) +
      "</details>";
  let buttons = [];
  if (o.status === "open") {
    if (o.editable) buttons.push(btn("edit:" + o.id, "ویرایش"));
    if (o.target && (t.owner || o.own))
      buttons.push(btn("cash:" + o.id, "ثبت آورده"));
    if (o.canManage && can("done"))
      buttons.push(btn("done:" + o.id, "تحویل شد"));
    if (o.canManage && can("cancel"))
      buttons.push(btn("cancel:" + o.id, "لغو", "danger"));
  }
  if (o.unassigned && t.owner)
    buttons.push(btn("allocate:" + o.id, "تخصیص مانده"));
  if (o.status === "done" && t.owner)
    buttons.push(btn("collect:" + o.id, "ثبت وصول"));
  return card(header + body + actions(...buttons));
}
function home() {
  let totals = units
    .map((c) => [
      c,
      balances()
        .filter((r) => r.c === c)
        .reduce((a, r) => a + r.n, 0),
    ])
    .filter((x) => x[1]);
  let shown = totals.map(([c, n]) => money(n, c)).join("<br>") || "۰";
  let opened = t.orders.filter((o) => o.status === "open").length,
    waiting = t.orders.filter((o) => o.status === "done").length;
  return (
    hero(
      t.owner ? "ماندهٔ قابل پرداخت تیم" : "ماندهٔ قابل مشاهده",
      shown,
      "<p>" +
        opened +
        " سفارش باز · " +
        waiting +
        " در انتظار وصول</p>" +
        actions(
          btn("balances", "مشاهدهٔ مانده‌ها"),
          t.owner && waiting ? btn("collect", "تأیید وصول") : "",
        ),
    ) +
    row(
      can("create") ? btn("new", "＋ سفارش جدید") : "",
      btn("calc", "محاسبه سریع"),
    ) +
    (t.orders.length
      ? "<h2>آخرین سفارش‌ها</h2>" + list(t.orders.slice(-3).reverse(), order)
      : card(
          "<h2>اولین تقسیم درآمد</h2><p>برای شروع، مبلغ و تعداد نفرات کافی است. برای پیگیری طلب‌ها هم‌تیمی‌ها را با نام دلخواه اضافه کن.</p>" +
            actions(btn("team", "افزودن عضو"), btn("example", "مثال ۲۱ دلاری")),
        ))
  );
}
function feeRow(f = {}, pay = false) {
  let k = "f" + ++serial;
  return (
    '<article data-fee="' +
    k +
    '">' +
    spread("کارمزد", btn("remove", "حذف", "danger")) +
    input(k + "label", "مرحله", f.label || "", false, "PayPal") +
    row(
      input(k + "value", "هزینه", f.value, true),
      sel(
        k + "unit",
        "واحد",
        { same: "ارز مبلغ", percent: "درصد", ...currencies },
        f.percent ? "percent" : f.currency || "same",
      ),
    ) +
    input(
      k + "rate",
      "نرخ هر واحد هزینه به ارز مبلغ، در صورت تفاوت",
      f.rate,
      true,
    ) +
    sel(
      k + "mode",
      "وضعیت",
      {
        deduct: pay ? "کسر از سهم فرد" : "کسر قبل از تقسیم",
        included: "قبلاً کسر شده",
        ...(pay ? { sender: "جداگانه با فرستنده" } : {}),
      },
      f.mode,
    ) +
    "</article>"
  );
}
function fees(data = [], pay = false) {
  return (
    '<div id="feeList">' +
    list(data, (f) => feeRow(f, pay)) +
    "</div>" +
    btn(pay ? "payfee" : "fee", "＋ کارمزد")
  );
}
function readFees() {
  return Array.from(root.querySelectorAll("[data-fee]"), (el) => {
    let k = el.dataset.fee,
      u = val(k + "unit");
    return {
      label: val(k + "label"),
      value: val(k + "value"),
      currency: units.includes(u) ? u : undefined,
      percent: u === "percent",
      rate: val(k + "rate"),
      mode: val(k + "mode"),
    };
  });
}
function calculator() {
  return (
    title("محاسبهٔ سریع") +
    card(
      row(input("gross", "مبلغ", "", true, "21"), currency("currency", "ارز")) +
        input("count", "تعداد نفرات", "4", true) +
        fees() +
        btn("quick", "تقسیم درآمد", "primary") +
        '<section id="answer"></section>',
    ) +
    title("تبدیل ارز") +
    card(
      input("value", "مبلغ", "", true) +
        row(currency("from", "از"), currency("to", "به", "EUR")) +
        rateFields() +
        btn("convert", "محاسبه معادل", "primary") +
        '<section id="fx"></section>',
    )
  );
}
function rateFields() {
  return (
    input("rate", "نرخ مقصد برای یک واحد مبدأ", "", true) +
    btn("online", "دریافت نرخ مرجع دلار و یورو") +
    '<p id="sourceInfo">برای ریال و تومان ضریب ۱۰ خودکار است. نرخ بازار ایران را دستی وارد کن.</p>'
  );
}
function line(l = {}) {
  let k = "l" + ++serial;
  return (
    '<article data-line="' +
    k +
    '">' +
    spread("بخش سفارش", btn("remove", "حذف", "danger")) +
    input(
      k + "name",
      "عنوان",
      l.title || "",
      false,
      "Dirty Cash / Key / Boost",
    ) +
    row(
      sel(
        k + "basis",
        "نوع قیمت",
        { unit: "قیمت واحد", total: "کل بخش", percent: "درصد از کل" },
        l.basis,
      ),
      input(k + "price", "قیمت یا درصد", l.price, true),
    ) +
    row(
      input(k + "qty", "تعداد برای قیمت واحد", l.qty || "1", false, "6.5M"),
      sel(
        k + "unit",
        "قیمت برای",
        { 1: "یک عدد", 1000: "هر هزار", 1000000: "هر میلیون" },
        String(l.unit || 1),
      ),
    ) +
    "<details><summary>اعضای این بخش</summary>" +
    list(t.members, (m) => box(k, m.id, m.label, l.people?.includes(m.id))) +
    "</details></article>"
  );
}
function editor(d = {}) {
  return (
    title(editId ? "ویرایش سفارش" : "سفارش جدید") +
    card(
      input("title", "نام سفارش", d.title, false, "Rob Run · EU Veteran") +
        row(
          input("gross", "مبلغ کل", d.gross, true, "یا از ردیف‌ها"),
          currency("currency", "ارز", d.currency),
        ) +
        '<div id="lines">' +
        list(d.lines || [], line) +
        "</div>" +
        actions(btn("line", "＋ آیتم یا خدمت"), btn("rob", "＋ Rob Run")) +
        input("target", "هدف جمع‌آوری اختیاری", d.target, false, "6M") +
        "<hr>" +
        fees(d.fees),
    ) +
    card(
      "<h2>تقسیم بین اعضا</h2>" +
        sel(
          "split",
          "روش تقسیم",
          {
            equal: "سهم ثابت و تقسیم مساوی باقی‌مانده",
            manual: "کاملاً دستی",
            hold: "باقی‌مانده فعلاً تخصیص پیدا نکند",
            lines: "جداگانه برای هر بخش",
          },
          d.split,
        ) +
        list(t.members, (m) =>
          row(
            box(
              "people",
              m.id,
              m.label,
              d.people ? d.people.includes(m.id) : true,
            ),
            input("fixed" + m.id, "سهم ثابت", d.fixed?.[m.id], true, "اختیاری"),
          ),
        ) +
        btn("preview", "بررسی سفارش", "primary") +
        (!editId
          ? actions(
              btn("draft", "ذخیرهٔ پیش‌نویس"),
              btn("readDraft", "باز کردن پیش‌نویس"),
            )
          : ""),
    )
  );
}
function readOrder() {
  let people = checked("people");
  return {
    title: val("title"),
    currency: val("currency"),
    gross: val("gross"),
    fees: readFees(),
    split: val("split"),
    people,
    target: val("target"),
    fixed: Object.fromEntries(people.map((id) => [id, val("fixed" + id)])),
    lines: Array.from(root.querySelectorAll("[data-line]"), (el) => {
      let k = el.dataset.line;
      return {
        title: val(k + "name"),
        qty: val(k + "qty"),
        basis: val(k + "basis"),
        price: val(k + "price"),
        unit: val(k + "unit"),
        people: checked(k),
      };
    }),
  };
}
function accounts() {
  return (
    title("مانده‌ها") +
    (list(balances(), (r) =>
      card(
        spread(who(r.id), money(r.n, r.c)) +
          "<p>" +
          r.rows.length +
          " سفارش قابل تسویه</p>" +
          list(r.rows, (o) => spread(esc(o.title), money(o.left[r.id], r.c))) +
          (t.owner ? btn("pay:" + r.id + ":" + r.c, "تسویه", "primary") : ""),
      ),
    ) || card("هیچ طلب وصول‌شده‌ای باقی نمانده.")) +
    title("سابقهٔ پرداخت") +
    (list(t.events.slice().reverse(), (e) =>
      card(
        spread(who(e.member), money(e.net, e.to)) +
          "<small>" +
          new Date(e.at).toLocaleDateString("fa-IR") +
          " · " +
          esc(e.method) +
          "</small>" +
          spread("کسر از مانده", money(e.base, e.from)) +
          list(e.additional || [], (x) =>
            spread("طلب قبلی", money(x.value, x.from)),
          ) +
          (e.total ? spread("کل هزینه", money(e.total, e.to)) : "") +
          "<small>" +
          esc(e.source || "") +
          " " +
          esc(e.rate || "") +
          "</small>" +
          (e.reversed
            ? "<aside>برگشت خورد · " + esc(e.reversed.reason) + "</aside>"
            : t.owner
              ? actions(btn("reverse:" + e.id, "برگشت ثبت", "danger"))
              : ""),
      ),
    ) || "<p>هنوز پرداختی ثبت نشده.</p>")
  );
}
function payment(r) {
  let ref = r.rows.find((o) => o.receipt && o.original !== o.currency);
  let others = ref
    ? t.orders.filter((o) => o.currency === ref.original && o.left?.[r.id] > 0)
    : [];
  return (
    title("تسویه با " + who(r.id)) +
    hero("ماندهٔ این ارز", money(r.n, r.c)) +
    card(
      "<h2>انتخاب طلب‌ها</h2>" +
        list(r.rows, (o) =>
          box(
            "selected",
            o.id,
            o.title + " · " + fmt(o.left[r.id], r.c) + " " + r.c,
            true,
          ),
        ) +
        input("value", "مبلغ جزئی، خالی برای کل انتخاب", "", true) +
        row(
          sel("from", "از", { [r.c]: currencies[r.c] }),
          currency("to", "به", r.c),
        ) +
        rateFields() +
        "<details><summary>استفاده از نرخ خالص یک برداشت</summary><p>برای طلب قدیمی، مبلغ اصلی و خالص یک رسید را وارد کن.</p>" +
        row(
          input("src", "مبلغ اصلی", "", true),
          input("dst", "خالص واریزی", "", true),
        ) +
        "</details>" +
        (others.length
          ? "<h2>طلب قبلی با نرخ خالص همین رسید</h2><p>برای پرداخت یکجای طلب‌های قبلی، ارز مقصد را تغییر نده و فقط یک برداشت را انتخاب کن.</p>" +
            list(others, (o) =>
              box(
                "additional",
                o.id,
                o.title +
                  " · " +
                  fmt(o.left[r.id], o.currency) +
                  " " +
                  o.currency,
              ),
            )
          : "") +
        input("method", "روش پرداخت", "انتقال دستی") +
        fees([], true) +
        btn("previewPay", "پیش‌نمایش پرداخت", "primary"),
    )
  );
}
function team() {
  return (
    title("مدیریت تیم") +
    card(
      row(input("newTeam", "نام دفتر جدید"), btn("createTeam", "ساخت تیم")),
    ) +
    (t.owner
      ? card(
          row(input("label", "نام یا لقب عضو"), btn("member", "افزودن عضو")),
        ) +
        list(t.requests, (r) =>
          card(
            "درخواست اتصال " +
              esc(r.label) +
              " <bdi>" +
              r.uid +
              "</bdi> به " +
              who(r.member) +
              actions(
                btn("accept:" + r.id, "تأیید هویت"),
                btn("deny:" + r.id, "رد", "danger"),
              ),
          ),
        )
      : "") +
    list(t.members, (m) =>
      card(
        spread(
          who(m.id),
          "<small>" + (m.linked ? "متصل" : "بدون حساب") + "</small>",
        ) +
          (t.owner && m.id !== t.me
            ? actions(
                btn("rights:" + m.id, "دسترسی‌ها"),
                !m.linked ? btn("invite:" + m.id, "لینک دعوت") : "",
              )
            : ""),
      ),
    ) +
    btn("refresh", "به‌روزرسانی دفتر") +
    (t.owner
      ? card(
          "<h2>پشتیبان دفتر</h2><p>" +
            (demo
              ? "فایل آزمایشی بدون رمز است. فقط دادهٔ ساختگی وارد کن."
              : "نسخهٔ رمزگذاری‌شده با همین حساب و کلید بات در یک دفتر جدا باز می‌شود. دعوت‌ها و دسترسی‌های قبلی بازیابی نمی‌شوند.") +
            "</p>" +
            btn("backup", "دریافت پشتیبان") +
            '<label>بازیابی در دفتر جدید<input type="file" id="restore" accept=".backup"></label>',
        )
      : "")
  );
}
function go(next, id, c) {
  if (page === "new" && next !== "new" && $("title") && draft !== false)
    draft = { id: editId, data: readOrder() };
  page = next;
  active = id;
  if (next === "new") {
    editId = id || draft?.id;
    root.innerHTML = editor(
      draft && draft.id === editId
        ? draft.data
        : t.orders.find((o) => o.id === id)?.data,
    );
  } else if (next === "pay")
    root.innerHTML = payment(balances().find((r) => r.id === id && r.c === c));
  else if (next === "orders")
    root.innerHTML =
      title("سفارش‌ها") +
      actions(
        can("create") ? btn("new", "＋ سفارش جدید") : "",
        t.owner ? btn("collect", "وصول چند سفارش") : "",
      ) +
      (list(t.orders.slice().reverse(), order) || "<p>سفارشی وجود ندارد.</p>");
  else
    root.innerHTML = {
      home,
      calc: calculator,
      balances: accounts,
      team,
      collect: receiptForm,
    }[next]();
  $("nav").innerHTML = list(Object.entries(tabs), ([key, [label, path]]) =>
    btn(
      key,
      '<svg viewBox="0 0 24 24"><path d="' + path + '"/></svg>' + label,
      next === key ? "active" : "",
    ),
  );
  window.scrollTo(0, 0);
}
function access(id) {
  let m = t.members.find((m) => m.id === id);
  let right = {
    create: "ساخت",
    edit: "ویرایش سفارش خود",
    done: "تحویل سفارش خود",
    cancel: "لغو سفارش خود",
  };
  let visible = {
    gross: "درآمد ناخالص",
    net: "درآمد خالص",
    fees: "کارمزدها",
    others: "سهم دیگران",
  };
  modal(
    title("دسترسی " + who(id)) +
      list(Object.entries(right), ([k, s]) =>
        box("rights", k, s, m.rights.includes(k)),
      ) +
      "<h2>نمایش مشترک برای کل تیم</h2>" +
      list(Object.entries(visible), ([k, s]) =>
        box("visible", k, s, t.visible.includes(k)),
      ),
    () =>
      save({
        type: "access",
        member: id,
        rights: checked("rights"),
        visible: checked("visible"),
      }),
  );
}
const feeSummary = (fees, c) =>
  list(fees, (f) =>
    spread(
      esc(f.label || "کارمزد") +
        " · " +
        { sender: "با فرستنده", included: "قبلاً کسر شده", deduct: "کسر شود" }[
          f.mode
        ],
      money(f.cost, c),
    ),
  );
async function click(el) {
  const [k, id, c] = el.dataset.act.split(":");
  if (Object.hasOwn(tabs, k) || ["new", "pay", "collect"].includes(k))
    return go(k, id, c);
  if (k === "edit") {
    draft = null;
    return go("new", id);
  }
  if (k === "close") return dialog.close();
  if (k === "yes") return await action();
  if (k === "backup") {
    let { body } = await api({ team: t.id, type: "backup" });
    let a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([body], { type: "application/octet-stream" }),
    );
    a.download = "orders-" + Date.now() + ".backup";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  if (k === "refresh") {
    await load(t.id);
    return go("team");
  }
  if (k === "example") {
    go("calc");
    $("gross").value = "21";
    return click(root.querySelector("[data-act=quick]"));
  }
  if (k === "fee" || k === "payfee")
    return $("feeList").insertAdjacentHTML(
      "beforeend",
      feeRow({}, k === "payfee"),
    );
  if (k === "remove") return el.closest("article").remove();
  if (k === "line" || k === "rob") {
    $("lines").insertAdjacentHTML(
      "beforeend",
      line(
        k === "rob" ? { title: "Dirty Cash", qty: "6M", unit: 1000000 } : {},
      ),
    );
    if (k === "rob" && !val("target")) $("target").value = "6M";
    return;
  }
  if (k === "quick") {
    let n = +latin(val("count"));
    check(Number.isInteger(n) && n >= 1 && n <= 100, "تعداد بین ۱ تا ۱۰۰ باشد");
    let data = {
      currency: val("currency"),
      gross: val("gross"),
      people: Array.from({ length: n }, (_, i) => "m" + i),
      fees: readFees(),
    };
    let q = quote(data);
    $("answer").innerHTML =
      hero(
        "خالص",
        money(q.net, data.currency),
        "<p>" +
          [...new Set(Object.values(q.shares))]
            .map(
              (s) =>
                Object.values(q.shares).filter((x) => x === s).length +
                " نفر × " +
                money(s, data.currency),
            )
            .join("<br>") +
          "</p>",
      ) + (can("create") ? btn("keep", "ذخیره در دفتر") : "");
    return;
  }
  if (k === "keep") {
    check(
      t.members.length >= +latin(val("count")),
      "اول در بخش تیم اعضا را اضافه کن",
    );
    draft = {
      data: {
        currency: val("currency"),
        gross: val("gross"),
        people: t.members.slice(0, +latin(val("count"))).map((m) => m.id),
        fees: readFees(),
      },
    };
    return go("new");
  }
  if (k === "online") {
    let from = val("from"),
      to = val("to"),
      r = await api({ type: "rate", from, to });
    if (val("from") !== from || val("to") !== to) return;
    $("rate").value = r.rate;
    $("rate").dataset.source = r.source;
    $("sourceInfo").textContent = "نرخ مرجع " + r.source;
    return;
  }
  if (k === "convert")
    return ($("fx").innerHTML = hero(
      "معادل",
      money(
        convert(
          amount(val("value"), val("from")),
          val("from"),
          val("to"),
          val("rate"),
        ),
        val("to"),
      ),
    ));
  if (k === "draft") {
    await api({ type: "draft", team: t.id, rev: t.rev, data: readOrder() });
    return toast("پیش‌نویس در دفتر ذخیره شد");
  }
  if (k === "readDraft") {
    let r = await api({ type: "readDraft", team: t.id });
    check(r.data, "پیش‌نویس ذخیره‌شده‌ای نیست");
    return modal(
      "ورودی‌های فعلی با پیش‌نویس قبلی جایگزین شوند؟",
      () => {
        dialog.close();
        draft = { data: r.data };
        go("new");
      },
      "باز کردن",
    );
  }
  if (k === "preview") {
    let data = readOrder(),
      q = quote(data);
    check(data.title, "نام سفارش را وارد کن");
    return modal(
      title(esc(data.title)) +
        hero("خالص قابل تقسیم", money(q.net, data.currency)) +
        feeSummary(q.fees, data.currency) +
        summary(q.shares, data.currency) +
        (q.remaining
          ? spread("باقی‌مانده", money(q.remaining, data.currency))
          : ""),
      async () => {
        await save({ type: "save", data, id: editId }, "orders");
        draft = null;
      },
      "ذخیره سفارش",
    );
  }
  if (k === "done" || k === "cancel")
    return modal(
      k === "done"
        ? "تحویل را ثبت می‌کنی؟ برای ایجاد طلب، مالک باید وصول را هم تأیید کند."
        : "این سفارش لغو شود؟",
      () => save({ type: k, id }),
    );
  if (k === "allocate") {
    let o = t.orders.find((o) => o.id === id);
    return modal(
      title("تخصیص مانده") +
        money(o.unassigned, o.currency) +
        list(Object.keys(o.shares), (m) =>
          input("alloc" + m, who(m), "", true),
        ),
      () =>
        save({
          type: "allocate",
          id,
          shares: Object.fromEntries(
            Object.keys(o.shares)
              .map((m) => [m, val("alloc" + m)])
              .filter((e) => e[1]),
          ),
        }),
    );
  }
  if (k === "cash") {
    let o = t.orders.find((o) => o.id === id);
    return modal(
      (t.owner
        ? sel(
            "member",
            "عضو",
            Object.fromEntries(
              Object.keys(o.shares).map((i) => [i, members()[i]]),
            ),
          )
        : "") + input("cash", "مقدار", "", false, "300K"),
      () =>
        save({
          type: "addCash",
          id,
          value: val("cash"),
          member: val("member"),
        }),
    );
  }
  if (k === "previewCollect") {
    let ids = checked("collect");
    check(ids.length, "یک سفارش انتخاب کن");
    let receipt = checked("hasReceipt").length
      ? {
          basis: val("basis"),
          source: val("source"),
          net: val("net"),
          to: val("destination"),
          before: val("before"),
          fee: val("cost"),
        }
      : null;
    let result = await api({
      team: t.id,
      type: "previewCollect",
      ids,
      receipt,
    });
    return modal(
      title("پیش‌نمایش وصول") +
        list(result, (o) =>
          card(
            esc(t.orders.find((x) => x.id === o.id).title) +
              summary(o.shares, o.currency) +
              (o.excluded
                ? spread("کسری", money(o.excluded, o.currency))
                : "") +
              (o.unassigned
                ? spread("تخصیص نیافته", money(o.unassigned, o.currency))
                : ""),
          ),
        ),
      () => save({ type: "collect", ids, receipt }, "balances"),
      "پول را دریافت کرده‌ام",
    );
  }
  if (k === "previewPay") {
    let a = {
      team: t.id,
      member: active,
      additional: checked("additional"),
      ids: checked("selected"),
      from: val("from"),
      to: val("to"),
      value: val("value"),
      rate: val("rate"),
      source: $("rate").dataset.source || "دستی",
      method: val("method"),
      fees: readFees(),
    };
    check(a.ids.length, "حداقل یک طلب انتخاب کن");
    if (val("src") || val("dst")) {
      a.ratio = { source: val("src"), net: val("dst") };
      a.source = "نرخ رسید";
      a.rate = "";
    }
    let p = await api({ ...a, type: "previewPay" });
    return modal(
      title("تسویه با " + who(active)) +
        hero("دریافتی عضو", money(p.net, p.to)) +
        spread("مبلغ اصلی", money(p.base, p.from)) +
        list(p.additional, (x) =>
          spread(
            "طلب قبلی " + money(x.value, x.from),
            money(x.converted, p.to),
          ),
        ) +
        feeSummary(p.fees, p.to) +
        spread("هزینهٔ فرستنده", money(p.total, p.to)) +
        spread("ماندهٔ انتخاب‌ها", money(p.after, p.from)) +
        "<p>پول را خارج از بات بپرداز. این دکمه فقط پرداخت انجام‌شده را ثبت می‌کند.</p>",
      () => save({ ...a, type: "pay" }, "balances"),
      "پرداخت کرده‌ام، ثبت کن",
    );
  }
  if (k === "reverse")
    return modal(
      input("reason", "دلیل برگشت ثبت") +
        "<p>طلب دوباره باز می‌شود. هیچ پولی جابه‌جا نمی‌شود.</p>",
      () => save({ type: "reverse", id, reason: val("reason") }),
    );
  if (k === "createTeam") {
    let n = await api({ type: "createTeam", title: val("newTeam") });
    await load(n.id);
    draft = null;
    return go("team");
  }
  if (k === "member") return save({ type: "member", label: val("label") });
  if (k === "rights") return access(id);
  if (k === "invite") {
    if (demo)
      return modal(
        "در حالت آزمایشی دعوت تلگرامی ارسال نمی‌شود. در نسخهٔ متصل، عضو باید درخواست عضویت کند و مالک هویت او را تأیید کند.",
      );
    let r = await save({ type: "invite", member: id });
    return modal(
      '<p>دعوت یک‌بارمصرف تا ۲۴ ساعت معتبر است. بعد از شروع بات، هویت عضو را تأیید کن.</p><input dir="ltr" readonly value="https://t.me/' +
        esc(t.bot || "orderdotbot") +
        "?start=join_" +
        esc(r.invite) +
        '">',
    );
  }
  if (k === "accept" || k === "deny")
    return save({ type: "approve", request: id, accept: k === "accept" });
}
function error(e) {
  let s = e.message || "خطای ارتباط، دوباره امتحان کن";
  if (dialog.open) $("issue").textContent = s;
  else toast(s);
}
document.addEventListener("click", async (e) => {
  let el = e.target.closest("button[data-act]");
  if (e.target.readOnly) e.target.select();
  if (!el || el.disabled) return;
  el.disabled = true;
  try {
    await click(el);
  } catch (e) {
    error(e);
  } finally {
    el.disabled = false;
  }
});
root.addEventListener("change", async (e) => {
  if (e.target.id !== "restore") return;
  const file = e.target.files[0];
  if (!file) return;
  modal(
    "یک نسخه از این دفتر را بدون دسترسی اعضای قبلی باز کنم؟",
    async () => {
      check(file.size <= 3900000, "اندازهٔ فایل بیش از حد است");
      const copy = await api({ type: "restore", body: await file.text() });
      await load(copy.id);
      dialog.close();
      draft = null;
      go("home");
    },
    "بازیابی",
  );
});
root.addEventListener("input", (e) => {
  if (page === "new" && $("title")) draft = { id: editId, data: readOrder() };
  if (e.target.name === "hasReceipt") $("fields").hidden = !e.target.checked;
  if (e.target.id === "rate" || ["from", "to"].includes(e.target.id)) {
    if (e.target.id !== "rate") $("rate").value = "";
    $("rate").dataset.source = "";
    $("sourceInfo").textContent = "نرخ دستی";
  }
  if ($("answer")) $("answer").innerHTML = "";
  if ($("fx")) $("fx").innerHTML = "";
});
$("teams").onchange = async () => {
  try {
    await load(val("teams"));
    page = "home";
    draft = null;
    go(page);
  } catch (e) {
    error(e);
  }
};
async function start() {
  $("demo").hidden = !demo;
  if (!demo) {
    await new Promise((ok, fail) => {
      let script = document.createElement("script");
      script.src = "https://telegram.org/js/telegram-web-app.js";
      script.onload = ok;
      script.onerror = fail;
      document.head.appendChild(script);
    });
    let app = window.Telegram.WebApp;
    check(app.initData && app.Serverless, "از داخل تلگرام به‌روز وارد شو.");
    app.ready();
    app.expand();
  }
  await load();
  go("home");
}
start().catch((e) => {
  root.innerHTML = card(
    esc(e.message || "ارتباط برقرار نشد") + "<p>دوباره از تلگرام باز کن.</p>",
  );
});
