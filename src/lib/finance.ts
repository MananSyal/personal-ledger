// Pure financial calculations. Integer minor units in, integer minor units out.
// No I/O here so the logic is trivially testable (see scripts/test-finance.ts).

import { addDays, daysInMonth, diffDays, monthShort, parseDay, startOfWeek } from "./dates";

export interface TxLite {
  id: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  amount: number;
  date: string; // YYYY-MM-DD
  categoryId: string | null;
  title: string;
}

export interface Summary {
  income: number;
  expenses: number;
  net: number;
  /** Percentage, or null when there is no income to compare against. */
  savingsRate: number | null;
}

export function summarize(txs: TxLite[]): Summary {
  let income = 0;
  let expenses = 0;
  for (const t of txs) {
    if (t.type === "INCOME") income += t.amount;
    else if (t.type === "EXPENSE") expenses += t.amount;
  }
  return { income, expenses, net: income - expenses, savingsRate: savingsRate(income, income - expenses) };
}

export function savingsRate(income: number, net: number): number | null {
  if (income <= 0) return null;
  return Math.round((net * 1000) / income) / 10;
}

/** Percent change from prev to cur. Null when there is nothing to compare. */
export function pctChange(cur: number, prev: number): number | null {
  if (prev === 0) return null;
  return Math.round(((cur - prev) * 1000) / Math.abs(prev)) / 10;
}

export function inRange(t: { date: string }, from: string, to: string) {
  return t.date >= from && t.date <= to;
}

export interface CategoryTotal {
  categoryId: string | null;
  total: number;
  count: number;
}

export function expenseByCategory(txs: TxLite[]): CategoryTotal[] {
  const map = new Map<string | null, CategoryTotal>();
  for (const t of txs) {
    if (t.type !== "EXPENSE") continue;
    const cur = map.get(t.categoryId) ?? { categoryId: t.categoryId, total: 0, count: 0 };
    cur.total += t.amount;
    cur.count += 1;
    map.set(t.categoryId, cur);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export type Granularity = "day" | "week" | "month";

export interface Bucket {
  key: string; // bucket start day (YYYY-MM-DD) or month (YYYY-MM)
  label: string;
  income: number;
  expenses: number;
  net: number;
}

export function pickGranularity(from: string, to: string): Granularity {
  const span = diffDays(from, to) + 1;
  if (span <= 45) return "day";
  if (span <= 150) return "week";
  return "month";
}

function bucketKey(day: string, g: Granularity): string {
  if (g === "day") return day;
  if (g === "week") return startOfWeek(day);
  return day.slice(0, 7);
}

function bucketLabel(key: string, g: Granularity): string {
  if (g === "month") return `${monthShort(key)} ’${key.slice(2, 4)}`;
  const d = parseDay(key);
  return `${d.getUTCDate()} ${monthShort(key.slice(0, 7))}`;
}

/** Income/expense series with empty buckets filled in so charts have no gaps. */
export function bucketSeries(txs: TxLite[], from: string, to: string, g: Granularity): Bucket[] {
  const keys: string[] = [];
  if (g === "month") {
    let m = from.slice(0, 7);
    while (m <= to.slice(0, 7)) {
      keys.push(m);
      const [y, mm] = m.split("-").map(Number);
      m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, "0")}`;
    }
  } else {
    const step = g === "day" ? 1 : 7;
    for (let d = bucketKey(from, g); d <= to; d = addDays(d, step)) keys.push(d);
  }
  const map = new Map<string, Bucket>(
    keys.map((k) => [k, { key: k, label: bucketLabel(k, g), income: 0, expenses: 0, net: 0 }]),
  );
  for (const t of txs) {
    if (t.type === "TRANSFER" || !inRange(t, from, to)) continue;
    const b = map.get(bucketKey(t.date, g));
    if (!b) continue;
    if (t.type === "INCOME") b.income += t.amount;
    else b.expenses += t.amount;
  }
  for (const b of map.values()) b.net = b.income - b.expenses;
  return keys.map((k) => map.get(k)!);
}

export type BudgetState = "ok" | "warn" | "over";

export interface BudgetStatus {
  spent: number;
  limit: number;
  remaining: number; // negative when over budget
  pct: number; // unclamped percentage, one decimal
  state: BudgetState;
}

export const BUDGET_WARN_THRESHOLD = 80;

export function budgetStatus(limit: number, spent: number): BudgetStatus {
  const pct = limit > 0 ? Math.round((spent * 1000) / limit) / 10 : 0;
  const state: BudgetState = spent > limit ? "over" : pct >= BUDGET_WARN_THRESHOLD ? "warn" : "ok";
  return { spent, limit, remaining: limit - spent, pct, state };
}

/** Average daily spending over [from, to] inclusive (integer minor units, rounded). */
export function averageDaily(expenses: number, from: string, to: string): number {
  const days = diffDays(from, to) + 1;
  return days > 0 ? Math.round(expenses / days) : 0;
}

export interface Insight {
  id: string;
  tone: "good" | "warn" | "info";
  title: string;
  body: string;
}

interface InsightInput {
  month: string;
  isCurrentMonth: boolean;
  dayOfMonth: number; // days elapsed (for the current month) else days in month
  current: TxLite[];
  previous: TxLite[];
  categoryName: (id: string | null) => string;
  money: (minor: number) => string;
  overBudgets: { name: string; overBy: number }[];
}

/**
 * Rule-based observations. Each rule only fires when the underlying numbers
 * support it - nothing is generated from thin air.
 */
export function buildInsights(i: InsightInput): Insight[] {
  const out: Insight[] = [];
  const cur = summarize(i.current);
  const prev = summarize(i.previous);
  const expenseTx = i.current.filter((t) => t.type === "EXPENSE");

  if (expenseTx.length === 0 && cur.income === 0) return out;

  // 1. Top spending category
  const cats = expenseByCategory(i.current);
  if (cats.length > 0 && cur.expenses > 0) {
    const top = cats[0];
    const share = Math.round((top.total * 100) / cur.expenses);
    out.push({
      id: "top-category",
      tone: "info",
      title: `${i.categoryName(top.categoryId)} is your biggest expense`,
      body: `${i.money(top.total)} — ${share}% of this month's spending across ${top.count} transaction${top.count === 1 ? "" : "s"}.`,
    });
  }

  // 2. Month-over-month spending
  const spendChange = pctChange(cur.expenses, prev.expenses);
  if (spendChange !== null && Math.abs(spendChange) >= 10 && !i.isCurrentMonth) {
    const up = spendChange > 0;
    out.push({
      id: "spend-trend",
      tone: up ? "warn" : "good",
      title: up ? "Spending increased" : "Spending decreased",
      body: `You spent ${i.money(cur.expenses)}, ${Math.abs(spendChange)}% ${up ? "more" : "less"} than the previous month (${i.money(prev.expenses)}).`,
    });
  } else if (spendChange !== null && Math.abs(spendChange) >= 10 && i.isCurrentMonth && prev.expenses > 0) {
    // Compare pace for a partial month rather than raw totals.
    const dim = daysInMonth(i.month);
    const projected = Math.round((cur.expenses / Math.max(i.dayOfMonth, 1)) * dim);
    const pace = pctChange(projected, prev.expenses);
    if (pace !== null && Math.abs(pace) >= 15 && i.dayOfMonth >= 7) {
      const up = pace > 0;
      out.push({
        id: "spend-pace",
        tone: up ? "warn" : "good",
        title: up ? "Spending pace is above last month" : "Spending pace is below last month",
        body: `At the current daily rate you're on track for about ${i.money(projected)} this month, ${Math.abs(pace)}% ${up ? "above" : "below"} last month's ${i.money(prev.expenses)}.`,
      });
    }
  }

  // 3. Unusually large single expense (needs enough history in the month)
  if (expenseTx.length >= 5) {
    const avg = cur.expenses / expenseTx.length;
    const biggest = expenseTx.reduce((a, b) => (b.amount > a.amount ? b : a));
    const mult = biggest.amount / avg;
    if (mult >= 3) {
      out.push({
        id: "large-expense",
        tone: "warn",
        title: "An unusually large expense",
        body: `“${biggest.title}” (${i.money(biggest.amount)}) is ${mult.toFixed(1)}× your average expense this month.`,
      });
    }
  }

  // 4. Income vs expenses / savings
  if (cur.income > 0 || cur.expenses > 0) {
    if (cur.expenses > cur.income) {
      out.push({
        id: "deficit",
        tone: "warn",
        title: "Spending exceeds income",
        body: `Expenses are ${i.money(cur.expenses - cur.income)} higher than income this month${cur.income === 0 ? " (no income recorded yet)" : ""}.`,
      });
    } else if (cur.savingsRate !== null && cur.savingsRate >= 20) {
      out.push({
        id: "saving-well",
        tone: "good",
        title: `Saving ${cur.savingsRate}% of income`,
        body: `You kept ${i.money(cur.net)} of ${i.money(cur.income)} earned — at or above the commonly cited 20% target.`,
      });
    } else if (cur.savingsRate !== null && cur.savingsRate >= 0) {
      out.push({
        id: "saving-low",
        tone: "info",
        title: `Savings rate is ${cur.savingsRate}%`,
        body: `You kept ${i.money(cur.net)} of ${i.money(cur.income)} earned. A 20% rate is a common target.`,
      });
    }
  }

  // 5. Income trend
  const incChange = pctChange(cur.income, prev.income);
  if (incChange !== null && !i.isCurrentMonth && Math.abs(incChange) >= 10) {
    out.push({
      id: "income-trend",
      tone: incChange > 0 ? "good" : "warn",
      title: incChange > 0 ? "Income is up" : "Income is down",
      body: `${i.money(cur.income)} earned, ${Math.abs(incChange)}% ${incChange > 0 ? "higher" : "lower"} than the previous month.`,
    });
  }

  // 6. Budgets exceeded
  for (const b of i.overBudgets.slice(0, 2)) {
    out.push({
      id: `budget-${b.name}`,
      tone: "warn",
      title: `${b.name} budget exceeded`,
      body: `You are ${i.money(b.overBy)} over the limit you set.`,
    });
  }

  // Exceeded budgets are the most actionable, so they lead the list.
  const lead = out.filter((x) => x.id.startsWith("budget-"));
  return [...lead, ...out.filter((x) => !x.id.startsWith("budget-"))].slice(0, 6);
}
