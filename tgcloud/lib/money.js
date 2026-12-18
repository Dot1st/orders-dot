export function check(ok, msg = "ورودی نامعتبر است") {
  if (!ok) throw new Error(msg);
}
export const units = ["USD", "EUR", "IRT", "IRR"];
export function scale(c) {
  check(units.includes(c), "واحد ارز نامعتبر است");
  return c === "USD" || c === "EUR" ? 100n : 1n;
}
export function latin(s) {
  return String(s ?? "")
    .trim()
    .replace(/[۰-۹٠-٩]/g, (x) => String(x.charCodeAt(0) % 16))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
}
export function decimal(s) {
  let v = latin(s);
  if (v.includes(",")) {
    check(
      /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(v),
      "برای اعشار از نقطه استفاده کن",
    );
    v = v.replace(/,/g, "");
  }
  check(/^\d{1,16}(\.\d{1,12})?$/.test(v), "مبلغ یا تعداد نامعتبر است");
  let [a, b = ""] = v.split(".");
  return [BigInt(a + b), 10n ** BigInt(b.length)];
}
function safe(n) {
  check(n >= 0n && n <= 9007199254740991n, "مبلغ خارج از محدوده است");
  return Number(n);
}
function round(a, b) {
  check(b > 0n, "نرخ باید مثبت باشد");
  return safe((a * 2n + b) / (b * 2n));
}
export function amount(v, c) {
  let [a, b] = decimal(v);
  check((a * scale(c)) % b === 0n, "تعداد ارقام اعشار مبلغ را اصلاح کن");
  return safe((a * scale(c)) / b);
}
export function fmt(n, c) {
  let d = Number(scale(c));
  return (
    Math.floor(n / d) +
    (d === 100 ? "." + String(n % 100).padStart(2, "0") : "")
  );
}
export function quantity(s) {
  let v = latin(s)
      .toLowerCase()
      .replace(/\s*(mil|m|k)$/, "$1"),
    u = v.match(/(mil|m|k)$/)?.[1] || "",
    [a, b] = decimal(u ? v.slice(0, -u.length) : v);
  a *= u === "k" ? 1000n : u ? 1000000n : 1n;
  check(a > 0n && a % b === 0n, "تعداد باید عدد صحیح مثبت باشد");
  return safe(a / b);
}
export function convert(n, from, to, rate) {
  let [a, b] =
    from === to
      ? [1n, 1n]
      : from === "IRR" && to === "IRT"
        ? [1n, 10n]
        : from === "IRT" && to === "IRR"
          ? [10n, 1n]
          : decimal(rate);
  check(a > 0n, "نرخ باید مثبت باشد");
  return round(BigInt(n) * a * scale(to), b * scale(from));
}
export function allocate(n, weights) {
  check(
    Number.isSafeInteger(n) &&
      n >= 0 &&
      weights.length > 0 &&
      weights.every((x) => Number.isSafeInteger(x) && x >= 0),
  );
  let sum = weights.reduce((a, b) => a + BigInt(b), 0n);
  check(sum > 0n, "مجموع سهم‌ها صفر است");
  let rem = weights.map((w, i) => ({ i, r: (BigInt(n) * BigInt(w)) % sum }));
  let out = weights.map((w) => safe((BigInt(n) * BigInt(w)) / sum));
  rem
    .sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1))
    .slice(0, n - out.reduce((a, b) => a + b, 0))
    .forEach((x) => out[x.i]++);
  return out;
}
export function charges(base, c, list = [], allowExtra = false) {
  check(Array.isArray(list) && list.length <= 30);
  let net = base,
    extra = 0;
  const fees = list.map((f) => {
    const mode = f.mode || "deduct";
    check(
      ["deduct", "included", "sender"].includes(mode) &&
        (allowExtra || mode !== "sender"),
    );
    let cost;
    if (f.percent) {
      let [p, q] = decimal(f.value);
      check(p <= 100n * q, "درصد بیشتر از صد است");
      cost = round(BigInt(net) * p, q * 100n);
    } else
      cost = convert(
        amount(f.value, f.currency || c),
        f.currency || c,
        c,
        f.rate,
      );
    if (mode === "deduct") net -= cost;
    if (mode === "sender") extra += cost;
    check(net >= 0, "کارمزد از مبلغ بیشتر است");
    return { ...f, mode, cost };
  });
  check(Number.isSafeInteger(net + extra));
  return { net, fees, total: net + extra, extra };
}
export function quote(o) {
  let c = o.currency,
    people = o.people;
  scale(c);
  check(
    Array.isArray(people) &&
      people.length &&
      people.length <= 100 &&
      new Set(people).size === people.length,
    "اعضا را انتخاب کن",
  );
  let lines = o.lines || [];
  check(Array.isArray(lines) && lines.length <= 50);
  const fixedPrice = o.gross ? amount(o.gross, c) : 0;
  let percentages = lines.some((l) => l.basis === "percent");
  let weights = lines.map((l) => {
    if (percentages) {
      check(
        l.basis === "percent" && fixedPrice > 0,
        "همهٔ ردیف‌ها باید درصدی باشند",
      );
      return amount(l.price, "USD");
    }
    if (l.basis === "total") return amount(l.price, c);
    let [a, b] = decimal(l.price);
    check([1, 1000, 1000000].includes(+l.unit));
    return round(BigInt(quantity(l.qty)) * a * scale(c), b * BigInt(l.unit));
  });
  const sum = (arr) => arr.reduce((a, b) => a + b, 0);
  if (percentages) {
    check(sum(weights) === 10000, "مجموع درصدها باید ۱۰۰ باشد");
    weights = allocate(fixedPrice, weights);
  }
  let gross = lines.length ? sum(weights) : fixedPrice;
  check(
    gross > 0 &&
      Number.isSafeInteger(gross) &&
      (!fixedPrice || gross === fixedPrice),
    "مجموع ردیف‌ها با مبلغ سفارش یکسان نیست",
  );
  let result = charges(gross, c, o.fees);
  let shares = Object.fromEntries(people.map((id) => [id, 0])),
    remaining = result.net;
  if (o.split === "lines") {
    check(lines.length > 0, "ردیف اضافه کن");
    allocate(result.net, weights).forEach((value, i) => {
      let ids = lines[i].people;
      check(
        ids?.length &&
          new Set(ids).size === ids.length &&
          ids.every((id) => people.includes(id)),
        "اعضای هر ردیف را انتخاب کن",
      );
      allocate(
        value,
        ids.map(() => 1),
      ).forEach((v, j) => (shares[ids[j]] += v));
    });
    remaining = 0;
  } else {
    let rest = [];
    for (let id of people) {
      let v = o.fixed?.[id];
      if (v == null || v === "") rest.push(id);
      else {
        shares[id] = amount(v, c);
        remaining -= shares[id];
      }
    }
    check(remaining >= 0, "سهم دستی از خالص بیشتر است");
    if (o.split === "manual") check(!remaining, "کل خالص را تقسیم کن");
    else if (o.split !== "hold" && remaining) {
      check(rest.length, "برای مانده یک عضو انتخاب کن");
      allocate(
        remaining,
        rest.map(() => 1),
      ).forEach((v, i) => (shares[rest[i]] = v));
      remaining = 0;
    }
  }
  return { ...result, gross, shares, remaining, weights };
}
export function receipt(base, from, to, r, prior = false) {
  const source = amount(r.source, from),
    net = amount(r.net, to);
  check(
    source > 0 && net > 0 && (prior || base <= source),
    "مبلغ برداشت با طلب‌ها سازگار نیست",
  );
  if (r.before)
    check(
      amount(r.before, to) - amount(r.fee || "0", to) === net,
      "واریزی با کارمزد رسید نمی‌خواند",
    );
  return round(BigInt(base) * BigInt(net), BigInt(source));
}
