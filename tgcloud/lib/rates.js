import { fetch, cache } from "sdk";
import { check } from "./money.js";
export async function rates(from, to) {
  check(
    ["USD", "EUR"].includes(from) && ["USD", "EUR"].includes(to) && from !== to,
    "Enter a manual rate for this pair",
  );
  let key = "fx:" + from + to,
    r = await cache.get(key);
  if (!r) {
    let res = await fetch(
      "https://api.frankfurter.dev/v2/rates?base=" +
        from +
        "&quotes=" +
        to +
        "&providers=ECB",
    );
    check(res.ok, "Rate unavailable");
    r = (await res.json())[0];
    check(
      r?.base === from &&
        r.quote === to &&
        Number.isFinite(r.rate) &&
        r.rate > 0,
    );
    await cache.set(key, r, { ttl: 1800 });
  }
  const age = Date.now() - Date.parse(r.date);
  check(age >= 0 && age < 5 * 86400000, "Rate unavailable. Enter a manual rate");
  return { rate: String(r.rate), source: "ECB · " + r.date };
}
