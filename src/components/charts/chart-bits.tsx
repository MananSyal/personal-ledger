"use client";
import { useApp } from "@/components/app-context";

export const C = { pos: "var(--pos)", neg: "var(--neg)", grid: "var(--line)", axis: "var(--muted)", accent: "var(--accent)" };
export const axisProps = { tick: { fill: "var(--muted)", fontSize: 11 }, tickLine: false, axisLine: false } as const;

interface TipEntry { name?: string; value?: number; color?: string; dataKey?: string }
export function MoneyTooltip({ active, payload, label, extra }: { active?: boolean; payload?: TipEntry[]; label?: string; extra?: (p: TipEntry[]) => React.ReactNode }) {
  const { fmt } = useApp();
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-40 rounded-lg border border-line bg-surface px-3 py-2.5 text-xs shadow-pop">
      <p className="mb-1.5 font-medium text-ink">{label}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-6 py-0.5">
          <span className="flex items-center gap-1.5 text-muted"><span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}</span>
          <span className="tnum font-medium text-ink">{fmt(p.value ?? 0)}</span>
        </div>
      ))}
      {extra?.(payload)}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => <li key={i.label} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />{i.label}</li>)}
    </ul>
  );
}

export function useCompact() {
  const { fmt } = useApp();
  return (v: number) => fmt(v, { compact: true });
}
