import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Lightbulb, PiggyBank, Receipt, TrendingDown, TrendingUp, Wallet, FlaskConical, Check, AlertTriangle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getDashboard, toUserDTO } from "@/lib/data";
import { isValidMonth } from "@/lib/dates";
import { userToday } from "@/lib/today";
import { formatMoney, formatPercent } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Card, CardHeader } from "@/components/ui/card";
import { Delta, CategoryIcon, ProgressBar, EmptyState, Badge } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { AddTransactionButton, DemoControls, Greeting, MonthSelector } from "@/components/features/common";
import { CashFlowChart } from "@/components/charts/cash-flow-chart";
import { ExpenseDonut } from "@/components/charts/expense-donut";
import { MiniBars } from "@/components/charts/trend-charts";
import { TransactionRow } from "@/components/features/transaction-row";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const row = await requireUser();
  const user = toUserDTO(row);
  const { today, month: thisMonth, hour } = await userToday();
  const month = isValidMonth(m) && m <= thisMonth ? m : thisMonth;
  const d = await getDashboard(user.id, month, user, today);
  const money = (v: number, o?: { signed?: boolean }) => formatMoney(v, user.currency, o);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Greeting name={user.name} today={today} hour={hour} />
        <div className="flex flex-wrap items-center gap-2">
          <MonthSelector month={month} max={thisMonth} />
          <AddTransactionButton />
        </div>
      </div>

      {d.hasDemo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
          <p className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-warn"><FlaskConical className="size-4 shrink-0" /><span><strong className="font-semibold">You&apos;re viewing sample data.</strong> Items labelled “Demo” aren&apos;t real records, but they count towards the totals below until you remove them.</span></p>
          <DemoControls hasDemo />
        </div>
      )}

      {!d.hasTransactions ? <Onboarding hasAccount={d.accountCount > 0} /> : (
        <>
          <section aria-label="Summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Total balance" icon={Wallet} value={money(d.balance.value)} foot={
              d.balance.change !== null ? <Delta value={d.balance.change} suffix="vs last month-end" /> : <span className="text-xs text-muted">Across {d.accountCount} account{d.accountCount === 1 ? "" : "s"}</span>} hero
              note={d.otherCurrencyAccounts.length ? `Excludes ${d.otherCurrencyAccounts.join(", ")} (other currency)` : undefined} />
            <Kpi label="Total income" icon={TrendingUp} tone="pos" value={money(d.income.value)} foot={<Delta value={d.income.change} suffix={d.compareLabel} />} />
            <Kpi label="Total expenses" icon={TrendingDown} tone="neg" value={money(d.expenses.value)} foot={<Delta value={d.expenses.change} goodWhen="down" suffix={d.compareLabel} />} />
            <Kpi label="Net savings" icon={PiggyBank} value={money(d.net.value, { signed: true })} tone={d.net.value < 0 ? "neg" : "pos"} foot={
              <span className="text-xs text-muted">{d.savingsRate === null ? "No income recorded this month" : `${formatPercent(d.savingsRate)} of income saved`}</span>} />
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0 space-y-6">
              <Card>
                <CardHeader title="Cash flow" subtitle="Income versus expenses" />
                <div className="px-5 pb-5 pt-4"><CashFlowChart daily={d.daily} monthly={d.monthly} monthLabel={d.monthLabel} /></div>
              </Card>

              <Card>
                <CardHeader title="Financial insights" subtitle={`Observations from your ${d.monthLabel} transactions`} />
                <div className="px-5 pb-5 pt-3">
                  {d.insights.length === 0 ? (
                    <p className="flex items-center gap-2 rounded-lg bg-surface-2 px-4 py-6 text-sm text-muted"><Lightbulb className="size-4" />Not enough activity in {d.monthLabel} to draw reliable conclusions yet.</p>
                  ) : (
                    <ul className="grid gap-3 md:grid-cols-2">
                      {d.insights.map((i) => (
                        <li key={i.id} className="flex gap-3 rounded-lg border border-line p-3.5">
                          <span className={cn("mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full", i.tone === "good" ? "bg-pos-soft text-pos" : i.tone === "warn" ? "bg-warn-soft text-warn" : "bg-ink/5 text-muted")}>
                            {i.tone === "good" ? <Check className="size-3.5" /> : i.tone === "warn" ? <AlertTriangle className="size-3.5" /> : <Lightbulb className="size-3.5" />}
                          </span>
                          <div className="min-w-0"><p className="text-sm font-medium text-ink">{i.title}</p><p className="mt-0.5 text-[13px] leading-snug text-muted">{i.body}</p></div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader title="Recent transactions" subtitle="Latest activity across all accounts" action={<Link href="/transactions" className="inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink">View all<ArrowRight className="size-3.5" /></Link>} />
                <div className="mt-2 divide-y divide-line pb-2">{d.recent.map((t) => <TransactionRow key={t.id} tx={t} compact />)}</div>
              </Card>
            </div>

            <div className="min-w-0 space-y-6">
              <Card>
                <CardHeader title="Expense breakdown" subtitle={d.monthLabel} />
                <div className="px-5 pb-5 pt-4">
                  {d.breakdown.length === 0 ? <EmptyState icon={Receipt} title="No expenses this month" body="Spending by category will appear here." className="py-8" /> :
                    <ExpenseDonut data={d.breakdown} total={d.expenses.value} />}
                </div>
              </Card>

              <Card>
                <CardHeader title="Budget overview" subtitle={d.monthLabel} action={<Link href={`/budgets?m=${month}`} className="text-[13px] font-medium text-muted hover:text-ink">Manage</Link>} />
                <div className="space-y-4 px-5 pb-5 pt-4">
                  {d.budgets.length === 0 ? (
                    <div className="rounded-lg bg-surface-2 p-4 text-sm text-muted">No budgets set for {d.monthLabel}.<Link href={`/budgets?m=${month}`} className="ml-1 font-medium text-accent underline underline-offset-2">Create one</Link></div>
                  ) : d.budgets.slice(0, 5).map((b) => (
                    <div key={b.id}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                        <span className="flex min-w-0 items-center gap-2 font-medium text-ink">{b.categoryId && <CategoryIcon icon={b.categoryIcon} color={b.categoryColor} size="sm" />}<span className="truncate">{b.categoryName}</span></span>
                        <span className="tnum shrink-0 text-xs text-muted">{money(b.spent)} / {money(b.amount)}</span>
                      </div>
                      <ProgressBar pct={b.pct} state={b.state} label={`${b.categoryName} budget used`} />
                      <p className={cn("mt-1 text-xs", b.state === "over" ? "font-medium text-neg" : b.state === "warn" ? "text-warn" : "text-muted")}>
                        {b.state === "over" ? `Over budget by ${money(-b.remaining)}` : `${money(b.remaining)} left · ${b.pct}% used${b.state === "warn" ? " — nearing limit" : ""}`}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <CardHeader title="Savings overview" subtitle="Income minus expenses" />
                <div className="px-5 pb-5 pt-4">
                  <div className="mb-5 grid grid-cols-2 gap-4">
                    <div><p className="text-xs text-muted">Savings rate</p><p className={cn("tnum mt-1 text-2xl font-semibold", d.savingsRate !== null && d.savingsRate < 0 ? "text-neg" : "text-ink")}>{d.savingsRate === null ? "—" : formatPercent(d.savingsRate)}</p></div>
                    <div><p className="text-xs text-muted">{d.hasSavingsAccount ? "In savings accounts" : "Saved this month"}</p><p className="tnum mt-1 text-2xl font-semibold text-ink">{money(d.hasSavingsAccount ? d.savingsBalance : d.net.value)}</p></div>
                  </div>
                  <p className="mb-2 text-xs text-muted">Net savings, last 6 months</p>
                  <MiniBars data={d.sixMonths.map((b) => ({ label: b.label, net: b.net }))} />
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, icon: Icon, foot, tone, hero, note }: { label: string; value: string; icon: React.ComponentType<{ className?: string }>; foot: React.ReactNode; tone?: "pos" | "neg"; hero?: boolean; note?: string }) {
  return (
    <Card className={cn("p-5", hero && "!bg-primary text-primary-ink border-transparent [&_.text-muted]:!text-primary-ink/70 [&_.bg-pos-soft]:!bg-primary-ink/15 [&_.bg-neg-soft]:!bg-primary-ink/15 [&_.text-pos]:!text-primary-ink [&_.text-neg]:!text-primary-ink")}>
      <div className="flex items-center justify-between">
        <p className={cn("text-[13px] font-medium", hero ? "text-primary-ink/70" : "text-muted")}>{label}</p>
        <Icon className={cn("size-4", hero ? "text-primary-ink/60" : tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : "text-faint")} />
      </div>
      <p className={cn("tnum mt-3 truncate text-[28px] font-semibold leading-none tracking-tight", !hero && tone === "neg" && value.startsWith("-") ? "text-neg" : "")} title={value}>{value}</p>
      <div className="mt-3">{foot}</div>
      {note && <p className="mt-2 text-[11px] opacity-70">{note}</p>}
    </Card>
  );
}

function Onboarding({ hasAccount }: { hasAccount: boolean }) {
  const steps = [
    { done: hasAccount, title: "Create an account", body: "We've added a Cash account for you. Add bank accounts, cards or wallets any time.", href: "/accounts", cta: "Manage accounts" },
    { done: false, title: "Record your first transaction", body: "Log income or an expense — balances, charts and insights update instantly.", cta: "add" },
    { done: false, title: "Set a monthly budget", body: "Choose a limit for the month or per category and track usage automatically.", href: "/budgets", cta: "Set budget" },
  ];
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.3fr_1fr]">
      <Card className="p-6 sm:p-8">
        <Badge tone="pos">Getting started</Badge>
        <h2 className="mt-4 font-display text-4xl leading-tight tracking-tight">Your ledger is ready.<br />Let&apos;s add your first transaction.</h2>
        <p className="mt-3 max-w-lg text-sm text-muted">Everything on this dashboard is calculated from the transactions you record. Nothing is estimated and nothing is pre-filled.</p>
        <ol className="mt-8 space-y-3">
          {steps.map((s, i) => (
            <li key={s.title} className="flex items-start gap-4 rounded-lg border border-line p-4">
              <span className={cn("mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", s.done ? "bg-pos-soft text-pos" : "bg-ink/6 text-muted")}>{s.done ? <Check className="size-4" /> : i + 1}</span>
              <div className="min-w-0 flex-1"><p className="text-sm font-medium text-ink">{s.title}</p><p className="mt-0.5 text-[13px] text-muted">{s.body}</p></div>
              {s.cta === "add" ? <AddTransactionButton label="Add" size="sm" /> : <Link href={s.href!} className={buttonClass("secondary", "sm")}>{s.cta}</Link>}
            </li>
          ))}
        </ol>
      </Card>
      <Card className="flex flex-col justify-between p-6 sm:p-8">
        <div>
          <span className="inline-flex size-11 items-center justify-center rounded-xl bg-warn-soft text-warn"><FlaskConical className="size-5" /></span>
          <h3 className="mt-5 text-lg font-semibold tracking-tight">Just exploring?</h3>
          <p className="mt-2 text-sm text-muted">Load a few months of sample accounts, transactions and budgets to see the dashboard in action. Everything is clearly labelled “Demo” and can be removed in one click, without touching anything you added yourself.</p>
        </div>
        <div className="mt-6"><DemoControls hasDemo={false} /></div>
      </Card>
    </div>
  );
}
