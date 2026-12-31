import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getBudgetRows } from "@/lib/data";
import { prisma } from "@/lib/db";
import { addMonths, isValidMonth } from "@/lib/dates";
import { userToday } from "@/lib/today";
import { PageHeader } from "@/components/ui/card";
import { MonthSelector } from "@/components/features/common";
import { BudgetManager } from "@/components/features/budget-manager";

export const metadata: Metadata = { title: "Budgets" };

export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const user = await requireUser();
  const { today, month: thisMonth } = await userToday();
  const month = isValidMonth(m) ? m : thisMonth;
  const prevMonth = addMonths(month, -1);
  const [rows, prevCount] = await Promise.all([getBudgetRows(user.id, month, user.currency, today), prisma.budget.count({ where: { userId: user.id, month: prevMonth } })]);
  return (
    <>
      <PageHeader title="Budgets" subtitle={`Spending limits measured against your real expenses. Amounts in ${user.currency}.`} actions={<MonthSelector month={month} max={addMonths(thisMonth, 1)} />} />
      <BudgetManager month={month} rows={rows} prevMonth={prevMonth} prevCount={prevCount} />
    </>
  );
}
