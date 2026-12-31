"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export function TransactionFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { accounts, categories } = useApp();
  const urlQ = sp.get("q") ?? "";
  const box = useRef<HTMLInputElement>(null);
  // Follow the URL (back button, cleared filters), but never while the user is typing.
  useEffect(() => {
    if (box.current && document.activeElement !== box.current) box.current.value = urlQ;
  }, [urlQ]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const sort = `${sp.get("sort") ?? "date"}-${sp.get("dir") ?? "desc"}`;
  const active = ["q", "type", "categoryId", "accountId", "from", "to"].some((k) => sp.get(k));
  const lbl = "sr-only";
  return (
    <div className="space-y-3 border-b border-line p-4">
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1">
          <label htmlFor="tx-search" className={lbl}>Search transactions</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <Input id="tx-search" type="search" placeholder="Search title, notes, tags or category" defaultValue={urlQ} ref={box} className="pl-9"
            onChange={(e) => { clearTimeout(timer.current); const v = e.target.value; timer.current = setTimeout(() => set({ q: v.trim() || null }), 350); }} />
        </div>
        <div className="w-full sm:w-44"><label htmlFor="f-sort" className={lbl}>Sort</label>
          <Select id="f-sort" value={sort} onChange={(e) => { const [s, d] = e.target.value.split("-"); set({ sort: s === "date" && d === "desc" ? null : s, dir: s === "date" && d === "desc" ? null : d }); }}>
            <option value="date-desc">Newest first</option><option value="date-asc">Oldest first</option><option value="amount-desc">Highest amount</option><option value="amount-asc">Lowest amount</option>
          </Select></div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <div><label htmlFor="f-type" className={lbl}>Type</label><Select id="f-type" value={sp.get("type") ?? ""} onChange={(e) => set({ type: e.target.value || null })}><option value="">All types</option><option value="INCOME">Income</option><option value="EXPENSE">Expense</option><option value="TRANSFER">Transfer</option></Select></div>
        <div><label htmlFor="f-cat" className={lbl}>Category</label><Select id="f-cat" value={sp.get("categoryId") ?? ""} onChange={(e) => set({ categoryId: e.target.value || null })}><option value="">All categories</option>
          <optgroup label="Expense">{categories.filter((c) => c.type === "EXPENSE").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          <optgroup label="Income">{categories.filter((c) => c.type === "INCOME").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup></Select></div>
        <div><label htmlFor="f-acc" className={lbl}>Account</label><Select id="f-acc" value={sp.get("accountId") ?? ""} onChange={(e) => set({ accountId: e.target.value || null })}><option value="">All accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></div>
        <div><label htmlFor="f-from" className="mb-1 block text-[11px] text-muted">From</label><Input id="f-from" type="date" value={sp.get("from") ?? ""} onChange={(e) => set({ from: e.target.value || null })} /></div>
        <div><label htmlFor="f-to" className="mb-1 block text-[11px] text-muted">To</label><Input id="f-to" type="date" value={sp.get("to") ?? ""} onChange={(e) => set({ to: e.target.value || null })} /></div>
        <div className="flex items-end">{active && <Button variant="ghost" onClick={() => { clearTimeout(timer.current); if (box.current) box.current.value = ""; router.push(pathname); }}><X className="size-4" />Clear filters</Button>}</div>
      </div>
    </div>
  );
}
