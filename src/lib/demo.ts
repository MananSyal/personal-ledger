// Optional sample data. Everything created here is flagged isDemo so it is
// labelled in the UI and can be removed in one click without touching real records.

import { prisma } from "./db";
import { AppError } from "./api";
import type { Prisma } from "@prisma/client";
import { addMonths, daysInMonth, parseDay } from "./dates";
import { DEFAULT_CATEGORIES } from "./defaults";

const FX: Record<string, number> = { INR: 1, USD: 0.012, EUR: 0.011, GBP: 0.0095, AED: 0.044, CAD: 0.016, AUD: 0.018, SGD: 0.016 };

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Db = Prisma.TransactionClient;

/** Serialises sample-data changes per user, so a double click can't load it twice. */
const lockUser = (db: Db, userId: string) => db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;

export async function loadDemoData(userId: string, today: string) {
  return prisma.$transaction((db) => load(db, userId, today), { timeout: 20_000, maxWait: 10_000 });
}

async function load(prisma: Db, userId: string, today: string) {
  await lockUser(prisma, userId);
  if (await prisma.account.findFirst({ where: { userId, isDemo: true } })) throw new AppError(409, "Sample data is already loaded.");
  const currentMonth = () => today.slice(0, 7);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const currency = user.currency;
  const fx = FX[currency] ?? 1;
  // amount in "INR-like" units -> minor units of the user's currency, rounded to 0.50
  const minor = (inr: number) => Math.max(100, Math.round(inr * fx * 2) * 50);
  const rand = rng(20270101);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const between = (a: number, b: number) => Math.round(a + rand() * (b - a));

  const cats = new Map<string, string>();
  const existing = await prisma.category.findMany({ where: { userId } });
  for (const c of existing) cats.set(`${c.type}:${c.name}`, c.id);
  const cat = async (type: "INCOME" | "EXPENSE", name: string) => {
    const key = `${type}:${name}`;
    let id = cats.get(key);
    if (!id) {
      const def = DEFAULT_CATEGORIES.find((d) => d.type === type && d.name === name)!;
      id = (await prisma.category.create({ data: { userId, ...def } })).id;
      cats.set(key, id);
    }
    return id;
  };

  const mk = (name: string, type: "BANK" | "SAVINGS" | "CREDIT_CARD", opening: number, description: string) =>
    prisma.account.create({ data: { userId, name, type, currency, openingBalance: BigInt(minor(Math.abs(opening)) * (opening < 0 ? -1 : 1)), description, isDemo: true } });
  const [bank, savings, card] = await Promise.all([
    mk("Demo Checking", "BANK", 60000, "Sample account"),
    mk("Demo Savings", "SAVINGS", 150000, "Sample account"),
    mk("Demo Credit Card", "CREDIT_CARD", -4000, "Sample account"),
  ]);

  const rows: Prisma.TransactionCreateManyInput[] = [];
  const add = async (
    day: string, title: string, inr: number, type: "INCOME" | "EXPENSE" | "TRANSFER",
    category: string | null, accountId: string, toAccountId: string | null = null, tags = "",
  ) => {
    if (day > today) return;
    rows.push({
      userId, title, amount: BigInt(minor(inr)), type, date: parseDay(day), isDemo: true, tags, accountId, toAccountId,
      categoryId: category ? await cat(type === "INCOME" ? "INCOME" : "EXPENSE", category) : null,
    });
  };

  for (let off = -3; off <= 0; off++) {
    const m = addMonths(currentMonth(), off);
    const d = (n: number) => `${m}-${String(Math.min(n, daysInMonth(m))).padStart(2, "0")}`;
    await add(d(1), "Monthly salary", 85000, "INCOME", "Salary", bank.id);
    if (off !== -2) await add(d(between(12, 20)), "Freelance project", between(8000, 18000), "INCOME", "Freelance", bank.id, null, "side-income");
    await add(d(2), "Rent", 18000, "EXPENSE", "Housing", bank.id);
    await add(d(5), "Electricity bill", between(1400, 2600), "EXPENSE", "Bills & Utilities", bank.id);
    await add(d(6), "Broadband", 999, "EXPENSE", "Bills & Utilities", bank.id);
    await add(d(7), "Move to savings", 10000, "TRANSFER", null, bank.id, savings.id);
    for (let w = 0; w < 4; w++) await add(d(3 + w * 7 + between(0, 3)), pick(["Weekly groceries", "Vegetables & fruit", "Supermarket run"]), between(1400, 2600), "EXPENSE", "Groceries", card.id);
    for (let i = 0; i < 7; i++) await add(d(between(1, 28)), pick(["Dinner out", "Coffee & snacks", "Lunch with team", "Food delivery", "Weekend brunch"]), between(250, 1500), "EXPENSE", "Food & Dining", card.id);
    for (let i = 0; i < 7; i++) await add(d(between(1, 28)), pick(["Cab ride", "Metro recharge", "Fuel"]), between(150, 1400), "EXPENSE", "Transportation", bank.id);
    for (let i = 0; i < 2; i++) await add(d(between(4, 27)), pick(["Clothing", "Headphones", "Home decor", "Books"]), between(1200, 5200), "EXPENSE", "Shopping", card.id);
    await add(d(between(8, 25)), pick(["Movie night", "Streaming subscription", "Concert tickets"]), between(500, 2400), "EXPENSE", "Entertainment", card.id);
    if (rand() > 0.4) await add(d(between(8, 25)), "Pharmacy", between(300, 1500), "EXPENSE", "Health", bank.id);
    if (off === -1) await add(d(14), "Weekend getaway", 11500, "EXPENSE", "Travel", card.id, null, "trip");
    await add(d(26), "Credit card payment", 9000, "TRANSFER", null, bank.id, card.id);
  }

  await prisma.transaction.createMany({ data: rows });

  // Budgets for the current and previous month
  const budgetSpec: [string | null, number][] = [[null, 48000], ["Food & Dining", 6000], ["Groceries", 9000], ["Transportation", 4500], ["Shopping", 5000], ["Entertainment", 3000]];
  const months = [currentMonth(), addMonths(currentMonth(), -1)];
  const existingBudgets = await prisma.budget.findMany({ where: { userId, month: { in: months } }, select: { month: true, categoryId: true } });
  const taken = new Set(existingBudgets.map((b) => `${b.month}|${b.categoryId ?? ""}`));
  const budgets: Prisma.BudgetCreateManyInput[] = [];
  for (const month of months) {
    for (const [name, inr] of budgetSpec) {
      const categoryId = name ? await cat("EXPENSE", name) : null;
      if (!taken.has(`${month}|${categoryId ?? ""}`)) budgets.push({ userId, month, categoryId, amount: BigInt(minor(inr)), isDemo: true });
    }
  }
  await prisma.budget.createMany({ data: budgets });
  return { transactions: rows.length };
}

export async function removeDemoData(userId: string) {
  return prisma.$transaction(async (db) => {
    await lockUser(db, userId);
    const tx = await db.transaction.deleteMany({ where: { userId, isDemo: true } });
    const budgets = await db.budget.deleteMany({ where: { userId, isDemo: true } });
    // Accounts the user added their own transactions to are kept and lose the demo label.
    const unused = await db.account.findMany({ where: { userId, isDemo: true, outgoing: { none: {} }, incoming: { none: {} } }, select: { id: true } });
    const ids = unused.map((a) => a.id);
    await db.user.updateMany({ where: { id: userId, defaultAccountId: { in: ids } }, data: { defaultAccountId: null } });
    const removed = await db.account.deleteMany({ where: { id: { in: ids }, userId } });
    const kept = await db.account.updateMany({ where: { userId, isDemo: true }, data: { isDemo: false } });
    return { transactions: tx.count, budgets: budgets.count, accounts: removed.count, keptAccounts: kept.count };
  }, { timeout: 20_000, maxWait: 10_000 });
}
