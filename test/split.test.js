import test from "node:test";
import assert from "node:assert/strict";
import { splitRun, splitMessage } from "../tgcloud/lib/split.js";
import { fresh, mutate } from "../tgcloud/lib/book.js";
const example = { qty: "7", price: "4.46", count: 6 };
test("inline cash quote conserves cents and deducts fees once", () => {
  assert.deepEqual(splitRun(example).shares, [521, 521, 520, 520, 520, 520]);
  assert.match(splitMessage("۷m ۴٫۴۶ ۶ ۵٪"), /29\.66/);
  assert.equal(splitRun({ ...example, fees: [{ value: "2.00" }] }).net, 2922);
  assert.equal(splitRun({ ...example, qty: "6.5" }).net, 2899);
});
test("time and cash split by contribution", () => {
  assert.deepEqual(
    splitRun({ total: 30, count: 3, method: "time", values: [60, 30, 0] })
      .shares,
    [2000, 1000, 0],
  );
  assert.throws(() =>
    splitRun({ ...example, method: "cash", values: [1, 2, 3, 4, 5, 6] }),
  );
  const q = splitRun({
    ...example,
    method: "cash",
    values: ["2M", "1M", "1M", "1M", "1M", "1M"],
  });
  assert.equal(q.shares[0], 892);
  const t = fresh("example", 9, "Test");
  mutate(t, 9, {
    type: "save",
    rev: 0,
    op: "one",
    data: { ...q.data, title: "Sample" },
    aliases: [
      { id: "m1" },
      ...[1, 2, 3, 4, 5].map((i) => ({ label: "P" + i })),
    ],
  });
  assert.equal(t.members.length, 6);
  assert.equal(t.orders[0].calc.shares.m1, 892);
  assert.equal(t.orders[0].status, "open");
});
