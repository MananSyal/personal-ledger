import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getAnalytics, resolveRange, toUserDTO } from "@/lib/data";
import { formatDay, monthLabel } from "@/lib/dates";
import { userToday } from "@/lib/today";
import { formatMoney, formatPercent } from "@/lib/money";
import { pctChange } from "@/lib/finance";
import { single, type RawParams } from "@/lib/params";
import { cn } from "@/lib/cn";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { Delta, EmptyState } from "@/components/ui/misc";
import { RangePicker } from "@/components/features/range-picker";
import { AddTransactionButton } from "@/components/features/common";
import { ExpenseDonut } from "@/components/charts/expense-donut";
import { IncomeExpenseBars, NetCashFlowArea, SavingsTrend, SpendingTrendLine } from "@/components/charts/trend-charts";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const sp = single(await searchParams);
  const row = await requireUser();
  const user = toUserDTO(row);
  const { from, to, preset } = resolveRange(sp, (await userToday()).today);
  const a = await getAnalytics(user.id, user, from, to);
  const money = (v: number, signed = false) => formatMoney(v, user.currency, { signed });
  const prevRate = a.prev.savingsRate;

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" subtitle={`${formatDay(from, user.dateFormat)} – ${formatDay(to, user.dateFormat)} · ${a.days} days · ${user.currency}. Based on your recorded transactions; transfers excluded.`} />
      <RangePicker key={`${from}|${to}`} preset={preset} from={from} to={to} />

      {!a.hasData ? (
        <Card><EmptyState icon={BarChart3} title="No transactions in this range" body="Choose a different date range, or add transactions to see trends, category breakdowns and savings analysis." action={<AddTransactionButton />} /></Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-4 xl:grid-cols-5" aria-label="Key figures">
            <Stat label="Income" value={money(a.income)} tone="pos" foot={<Delta value={a.prev.hasData ? pctChange(a.income, a.prev.income) : null} suffix="vs prior period" />} />
            <Stat label="Expenses" value={money(a.expenses)} foot={<Delta value={a.prev.hasData ? pctChange(a.expenses, a.prev.expenses) : null} goodWhen="down" suffix="vs prior period" />} />
            <Stat label="Net cash flow" value={money(a.net, true)} tone={a.net < 0 ? "neg" : "pos"} foot={<span className="text-xs text-muted">Income − expenses</span>} />
            <Stat label="Savings rate" value={a.savingsRate === null ? "—" : formatPercent(a.savingsRate)} tone={a.savingsRate !== null && a.savingsRate < 0 ? "neg" : undefined}
              foot={<span className="text-xs text-muted">{a.savingsRate === null ? "No income in range" : prevRate !== null ? `Prior period ${formatPercent(prevRate)}` : "Savings ÷ income"}</span>} />
            <Stat label="Avg. daily spending" value={money(a.avgDaily)} foot={<Delta value={a.prev.hasData ? pctChange(a.avgDaily, a.prev.avgDaily) : null} goodWhen="down" suffix="vs prior period" />} />
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card><CardHeader title="Income vs expenses" subtitle={`Grouped by ${a.granularity}`} /><div className="px-5 pb-5 pt-4"><IncomeExpenseBars data={a.cashflow} /></div></Card>
            <Card><CardHeader title="Net cash flow" subtitle="Income minus expenses per period" /><div className="px-5 pb-5 pt-4"><NetCashFlowArea data={a.cashflow} /></div></Card>
            <Card><CardHeader title="Spending trend" subtitle={`Expenses per ${a.granularity}`} /><div className="px-5 pb-5 pt-4"><SpendingTrendLine data={a.cashflow} /></div></Card>
            <Card><CardHeader title="Savings trend" subtitle="Net savings per month" /><div className="px-5 pb-5 pt-4"><SavingsTrend data={a.monthly} /></div></Card>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,420px)_1fr]">
            <Card><CardHeader title="Spending by category" /><div className="px-5 pb-5 pt-4">{a.expenses === 0 ? <p className="py-8 text-center text-sm text-muted">No expenses in this range.</p> : <ExpenseDonut data={a.categories} total={a.expenses} />}</div></Card>
            <Card className="overflow-hidden">
              <CardHeader title="Highest spending categories" subtitle={a.largestExpense ? `Largest single expense: ${a.largestExpense.title} (${money(a.largestExpense.amount)})` : undefined} />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead><tr className="border-y border-line bg-surface-2 text-left text-xs text-muted"><th className="px-5 py-2 font-medium">Category</th><th className="px-3 py-2 text-right font-medium">Transactions</th><th className="px-3 py-2 text-right font-medium">Share</th><th className="px-3 py-2 text-right font-medium">vs prior</th><th className="px-5 py-2 text-right font-medium">Total</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {a.categories.slice(0, 8).map((c) => (
                      <tr key={c.id}>
                        <td className="px-5 py-2.5"><span className="flex items-center gap-2.5 font-medium text-ink"><span className="size-2.5 rounded-[3px]" style={{ background: c.color }} />{c.name}</span>
                          <div className="mt-1.5 h-1 w-full max-w-48 overflow-hidden rounded-full bg-ink/8"><div className="h-full rounded-full" style={{ width: `${c.share}%`, background: c.color }} /></div></td>
                        <td className="tnum px-3 py-2.5 text-right text-muted">{c.count}</td><td className="tnum px-3 py-2.5 text-right text-muted">{c.share}%</td>
                        <td className={cn("tnum px-3 py-2.5 text-right", c.change === null ? "text-faint" : c.change > 0 ? "text-neg" : "text-pos")}>{c.change === null ? "—" : formatPercent(c.change, true)}</td>
                        <td className="tnum px-5 py-2.5 text-right font-semibold text-ink">{money(c.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader title="Monthly comparison" subtitle="Each full month against the one before it. Partial months aren't compared." />
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead><tr className="border-y border-line bg-surface-2 text-left text-xs text-muted"><th className="px-5 py-2 font-medium">Month</th><th className="px-3 py-2 text-right font-medium">Income</th><th className="px-3 py-2 text-right font-medium">Expenses</th><th className="px-3 py-2 text-right font-medium">Spending change</th><th className="px-3 py-2 text-right font-medium">Net</th><th className="px-5 py-2 text-right font-medium">Savings rate</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {[...a.monthly].reverse().map((m) => (
                    <tr key={m.key}>
                      <td className="px-5 py-2.5 font-medium text-ink">{monthLabel(m.key)}{m.partial && <span className="ml-1.5 text-xs font-normal text-muted">(partial)</span>}</td>
                      <td className="tnum px-3 py-2.5 text-right text-pos">{money(m.income)}</td><td className="tnum px-3 py-2.5 text-right text-ink">{money(m.expenses)}</td>
                      <td className={cn("tnum px-3 py-2.5 text-right", m.expenseChange === null ? "text-faint" : m.expenseChange > 0 ? "text-neg" : "text-pos")}>{m.expenseChange === null ? "—" : formatPercent(m.expenseChange, true)}</td>
                      <td className={cn("tnum px-3 py-2.5 text-right font-medium", m.net < 0 ? "text-neg" : "text-ink")}>{money(m.net, true)}</td>
                      <td className="tnum px-5 py-2.5 text-right text-muted">{m.rate === null ? "—" : formatPercent(m.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, foot, tone }: { label: string; value: string; foot: React.ReactNode; tone?: "pos" | "neg" }) {
  return (
    <Card className="p-4 sm:p-5"><p className="text-[13px] font-medium text-muted">{label}</p>
      <p className={cn("tnum mt-2.5 text-base font-semibold tracking-tight sm:text-2xl", tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : "text-ink")} title={value}>{value}</p><div className="mt-2.5">{foot}</div></Card>
  );
}
