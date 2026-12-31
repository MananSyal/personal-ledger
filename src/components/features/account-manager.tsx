"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Banknote, CreditCard, Landmark, PiggyBank, Pencil, Plus, Smartphone, Trash2, Wallet } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Overlay, ConfirmDialog } from "@/components/ui/modal";
import { DemoBadge, EmptyState, Badge } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { useLedger } from "./transaction-dialogs";
import { api, ApiClientError } from "@/lib/client";
import { CURRENCIES, currencyInfo, minorToInput } from "@/lib/money";
import { ACCOUNT_TYPE_LABELS } from "@/lib/defaults";
import { cn } from "@/lib/cn";
import type { AccountDTO } from "@/lib/types";

const TYPE_ICON = { CASH: Banknote, BANK: Landmark, SAVINGS: PiggyBank, CREDIT_CARD: CreditCard, WALLET: Smartphone } as const;

export function AccountManager({ txCounts }: { txCounts: Record<string, number> }) {
  const { accounts, fmtIn, user } = useApp();
  const { openAdd } = useLedger();
  const [edit, setEdit] = useState<AccountDTO | "new" | null>(null);
  const [del, setDel] = useState<AccountDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  const base = accounts.filter((a) => a.currency === user.currency);
  const total = base.reduce((s, a) => s + a.balance, 0);
  const assets = base.filter((a) => a.balance > 0).reduce((s, a) => s + a.balance, 0);
  const debts = base.filter((a) => a.balance < 0).reduce((s, a) => s + a.balance, 0);

  const remove = async () => {
    if (!del) return; setBusy(true);
    try { await api("DELETE", `/api/accounts/${del.id}`); toast.success("Account deleted."); setDel(null); router.refresh(); }
    catch (e) { toast.error(e instanceof ApiClientError ? e.message : "Couldn't delete."); setDel(null); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr_1fr]">
        <Card className="!bg-primary p-5 text-primary-ink border-transparent"><p className="text-[13px] opacity-70">Net worth across {user.currency} accounts</p><p className="tnum mt-3 text-[32px] font-semibold leading-none tracking-tight">{fmtIn(total, user.currency)}</p></Card>
        <Card className="p-5"><p className="text-[13px] text-muted">Assets</p><p className="tnum mt-3 text-2xl font-semibold text-pos">{fmtIn(assets, user.currency)}</p></Card>
        <Card className="p-5"><p className="text-[13px] text-muted">Owed / negative balances</p><p className={cn("tnum mt-3 text-2xl font-semibold", debts < 0 ? "text-neg" : "text-ink")}>{fmtIn(debts, user.currency)}</p></Card>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button onClick={() => setEdit("new")}><Plus className="size-4" />New account</Button>
        <Button variant="secondary" onClick={() => openAdd({ type: "TRANSFER" })} disabled={accounts.length < 2}><ArrowLeftRight className="size-4" />Transfer between accounts</Button>
      </div>
      {accounts.length === 0 ? <Card><EmptyState icon={Wallet} title="No accounts yet" body="Add a cash, bank, card or wallet account to start recording transactions." action={<Button onClick={() => setEdit("new")}>Add account</Button>} /></Card> : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {accounts.map((a) => { const Icon = TYPE_ICON[a.type] ?? Wallet; return (
            <Card key={a.id} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3"><span className="inline-flex size-10 items-center justify-center rounded-lg bg-ink/5 text-ink"><Icon className="size-5" strokeWidth={1.7} /></span>
                  <div className="min-w-0"><p className="flex items-center gap-2 truncate font-semibold text-ink">{a.name}{a.isDemo && <DemoBadge />}</p><p className="text-xs text-muted">{ACCOUNT_TYPE_LABELS[a.type]} · {a.currency}</p></div></div>
                <div className="flex shrink-0"><IconButton label={`Edit ${a.name}`} onClick={() => setEdit(a)}><Pencil className="size-3.5" /></IconButton><IconButton label={`Delete ${a.name}`} onClick={() => setDel(a)} className="hover:text-neg"><Trash2 className="size-3.5" /></IconButton></div>
              </div>
              <p className={cn("tnum mt-5 text-2xl font-semibold tracking-tight", a.balance < 0 ? "text-neg" : "text-ink")}>{fmtIn(a.balance, a.currency)}</p>
              <p className="mt-1 text-xs text-muted tnum">Opening {fmtIn(a.openingBalance, a.currency)} · {txCounts[a.id] ?? 0} transaction{(txCounts[a.id] ?? 0) === 1 ? "" : "s"}</p>
              {a.description && <p className="mt-3 text-[13px] text-muted">{a.description}</p>}
              {a.currency !== user.currency && <Badge tone="warn" className="mt-3">Not in base currency — excluded from totals</Badge>}
            </Card>); })}
        </div>
      )}
      {edit && <AccountForm key={edit === "new" ? "new" : edit.id} acc={edit === "new" ? null : edit} hasTx={edit !== "new" && (txCounts[edit.id] ?? 0) > 0} onClose={() => setEdit(null)} />}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={remove} loading={busy} title="Delete this account?" body={del ? ((txCounts[del.id] ?? 0) > 0 ? `“${del.name}” has ${txCounts[del.id]} transaction(s). Accounts with history can't be deleted — remove or edit those transactions first.` : `“${del.name}” will be permanently removed.`) : ""} />
    </>
  );
}

function AccountForm({ acc, hasTx, onClose }: { acc: AccountDTO | null; hasTx: boolean; onClose: () => void }) {
  const { user } = useApp(); const router = useRouter(); const toast = useToast();
  const [f, setF] = useState({ name: acc?.name ?? "", type: acc?.type ?? "BANK", openingBalance: acc ? minorToInput(acc.openingBalance) : "0.00", currency: acc?.currency ?? user.currency, description: acc?.description ?? "" });
  const [err, setErr] = useState<Record<string, string>>({}); const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setErr({});
    try { if (acc) await api("PATCH", `/api/accounts/${acc.id}`, f); else await api("POST", "/api/accounts", f); toast.success(acc ? "Account updated." : "Account created."); onClose(); router.refresh(); }
    catch (e) { if (e instanceof ApiClientError) { setErr(e.fieldErrors); toast.error(e.message); } } finally { setSaving(false); }
  };
  return (
    <Overlay open onClose={onClose} title={acc ? "Edit account" : "New account"}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="acc-form" loading={saving}>Save</Button></>}>
      <form id="acc-form" onSubmit={submit} className="space-y-5" noValidate>
        <Field label="Account name" error={err.name}>{(p) => <Input {...p} value={f.name} maxLength={50} onChange={(e) => setF({ ...f, name: e.target.value })} data-autofocus placeholder="e.g. Everyday Checking" />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" error={err.type}>{(p) => <Select {...p} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as AccountDTO["type"] })}>{Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}</Field>
          <Field label="Currency" error={err.currency} hint={hasTx ? "Locked: account has transactions" : undefined}>{(p) => <Select {...p} value={f.currency} disabled={hasTx} onChange={(e) => setF({ ...f, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</Select>}</Field>
        </div>
        <Field label={`Opening balance (${currencyInfo(f.currency).symbol})`} error={err.openingBalance} hint="Balance before any transactions you record here. Use a negative number for money owed on a card.">{(p) => <Input {...p} inputMode="decimal" className="tnum" value={f.openingBalance} onChange={(e) => setF({ ...f, openingBalance: e.target.value })} />}</Field>
        <Field label="Description (optional)" error={err.description}>{(p) => <Textarea {...p} value={f.description} maxLength={200} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
      </form>
    </Overlay>
  );
}
