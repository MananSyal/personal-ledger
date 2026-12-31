"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export function Pagination({ page, pages, total, pageSize }: { page: number; pages: number; total: number; pageSize: number }) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const href = (p: number) => { const n = new URLSearchParams(sp.toString()); n.set("page", String(p)); return `${pathname}?${n.toString()}`; };
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const btn = "inline-flex h-8 items-center gap-1 rounded-md border border-line-strong bg-surface px-2.5 text-[13px] font-medium hover:bg-surface-2";
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-muted">
      <p className="tnum">Showing {from}–{to} of {total}</p>
      <div className="flex items-center gap-2">
        <span className="hidden sm:inline tnum">Page {page} of {pages}</span>
        {page > 1 ? <Link href={href(page - 1)} className={btn}><ChevronLeft className="size-4" />Previous</Link> : <span className={cn(btn, "pointer-events-none opacity-40")} aria-disabled><ChevronLeft className="size-4" />Previous</span>}
        {page < pages ? <Link href={href(page + 1)} className={btn}>Next<ChevronRight className="size-4" /></Link> : <span className={cn(btn, "pointer-events-none opacity-40")} aria-disabled>Next<ChevronRight className="size-4" /></span>}
      </div>
    </nav>
  );
}
