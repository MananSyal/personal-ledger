import assert from "node:assert/strict";
import { parseAmountToMinor, formatMoney, minorToInput } from "../src/lib/money";
import { summarize, pctChange, budgetStatus, savingsRate, bucketSeries, type TxLite } from "../src/lib/finance";
import { addMonths, isValidDay, monthBounds, lastDayOfMonth } from "../src/lib/dates";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };
const tx = (type: TxLite["type"], amount: number, date = "2027-01-05", categoryId: string | null = "c"): TxLite => ({ id: String(Math.random()), type, amount, date, categoryId, title: "x" });

t("decimal parsing has no float error", () => {
  assert.equal(parseAmountToMinor("0.1"), 10);
  assert.equal(parseAmountToMinor("19.99"), 1999);
  assert.equal(parseAmountToMinor("1,234.5"), 123450);
  assert.equal(parseAmountToMinor("0.30"), 30);
  assert.equal(parseAmountToMinor("1.005"), null);
  assert.equal(parseAmountToMinor("-5"), null);
  assert.equal(parseAmountToMinor("-5", true), -500);
  assert.equal(parseAmountToMinor("abc"), null);
  assert.equal(parseAmountToMinor("1e5"), null);
  assert.equal(parseAmountToMinor("12,50"), null); // decimal comma must not become 1250
  assert.equal(parseAmountToMinor("12,34,567.89"), 123456789);
  assert.equal(parseAmountToMinor("99999999999"), null);
  assert.equal(minorToInput(-1234), "-12.34");
});
t("0.1 + 0.2 style sums stay exact", () => {
  const s = summarize([tx("EXPENSE", parseAmountToMinor("0.1")!), tx("EXPENSE", parseAmountToMinor("0.2")!)]);
  assert.equal(s.expenses, 30);
});
t("transfers never count as income/expense", () => {
  const s = summarize([tx("INCOME", 100000), tx("EXPENSE", 40000), tx("TRANSFER", 999999, "2027-01-05", null)]);
  assert.deepEqual([s.income, s.expenses, s.net, s.savingsRate], [100000, 40000, 60000, 60]);
});
t("zero income / empty / negative net", () => {
  assert.equal(summarize([]).savingsRate, null);
  assert.equal(summarize([tx("EXPENSE", 500)]).savingsRate, null);
  assert.equal(savingsRate(10000, -5000), -50);
  assert.equal(pctChange(5, 0), null);
  assert.equal(pctChange(150, 100), 50);
  assert.equal(pctChange(-50, -100), 50);
});
t("budget status thresholds", () => {
  assert.equal(budgetStatus(10000, 7900).state, "ok");
  assert.equal(budgetStatus(10000, 8000).state, "warn");
  assert.equal(budgetStatus(10000, 10000).state, "warn");
  const o = budgetStatus(10000, 12500);
  assert.deepEqual([o.state, o.remaining, o.pct], ["over", -2500, 125]);
});
t("bucket series fills gaps and skips transfers", () => {
  const b = bucketSeries([tx("INCOME", 100, "2027-01-01"), tx("EXPENSE", 30, "2027-01-03"), tx("TRANSFER", 50, "2027-01-02", null)], "2027-01-01", "2027-01-04", "day");
  assert.deepEqual(b.map((x) => [x.income, x.expenses]), [[100, 0], [0, 0], [0, 30], [0, 0]]);
  const m = bucketSeries([tx("EXPENSE", 5, "2027-02-10")], "2026-12-15", "2027-02-20", "month");
  assert.equal(m.length, 3);
});
t("dates", () => {
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2027-01", -13), "2025-12");
  assert.equal(lastDayOfMonth("2028-02"), "2028-02-29");
  assert.deepEqual(monthBounds("2027-12"), { start: "2027-12-01", endExclusive: "2028-01-01" });
  assert.equal(isValidDay("2027-02-30"), false);
});
t("INR formatting", () => {
  assert.match(formatMoney(12345678, "INR"), /₹1,23,456\.78/);
});
console.log(`\n${n} test groups passed`);
