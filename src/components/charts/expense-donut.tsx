"use client";
import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { useApp } from "@/components/app-context";
import { cn } from "@/lib/cn";

export interface Slice { id: string; name: string; color: string; total: number }

export function ExpenseDonut({ data, total, limit = 6 }: { data: Slice[]; total: number; limit?: number }) {
  const { fmt } = useApp();
  const [active, setActive] = useState<number | null>(null);
  const shown = data.slice(0, limit);
  const rest = data.slice(limit);
  const slices: Slice[] = rest.length ? [...shown, { id: "rest", name: `${rest.length} more`, color: "#a8a29e", total: rest.reduce((s, r) => s + r.total, 0) }] : shown;
  const sel = active !== null ? slices[active] : null;
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative size-[190px] shrink-0" role="img" aria-label={`Expense breakdown: ${slices.map((s) => `${s.name} ${fmt(s.total)}`).join(", ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="total" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={slices.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}
              onMouseEnter={(_, i) => setActive(i)} onMouseLeave={() => setActive(null)}>
              {slices.map((s, i) => <Cell key={s.id} fill={s.color} fillOpacity={active === null || active === i ? 1 : 0.35} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="max-w-[100px] truncate text-xs text-muted">{sel ? sel.name : "Total spent"}</span>
          <span className="tnum text-lg font-semibold text-ink">{fmt(sel ? sel.total : total, { compact: (sel ? sel.total : total) >= 10_000_000 })}</span>
          {sel && <span className="text-xs text-muted tnum">{Math.round((sel.total * 100) / total)}%</span>}
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-0.5">
        {slices.map((s, i) => (
          <li key={s.id} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}
            className={cn("flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors", active === i && "bg-ink/5")}>
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate text-ink">{s.name}</span>
            <span className="tnum text-xs text-muted">{Math.round((s.total * 100) / total)}%</span>
            <span className="tnum w-24 text-right font-medium text-ink">{fmt(s.total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
