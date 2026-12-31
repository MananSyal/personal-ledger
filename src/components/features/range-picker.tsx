"use client";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const PRESETS = [["30d", "30 days"], ["90d", "90 days"], ["6m", "6 months"], ["12m", "12 months"], ["ytd", "Year to date"], ["all", "3 years"]] as const;

export function RangePicker({ preset, from, to }: { preset: string; from: string; to: string }) {
  const router = useRouter(); const pathname = usePathname();
  const [f, setF] = useState(from); const [t, setT] = useState(to);
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="inline-flex flex-wrap rounded-lg border border-line bg-surface-2 p-0.5" role="group" aria-label="Date range presets">
        {PRESETS.map(([v, l]) => (
          <button key={v} onClick={() => router.push(`${pathname}?range=${v}`)} aria-pressed={preset === v}
            className={cn("rounded-md px-3 py-1.5 text-[13px] font-medium transition-all", preset === v ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink")}>{l}</button>
        ))}
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (f && t && f <= t) router.push(`${pathname}?range=custom&from=${f}&to=${t}`); }}>
        <div><label htmlFor="r-from" className="mb-1 block text-[11px] text-muted">From</label><Input id="r-from" type="date" value={f} max={t} onChange={(e) => setF(e.target.value)} className="h-9 w-40" /></div>
        <div><label htmlFor="r-to" className="mb-1 block text-[11px] text-muted">To</label><Input id="r-to" type="date" value={t} min={f} onChange={(e) => setT(e.target.value)} className="h-9 w-40" /></div>
        <Button type="submit" variant={preset === "custom" ? "primary" : "secondary"} size="md">Apply</Button>
      </form>
    </div>
  );
}
