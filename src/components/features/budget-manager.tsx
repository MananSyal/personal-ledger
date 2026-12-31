"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Pencil, PiggyBank, Plus, Trash2, AlertTriangle } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Overlay, ConfirmDialog } from "@/components/ui/modal";
import { Badge, CategoryIcon, DemoBadge, EmptyState, ProgressBar } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { api, ApiClientError } from "@/lib/client";
import { currencyInfo, minorToInput } from "@/lib/money";
import { cn } from "@/lib/cn";
import { monthLabel } from "@/lib/dates";
import type { BudgetRow } from "@/lib/data";

export function BudgetManager({ month, rows, prevMonth, prevCount }: { month: string; rows: BudgetRow[]; prevMonth: string; prevCount: number }) {
  const { categories, fmt, user } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<BudgetRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<BudgetRow | null>(null);
  const [busy, setBusy] = useState(false);
  const overall = rows.find((r) => !r.categoryId);
  const cats = rows.filter((r) => r.categoryId);
  const over = rows.filter((r) => r.state === "over");

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try { await api("DELETE", `/api/budgets/${deleting.id}`); toast.success("Budget deleted."); setDeleting(null); router.refresh(); }
    catch (e) { toast.error(e instanceof ApiClientError ? e.message : "Couldn't delete the budget."); } finally { setBusy(false); }
  };
  const copy = async () => {
    setBusy(true);
    try { const r = await api<{ copied: number }>("POST", "/api/budgets/copy", { from: prevMonth, to: month }); toast.success(r.copied ? `Copied ${r.copied} budget${r.copied === 1 ? "" : "s"} from ${monthLabel(prevMonth)}.` : "Everything from last month already exists here."); router.refresh(); }
    catch (e) { toast.error(e instanceof ApiClientError ? e.message : "Couldn't copy budgets."); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2">
        <Button onClick={() => setEditing("new")}><Plus className="size-4" />New budget</Button>
        {prevCount > 0 && <Button variant="secondary" loading={busy} onClick={copy}><Copy className="size-4" />Copy from {monthLabel(prevMonth, false)}</Button>}
      </div>

      {over.length > 0 && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-neg/25 bg-neg-soft px-4 py-3 text-sm text-neg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p><strong className="font-semibold">Over budget:</strong> {over.map((r) => `${r.categoryName} (by ${fmt(-r.remaining)})`).join(", ")}.</p>
        </div>
      )}

      {rows.length === 0 ? (
        <Card><EmptyState icon={PiggyBank} title={`No budgets for ${monthLabel(month)}`} body="Set an overall monthly limit, or a limit for individual categories like Food or Shopping. Usage is calculated from your actual expenses — income is never counted."
          action={<><Button onClick={() => setEditing("new")}><Plus className="size-4" />Create a budget</Button>{prevCount > 0 && <Button variant="secondary" onClick={copy} loading={busy}>Copy last month&apos;s</Button>}</>} /></Card>
      ) : (
        <div className="space-y-6">
          {overall && <BudgetCard row={overall} big onEdit={() => setEditing(overall)} onDelete={() => setDeleting(overall)} />}
          {cats.length > 0 && (
            <div>
              <h2 className="mb-3 text-sm font-semibold text-ink">Category budgets</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">{cats.map((r) => <BudgetCard key={r.id} row={r} onEdit={() => setEditing(r)} onDelete={() => setDeleting(r)} />)}</div>
            </div>
          )}
        </div>
      )}

      {editing && <BudgetForm key={editing === "new" ? "new" : editing.id} row={editing === "new" ? null : editing} month={month} existing={rows} cats={categories.filter((c) => c.type === "EXPENSE")} symbol={currencyInfo(user.currency).symbol} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={remove} loading={busy} title="Delete this budget?" body={deleting ? `The ${deleting.categoryName} budget for ${monthLabel(month)} will be removed. Your transactions are not affected.` : ""} />
    </>
  );
}

function BudgetCard({ row, big, onEdit, onDelete }: { row: BudgetRow; big?: boolean; onEdit: () => void; onDelete: () => void }) {
  const { fmt } = useApp();
  const status = row.state === "over" ? { t: "Budget exceeded", tone: "neg" as const } : row.state === "warn" ? { t: "Approaching limit", tone: "warn" as const } : { t: "On track", tone: "pos" as const };
  return (
    <Card className={cn("p-5", row.state === "over" && "border-neg/30")}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {row.categoryId ? <CategoryIcon icon={row.categoryIcon} color={row.categoryColor} size={big ? "lg" : "md"} /> : <span className="inline-flex size-11 items-center justify-center rounded-lg bg-accent/10 text-accent"><PiggyBank className="size-5" /></span>}
          <div className="min-w-0"><p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-ink">{row.categoryName}{row.isDemo && <DemoBadge />}</p><Badge tone={status.tone} className="mt-1">{status.t}</Badge></div>
        </div>
        <div className="flex shrink-0"><IconButton label={`Edit ${row.categoryName} budget`} onClick={onEdit}><Pencil className="size-3.5" /></IconButton><IconButton label={`Delete ${row.categoryName} budget`} onClick={onDelete} className="hover:text-neg"><Trash2 className="size-3.5" /></IconButton></div>
      </div>
      <div className={cn("mt-5 flex items-baseline justify-between gap-2", big && "mt-6")}>
        <p className={cn("tnum font-semibold tracking-tight text-ink", big ? "text-3xl" : "text-xl")}>{fmt(row.spent)}<span className="ml-1.5 text-sm font-normal text-muted">of {fmt(row.amount)}</span></p>
        <p className="tnum text-sm font-medium text-ink">{row.pct}%</p>
      </div>
      <div className="mt-3"><ProgressBar pct={row.pct} state={row.state} label={`${row.categoryName} budget used`} /></div>
      <p className={cn("mt-2.5 text-[13px]", row.state === "over" ? "font-medium text-neg" : "text-muted")}>{row.state === "over" ? `${fmt(-row.remaining)} over budget` : `${fmt(row.remaining)} remaining`}</p>
    </Card>
  );
}

function BudgetForm({ row, month, existing, cats, symbol, onClose }: { row: BudgetRow | null; month: string; existing: BudgetRow[]; cats: { id: string; name: string }[]; symbol: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const used = new Set(existing.map((e) => e.categoryId ?? "overall"));
  const [categoryId, setCategoryId] = useState(row ? row.categoryId ?? "" : used.has("overall") ? (cats.find((c) => !used.has(c.id))?.id ?? "") : "");
  const [amount, setAmount] = useState(row ? minorToInput(row.amount) : "");
  const [err, setErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setErr({});
    try {
      if (row) await api("PATCH", `/api/budgets/${row.id}`, { amount });
      else await api("POST", "/api/budgets", { month, categoryId: categoryId || null, amount });
      toast.success(row ? "Budget updated." : "Budget created."); onClose(); router.refresh();
    } catch (e) { if (e instanceof ApiClientError) { setErr(e.fieldErrors); toast.error(e.message); } } finally { setSaving(false); }
  };
  return (
    <Overlay open onClose={onClose} title={row ? "Edit budget" : "New budget"} description={`For ${monthLabel(month)}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="budget-form" loading={saving}>{row ? "Save" : "Create budget"}</Button></>}>
      <form id="budget-form" onSubmit={submit} className="space-y-5" noValidate>
        <Field label="Applies to" error={err.categoryId}>
          {(p) => <Select {...p} value={categoryId} disabled={!!row} onChange={(e) => setCategoryId(e.target.value)}>
            {(!used.has("overall") || row?.categoryId === null) && <option value="">Overall monthly budget (all expenses)</option>}
            {cats.filter((c) => !used.has(c.id) || c.id === row?.categoryId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>}
        </Field>
        <Field label="Monthly limit" error={err.amount}>
          {(p) => <div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">{symbol}</span><Input {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="tnum pl-9" placeholder="0.00" data-autofocus /></div>}
        </Field>
      </form>
    </Overlay>
  );
}
