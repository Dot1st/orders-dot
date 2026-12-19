import { splitRun } from "../tgcloud/lib/split.js";
import {
  House,
  Wallet,
  Calculator,
  Users,
  ClipboardList,
  ArrowUpRight,
  Plus,
  ChevronRight,
  ArrowLeft,
  Coins,
  Receipt,
  UserPlus,
  MoveRight,
  Layers,
  Check,
  ArrowLeftRight,
  X,
  Pencil,
  FileText,
} from "lucide";
const icon = (node) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
  node
    .map(
      ([tag, props]) =>
        "<" +
        tag +
        " " +
        Object.entries(props)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ") +
        "/>",
    )
    .join("") +
  "</svg>";
const marks = {
  new: Plus,
  quick: Calculator,
  member: UserPlus,
  rob: Plus,
  line: Plus,
  fee: Plus,
  payfee: Plus,
  online: ArrowLeftRight,
  done: Check,
  edit: Pencil,
};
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
      "Ledger changed",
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
        "Enter a manual rate for this pair",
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
        "This rate is out of date",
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
  '<button type="button" class="btn ' +
  cl +
  '" data-act="' +
  esc(a) +
  '">' +
  (marks[a.split(":")[0]] ? icon(marks[a.split(":")[0]]) : "") +
  s.replace(/^\+ /, "") +
  "</button>";
const input = (id, s, v = "", num = false, ph = "") =>
  "<label>" +
  s +
  '<input class="input" autocomplete="off" ' +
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
  '<select class="select" id="' +
  id +
  '">' +
  opts(map, v) +
  "</select></label>";
const box = (group, id, s, yes = false) =>
  '<label class="choice"><input class="checkbox" type="checkbox" name="' +
  group +
  '" value="' +
  esc(id) +
  '" ' +
  (yes ? "checked" : "") +
  ">" +
  esc(s) +
  "</label>";
const currencies = {
  USD: "USD",
  EUR: "EUR",
  IRT: "IRT · Toman",
  IRR: "IRR · Rial",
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
const card = (s) => '<article class="card">' + s + "</article>",
  hero = (s, v, x = "") =>
    '<article class="total">' +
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
const who = (id) => esc(members()[id] || "Former member");
const countText = (n) => Number(n || 0).toLocaleString("en-US");
const actions = (...a) => '<div class="actions">' + a.join("") + "</div>";
const can = (k) => t.owner || t.rights.includes(k);
const summary = (shares, c) =>
  Object.entries(shares)
    .map(([id, n]) => spread(who(id), money(n, c)))
    .join("");
const list = (arr, f) => arr.map(f).join("");
const title = (s) => "<h1>" + s + "</h1>";
const statuses = {
  open: "In progress",
  done: "Awaiting receipt",
  received: "Received",
  cancelled: "Cancelled",
};
const tabs = {
  home: ["Home", House],
  orders: ["Orders", ClipboardList],
  history: ["History", FileText],
  balances: ["Payouts", Wallet],
  team: ["Team", Users],
};
function toast(s) {
  clearTimeout(timer);
  $("toast").hidden = false;
  $("toast").textContent = s;
  timer = setTimeout(() => ($("toast").hidden = true), 4200);
}
function modal(html, fn, label = "Confirm") {
  action = fn;
  dialog.innerHTML =
    html +
    '<div id="issue"></div>' +
    actions(btn("close", "Back"), fn ? btn("yes", label, "primary") : "");
  if (!dialog.open) dialog.showModal();
}
async function load(id) {
  t = await api({ type: "get", team: id });
  $("teams").innerHTML = opts(
    Object.fromEntries(t.teams.map((x) => [x.id, x.title])),
    t.id,
  );
  $("teams").disabled = false;
  $("syncNote").hidden = true;
}
async function save(a, dest = page) {
  let r = await api({ ...a, team: t.id, op: random(), rev: t.rev });
  let teams = t.teams,
    bot = t.bot;
  t = r.state;
  t.teams = teams;
  t.bot = bot;
  dialog.close();
  $("syncNote").hidden = true;
  if (a.type === "save") draft = false;
  go(dest === "inspect" ? "orders" : dest);
  toast("Saved");
  return r;
}
function receiptForm() {
  return (
    title("Confirm receipt") +
    card(
      "<h2>Delivered orders</h2>" +
        list(
          t.orders.filter(
            (o) => o.status === "done" && o.canCollect && o.receiver,
          ),
          (o) =>
            box(
              "collect",
              o.id,
              o.title + " · " + fmt(o.gross, o.original) + " " + o.original,
              active === o.id,
            ),
        ) +
        "<p>Choose orders in one currency for a shared withdrawal.</p>" +
        box("hasReceipt", "yes", "Use a withdrawal receipt") +
        '<section id="fields" hidden>' +
        sel("basis", "Withdrawal basis", {
          gross: "Gross before internal deductions",
          net: "Net after order fees",
        }) +
        row(
          input("source", "Withdrawal amount", "", true),
          currency("destination", "Received in", "EUR"),
        ) +
        row(
          input("before", "Before fees", "", true),
          input("cost", "Transfer fee", "", true),
        ) +
        input("net", "Net received", "", true) +
        "<p>This fee is already included in the net amount.</p></section>" +
        btn("previewCollect", "Review shares", "primary"),
    )
  );
}
function order(o) {
  let header = spread(
    "<b>" + esc(o.title) + "</b> · " + o.id,
    '<span class="pill">' + statuses[o.status] + "</span>",
  );
  let body = o.net != null ? spread("Order net", money(o.net, o.original)) : "";
  body =
    "<p>Created by " +
    who(o.creator) +
    " · " +
    {
      liveTime: "By logged minutes",
      liveCash: "By logged cash",
      equal: "Equal / fixed",
      manual: "Manual split",
      lines: "By item",
      hold: "Partial split",
    }[o.split] +
    "</p>" +
    body;
  if (o.status === "open" && o.split?.startsWith("live"))
    body += "<p>Provisional shares update with each entry until delivery.</p>";
  if (o.target)
    body +=
      '<progress style="width:100%" value="' +
      o.progress +
      '" max="' +
      o.target +
      '"></progress>' +
      spread(
        "Progress " + Math.floor((100 * o.progress) / o.target) + "%",
        "<bdi>" + o.progress + " / " + o.target + "</bdi>",
      );
  if (o.shares)
    body +=
      "<details><summary>Individual shares</summary>" +
      summary(o.shares, o.currency) +
      "</details>";
  if (o.unassigned || o.remaining)
    body += spread(
      "Unallocated",
      o.unassigned != null
        ? money(o.unassigned, o.currency)
        : money(o.remaining, o.original),
    );
  if (o.receipt)
    body += spread(
      "Net receipt",
      money(amount(o.receipt.net, o.receipt.to), o.receipt.to),
    );
  if (o.progressBy && o.target && o.net != null)
    body +=
      "<details><summary>Private contributions</summary>" +
      list(Object.entries(o.progressBy), ([id, n]) =>
        spread(
          who(id) + " · " + n,
          money(Math.round((n / o.target) * o.net), o.original),
        ),
      ) +
      "</details>";
  if (o.gross != null || o.fees?.length)
    body +=
      "<details><summary>Financial details</summary>" +
      (o.gross != null ? spread("Gross", money(o.gross, o.original)) : "") +
      list(o.fees || [], (f) =>
        spread(esc(f.label || "Fee"), money(f.cost, o.original)),
      ) +
      "</details>";
  if (o.participants) {
    body +=
      '<details class="crew"><summary>Team contributions</summary>' +
      list(o.participants, (m) =>
        spread(
          who(m),
          "<bdi>" +
            (o.target ? countText(o.cashBy[m]) + " cash · " : "") +
            countText(o.minutesBy[m]) +
            " min</bdi>",
        ),
      ) +
      (o.logs.length
        ? "<hr><small>Recent updates</small>" +
          list(
            o.logs.slice().reverse(),
            (r) =>
              "<p>" +
              who(r.member) +
              " · " +
              countText(r.before) +
              " → " +
              countText(r.total) +
              " " +
              r.kind +
              "<br><small>" +
              esc(new Date(r.at).toLocaleString("en-GB")) +
              "</small></p>",
          )
        : "") +
      "</details>";
  }
  body += spread(
    "Receiver",
    o.receiver ? who(o.receiver) : "<strong>Review required</strong>",
  );
  let buttons = [];
  if (o.editable && (o.receiver || t.owner || o.status !== "received"))
    buttons.push(btn("edit:" + o.id, "Edit"));
  if (o.editable && (o.receiver || t.owner || o.status !== "received")) {
    if (o.status === "received")
      buttons.push(btn("undoReceipt:" + o.id, "Undo received"));
    buttons.push(btn("deleteOrder:" + o.id, "Delete", "danger"));
  }
  if (o.status === "open") {
    if (o.own) {
      if (o.target) buttons.push(btn("cash:" + o.id, "Log my cash"));
      buttons.push(btn("minutes:" + o.id, "Log my time"));
    }
    if (o.canManage && can("done"))
      buttons.push(btn("done:" + o.id, "Mark delivered"));
    if (o.canManage && can("cancel"))
      buttons.push(btn("cancel:" + o.id, "Cancel", "danger"));
  }
  if (o.unassigned && o.canManage && can("edit"))
    buttons.push(btn("allocate:" + o.id, "Allocate balance"));
  if (o.status === "done" && o.canCollect && o.receiver)
    buttons.push(btn("collect:" + o.id, "Confirm receipt"));
  return card(header + body + actions(...buttons));
}

const waves =
  '<svg class="waves" viewBox="0 0 350 180" preserveAspectRatio="none" aria-hidden="true">' +
  Array.from(
    { length: 28 },
    (_, i) =>
      '<path d="M 75 ' +
      (200 + i * 2) +
      " C 220 " +
      (150 - i * 5) +
      " 248 " +
      (218 - i * 4) +
      " 377 " +
      (70 - i * 4) +
      '"/>',
  ).join("") +
  "</svg>";
function compact(o) {
  return btn(
    "inspect:" + o.id,
    '<span class="glyph">' +
      icon(o.target ? Layers : Receipt) +
      '</span><span class="info"><b>' +
      esc(o.title) +
      "</b><small>" +
      statuses[o.status] +
      " · " +
      esc(o.id.toUpperCase()) +
      "</small></span>" +
      (o.net != null ? money(o.net, o.original) : "") +
      icon(ChevronRight),
    "entry",
  );
}
let fastCache;
function home() {
  const waiting = t.orders.filter(
    (o) => o.status === "done" && o.canCollect && o.receiver,
  ).length;
  return (
    (t.owner && t.requests.length
      ? btn("team", t.requests.length + " pending join requests", "primary")
      : "") +
    '<div class="sectionHead"><h1>Split an order</h1>' +
    btn("sample", "Try example", "linkBtn") +
    "</div>" +
    '<section class="fast"><div class="switcher">' +
    btn("perM", "Per million", "active") +
    btn("flat", "Total price") +
    "</div>" +
    '<div id="perMFields">' +
    row(
      input("millions", "Millions", "", true, "7"),
      input("unitPrice", "Price per 1M", "", true, "4.46"),
    ) +
    "</div>" +
    '<div id="flatFields" hidden>' +
    input("flatPrice", "Order total", "", true, "31.22") +
    "</div>" +
    row(
      input("players", "People", "", true, "6"),
      currency("fastCurrency", "Currency"),
    ) +
    '<div id="quickFees"></div>' +
    btn("extraFee", "+ Add fee or tax", "linkBtn") +
    '<div class="methodLabel">Split by</div><div class="switcher">' +
    btn("basis:equal", "Equal", "active") +
    btn("basis:time", "Time") +
    btn("basis:cash", "Cash") +
    "</div>" +
    '<div id="weights"></div></section><section id="liveResult" aria-live="polite"></section>' +
    (waiting ? btn("collect", "Confirm receipt · " + waiting, "entry") : "") +
    (t.orders.length
      ? '<div class="sectionHead"><h2>Recent orders</h2>' +
        btn("orders", "View all", "linkBtn") +
        "</div>" +
        card(list(t.orders.slice(-3).reverse(), compact))
      : "")
  );
}
let method = "equal",
  flat = false;
function fastFees() {
  return Array.from(document.querySelectorAll("#quickFees .row"), (r) => ({
    label: "Fee",
    value: r.querySelector("input").value || "0",
    percent: r.querySelector("select").value === "percent",
  }));
}
function addFastFee(f = {}) {
  const id = "cost" + ++serial;
  $("quickFees").insertAdjacentHTML(
    "beforeend",
    row(
      input(id, "Fee or tax", f.value, true, "0"),
      sel(
        id + "unit",
        "Type",
        { percent: "Percent", fixed: "Fixed" },
        f.percent === false ? "fixed" : "percent",
      ),
      btn("dropFee", "Remove", "linkBtn"),
    ),
  );
}
function resetWeights() {
  const n = Number(latin(val("players")));
  const old = [...$("weights").querySelectorAll("input")].map((e) => e.value);
  $("weights").innerHTML =
    method === "equal" || !Number.isInteger(n) || n < 1 || n > 100
      ? ""
      : "<p>" +
        (method === "cash"
          ? "Enter cash for each player, e.g. 300K or 2M."
          : "Enter minutes played by each person.") +
        "</p>" +
        Array.from({ length: n }, (_, i) =>
          input(
            "weight" + i,
            "Player " + (i + 1),
            old[i],
            method === "time",
            method === "cash" ? "1M" : "60",
          ),
        ).join("");
}
function fastState() {
  return {
    team: t.id,
    flat,
    method,
    qty: val("millions"),
    price: val("unitPrice"),
    total: flat ? val("flatPrice") : undefined,
    count: val("players"),
    currency: val("fastCurrency"),
    fees: fastFees(),
    values: [...$("weights").querySelectorAll("input")].map((e) => e.value),
  };
}
function drawFast() {
  let s = (fastCache = fastState()),
    box = $("liveResult");
  if (!s.count || (!flat && (!s.qty || !s.price)) || (flat && !s.total)) {
    box.innerHTML =
      '<p class="hint">Enter the ' +
      (flat ? "total and headcount" : "quantity, price and headcount") +
      " to see everyone’s share.</p>";
    return;
  }
  try {
    const q = splitRun(s),
      cash = (n) => money(n, s.currency);
    let parts = [];
    if (method === "equal") {
      for (let n of new Set(q.shares)) {
        const a = q.shares.indexOf(n) + 1,
          b = q.shares.lastIndexOf(n) + 1;
        parts.push(
          spread(
            a === 1 && b === q.shares.length
              ? "Each person"
              : a === b
                ? "Player " + a
                : "Players " + a + "–" + b + " each",
            cash(n),
          ),
        );
      }
    } else parts = q.shares.map((n, i) => spread("Player " + (i + 1), cash(n)));
    box.innerHTML =
      '<article class="total live">' +
      spread("Order total", cash(q.gross)) +
      (q.gross !== q.net
        ? spread("Fees & taxes", "− " + cash(q.gross - q.net)) +
          spread("To split", cash(q.net))
        : "") +
      "<hr>" +
      parts.join("") +
      "</article>" +
      actions(
        btn("copySplit", "Copy results"),
        can("create") ? btn("record", "Save order", "primary") : "",
      );
  } catch (e) {
    box.innerHTML = '<p class="hint">' + esc(e.message) + "</p>";
  }
}
function setFast(s = {}) {
  flat = !!s.flat;
  method = s.method || "equal";
  $("perMFields").hidden = flat;
  $("flatFields").hidden = !flat;
  for (let b of root.querySelectorAll(".switcher button"))
    b.classList.toggle(
      "active",
      [flat ? "flat" : "perM", "basis:" + method].includes(b.dataset.act),
    );
  $("millions").value = s.qty || "";
  $("unitPrice").value = s.price || "";
  $("players").value = s.count || "";
  $("flatPrice").value = s.total || "";
  $("fastCurrency").value = s.currency || "USD";
  $("quickFees").innerHTML = "";
  (s.fees || []).forEach(addFastFee);
  $("weights").innerHTML = "";
  resetWeights();
  (s.values || []).forEach((v, i) => {
    if ($("weight" + i)) $("weight" + i).value = v;
  });
  drawFast();
}
function receiverField(v) {
  return sel(
    "receiver",
    "Payment receiver",
    { "": "Choose who received the money", ...members() },
    v || "",
  );
}
function record() {
  const s = fastState(),
    q = splitRun(s),
    weighted = s.method !== "equal";
  const sorted = [...t.members].sort(
    (a, b) => Number(b.id === t.me) - Number(a.id === t.me),
  );
  const options = Object.fromEntries(sorted.map((m) => [m.id, m.label]));
  if (t.owner) options.add = "+ New member";
  const contribution = (id, valCash = "", valTime = "") =>
    "<details " +
    (weighted ? "open" : "") +
    "><summary>Contributions</summary>" +
    row(
      flat ? "" : input("initCash" + id, "Cash", valCash, false, "300K"),
      input("initTime" + id, "Minutes", valTime, true, "30"),
    ) +
    "</details>";
  const assign = (i, amount) =>
    '<section class="assign">' +
    sel(
      "player" + i,
      "Player " +
        (i + 1) +
        (amount != null ? " · " + money(amount, s.currency) : ""),
      options,
      sorted[i]?.id || "add",
    ) +
    (t.owner
      ? '<div id="aliasBox' +
        i +
        '" ' +
        (sorted[i] ? "hidden" : "") +
        ">" +
        input("alias" + i, "New name") +
        "</div>"
      : "") +
    contribution(
      i,
      s.method === "cash" ? s.values[i] : "",
      s.method === "time" ? s.values[i] : "",
    ) +
    "</section>";
  const fields = weighted
    ? list(q.shares, (n, i) => assign(i, n))
    : list(
        sorted,
        (m, i) =>
          '<section class="pick">' +
          box("picked", m.id, m.label, i < +s.count) +
          '<div class="contrib">' +
          contribution(m.id) +
          "</div></section>",
      ) +
      (t.owner
        ? '<div id="extraPeople"></div>' +
          btn("plusPerson", "+ Add member", "linkBtn")
        : "");
  function selected() {
    return weighted
      ? q.shares.map((n, i) => ({ key: i, id: val("player" + i) }))
      : checked("picked").map((id) => ({
          key: id,
          id: id.startsWith("local") ? "add" : id,
        }));
  }
  function plan() {
    const picks = selected();
    check(picks.length > 0, "Choose participants");
    const ids = picks.map(({ id, key }) => (id === "add" ? "new" + key : id));
    check(new Set(ids).size === ids.length, "Choose each member only once");
    const qr = splitRun({ ...s, count: picks.length });
    const data = {
      ...qr.data,
      title: val("quickTitle"),
      receiver: val("receiver"),
    };
    const aliases = picks.map(({ id, key }) =>
      id === "add" ? { label: val("alias" + key) } : { id },
    );
    const initial = picks.map(({ key }) => ({
      cash: val("initCash" + key),
      minutes: val("initTime" + key),
    }));
    if (val("saveSplit") !== "current") {
      data.split = val("saveSplit");
      delete data.fixed;
    }
    if (!t.owner) {
      check(
        ids.every((id) => t.members.some((m) => m.id === id)),
        "Invite participants first",
      );
      if (data.fixed)
        data.fixed = Object.fromEntries(
          ids.map((id, i) => [id, data.fixed["p" + i]]),
        );
      data.people = ids;
    }
    return { qr, aliases, initial, data };
  }
  function recalc() {
    try {
      const { qr, data } = plan();
      $("reviewNumbers").innerHTML =
        spread(qr.shares.length + " participants", money(qr.net, s.currency)) +
        (data.split.startsWith("live")
          ? "<small>Live shares update with logged contributions.</small>"
          : list(qr.shares, (n, i) =>
              spread(
                esc(members()[selected()[i].id] || "New member"),
                money(n, s.currency),
              ),
            ));
    } catch (e) {
      $("reviewNumbers").textContent = e.message;
    }
  }
  if (weighted && !t.owner && +s.count > sorted.length)
    return modal("Invite more teammates first.");
  modal(
    title("Save order") +
      input(
        "quickTitle",
        "Order name",
        flat ? "Team order" : "Rob Run · Dirty Cash",
      ) +
      receiverField(t.me) +
      sel(
        "saveSplit",
        "Split method",
        {
          current: weighted ? "Keep calculated shares" : "Equal",
          ...(flat ? {} : { liveCash: "By logged cash" }),
          liveTime: "By logged minutes",
        },
        weighted && (!flat || s.method === "time")
          ? s.method === "time"
            ? "liveTime"
            : "liveCash"
          : "current",
      ) +
      '<section id="participants"><h2>Participants</h2>' +
      fields +
      '</section><div id="reviewNumbers"></div>',
    async () => {
      const { data, aliases, initial } = plan();
      check(data.receiver, "Choose a receiver");
      await save(
        { type: "save", data, aliases: t.owner ? aliases : undefined, initial },
        "orders",
      );
      fastCache = null;
    },
    "Save order",
  );
  dialog.oninput = () => {
    if ($("reviewNumbers")) recalc();
  };
  dialog
    .querySelector("[data-act=plusPerson]")
    ?.addEventListener("click", () => {
      const key = "local" + ++serial;
      $("extraPeople").insertAdjacentHTML(
        "beforeend",
        '<section class="pick">' +
          box("picked", key, "New member", true) +
          input("alias" + key, "Name") +
          contribution(key) +
          "</section>",
      );
      recalc();
    });
  recalc();
}

dialog.addEventListener("change", (e) => {
  if (e.target.id.startsWith("player")) {
    let wrapper = $("aliasBox" + e.target.id.slice(6));
    if (wrapper) wrapper.hidden = e.target.value !== "add";
  }
});

function feeRow(f = {}, pay = false) {
  let k = "f" + ++serial;
  return (
    '<article data-fee="' +
    k +
    '">' +
    spread("Fee", btn("remove", "Remove", "danger")) +
    input(k + "label", "Stage", f.label || "", false, "PayPal") +
    row(
      input(k + "value", "Fee", f.value, true),
      sel(
        k + "unit",
        "Unit",
        { same: "Same currency", percent: "Percent", ...currencies },
        f.percent ? "percent" : f.currency || "same",
      ),
    ) +
    input(k + "rate", "Rate per fee unit if different", f.rate, true) +
    sel(
      k + "mode",
      "Treatment",
      {
        deduct: pay ? "Deduct from payout" : "Deduct before splitting",
        included: "Already deducted",
        ...(pay ? { sender: "Sender pays extra" } : {}),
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
    btn(pay ? "payfee" : "fee", "+ Fee")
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
function rateFields() {
  return (
    input("rate", "Rate per source unit", "", true) +
    btn("online", "Get USD / EUR rate") +
    '<p id="sourceInfo">Rial and toman convert at 10 to 1. Enter market rates manually.</p>'
  );
}
function line(l = {}) {
  let k = "l" + ++serial;
  return (
    '<article data-line="' +
    k +
    '">' +
    spread("Order item", btn("remove", "Remove", "danger")) +
    input(
      k + "name",
      "Item name",
      l.title || "",
      false,
      "Dirty Cash / Key / Boost",
    ) +
    row(
      sel(
        k + "basis",
        "Pricing",
        {
          unit: "Unit price",
          total: "Item total",
          percent: "Percent of total",
        },
        l.basis,
      ),
      input(k + "price", "Price or %", l.price, true),
    ) +
    row(
      input(k + "qty", "Quantity", l.qty || "1", false, "6.5M"),
      sel(
        k + "unit",
        "Price per",
        { 1: "Single unit", 1000: "Thousand", 1000000: "Million" },
        String(l.unit || 1),
      ),
    ) +
    "<details><summary>Participants</summary>" +
    list(t.members, (m) => box(k, m.id, m.label, l.people?.includes(m.id))) +
    "</details></article>"
  );
}
function editor(d = {}) {
  return (
    title(editId ? "Edit order" : "New order") +
    card(
      input("title", "Order name", d.title, false, "Rob Run · EU Veteran") +
        receiverField(d.receiver) +
        row(
          input("gross", "Total amount", d.gross, true, "Or use items"),
          currency("currency", "Currency", d.currency),
        ) +
        '<div id="lines">' +
        list(d.lines || [], line) +
        "</div>" +
        actions(btn("line", "+ Item or service"), btn("rob", "+ Rob Run")) +
        '<details id="targetBox" ' +
        (d.target ? "open" : "") +
        "><summary>Collection target</summary>" +
        input("target", "Target quantity", d.target, false, "6M") +
        "</details>" +
        "<hr>" +
        fees(d.fees),
    ) +
    card(
      "<h2>Participants</h2>" +
        sel(
          "split",
          "Split method",
          {
            equal: "Equal after fixed shares",
            liveTime: "By logged minutes",
            liveCash: "By logged cash",
            manual: "Manual shares",
            hold: "Leave remainder open",
            lines: "Split per item",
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
            input(
              "fixed" + m.id,
              "Fixed share",
              d.fixed?.[m.id],
              true,
              "Optional",
            ),
          ),
        ) +
        btn("preview", "Review order", "primary") +
        (!editId
          ? actions(btn("draft", "Save draft"), btn("readDraft", "Load draft"))
          : ""),
    )
  );
}
function readOrder() {
  let people = checked("people");
  return {
    title: val("title"),
    receiver: val("receiver"),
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
let payPair;
function named(id) {
  return t.members.find((m) => m.id === id)?.label || "Legacy";
}
function signed(n, c) {
  return (
    '<span class="' +
    (n < 0 ? "negative" : "positive") +
    '">' +
    (n < 0 ? "− " : n ? "+ " : "") +
    money(Math.abs(n), c) +
    "</span>"
  );
}
function direction(r) {
  return who(r.payer) + " → " + who(r.member);
}
function pendingFor(r) {
  return t.events.filter(
    (e) =>
      e.pending &&
      !e.reversed &&
      [r.payer, r.member].includes(e.payer) &&
      [r.payer, r.member].includes(e.member) &&
      (e.from === r.c || e.additional?.some((x) => x.from === r.c)),
  );
}
function accounts() {
  const groups = new Map();
  for (const [index, r] of t.pairs.entries()) {
    const mine = [r.payer, r.member].includes(t.me);
    const other = r.payer === t.me ? r.member : r.payer;
    const key = mine ? other : [r.payer, r.member].sort().join("-");
    if (!groups.has(key))
      groups.set(key, {
        name: mine ? who(other) : direction(r),
        rows: [],
        amounts: [],
        pending: false,
      });
    const g = groups.get(key),
      pending = pendingFor(r),
      sign = r.payer === t.me ? -1 : 1;
    if (pending.length) g.pending = true;
    const display = mine ? signed(sign * r.total, r.c) : money(r.total, r.c);
    g.amounts.push(display);
    g.rows.push(
      '<section class="pair">' +
        spread(direction(r), money(r.total, r.c)) +
        list(r.items, (x) =>
          spread(esc(x.title) + " · " + esc(x.id), signed(x.value * sign, r.c)),
        ) +
        list(
          pending,
          (e) =>
            '<div class="pending">' +
            spread("Pending · " + direction(e), money(e.net, e.to)) +
            (t.owner || e.member === t.me
              ? btn(
                  "confirmPayment:" + e.id,
                  e.member === t.me ? "Confirm received" : "Finalize as owner",
                )
              : "Waiting for confirmation") +
            "</div>",
        ) +
        (r.available && (r.payer === t.me || t.owner)
          ? spread(
              "Available",
              btn(
                "settle:" + index,
                (r.payer === t.me ? "Pay " : "Record ") +
                  money(r.available, r.c),
                "miniPay",
              ),
            )
          : "") +
        "</section>",
    );
  }
  const unresolved = t.orders.filter(
    (o) => o.status === "received" && !o.receiver,
  ).length;
  return (
    spread(title("Payouts"), btn("team", "Team", "linkBtn")) +
    (unresolved
      ? btn(
          "orders",
          unresolved + " missing receivers · Review orders",
          "danger",
        )
      : "") +
    (list(
      [...groups.values()],
      (g) =>
        '<details class="payline"><summary><span>' +
        g.name +
        (g.pending ? ' <i aria-label="Pending" class="amber">●</i>' : "") +
        '</span><span class="values">' +
        g.amounts.join("") +
        "</span></summary>" +
        g.rows.join("") +
        "</details>",
    ) ||
      card(
        unresolved
          ? "Review older receipts before settling."
          : "All caught up.",
      ))
  );
}
function historyPage() {
  return (
    title("Payment history") +
    '<input id="query" type="search" placeholder="Search name, method or order" aria-label="Search payments">' +
    '<details id="filters"><summary>Filters</summary>' +
    row(
      sel("person", "Member", { "": "Everyone", ...members() }),
      sel("unit", "Currency", { "": "All", ...currencies }),
    ) +
    row(
      '<label>From<input type="date" id="since"></label>',
      '<label>To<input type="date" id="until"></label>',
    ) +
    btn("clearFilters", "Clear filters", "linkBtn") +
    '</details><div id="results"></div>'
  );
}
function historyRows() {
  const query = val("query").toLowerCase(),
    person = val("person"),
    currency = val("unit");
  const rows = [...t.events, ...t.audit].sort((a, b) => b.at - a.at);
  let day = "",
    html = "";
  for (const e of rows) {
    const d = new Date(e.at),
      date = [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0"),
      ].join("-");
    if (
      (val("since") && date < val("since")) ||
      (val("until") && date > val("until"))
    )
      continue;
    if (person && ![e.member, e.payer, e.by].includes(person)) continue;
    if (currency && ![e.from, e.to].includes(currency)) continue;
    const parts = list(e.parts || [], (p) =>
      spread(
        esc(p.order) +
          " · " +
          esc(t.orders.find((o) => o.id === p.order)?.title || "Archived"),
        money(
          p.value,
          p.currency ||
            e.additional?.find((x) => x.order === p.order)?.from ||
            e.from,
        ),
      ),
    );
    const titleText = e.kind
      ? esc(e.title) + " · " + esc(e.order)
      : direction(e);
    const tag = e.kind
      ? {
          deleteOrder: "Deleted",
          edit: "Edited",
          undoReceipt: "Receipt undone",
        }[e.kind]
      : e.reversed
        ? "Reversed"
        : e.pending
          ? "Pending"
          : "Settled";
    if (
      query &&
      ![titleText, e.method, parts, e.id, tag, named(e.by)]
        .join(" ")
        .toLowerCase()
        .includes(query)
    )
      continue;
    if (day !== date) {
      day = date;
      html +=
        '<h3 class="day">' +
        d.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }) +
        "</h3>";
    }
    const time = d.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });
    html +=
      '<details class="payline"><summary><span>' +
      titleText +
      "<small>" +
      time +
      " · " +
      tag +
      "</small></span>" +
      (e.kind ? "" : money(e.net, e.to)) +
      "</summary>" +
      (e.kind
        ? "By " + who(e.by)
        : spread(esc(e.method), money(e.base, e.from)) +
          parts +
          feeSummary(e.fees || [], e.to) +
          (e.total ? spread("Sender cost", money(e.total, e.to)) : "") +
          (e.ratio
            ? "<p>Rate · " +
              esc(e.ratio.net) +
              " / " +
              esc(e.ratio.source) +
              "</p>"
            : "<p>" + esc(e.source) + " " + esc(e.rate) + "</p>") +
          (e.confirmedBy
            ? "<p>Confirmed by " + who(e.confirmedBy) + "</p>"
            : "") +
          (e.reversed
            ? "<p>" + esc(e.reversed.reason) + "</p>"
            : t.owner
              ? btn(
                  "reverse:" + e.id,
                  e.pending ? "Cancel report" : "Reverse payment",
                  "danger",
                )
              : "")) +
      "</details>";
  }
  $("results").innerHTML = html || card("No matching payments.");
}
function payment(r) {
  const credit = t.orders.filter((o) =>
    r.items.some((i) => i.id === o.id && i.value > 0),
  );
  const ref = credit.find((o) => o.receipt && o.original !== o.currency);
  const other = ref
    ? t.pairs.find(
        (x) =>
          x.payer === r.payer &&
          x.member === r.member &&
          x.c === ref.original &&
          x.available,
      )
    : null;
  return (
    title(direction(r)) +
    hero("Available to settle", money(r.available, r.c)) +
    card(
      input("value", "Partial payment (blank for all)", "", true) +
        row(
          sel("from", "From", { [r.c]: currencies[r.c] }),
          currency("to", "To", r.c),
        ) +
        rateFields() +
        "<details><summary>Use a receipt rate</summary>" +
        row(
          input("src", "Original amount", "", true),
          input("dst", "Net received", "", true),
        ) +
        "</details>" +
        (other
          ? "<h2>Include older balances at receipt rate</h2>" +
            list(
              other.items.filter((i) => i.value > 0),
              (i) =>
                box(
                  "additional",
                  i.id,
                  i.title + " · " + fmt(i.value, other.c) + " " + other.c,
                ),
            )
          : "") +
        input("method", "Payment method", "Manual transfer") +
        fees([], true) +
        (t.owner
          ? box("direct", "yes", "Finalize directly as owner", false)
          : "") +
        btn("previewPay", "Review payment", "primary"),
    )
  );
}

function team() {
  return (
    title("Team") +
    (t.owner
      ? "<details><summary>Ledger settings</summary>" +
        spread(esc(t.title), esc(t.id.slice(-6))) +
        btn("resetFinance", "Reset finances", "danger") +
        "</details>"
      : "") +
    card(
      spread(
        "<b>" + esc(t.title) + "</b>",
        "<small>" + t.members.length + " members</small>",
      ) +
        btn("invite", "Invite friends", "primary") +
        "<p>Share one link with your team. The owner approves each request.</p>",
    ) +
    card(
      row(input("newTeam", "Workspace name"), btn("createTeam", "Create team")),
    ) +
    (t.owner
      ? card(
          row(input("label", "Name or alias"), btn("member", "Add member")),
        ) +
        list(t.requests, (r) =>
          card(
            "Link request " +
              esc(r.label) +
              " <bdi>" +
              r.uid +
              "</bdi>" +
              (r.member
                ? " → " + who(r.member)
                : sel("bind" + r.id, "Link to", {
                    new: "New member",
                    ...Object.fromEntries(
                      t.members
                        .filter((m) => !m.linked)
                        .map((m) => [m.id, m.label]),
                    ),
                  })) +
              actions(
                btn("accept:" + r.id, "Approve"),
                btn("deny:" + r.id, "Decline", "danger"),
              ),
          ),
        )
      : "") +
    list(t.members, (m) =>
      card(
        spread(
          who(m.id),
          "<small>" +
            (m.isOwner ? "Owner" : m.linked ? "Member" : "Local") +
            "</small>",
        ) +
          (m.telegramId
            ? "<small>Telegram ID · " + m.telegramId + "</small>"
            : "") +
          (t.owner && m.id !== t.me
            ? actions(
                btn("rights:" + m.id, "Permissions"),
                !m.linked ? btn("invite:" + m.id, "Link Telegram") : "",
              )
            : ""),
      ),
    ) +
    "" +
    (t.owner
      ? card(
          "<h2>Backup</h2><p>" +
            (demo
              ? "Demo backups are unencrypted. Use sample data only."
              : "Encrypted backups open in a separate ledger using this account and bot key. Invites and access rights are excluded.") +
            "</p>" +
            btn("backup", "Download backup") +
            '<label>Restore as a new ledger<input type="file" id="restore" accept=".backup"></label>',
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
  } else if (next === "pay") root.innerHTML = payment(payPair);
  else if (next === "inspect") {
  } else if (next === "orders")
    root.innerHTML =
      title("Orders") +
      actions(
        can("create") ? btn("new", "+ New order") : "",
        t.orders.some((o) => o.canCollect && o.status === "done" && o.receiver)
          ? btn("collect", "Batch receipt")
          : "",
      ) +
      (list(
        t.orders.slice().reverse(),
        (o) =>
          '<details class="orderRow"><summary>' +
          esc(o.title) +
          '<span class="pill">' +
          statuses[o.status] +
          "</span></summary>" +
          order(o) +
          "</details>",
      ) || "<p>No orders yet.</p>");
  else
    root.innerHTML = {
      home,
      history: historyPage,
      balances: accounts,
      team,
      collect: receiptForm,
    }[next]();
  if (next === "history") historyRows();
  if (next === "inspect") {
    let o = t.orders.find((x) => x.id === id);
    root.innerHTML = order(o);
  }
  if (["inspect", "new", "pay", "collect"].includes(next))
    root.insertAdjacentHTML(
      "afterbegin",
      btn(
        next === "pay" ? "balances" : "orders",
        icon(ArrowLeft) + "Back",
        "linkBtn",
      ),
    );
  if (next === "team") {
    const end = root.lastElementChild;
    if (t.owner && end.tagName === "ARTICLE") {
      const section = document.createElement("details");
      section.innerHTML = "<summary>Backup & restore</summary>";
      root.append(section);
      section.append(end);
    }
  }
  if (next === "home") setFast(fastCache?.team === t.id ? fastCache : {});
  if (next === "new") updateMethod();
  if (next === "pay") updateRate();
  $("nav").innerHTML = list(Object.entries(tabs), ([key, [label, path]]) =>
    btn(key, icon(path) + label, next === key ? "active" : ""),
  );
  window.scrollTo(0, 0);
}
function access(id) {
  let m = t.members.find((m) => m.id === id);
  let right = {
    create: "Create",
    edit: "Edit own orders",
    done: "Mark own orders delivered",
    cancel: "Cancel own orders",
  };
  let visible = {
    gross: "Gross income",
    net: "Net income",
    fees: "Fees",
    others: "Other shares",
  };
  modal(
    title("Permissions for " + who(id)) +
      list(Object.entries(right), ([k, s]) =>
        box("rights", k, s, m.rights.includes(k)),
      ) +
      "<h2>Visible to the team</h2>" +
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
      esc(f.label || "Fee") +
        " · " +
        {
          sender: "Sender pays",
          included: "Already deducted",
          deduct: "Deducted",
        }[f.mode],
      money(f.cost, c),
    ),
  );
function download(body) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([body], { type: "application/octet-stream" }),
  );
  a.download = "orders-" + t.id.slice(-6) + "-" + Date.now() + ".backup";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function resetFlow() {
  const b = await api({ team: t.id, type: "resetPreview" });
  check(t.id === b.id && t.rev === b.rev, "Refresh the team first");
  const code = "RESET " + b.id.slice(-6);
  modal(
    title("Reset finances") +
      "<p>" +
      esc(b.title) +
      " · " +
      esc(b.id) +
      "</p>" +
      spread("Orders", b.orders) +
      spread("Payments", b.events) +
      spread("Pending", b.pending) +
      spread("Members kept", b.members) +
      list(t.pairs, (r) => spread(direction(r), money(r.total, r.c))) +
      "<p>Erase orders, contributions, payments and financial history for this team only. Keep members and permissions. Restoring creates a separate team without linked members.</p>" +
      btn("resetDownload", "Download verified backup") +
      box("backupOK", "yes", "I saved the backup") +
      input("resetCode", "Type " + code),
    async () => {
      check(
        checked("backupOK").length &&
          val("resetCode") === code &&
          $("resetDownloadState")?.dataset.ready === "yes",
        "Save the backup and enter the code first.",
      );
      await save(
        { type: "resetFinance", body: b.body, confirm: code },
        "orders",
      );
      fastCache = null;
      draft = null;
    },
    "Reset this ledger",
  );
  const button = dialog.querySelector("[data-act=resetDownload]");
  button.id = "resetDownloadState";
  button.onclick = () => {
    download(b.body);
    button.dataset.ready = "yes";
  };
}
async function changeOrder(change, id, data, previousReceiver) {
  const o = t.orders.find((o) => o.id === id);
  if (
    !o.receiver &&
    o.status === "received" &&
    change !== "save" &&
    !previousReceiver
  ) {
    return modal(
      title("Verify previous receiver") + receiverField(),
      () => {
        check(val("receiver"), "Choose the member who received the money");
        return changeOrder(change, id, data, val("receiver"));
      },
      "Review changes",
    );
  }
  const a = {
    team: t.id,
    change,
    id,
    data,
    rev: t.rev,
    receiver: o.receiver || previousReceiver,
  };
  const r = await api({ ...a, type: "previewChange" });
  const label = {
    save: "Save changes",
    deleteOrder: "Delete order",
    undoReceipt: "Undo receipt",
  }[change];
  function describe(d, n) {
    return n === 0
      ? "Settled"
      : (n > 0 ? direction(d) : who(d.member) + " → " + who(d.payer)) +
          " " +
          money(Math.abs(n), d.c);
  }
  modal(
    title(label) +
      "<p>" +
      esc(o.title) +
      "</p>" +
      (r.final ? summary(r.final, r.currency) : "") +
      list(r.diffs, (d) =>
        card(
          spread("Before", describe(d, d.before)) +
            spread("After", describe(d, d.after)),
        ),
      ) +
      (r.pending
        ? "<p>Pending payments keep their original amounts.</p>"
        : "") +
      "<p>Recorded payments stay in history. This does not transfer money.</p>",
    () => save({ ...a, type: change }, "orders"),
    label,
  );
}
let checking = false,
  busy = 0;
async function refresh(manual = false) {
  if (!t || checking || busy || document.hidden) return;
  checking = true;
  const original = t,
    here = page;
  try {
    const info = await api({ type: "sync", team: t.id });
    if (t !== original || busy || here !== page) return;
    if (info.rev === t.rev && !manual) {
      $("syncNote").hidden = true;
      return;
    }
    if (info.epoch !== t.epoch) {
      dialog.close();
      draft = null;
      fastCache = null;
      await load(t.id);
      go("home");
      toast("Ledger reset");
      return;
    }
    if (
      dialog.open ||
      ["new", "pay", "collect"].includes(page) ||
      root.querySelector("input:focus,select:focus") ||
      (page === "team" &&
        [...root.querySelectorAll("input")].some((x) => x.value))
    ) {
      if (info.rev !== t.rev) {
        $("syncNote").textContent =
          "New data available. Review changes before saving.";
        $("syncNote").hidden = false;
        if (manual && !dialog.open) {
          const fresh = await api({ type: "get", team: t.id });
          if (t !== original || page !== here) return;
          const prev = t.orders.find((o) => o.id === editId),
            latest = fresh.orders.find((o) => o.id === editId);
          const details =
            here === "new" && prev
              ? "<p>" +
                esc(prev.title) +
                " → " +
                esc(latest?.title || "Deleted") +
                "</p>" +
                spread(
                  "Logged cash",
                  prev.progress + " → " + (latest?.progress ?? 0),
                ) +
                (latest?.net != null
                  ? spread("Updated net", money(latest.net, latest.original))
                  : "")
              : "";
          modal(
            title("Ledger changed") +
              details +
              "<p>Back keeps your unsaved inputs. Reload discards this form and opens the updated list.</p>",
            () => {
              dialog.close();
              draft = false;
              t = fresh;
              go(
                here === "pay"
                  ? "balances"
                  : here === "team"
                    ? "team"
                    : "orders",
              );
              $("syncNote").hidden = true;
            },
            "Reload",
          );
        }
      } else if (manual) toast("Up to date");
      return;
    }
    const next = await api({ type: "get", team: t.id });
    if (
      t !== original ||
      page !== here ||
      busy ||
      dialog.open ||
      root.querySelector("input:focus,select:focus")
    )
      return;
    const y = window.scrollY;
    const opened = [...root.querySelectorAll("details[open]")].map(
      (d) => d.dataset.key || d.querySelector("summary")?.textContent,
    );
    const filters = Object.fromEntries(
      ["query", "since", "until", "person", "unit"].map((k) => [k, val(k)]),
    );
    t = next;
    $("teams").innerHTML = opts(
      Object.fromEntries(t.teams.map((x) => [x.id, x.title])),
      t.id,
    );
    go(
      page === "inspect" && !t.orders.some((o) => o.id === active)
        ? "orders"
        : page,
      active,
    );
    if (page === "history") {
      for (const [id, v] of Object.entries(filters)) $(id).value = v;
      historyRows();
    }
    for (const d of root.querySelectorAll("details"))
      d.open = opened.includes(
        d.dataset.key || d.querySelector("summary")?.textContent,
      );
    window.scrollTo(0, y);
    $("syncNote").hidden = true;
    if (manual) toast("Updated");
  } catch (e) {
    $("syncNote").hidden = false;
    $("syncNote").textContent = "Could not refresh. Showing last saved data.";
  } finally {
    checking = false;
  }
}
setInterval(() => refresh(), 20000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});

async function click(el) {
  const [k, id, c] = el.dataset.act.split(":");

  if (k === "resetFinance") return resetFlow();
  if (k === "new") {
    fastCache = null;
    return go("home");
  }
  if (k === "clearFilters") return go("history");
  if (k === "settle") {
    payPair = t.pairs[Number(id)];
    return go("pay", payPair.member);
  }
  if (k === "confirmPayment") {
    const e = t.events.find((e) => e.id === id);
    return modal(
      title("Confirm payment") +
        spread(direction(e), money(e.net, e.to)) +
        "<p>Verify the transfer before confirming.</p>",
      () => save({ type: "confirmPayment", id }, "balances"),
      "Confirm received",
    );
  }
  if (k === "deleteOrder" || k === "undoReceipt") return changeOrder(k, id);
  if (k === "sample") {
    setFast({ qty: "7", price: "4.46", count: "6" });
    return;
  }
  if (k === "extraFee") {
    addFastFee();
    drawFast();
    return;
  }
  if (k === "dropFee") {
    el.closest(".row").remove();
    drawFast();
    return;
  }
  if (k === "record") return record();
  if (k === "copySplit") {
    const message = [...$("liveResult").querySelectorAll(".spread")]
      .map((r) => r.innerText.replace(/\n/g, " · "))
      .join("\n");
    try {
      await navigator.clipboard.writeText(message);
      toast("Copied");
    } catch {
      modal(
        '<textarea readonly rows="8" style="width:100%">' +
          esc(message) +
          "</textarea>",
      );
    }
    return;
  }
  if (k === "perM" || k === "flat" || k === "basis") {
    const state = fastState();
    if (k === "basis" && method !== id) {
      state.method = id;
      state.values = [];
    }
    if (k !== "basis") {
      state.flat = k === "flat";
      state.total = val("flatPrice");
    }
    setFast(state);
    return;
  }
  if (k === "inspect") return go("inspect", id);
  if (["team", "orders", "history", "balances"].includes(k) && !demo) {
    $("teams").disabled = true;
    try {
      await load(t.id);
    } finally {
      $("teams").disabled = false;
    }
  }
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
    if (k === "rob") $("targetBox").open = true;
    if (k === "rob" && !val("target")) $("target").value = "6M";
    return;
  }
  if (k === "online") {
    let from = val("from"),
      to = val("to"),
      r = await api({ type: "rate", from, to });
    if (val("from") !== from || val("to") !== to) return;
    $("rate").value = r.rate;
    $("rate").dataset.source = r.source;
    $("sourceInfo").textContent = "Reference rate " + r.source;
    return;
  }
  if (k === "convert")
    return ($("fx").innerHTML = hero(
      "Converted amount",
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
    return toast("Draft saved");
  }
  if (k === "readDraft") {
    let r = await api({ type: "readDraft", team: t.id });
    check(r.data, "No saved draft");
    return modal(
      "Replace the form with your saved draft?",
      () => {
        dialog.close();
        draft = { data: r.data };
        go("new");
      },
      "Load",
    );
  }
  if (k === "preview") {
    let data = readOrder(),
      q = quote(data);
    check(data.title, "Enter an order name");
    check(data.receiver, "Choose the receiver");
    if (editId && t.orders.find((o) => o.id === editId)?.status === "received")
      return changeOrder("save", editId, data);
    return modal(
      title(esc(data.title)) +
        hero("Net to split", money(q.net, data.currency)) +
        feeSummary(q.fees, data.currency) +
        (data.split.startsWith("live")
          ? "<p>Shares are based on each person's entries and finalized at delivery.</p>"
          : summary(q.shares, data.currency)) +
        (q.remaining
          ? spread("Remaining", money(q.remaining, data.currency))
          : ""),
      async () => {
        await save({ type: "save", data, id: editId }, "orders");
        draft = null;
      },
      "Save order",
    );
  }
  if (k === "done" || k === "cancel")
    return modal(
      k === "done"
        ? "Mark as delivered? The receiver or owner must confirm receipt."
        : "Cancel this order?",
      () => save({ type: k, id }),
    );
  if (k === "allocate") {
    let o = t.orders.find((o) => o.id === id);
    return modal(
      title("Allocate balance") +
        money(o.unassigned, o.currency) +
        list(o.participants, (m) => input("alloc" + m, who(m), "", true)),
      () =>
        save({
          type: "allocate",
          id,
          shares: Object.fromEntries(
            o.participants
              .map((m) => [m, val("alloc" + m)])
              .filter((e) => e[1]),
          ),
        }),
    );
  }
  if (k === "cash" || k === "minutes") {
    const o = t.orders.find((x) => x.id === id),
      time = k === "minutes";
    const total = (time ? o.minutesBy : o.cashBy)[t.me] || 0;
    return modal(
      title(time ? "Log my time" : "Log my cash") +
        "<p>" +
        who(t.me) +
        " · " +
        countText(total) +
        (time ? " min" : " cash") +
        " logged</p>" +
        sel("entryMode", "Update", {
          add: "Add to my total",
          replace: "Correct my total",
        }) +
        input(
          "cash",
          time ? "Minutes" : "Cash amount",
          "",
          time,
          time ? "45" : "300K",
        ) +
        "<p>Everyone on this order can see your entry.</p>",
      async () => {
        if (time)
          check(/^\d+$/.test(latin(val("cash"))), "Enter whole minutes");
        await save(
          {
            type: time ? "logTime" : "addCash",
            id,
            value: time ? latin(val("cash")) : val("cash"),
            replace: val("entryMode") === "replace",
          },
          "orders",
        );
      },
      "Save entry",
    );
  }
  if (k === "previewCollect") {
    let ids = checked("collect");
    check(ids.length, "Choose an order");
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
      title("Review receipt") +
        list(result, (o) =>
          card(
            esc(t.orders.find((x) => x.id === o.id).title) +
              summary(o.shares, o.currency) +
              (o.excluded
                ? spread("Deductions", money(o.excluded, o.currency))
                : "") +
              (o.unassigned
                ? spread("Unallocated", money(o.unassigned, o.currency))
                : ""),
          ),
        ),
      () => save({ type: "collect", ids, receipt }, "balances"),
      "I received the funds",
    );
  }
  if (k === "previewPay") {
    let a = {
      team: t.id,
      member: active,
      payer: payPair.payer,
      pending: !t.owner || !checked("direct").length,
      additional: checked("additional"),

      from: val("from"),
      to: val("to"),
      value: val("value"),
      rate: val("rate"),
      source: $("rate").dataset.source || "Manual",
      method: val("method"),
      fees: readFees(),
    };

    if (val("src") || val("dst")) {
      a.ratio = { source: val("src"), net: val("dst") };
      a.source = "Receipt rate";
      a.rate = "";
    }
    let p = await api({ ...a, type: "previewPay" });
    return modal(
      title(direction(payPair)) +
        hero("Member receives", money(p.net, p.to)) +
        spread("Original amount", money(p.base, p.from)) +
        list(p.additional, (x) =>
          spread(
            "Prior balance " + money(x.value, x.from),
            money(x.converted, p.to),
          ),
        ) +
        feeSummary(p.fees, p.to) +
        spread("Sender pays", money(p.total, p.to)) +
        spread("Remaining on selected orders", money(p.after, p.from)) +
        "<p>Pay outside the bot. Confirm only after sending the money.</p>",
      () => save({ ...a, type: "pay" }, "balances"),
      a.pending ? "Mark as paid" : "Finalize as owner",
    );
  }
  if (k === "reverse")
    return modal(
      input("reason", "Reason for reversal") +
        "<p>This reopens the balance. No money will move.</p>",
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
        "Invites are unavailable in demo mode. The owner approves each link request in Telegram.",
      );
    let r = await save({ type: id ? "invite" : "groupInvite", member: id });
    const url =
      "https://t.me/" + (t.bot || "orderdotbot") + "?start=join_" + r.invite;
    return modal(
      title(id ? "Link " + who(id) : "Invite friends") +
        "<p>" +
        (id
          ? "Single use. This links an existing balance."
          : "Anyone with this link can request access. Creating another link replaces yours.") +
        ' Expires in 24 hours.</p><input id="inviteUrl" dir="ltr" readonly value="' +
        esc(url) +
        '">' +
        actions(
          btn("copyInvite", "Copy link"),
          btn("shareInvite", "Share in Telegram"),
        ),
    );
  }
  if (k === "copyInvite") {
    const input = $("inviteUrl");
    input.select();
    try {
      await navigator.clipboard.writeText(input.value);
      el.textContent = "Copied";
    } catch {
      input.focus();
      input.select();
      $("issue").textContent = "Copy the selected link.";
    }
    return;
  }
  if (k === "shareInvite")
    return window.Telegram.WebApp.openTelegramLink(
      "https://t.me/share/url?url=" + encodeURIComponent(val("inviteUrl")),
    );
  if (k === "accept" || k === "deny") {
    const link = val("bind" + id);
    return save({
      type: "approve",
      request: id,
      accept: k === "accept",
      linkTo: link === "new" ? null : link,
    });
  }
}
function updateMethod() {
  const live = val("split").startsWith("live");
  for (const field of root.querySelectorAll("input[id^=fixed]"))
    field.closest("label").hidden = live;
  if (val("split") === "liveCash") $("targetBox").open = true;
}
function error(e) {
  let s = e.message || "Connection failed. Try again";
  if (dialog.open) $("issue").textContent = s;
  else toast(s);
}
document.addEventListener("click", async (e) => {
  let el = e.target.closest("button[data-act]");
  if (e.target.readOnly) e.target.select();
  if (!el || el.disabled) return;
  if (el.dataset.act === "refresh") return refresh(true);
  busy++;
  el.disabled = true;
  try {
    await click(el);
  } catch (e) {
    error(e);
  } finally {
    busy--;
    el.disabled = false;
  }
});
root.addEventListener("change", async (e) => {
  if (e.target.id !== "restore") return;
  const file = e.target.files[0];
  if (!file) return;
  modal(
    "Restore a separate copy without member access?",
    async () => {
      check(file.size <= 3900000, "File too large");
      const copy = await api({ type: "restore", body: await file.text() });
      await load(copy.id);
      dialog.close();
      draft = null;
      go("home");
    },
    "Restored",
  );
});
function updateRate() {
  const hide =
    val("from") === val("to") ||
    (["IRR", "IRT"].includes(val("from")) &&
      ["IRR", "IRT"].includes(val("to")));
  $("rate").parentElement.hidden = hide;
  $("sourceInfo").hidden = hide;
  root.querySelector("[data-act=online]").hidden =
    hide || ![val("from"), val("to")].every((c) => ["USD", "EUR"].includes(c));
  if (hide) {
    $("src").value = "";
    $("dst").value = "";
  }
  $("src").closest("details").hidden = hide;
}
root.addEventListener("input", (e) => {
  if (page === "history") return historyRows();
  if (e.target.id === "split") updateMethod();
  if (page === "home") {
    if (e.target.id === "players") resetWeights();
    drawFast();
    return;
  }
  if (page === "pay" && e.target.id === "to") updateRate();

  if (page === "new" && $("title")) draft = { id: editId, data: readOrder() };
  if (e.target.name === "hasReceipt") $("fields").hidden = !e.target.checked;
  if (e.target.id === "rate" || ["from", "to"].includes(e.target.id)) {
    if (e.target.id !== "rate") $("rate").value = "";
    $("rate").dataset.source = "";
    $("sourceInfo").textContent = "Manual rate";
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
    check(
      app.initData && app.Serverless,
      "Open this app in the latest Telegram version.",
    );
    app.ready();
    app.expand();
  }
  await load();
  go("home");
}
start().catch((e) => {
  root.innerHTML = card(
    esc(e.message || "Connection failed") + "<p>Reopen in Telegram.</p>",
  );
});
