"use client";
import { useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, FlaskConical, Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useLedger } from "./transaction-dialogs";
import { api, ApiClientError } from "@/lib/client";
import { addMonths, longDate, monthLabel } from "@/lib/dates";

export function AddTransactionButton({ label = "Add transaction", variant = "primary", preset, size = "md" }: { label?: string; variant?: "primary" | "secondary"; preset?: Parameters<ReturnType<typeof useLedger>["openAdd"]>[0]; size?: "sm" | "md" | "lg" }) {
  const { openAdd } = useLedger();
  return <Button variant={variant} size={size} onClick={() => openAdd(preset)}><Plus className="size-4" />{label}</Button>;
}

export function Greeting({ name, today, hour }: { name: string; today: string; hour: number }) {
  const g = hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return (
    <div>
      <p className="mb-1 text-[13px] text-muted">{longDate(today)}</p>
      <h1 className="font-display text-[34px] leading-none tracking-tight sm:text-[42px]">{g}, {name.split(" ")[0]}</h1>
    </div>
  );
}

export function MonthSelector({ month, max, param = "m" }: { month: string; max: string; param?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const go = (m: string) => {
    const q = new URLSearchParams(sp.toString());
    q.set(param, m);
    q.delete("page");
    router.push(`${pathname}?${q.toString()}`);
  };
  return (
    <div className="inline-flex items-center rounded-lg border border-line-strong bg-surface shadow-card" role="group" aria-label="Select month">
      <IconButton label="Previous month" onClick={() => go(addMonths(month, -1))} className="rounded-r-none"><ChevronLeft className="size-4" /></IconButton>
      <span className="min-w-32 px-1 text-center text-sm font-medium tabular-nums" aria-live="polite">{monthLabel(month)}</span>
      <IconButton label="Next month" onClick={() => go(addMonths(month, 1))} disabled={month >= max} className="rounded-l-none"><ChevronRight className="size-4" /></IconButton>
    </div>
  );
}

export function DemoControls({ hasDemo }: { hasDemo: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const run = async (method: "POST" | "DELETE") => {
    setBusy(true);
    try {
      await api(method, "/api/demo");
      toast.success(method === "POST" ? "Sample data loaded. Everything is labelled “Demo”." : "Sample data removed. Your own records were left untouched.");
      setConfirm(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiClientError ? e.message : "Something went wrong.");
    } finally { setBusy(false); }
  };
  if (!hasDemo) return <Button variant="secondary" loading={busy} onClick={() => run("POST")}><FlaskConical className="size-4" />Load sample data</Button>;
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setConfirm(true)}><Trash2 className="size-3.5" />Remove sample data</Button>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => run("DELETE")} loading={busy} confirmLabel="Remove sample data" title="Remove all sample data?"
        body="This deletes only the transactions, budgets and accounts labelled “Demo”. Anything you added yourself stays. Demo accounts you've added your own transactions to are kept." />
    </>
  );
}
