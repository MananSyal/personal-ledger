"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { Segmented } from "@/components/ui/form";
import { useApp } from "@/components/app-context";
import { C, Legend, MoneyTooltip, axisProps, useCompact } from "./chart-bits";
import type { Bucket } from "@/lib/finance";

type Range = "month" | "6m" | "12m";

export function CashFlowChart({ daily, monthly, monthLabel }: { daily: Bucket[]; monthly: Bucket[]; monthLabel: string }) {
  const [range, setRange] = useState<Range>("6m");
  const compact = useCompact();
  const { fmt } = useApp();
  const data = range === "month" ? daily : range === "6m" ? monthly.slice(-6) : monthly;
  const empty = data.every((d) => d.income === 0 && d.expenses === 0);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Legend items={[{ label: "Income", color: C.pos }, { label: "Expenses", color: C.neg }]} />
        <Segmented size="sm" label="Cash flow range" value={range} onChange={setRange} options={[{ value: "month", label: monthLabel.split(" ")[0] }, { value: "6m", label: "6 months" }, { value: "12m", label: "12 months" }]} />
      </div>
      <div className="relative h-[280px]" role="img" aria-label={`Income versus expenses bar chart for ${range === "month" ? monthLabel : range === "6m" ? "the last 6 months" : "the last 12 months"}`}>
        {empty && <p className="absolute inset-0 z-10 flex items-center justify-center text-sm text-muted">No income or expenses in this range.</p>}
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={C.grid} strokeDasharray="3 3" />
            <XAxis dataKey="label" {...axisProps} interval={range === "month" ? 4 : "preserveStartEnd"} tickMargin={8} />
            <YAxis {...axisProps} tickFormatter={compact} width={56} />
            <ReferenceLine y={0} stroke="var(--line-strong)" />
            <Tooltip cursor={{ fill: "var(--ink)", fillOpacity: 0.04 }} content={<MoneyTooltip extra={(p) => {
              const inc = p.find((x) => x.dataKey === "income")?.value ?? 0; const exp = p.find((x) => x.dataKey === "expenses")?.value ?? 0;
              return <div className="mt-1.5 flex justify-between border-t border-line pt-1.5"><span className="text-muted">Net</span><span className="tnum font-medium text-ink">{fmt(inc - exp)}</span></div>;
            }} />} />
            <Bar dataKey="income" name="Income" fill={C.pos} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            <Bar dataKey="expenses" name="Expenses" fill={C.neg} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
