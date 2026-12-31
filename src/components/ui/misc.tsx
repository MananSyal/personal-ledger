import { createElement } from "react";
import { cn } from "@/lib/cn";
import { iconFor } from "@/lib/icons";
import type { BudgetState } from "@/lib/finance";

export function Badge({ tone = "neutral", className, children }: { tone?: "neutral" | "pos" | "neg" | "warn"; className?: string; children: React.ReactNode }) {
  const tones = { neutral: "bg-ink/5 text-muted", pos: "bg-pos-soft text-pos", neg: "bg-neg-soft text-neg", warn: "bg-warn-soft text-warn" };
  return <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-4", tones[tone], className)}>{children}</span>;
}

export const DemoBadge = () => <Badge tone="warn" className="uppercase tracking-wide">Demo</Badge>;

export function CategoryIcon({ icon, color, size = "md" }: { icon: string | null | undefined; color: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  const c = color ?? "#78716C";
  const dim = { sm: "size-7", md: "size-9", lg: "size-11" }[size];
  const ico = { sm: "size-3.5", md: "size-4", lg: "size-5" }[size];
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-lg", dim)} style={{ background: `color-mix(in srgb, ${c} 14%, transparent)`, color: c }} aria-hidden>
      {createElement(iconFor(icon), { className: ico, strokeWidth: 1.9 })}
    </span>
  );
}

export function ProgressBar({ pct, state = "ok", label }: { pct: number; state?: BudgetState; label: string }) {
  const color = state === "over" ? "bg-neg" : state === "warn" ? "bg-warn" : "bg-pos";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-ink/8" role="progressbar" aria-label={label} aria-valuenow={Math.min(Math.round(pct), 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-all duration-500", color)} style={{ width: `${Math.min(Math.max(pct, 0), 100)}%` }} />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, body, action, className }: { icon: React.ComponentType<{ className?: string }>; title: string; body: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <span className="mb-4 inline-flex size-12 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted"><Icon className="size-5" /></span>
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

export function Delta({ value, goodWhen = "up", suffix = "vs last period" }: { value: number | null; goodWhen?: "up" | "down"; suffix?: string }) {
  if (value === null) return <span className="text-xs text-faint">No prior data to compare</span>;
  if (value === 0) return <span className="text-xs text-muted">No change {suffix}</span>;
  const up = value > 0;
  const good = goodWhen === "up" ? up : !up;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className={cn("inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium tnum", good ? "bg-pos-soft text-pos" : "bg-neg-soft text-neg")}>
        <svg viewBox="0 0 12 12" className={cn("size-2.5", !up && "rotate-180")} fill="currentColor" aria-hidden><path d="M6 2 11 9H1z" /></svg>
        {Math.abs(value)}%
      </span>
      <span className="text-muted">{suffix}</span>
    </span>
  );
}
