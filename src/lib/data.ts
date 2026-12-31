// Server-side read models. Every query is scoped by userId.
// Aggregations run on integer minor units; BigInt columns are converted to
// numbers at this boundary (safe up to ~9e15 minor units, and amounts are capped far below that).

import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { addDays, addMonths, daysInMonth, isValidDay, lastDayOfMonth, monthBounds, monthLabel, monthShort, monthsBetween, parseDay, toDay, diffDays } from "./dates";
import {
  type TxLite, budgetStatus, bucketSeries, buildInsights, expenseByCategory, averageDaily, pctChange, pickGranularity, savingsRate, summarize,
} from "./finance";
import { formatMoney } from "./money";
import type { AccountDTO, CategoryDTO, TxDTO, UserDTO } from "./types";

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

export function toUserDTO(u: { id: string; name: string; email: string; currency: string; theme: string; dateFormat: string; defaultAccountId: string | null }): UserDTO {
  return { id: u.id, name: u.name, email: u.email, currency: u.currency, theme: u.theme, dateFormat: u.dateFormat, defaultAccountId: u.defaultAccountId };
}

export const getCategories = cache(async (userId: string): Promise<CategoryDTO[]> => {
  const rows = await prisma.category.findMany({ where: { userId }, orderBy: [{ type: "asc" }, { name: "asc" }] });
  return rows.map((c) => ({ id: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color }));
});

/** Balance per account = opening + income - expenses + transfers in - transfers out (as of `asOfDay`, inclusive). */
export const getAccounts = cache(async (userId: string, asOfDay?: string): Promise<AccountDTO[]> => {
  const dateFilter: Prisma.TransactionWhereInput = asOfDay ? { date: { lte: parseDay(asOfDay) } } : {};
  const [accounts, byAccount, byDest] = await Promise.all([
    prisma.account.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.transaction.groupBy({ by: ["accountId", "type"], where: { userId, ...dateFilter }, _sum: { amount: true } }),
    prisma.transaction.groupBy({ by: ["toAccountId"], where: { userId, type: "TRANSFER", ...dateFilter }, _sum: { amount: true } }),
  ]);
  const delta = new Map<string, number>();
  for (const r of byAccount) {
    const v = n(r._sum.amount);
    const sign = r.type === "INCOME" ? 1 : -1; // EXPENSE and outgoing TRANSFER reduce balance
    delta.set(r.accountId, (delta.get(r.accountId) ?? 0) + sign * v);
  }
  for (const r of byDest) {
    if (r.toAccountId) delta.set(r.toAccountId, (delta.get(r.toAccountId) ?? 0) + n(r._sum.amount));
  }
  return accounts.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    currency: a.currency,
    description: a.description,
    openingBalance: n(a.openingBalance),
    balance: n(a.openingBalance) + (delta.get(a.id) ?? 0),
    isDemo: a.isDemo,
  }));
});

export function sumBalances(accounts: AccountDTO[], currency: string, types?: string[]): number {
  return accounts.filter((a) => a.currency === currency && (!types || types.includes(a.type))).reduce((s, a) => s + a.balance, 0);
}

const earlier = (a: string, b: string) => (a < b ? a : b);

const txInclude = {
  account: { select: { name: true } },
  toAccount: { select: { name: true } },
  category: { select: { name: true, icon: true, color: true } },
} satisfies Prisma.TransactionInclude;

type TxRow = Prisma.TransactionGetPayload<{ include: typeof txInclude }>;

export function toTxDTO(t: TxRow): TxDTO {
  return {
    id: t.id,
    title: t.title,
    amount: n(t.amount),
    type: t.type,
    date: toDay(t.date),
    notes: t.notes,
    tags: t.tags ? t.tags.split(",").filter(Boolean) : [],
    isDemo: t.isDemo,
    accountId: t.accountId,
    accountName: t.account.name,
    toAccountId: t.toAccountId,
    toAccountName: t.toAccount?.name ?? null,
    categoryId: t.categoryId,
    categoryName: t.category?.name ?? null,
    categoryIcon: t.category?.icon ?? null,
    categoryColor: t.category?.color ?? null,
  };
}

export async function getRecentTransactions(userId: string, take: number): Promise<TxDTO[]> {
  const rows = await prisma.transaction.findMany({
    where: { userId },
    include: txInclude,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take,
  });
  return rows.map(toTxDTO);
}

/** Income/expense transactions (no transfers) in the user's base currency within [from, to]. */
export async function getLiteTransactions(userId: string, currency: string, from: string, to: string): Promise<TxLite[]> {
  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      type: { in: ["INCOME", "EXPENSE"] },
      date: { gte: parseDay(from), lte: parseDay(to) },
      account: { currency },
    },
    select: { id: true, type: true, amount: true, date: true, categoryId: true, title: true },
    orderBy: { date: "asc" },
  });
  return rows.map((r) => ({ id: r.id, type: r.type, amount: n(r.amount), date: toDay(r.date), categoryId: r.categoryId, title: r.title }));
}

export interface TransactionQuery {
  q?: string;
  type?: string;
  categoryId?: string;
  accountId?: string;
  from?: string;
  to?: string;
  sort?: string;
  dir?: string;
  page?: number;
}

export const PAGE_SIZE = 15;

export async function queryTransactions(userId: string, currency: string, p: TransactionQuery) {
  const where: Prisma.TransactionWhereInput = { userId };
  if (p.type === "INCOME" || p.type === "EXPENSE" || p.type === "TRANSFER") where.type = p.type;
  if (p.categoryId) where.categoryId = p.categoryId;
  if (p.accountId) where.OR = [{ accountId: p.accountId }, { toAccountId: p.accountId }];
  const dateWhere: Prisma.DateTimeFilter = {};
  if (p.from && isValidDay(p.from)) dateWhere.gte = parseDay(p.from);
  if (p.to && isValidDay(p.to)) dateWhere.lte = parseDay(p.to);
  if (dateWhere.gte || dateWhere.lte) where.date = dateWhere;
  const q = p.q?.replaceAll("\u0000", "").trim().slice(0, 100);
  if (q) {
    const like = { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
    where.AND = [{ OR: [{ title: like }, { notes: like }, { tags: like }, { category: { name: like } }] }];
  }
  const dir = p.dir === "asc" ? "asc" : "desc";
  const orderBy: Prisma.TransactionOrderByWithRelationInput[] =
    p.sort === "amount" ? [{ amount: dir }, { date: "desc" }] : [{ date: dir }, { createdAt: dir }];
  // Totals only cover the base currency: amounts in different currencies are never added together.
  const [total, agg] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.groupBy({ by: ["type"], where: { AND: [where, { account: { currency } }] }, _sum: { amount: true } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(p.page ?? 1) || 1));
  const rows = await prisma.transaction.findMany({ where, include: txInclude, orderBy: [...orderBy, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });
  const sums = Object.fromEntries(agg.map((a) => [a.type, n(a._sum.amount)]));
  return {
    items: rows.map(toTxDTO),
    total,
    page,
    pages,
    income: sums.INCOME ?? 0,
    expenses: sums.EXPENSE ?? 0,
  };
}

// ---------- Budgets ----------
export interface BudgetRow {
  id: string;
  categoryId: string | null;
  categoryName: string;
  categoryIcon: string | null;
  categoryColor: string | null;
  amount: number;
  spent: number;
  remaining: number;
  pct: number;
  state: "ok" | "warn" | "over";
  isDemo: boolean;
}

/** Budget usage from expenses dated within the month, up to `today` (scheduled entries don't count yet). */
export async function getBudgetRows(userId: string, month: string, currency: string, today: string, monthTx?: TxLite[]): Promise<BudgetRow[]> {
  const { start } = monthBounds(month);
  const tx = monthTx ?? (await getLiteTransactions(userId, currency, start, earlier(lastDayOfMonth(month), today)));
  const budgets = await prisma.budget.findMany({ where: { userId, month }, include: { category: true }, orderBy: { createdAt: "asc" } });
  const totalSpent = tx.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + t.amount, 0);
  const rows = budgets.map((b): BudgetRow => {
    const spent = b.categoryId ? tx.filter((t) => t.type === "EXPENSE" && t.categoryId === b.categoryId).reduce((s, t) => s + t.amount, 0) : totalSpent;
    const st = budgetStatus(n(b.amount), spent);
    return {
      id: b.id,
      categoryId: b.categoryId,
      categoryName: b.category?.name ?? "Overall monthly budget",
      categoryIcon: b.category?.icon ?? null,
      categoryColor: b.category?.color ?? null,
      amount: n(b.amount),
      spent,
      remaining: st.remaining,
      pct: st.pct,
      state: st.state,
      isDemo: b.isDemo,
    };
  });
  // overall budget first
  return rows.sort((a, b) => Number(a.categoryId !== null) - Number(b.categoryId !== null));
}

export async function hasDemoData(userId: string): Promise<boolean> {
  const where = { userId, isDemo: true };
  const found = await Promise.all([prisma.transaction.findFirst({ where }), prisma.account.findFirst({ where }), prisma.budget.findFirst({ where })]);
  return found.some(Boolean);
}

// ---------- Dashboard ----------
export async function getDashboard(userId: string, month: string, user: UserDTO, today: string) {
  const currency = user.currency;
  const isCurrent = month === today.slice(0, 7);
  const { start } = monthBounds(month);
  const end = lastDayOfMonth(month);
  // Everything on the dashboard is "as of" the same day, so scheduled (future-dated)
  // entries can't appear in monthly totals before they affect balances.
  const asOf = earlier(end, today);
  const prevMonth = addMonths(month, -1);
  const prevEnd = lastDayOfMonth(prevMonth);
  const seriesStart = `${addMonths(month, -11)}-01`;

  const [categories, accountsNow, accountsPrev, tx12, recent, txCount, hasDemo, hasEarlier] = await Promise.all([
    getCategories(userId),
    getAccounts(userId, asOf),
    getAccounts(userId, prevEnd),
    getLiteTransactions(userId, currency, seriesStart, asOf),
    getRecentTransactions(userId, 7),
    prisma.transaction.count({ where: { userId } }),
    hasDemoData(userId),
    prisma.transaction.count({ where: { userId, date: { lt: parseDay(start) } } }),
  ]);

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const cur = tx12.filter((t) => t.date >= start && t.date <= end);
  const prev = tx12.filter((t) => t.date >= `${prevMonth}-01` && t.date <= prevEnd);
  const curSum = summarize(cur);
  // Mid-month, compare against the same number of days last month, not the whole month.
  const dayOfMonth = isCurrent ? Number(today.slice(8)) : daysInMonth(month);
  const partial = isCurrent && dayOfMonth < daysInMonth(month);
  const prevCompare = partial ? prev.filter((t) => Number(t.date.slice(8)) <= dayOfMonth) : prev;
  const prevSum = summarize(prevCompare);
  const hasPrev = prevCompare.length > 0;

  const balance = sumBalances(accountsNow, currency);
  const prevBalance = sumBalances(accountsPrev, currency);
  const otherCurrency = accountsNow.filter((a) => a.currency !== currency);

  const breakdown = expenseByCategory(cur).map((c) => {
    const cat = c.categoryId ? catMap.get(c.categoryId) : undefined;
    return { id: c.categoryId ?? "none", name: cat?.name ?? "Uncategorized", color: cat?.color ?? "#78716C", icon: cat?.icon ?? "Ellipsis", total: c.total, count: c.count };
  });

  const daily = bucketSeries(cur, start, end, "day");
  const monthly = bucketSeries(tx12, seriesStart, end, "month");
  const sixMonths = monthly.slice(-6).map((b) => ({ ...b, rate: savingsRate(b.income, b.net) }));

  const budgets = await getBudgetRows(userId, month, currency, today, cur);
  const overBudgets = budgets.filter((b) => b.state === "over").map((b) => ({ name: b.categoryName, overBy: -b.remaining }));

  const insights = buildInsights({
    month,
    isCurrentMonth: isCurrent,
    dayOfMonth,
    current: cur,
    previous: prev,
    categoryName: (id) => (id ? catMap.get(id)?.name : undefined) ?? "Uncategorized",
    money: (m) => formatMoney(m, currency, { trimWhole: true }),
    overBudgets,
  });

  return {
    month,
    monthLabel: monthLabel(month),
    isCurrent,
    hasTransactions: txCount > 0,
    hasDemo,
    compareLabel: partial ? `vs ${dayOfMonth > 1 ? "1–" : ""}${dayOfMonth} ${monthShort(prevMonth)}` : `vs ${monthShort(prevMonth)}`,
    accountCount: accountsNow.length,
    balance: { value: balance, prev: hasEarlier ? prevBalance : null, change: hasEarlier ? pctChange(balance, prevBalance) : null, delta: balance - prevBalance },
    income: { value: curSum.income, change: hasPrev ? pctChange(curSum.income, prevSum.income) : null },
    expenses: { value: curSum.expenses, change: hasPrev ? pctChange(curSum.expenses, prevSum.expenses) : null },
    net: { value: curSum.net, change: hasPrev ? pctChange(curSum.net, prevSum.net) : null },
    savingsRate: curSum.savingsRate,
    savingsBalance: sumBalances(accountsNow, currency, ["SAVINGS"]),
    hasSavingsAccount: accountsNow.some((a) => a.type === "SAVINGS" && a.currency === currency),
    otherCurrencyAccounts: otherCurrency.map((a) => a.name),
    breakdown,
    daily,
    monthly,
    sixMonths,
    recent,
    budgets,
    insights,
  };
}
export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;

// ---------- Analytics ----------
export function resolveRange(sp: { range?: string; from?: string; to?: string }, today: string): { from: string; to: string; preset: string } {
  const currentMonth = () => today.slice(0, 7);
  const preset = sp.range ?? "6m";
  if (preset === "custom" && sp.from && sp.to && isValidDay(sp.from) && isValidDay(sp.to) && sp.from <= sp.to) {
    const to = earlier(sp.to, today);
    const start = earlier(sp.from, to);
    const from = diffDays(start, to) > 366 * 3 ? addDays(to, -366 * 3) : start;
    return { from, to, preset };
  }
  switch (preset) {
    case "30d": return { from: addDays(today, -29), to: today, preset };
    case "90d": return { from: addDays(today, -89), to: today, preset };
    case "12m": return { from: `${addMonths(currentMonth(), -11)}-01`, to: today, preset };
    case "ytd": return { from: `${today.slice(0, 4)}-01-01`, to: today, preset };
    case "all": return { from: addDays(today, -366 * 3), to: today, preset };
    default: return { from: `${addMonths(currentMonth(), -5)}-01`, to: today, preset: "6m" };
  }
}

export async function getAnalytics(userId: string, user: UserDTO, from: string, to: string) {
  const currency = user.currency;
  const span = diffDays(from, to) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(from, -span);
  const [categories, txAll] = await Promise.all([
    getCategories(userId),
    getLiteTransactions(userId, currency, prevFrom, to),
  ]);
  const cur = txAll.filter((t) => t.date >= from);
  const prev = txAll.filter((t) => t.date <= prevTo);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const sum = summarize(cur);
  const prevSum = summarize(prev);
  const g = pickGranularity(from, to);

  const prevTotals = new Map(expenseByCategory(prev).map((p) => [p.categoryId, p.total]));
  const categoriesBreakdown = expenseByCategory(cur).map((c) => {
    const cat = c.categoryId ? catMap.get(c.categoryId) : undefined;
    const prevTotal = prevTotals.get(c.categoryId) ?? 0;
    return {
      id: c.categoryId ?? "none",
      name: cat?.name ?? "Uncategorized",
      color: cat?.color ?? "#78716C",
      total: c.total,
      count: c.count,
      share: sum.expenses > 0 ? Math.round((c.total * 1000) / sum.expenses) / 10 : 0,
      change: pctChange(c.total, prevTotal),
    };
  });

  const monthlyBuckets = bucketSeries(cur, from, to, "month");
  const monthlyTable = monthlyBuckets.map((b, i) => {
    // Months cut short by the range aren't comparable with full ones.
    const isPartial = (k: string) => from > `${k}-01` || to < lastDayOfMonth(k);
    const partial = isPartial(b.key);
    const prior = partial || !monthlyBuckets[i - 1] || isPartial(monthlyBuckets[i - 1].key) ? undefined : monthlyBuckets[i - 1];
    return { ...b, partial, rate: savingsRate(b.income, b.net), expenseChange: prior ? pctChange(b.expenses, prior.expenses) : null, incomeChange: prior ? pctChange(b.income, prior.income) : null };
  });

  const expenseTx = cur.filter((t) => t.type === "EXPENSE");
  const largest = expenseTx.length ? expenseTx.reduce((a, b) => (b.amount > a.amount ? b : a)) : null;

  return {
    from,
    to,
    days: span,
    granularity: g,
    hasData: cur.length > 0,
    income: sum.income,
    expenses: sum.expenses,
    net: sum.net,
    savingsRate: sum.savingsRate,
    avgDaily: averageDaily(sum.expenses, from, to),
    prev: { ...prevSum, hasData: prev.length > 0, avgDaily: averageDaily(prevSum.expenses, prevFrom, prevTo) },
    cashflow: bucketSeries(cur, from, to, g),
    monthly: monthlyTable,
    categories: categoriesBreakdown,
    monthCount: monthsBetween(from, to).length,
    largestExpense: largest ? { title: largest.title, amount: largest.amount, date: largest.date } : null,
    txCount: cur.length,
  };
}
export type AnalyticsData = Awaited<ReturnType<typeof getAnalytics>>;
