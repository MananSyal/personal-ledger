"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { C, Legend, MoneyTooltip, axisProps, useCompact } from "./chart-bits";
import { useApp } from "@/components/app-context";
import type { Bucket } from "@/lib/finance";

const H = 260;
const xi = (n: number) => (n > 14 ? Math.ceil(n / 8) - 1 : 0);

export function IncomeExpenseBars({ data }: { data: Bucket[] }) {
  const compact = useCompact();
  return (
    <div>
      <div className="mb-3"><Legend items={[{ label: "Income", color: C.pos }, { label: "Expenses", color: C.neg }]} /></div>
      <div style={{ height: H }} role="img" aria-label="Income versus expenses over time">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={C.grid} strokeDasharray="3 3" />
            <XAxis dataKey="label" {...axisProps} interval={xi(data.length)} tickMargin={8} />
            <YAxis {...axisProps} tickFormatter={compact} width={56} />
            <Tooltip cursor={{ fill: "var(--ink)", fillOpacity: 0.04 }} content={<MoneyTooltip />} />
            <Bar dataKey="income" name="Income" fill={C.pos} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            <Bar dataKey="expenses" name="Expenses" fill={C.neg} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function NetCashFlowArea({ data }: { data: Bucket[] }) {
  const compact = useCompact();
  return (
    <div style={{ height: H }} role="img" aria-label="Net cash flow over time">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <defs><linearGradient id="netfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} /></linearGradient></defs>
          <CartesianGrid vertical={false} stroke={C.grid} strokeDasharray="3 3" />
          <XAxis dataKey="label" {...axisProps} interval={xi(data.length)} tickMargin={8} />
          <YAxis {...axisProps} tickFormatter={compact} width={56} />
          <ReferenceLine y={0} stroke="var(--line-strong)" />
          <Tooltip content={<MoneyTooltip />} />
          <Area dataKey="net" name="Net cash flow" stroke="var(--accent)" strokeWidth={2} fill="url(#netfill)" dot={data.length <= 14 ? { r: 3, fill: "var(--surface)", strokeWidth: 2 } : false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SpendingTrendLine({ data }: { data: Bucket[] }) {
  const compact = useCompact();
  return (
    <div style={{ height: H }} role="img" aria-label="Spending trend over time">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={C.grid} strokeDasharray="3 3" />
          <XAxis dataKey="label" {...axisProps} interval={xi(data.length)} tickMargin={8} />
          <YAxis {...axisProps} tickFormatter={compact} width={56} />
          <Tooltip content={<MoneyTooltip />} />
          <Line dataKey="expenses" name="Spending" stroke={C.neg} strokeWidth={2} dot={data.length <= 14 ? { r: 3, fill: "var(--surface)", strokeWidth: 2 } : false} activeDot={{ r: 5 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SavingsTrend({ data }: { data: (Bucket & { rate: number | null })[] }) {
  const { fmt } = useApp();
  const compact = useCompact();
  return (
    <div style={{ height: H }} role="img" aria-label="Monthly savings (income minus expenses)">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={C.grid} strokeDasharray="3 3" />
          <XAxis dataKey="label" {...axisProps} tickMargin={8} />
          <YAxis {...axisProps} tickFormatter={compact} width={56} />
          <ReferenceLine y={0} stroke="var(--line-strong)" />
          <Tooltip cursor={{ fill: "var(--ink)", fillOpacity: 0.04 }} content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            const d = payload[0].payload as Bucket & { rate: number | null };
            return <div className="rounded-lg border border-line bg-surface px-3 py-2.5 text-xs shadow-pop"><p className="mb-1 font-medium">{label}</p><p className="tnum">Saved {fmt(d.net)}</p><p className="tnum text-muted">Savings rate {d.rate === null ? "n/a" : `${d.rate}%`}</p></div>;
          }} />
          <Bar dataKey="net" name="Net savings" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false}
            shape={(p: unknown) => { const s = p as { x: number; y: number; width: number; height: number; payload: Bucket }; const neg = s.payload.net < 0; const h = Math.abs(s.height);
              return <rect x={s.x} y={neg ? s.y + s.height : s.y} width={s.width} height={h} rx={4} fill={neg ? C.neg : C.pos} />; }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MiniBars({ data }: { data: { label: string; net: number }[] }) {
  const max = Math.max(...data.map((d) => Math.abs(d.net)), 1);
  const { fmt } = useApp();
  return (
    <div className="flex h-16 items-end gap-2" role="img" aria-label="Net savings by month">
      {data.map((d) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-1" title={`${d.label}: ${fmt(d.net)}`}>
          <div className="flex h-12 w-full items-end"><div className="w-full rounded-t" style={{ height: `${Math.max((Math.abs(d.net) / max) * 100, 4)}%`, background: d.net < 0 ? C.neg : C.pos, opacity: d.net === 0 ? 0.3 : 1 }} /></div>
          <span className="text-[10px] text-muted">{d.label.slice(0, 3)}</span>
        </div>
      ))}
    </div>
  );
}
