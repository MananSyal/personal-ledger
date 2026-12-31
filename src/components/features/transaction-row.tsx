"use client";
import { ArrowLeftRight, Pencil, Trash2 } from "lucide-react";
import { useApp } from "@/components/app-context";
import { IconButton } from "@/components/ui/button";
import { Badge, CategoryIcon, DemoBadge } from "@/components/ui/misc";
import { useLedger } from "./transaction-dialogs";
import { cn } from "@/lib/cn";
import type { TxDTO } from "@/lib/types";

export function TransactionRow({ tx, compact }: { tx: TxDTO; compact?: boolean }) {
  const { fmtIn, accounts, date, today } = useApp();
  const { openDetail, openEdit, askDelete } = useLedger();
  const cur = accounts.find((a) => a.id === tx.accountId)?.currency ?? "INR";
  const sign = tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "−" : "";
  return (
    <div className="group relative flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2">
      <button onClick={() => openDetail(tx)} className="absolute inset-0 z-0 rounded-none focus-visible:rounded-md" aria-label={`View details for ${tx.title}`} />
      {tx.type === "TRANSFER" ? (
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-ink/5 text-muted"><ArrowLeftRight className="size-4" /></span>
      ) : (
        <CategoryIcon icon={tx.categoryIcon} color={tx.categoryColor} />
      )}
      <div className="pointer-events-none z-10 min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-medium text-ink"><span className="truncate">{tx.title}</span>{tx.isDemo && <DemoBadge />}{tx.date > today && <Badge>Scheduled</Badge>}</p>
        <p className="truncate text-xs text-muted">
          {tx.type === "TRANSFER" ? `${tx.accountName} → ${tx.toAccountName}` : tx.categoryName}
          <span className="text-faint"> · </span>{date(tx.date)}
          {!compact && tx.type !== "TRANSFER" && <span className="hidden sm:inline"><span className="text-faint"> · </span>{tx.accountName}</span>}
        </p>
      </div>
      <div className="z-10 hidden items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 sm:flex">
        <IconButton label={`Edit ${tx.title}`} onClick={() => openEdit(tx)}><Pencil className="size-3.5" /></IconButton>
        <IconButton label={`Delete ${tx.title}`} onClick={() => askDelete(tx)} className="hover:text-neg"><Trash2 className="size-3.5" /></IconButton>
      </div>
      <p className={cn("pointer-events-none z-10 tnum shrink-0 text-right text-sm font-semibold", tx.type === "INCOME" ? "text-pos" : tx.type === "TRANSFER" ? "text-muted" : "text-ink")}>
        {sign}{fmtIn(tx.amount, cur)}
      </p>
    </div>
  );
}
