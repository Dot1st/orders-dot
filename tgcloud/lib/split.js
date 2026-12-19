import { check, quote, quantity, allocate, fmt, latin } from "./money.js";
export function splitRun({
  qty,
  price,
  total,
  currency = "USD",
  count,
  fees = [],
  method = "equal",
  values = [],
}) {
  const size = Number(latin(count));
  check(
    Number.isInteger(size) && size >= 1 && size <= 100,
    "Enter 1 to 100 people",
  );
  const people = Array.from({ length: size }, (_, i) => "p" + i);
  const data = { currency, people, fees, split: "equal" };
  if (total !== undefined) data.gross = total;
  else {
    const v = latin(qty);
    check(v, "Enter millions delivered");
    data.target = quantity(/[km]$|mil$/i.test(v) ? v : v + "M");
    data.lines = [
      {
        title: "Dirty Cash",
        price,
        unit: 1000000,
        qty: String(data.target),
        basis: "unit",
      },
    ];
  }
  const q = quote(data);
  check(["equal", "time", "cash"].includes(method));
  let shares = Object.values(q.shares);
  if (method !== "equal") {
    const weights = people.map((_, i) => {
      const s = latin(values[i]);
      check(
        s,
        "Enter " +
          (method === "time" ? "minutes" : "cash") +
          " for each player, including zeros",
      );
      if (/^0+([.,]0+)?[km]?$/i.test(s)) return 0;
      if (method === "time") {
        check(/^\d+$/.test(s), "Use whole minutes");
        return quantity(s);
      }
      return quantity(s);
    });
    if (method === "cash" && data.target) {
      const sum = weights.reduce((a, b) => a + b, 0);
      check(
        sum === data.target,
        "Cash entered: " +
          sum +
          " / " +
          data.target +
          ". Match the order total.",
      );
    }
    shares = allocate(q.net, weights);
    data.split = "manual";
    data.fixed = Object.fromEntries(
      people.map((p, i) => [p, fmt(shares[i], currency)]),
    );
  }
  return { data, shares, net: q.net, gross: q.gross };
}
export function splitMessage(text) {
  let [qty, price, count, fee = "0", ...extra] = latin(text)
    .toLowerCase()
    .replace(/^\/run\s+/, "")
    .replace(/\s*[%٪]$/, "%")
    .split(/\s+/);
  check(!extra.length, "Try 7m 4.46 6 or 7m 4.46 6 5%");
  const result = splitRun({
    qty,
    price,
    count,
    fees: [{ percent: fee.endsWith("%"), value: fee.replace(/%$/, "") }],
  });
  const usd = (n) => "$" + fmt(n, "USD");
  const lines = [
    usd(result.gross) + " total − " + usd(result.gross - result.net) + " fees",
    usd(result.net) + " to split",
    "",
  ];
  for (const n of new Set(result.shares)) {
    const ids = result.shares.flatMap((v, i) => (v === n ? [i + 1] : []));
    const label =
      ids.length === result.shares.length
        ? "Each person"
        : ids.length === 1
          ? "Player " + ids[0]
          : "Players " + ids[0] + "–" + ids.at(-1);
    lines.push(label + "  ·  " + usd(n) + (ids.length > 1 ? " each" : ""));
  }
  return lines.join("\n");
}
