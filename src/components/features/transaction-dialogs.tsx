"use client";
import { createContext, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Pencil, Trash2, X } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Overlay, ConfirmDialog } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Segmented } from "@/components/ui/form";
import { Badge, CategoryIcon, DemoBadge } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { api, ApiClientError } from "@/lib/client";
import { localDay, longDate } from "@/lib/dates";
import { currencyInfo, minorToInput } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { TxDTO, TxType } from "@/lib/types";
import Link from "next/link";

interface Preset { type?: TxType; accountId?: string; categoryId?: string; title?: string }
interface Ctl {
  openAdd: (preset?: Preset) => void;
  openEdit: (tx: TxDTO) => void;
  openDetail: (tx: TxDTO) => void;
  askDelete: (tx: TxDTO) => void;
}
const Ctx = createContext<Ctl | null>(null);
export const useLedger = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useLedger outside provider");
  return c;
};

export function LedgerDialogsProvider({ children }: { children: React.ReactNode }) {
  const [form, setForm] = useState<{ tx?: TxDTO; preset?: Preset } | null>(null);
  const [detail, setDetail] = useState<TxDTO | null>(null);
  const [del, setDel] = useState<TxDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const toast = useToast();

  const ctl = useMemo<Ctl>(() => ({
    openAdd: (preset) => { setDetail(null); setForm({ preset }); },
    openEdit: (tx) => { setDetail(null); setForm({ tx }); },
    openDetail: (tx) => setDetail(tx),
    askDelete: (tx) => setDel(tx),
  }), []);

  const confirmDelete = async () => {
    if (!del) return;
    setDeleting(true);
    try {
      await api("DELETE", `/api/transactions/${del.id}`);
      toast.success(`Deleted “${del.title}”. Balances and reports are updated.`);
      setDel(null); setDetail(null);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiClientError ? e.message : "Couldn't delete the transaction.");
    } finally { setDeleting(false); }
  };

  return (
    <Ctx.Provider value={ctl}>
      {children}
      <TransactionForm key={form ? (form.tx?.id ?? "new") + JSON.stringify(form.preset ?? {}) : "closed"} state={form} onClose={() => setForm(null)} />
      <DetailPanel tx={detail} onClose={() => setDetail(null)} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={confirmDelete} loading={deleting} title="Delete this transaction?"
        body={del ? `“${del.title}” will be permanently removed and the effect on your account balance, budgets and reports will be reversed. This can't be undone.` : ""} />
    </Ctx.Provider>
  );
}

function DetailPanel({ tx, onClose }: { tx: TxDTO | null; onClose: () => void }) {
  const { fmtIn, accounts, date, today } = useApp();
  const { openEdit, askDelete } = useLedger();
  if (!tx) return null;
  const cur = accounts.find((a) => a.id === tx.accountId)?.currency ?? "INR";
  const sign = tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "−" : "";
  const rows: [string, React.ReactNode][] = [
    ["Type", <Badge key="t" tone={tx.type === "INCOME" ? "pos" : tx.type === "EXPENSE" ? "neg" : "neutral"}>{tx.type[0] + tx.type.slice(1).toLowerCase()}</Badge>],
    ["Date", `${longDate(tx.date)} (${date(tx.date)})`],
    ["Category", tx.categoryName ?? "Transfer (not counted as income or expense)"],
    [tx.type === "TRANSFER" ? "From" : "Account", tx.accountName],
    ...(tx.toAccountName ? ([["To", tx.toAccountName]] as [string, string][]) : []),
    ...(tx.date > today ? ([["Status", "Scheduled — counts from its date onward"]] as [string, string][]) : []),
    ["Notes", tx.notes || "—"],
    ["Tags", tx.tags.length ? <span key="tg" className="flex flex-wrap gap-1">{tx.tags.map((t) => <Badge key={t}>#{t}</Badge>)}</span> : "—"],
  ];
  return (
    <Overlay open onClose={onClose} variant="sheet" title="Transaction details"
      footer={<><Button variant="secondary" onClick={() => askDelete(tx)}><Trash2 className="size-4 text-neg" />Delete</Button><Button onClick={() => openEdit(tx)}><Pencil className="size-4" />Edit</Button></>}>
      <div className="mb-6 flex items-center gap-3">
        {tx.type === "TRANSFER" ? <span className="inline-flex size-11 items-center justify-center rounded-lg bg-ink/5 text-muted"><ArrowLeftRight className="size-5" /></span> : <CategoryIcon icon={tx.categoryIcon} color={tx.categoryColor} size="lg" />}
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-ink">{tx.title}</p>
          {tx.isDemo && <DemoBadge />}
        </div>
      </div>
      <p className={cn("tnum mb-6 text-4xl font-semibold tracking-tight", tx.type === "INCOME" ? "text-pos" : "text-ink")}>{sign}{fmtIn(tx.amount, cur)}</p>
      <dl className="divide-y divide-line rounded-lg border border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[96px_1fr] gap-3 px-4 py-3 text-sm">
            <dt className="text-muted">{k}</dt>
            <dd className="min-w-0 break-words text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </Overlay>
  );
}

function TransactionForm({ state, onClose }: { state: { tx?: TxDTO; preset?: Preset } | null; onClose: () => void }) {
  const { accounts, categories, user } = useApp();
  const router = useRouter();
  const toast = useToast();
  const tx = state?.tx;
  const preset = state?.preset;

  const base = accounts.filter((a) => a.currency === user.currency);
  const defaultAcc = tx?.accountId ?? preset?.accountId ?? (accounts.find((a) => a.id === user.defaultAccountId) ?? base[0] ?? accounts[0])?.id ?? "";

  const [type, setType] = useState<TxType>(tx?.type ?? preset?.type ?? "EXPENSE");
  const [title, setTitle] = useState(tx?.title ?? preset?.title ?? "");
  const [amount, setAmount] = useState(tx ? minorToInput(tx.amount) : "");
  const [date, setDate] = useState(tx?.date ?? localDay());
  const [accountId, setAccountId] = useState(defaultAcc);
  const [toAccountId, setToAccountId] = useState(tx?.toAccountId ?? "");
  const [categoryId, setCategoryId] = useState(tx?.categoryId ?? preset?.categoryId ?? "");
  const [notes, setNotes] = useState(tx?.notes ?? "");
  const [tags, setTags] = useState<string[]>(tx?.tags ?? []);
  const [tagDraft, setTagDraft] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  // One key per opened form: retries and double clicks can't create a second record.
  const [clientKey] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`);

  if (!state) return null;
  const from = accounts.find((a) => a.id === accountId);
  const cats = categories.filter((c) => c.type === type);
  const toOptions = accounts.filter((a) => a.id !== accountId && a.currency === from?.currency);
  const symbol = currencyInfo(from?.currency ?? user.currency).symbol;

  const addTag = () => {
    const t = tagDraft.trim().replace(/^#/, "").replace(/,/g, "");
    if (t && !tags.includes(t) && tags.length < 8) setTags([...tags, t]);
    setTagDraft("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const local: Record<string, string> = {};
    if (!title.trim()) local.title = "Give this transaction a title";
    if (!amount.trim()) local.amount = "Enter an amount";
    if (!accountId) local.accountId = "Select an account";
    if (type !== "TRANSFER" && !categoryId) local.categoryId = "Select a category";
    if (type === "TRANSFER" && !toAccountId) local.toAccountId = "Select the destination account";
    if (!date) local.date = "Pick a date";
    if (Object.keys(local).length) { setErrors(local); return; }
    const finalTags = tagDraft.trim() ? [...tags, tagDraft.trim().replace(/^#/, "")] : tags;
    setSaving(true);
    setErrors({});
    try {
      const body = { title, amount, type, date, accountId, toAccountId: type === "TRANSFER" ? toAccountId : null, categoryId: type === "TRANSFER" ? null : categoryId, notes: notes || null, tags: finalTags };
      if (tx) await api("PATCH", `/api/transactions/${tx.id}`, body);
      else await api("POST", "/api/transactions", { ...body, clientKey });
      toast.success(date > localDay() ? "Saved as scheduled. It counts from its date onward." : tx ? "Transaction updated. Balances recalculated." : type === "TRANSFER" ? "Transfer recorded." : `${type === "INCOME" ? "Income" : "Expense"} added.`);
      onClose();
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) { setErrors(err.fieldErrors); toast.error(err.message); }
      else toast.error("Something went wrong. Please try again.");
    } finally { setSaving(false); }
  };

  const noAccounts = accounts.length === 0;
  return (
    <Overlay open onClose={onClose} variant="sheet" title={tx ? "Edit transaction" : "Add transaction"} description={tx ? undefined : "Record income, an expense or a transfer between accounts."}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="tx-form" loading={saving} disabled={noAccounts}>{tx ? "Save changes" : type === "TRANSFER" ? "Record transfer" : `Add ${type === "INCOME" ? "income" : "expense"}`}</Button></>}>
      {noAccounts ? (
        <p className="text-sm text-muted">You need an account before recording transactions. <Link href="/accounts" onClick={onClose} className="font-medium text-accent underline">Create an account</Link>.</p>
      ) : (
        <form id="tx-form" onSubmit={submit} className="space-y-5" noValidate>
          <Segmented label="Transaction type" value={type} onChange={(t) => { setType(t); setCategoryId(""); }} className="w-full [&>button]:flex-1"
            options={[{ value: "EXPENSE", label: "Expense" }, { value: "INCOME", label: "Income" }, { value: "TRANSFER", label: "Transfer" }]} />

          <Field label="Amount" error={errors.amount}>
            {(p) => (
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">{symbol}</span>
                <Input {...p} inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} className="tnum h-12 pl-9 text-lg font-semibold" data-autofocus />
              </div>
            )}
          </Field>

          <Field label="Title" error={errors.title}>
            {(p) => <Input {...p} value={title} maxLength={80} placeholder={type === "INCOME" ? "e.g. Monthly salary" : type === "TRANSFER" ? "e.g. Move to savings" : "e.g. Dinner with friends"} onChange={(e) => setTitle(e.target.value)} />}
          </Field>

          {type !== "TRANSFER" && (
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium text-ink">Category</legend>
              <div role="group" aria-label="Category" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {cats.map((c) => (
                  <button key={c.id} type="button" aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)}
                    className={cn("flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[13px] transition-colors", categoryId === c.id ? "border-accent bg-accent/5 text-ink ring-1 ring-accent" : "border-line text-muted hover:border-line-strong hover:text-ink")}>
                    <CategoryIcon icon={c.icon} color={c.color} size="sm" /><span className="truncate">{c.name}</span>
                  </button>
                ))}
              </div>
              {errors.categoryId && <p className="mt-1.5 text-xs text-neg" role="alert">{errors.categoryId}</p>}
            </fieldset>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={type === "TRANSFER" ? "From account" : "Account"} error={errors.accountId}>
              {(p) => <Select {...p} value={accountId} onChange={(e) => { setAccountId(e.target.value); setToAccountId(""); }}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</Select>}
            </Field>
            {type === "TRANSFER" ? (
              <Field label="To account" error={errors.toAccountId} hint={toOptions.length === 0 ? "No other account with the same currency" : undefined}>
                {(p) => <Select {...p} value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}><option value="">Select…</option>{toOptions.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>}
              </Field>
            ) : (
              <Field label="Date" error={errors.date}>{(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
            )}
          </div>
          {type === "TRANSFER" && <Field label="Date" error={errors.date}>{(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>}
          {type === "TRANSFER" && <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">Transfers move money between your accounts and are never counted as income or expenses.</p>}

          <Field label="Notes (optional)" error={errors.notes}>{(p) => <Textarea {...p} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Anything worth remembering" />}</Field>

          <Field label="Tags (optional)" error={errors.tags} hint="Press Enter or comma to add a tag">
            {(p) => (
              <div className="flex flex-wrap gap-1.5 rounded-md border border-line-strong bg-surface p-1.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
                {tags.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded bg-ink/5 py-0.5 pl-2 pr-1 text-xs text-ink">#{t}
                    <button type="button" aria-label={`Remove tag ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))} className="rounded p-0.5 text-muted hover:text-ink"><X className="size-3" /></button>
                  </span>
                ))}
                <input {...p} value={tagDraft} maxLength={24} onChange={(e) => setTagDraft(e.target.value)} onBlur={addTag}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(); } else if (e.key === "Backspace" && !tagDraft && tags.length) setTags(tags.slice(0, -1)); }}
                  placeholder={tags.length ? "" : "e.g. trip, reimbursable"} className="min-w-24 flex-1 bg-transparent px-1.5 py-1 text-sm outline-none placeholder:text-faint" />
              </div>
            )}
          </Field>
          {type !== "TRANSFER" && from && from.currency !== user.currency && (
            <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">This account uses {from.currency}, not your base currency ({user.currency}). It won&apos;t be included in dashboard totals.</p>
          )}
        </form>
      )}
    </Overlay>
  );
}
