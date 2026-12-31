"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Segmented, Select } from "@/components/ui/form";
import { Overlay } from "@/components/ui/modal";
import { CategoryIcon, EmptyState } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { api, ApiClientError } from "@/lib/client";
import { ICONS, ICON_NAMES } from "@/lib/icons";
import { CATEGORY_COLORS } from "@/lib/defaults";
import { cn } from "@/lib/cn";
import type { CategoryDTO } from "@/lib/types";

export function CategoryManager({ counts }: { counts: Record<string, number> }) {
  const { categories } = useApp();
  const [tab, setTab] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [edit, setEdit] = useState<CategoryDTO | "new" | null>(null);
  const [del, setDel] = useState<CategoryDTO | null>(null);
  const list = categories.filter((c) => c.type === tab);
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Category type" value={tab} onChange={setTab} options={[{ value: "EXPENSE", label: "Expense" }, { value: "INCOME", label: "Income" }]} />
        <Button onClick={() => setEdit("new")}><Plus className="size-4" />New category</Button>
      </div>
      {list.length === 0 ? <Card><EmptyState icon={Tags} title="No categories" body="Create a category to organise transactions." /></Card> : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => (
            <Card key={c.id} className="flex items-center gap-3 p-4">
              <CategoryIcon icon={c.icon} color={c.color} size="lg" />
              <div className="min-w-0 flex-1"><p className="truncate font-medium text-ink">{c.name}</p><p className="text-xs text-muted tnum">{counts[c.id] ?? 0} transaction{(counts[c.id] ?? 0) === 1 ? "" : "s"}</p></div>
              <IconButton label={`Edit ${c.name}`} onClick={() => setEdit(c)}><Pencil className="size-3.5" /></IconButton>
              <IconButton label={`Delete ${c.name}`} onClick={() => setDel(c)} className="hover:text-neg"><Trash2 className="size-3.5" /></IconButton>
            </Card>
          ))}
        </div>
      )}
      {edit && <CategoryForm key={edit === "new" ? "new" : edit.id} cat={edit === "new" ? null : edit} type={tab} onClose={() => setEdit(null)} />}
      {del && <DeleteCategory cat={del} count={counts[del.id] ?? 0} onClose={() => setDel(null)} />}
    </>
  );
}

function CategoryForm({ cat, type, onClose }: { cat: CategoryDTO | null; type: "INCOME" | "EXPENSE"; onClose: () => void }) {
  const router = useRouter(); const toast = useToast();
  const [name, setName] = useState(cat?.name ?? "");
  const [icon, setIcon] = useState(cat?.icon ?? "Tag");
  const [color, setColor] = useState(cat?.color ?? CATEGORY_COLORS[0]);
  const [err, setErr] = useState<Record<string, string>>({}); const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr({ name: "Name is required" });
    setSaving(true); setErr({});
    try {
      if (cat) await api("PATCH", `/api/categories/${cat.id}`, { name, icon, color }); else await api("POST", "/api/categories", { name, icon, color, type });
      toast.success(cat ? "Category updated." : "Category created."); onClose(); router.refresh();
    } catch (e) { if (e instanceof ApiClientError) { setErr(e.fieldErrors); toast.error(e.message); } } finally { setSaving(false); }
  };
  return (
    <Overlay open onClose={onClose} title={cat ? "Edit category" : `New ${type.toLowerCase()} category`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="cat-form" loading={saving}>Save</Button></>}>
      <form id="cat-form" onSubmit={submit} className="space-y-5" noValidate>
        <div className="flex items-center gap-3 rounded-lg bg-surface-2 p-3"><CategoryIcon icon={icon} color={color} size="lg" /><span className="font-medium text-ink">{name || "Preview"}</span></div>
        <Field label="Name" error={err.name}>{(p) => <Input {...p} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} data-autofocus />}</Field>
        <fieldset><legend className="mb-1.5 text-[13px] font-medium">Icon</legend>
          <div className="grid grid-cols-8 gap-1.5" role="group" aria-label="Icon">{ICON_NAMES.map((n) => { const I = ICONS[n]; return (
            <button key={n} type="button" aria-pressed={icon === n} aria-label={n} onClick={() => setIcon(n)} className={cn("inline-flex aspect-square items-center justify-center rounded-md border text-muted transition-colors", icon === n ? "border-accent bg-accent/10 text-ink" : "border-line hover:border-line-strong")}><I className="size-4" /></button>); })}</div></fieldset>
        <fieldset><legend className="mb-1.5 text-[13px] font-medium">Color</legend>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Color">{CATEGORY_COLORS.map((c) => (
            <button key={c} type="button" aria-pressed={color === c} aria-label={c} onClick={() => setColor(c)} className={cn("size-7 rounded-full ring-offset-2 ring-offset-surface transition", color === c && "ring-2 ring-ink")} style={{ background: c }} />))}</div></fieldset>
      </form>
    </Overlay>
  );
}

function DeleteCategory({ cat, count, onClose }: { cat: CategoryDTO; count: number; onClose: () => void }) {
  const { categories } = useApp(); const router = useRouter(); const toast = useToast();
  const others = categories.filter((c) => c.type === cat.type && c.id !== cat.id);
  const [target, setTarget] = useState(others[0]?.id ?? ""); const [busy, setBusy] = useState(false);
  const blocked = count > 0 && !target;
  const go = async () => {
    setBusy(true);
    try { const r = await api<{ reassigned: number }>("DELETE", `/api/categories/${cat.id}`, count > 0 ? { reassignTo: target } : {}); toast.success(r.reassigned ? `Category deleted. ${r.reassigned} transaction${r.reassigned === 1 ? "" : "s"} moved.` : "Category deleted."); onClose(); router.refresh(); }
    catch (e) { toast.error(e instanceof ApiClientError ? e.message : "Couldn't delete."); } finally { setBusy(false); }
  };
  return (
    <Overlay open onClose={onClose} title={`Delete “${cat.name}”?`} width="max-w-sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={go} loading={busy} disabled={blocked}>{count > 0 ? "Move & delete" : "Delete"}</Button></>}>
      {count === 0 ? <p className="text-sm text-muted">No transactions use this category. Any budgets set for it will be removed.</p> : (
        <div className="space-y-4"><p className="text-sm text-muted">{count} transaction{count === 1 ? " uses" : "s use"} this category. To keep your history intact, choose where to move {count === 1 ? "it" : "them"} first. Budgets for this category will be removed.</p>
          <Field label="Move transactions to">{(p) => <Select {...p} value={target} onChange={(e) => setTarget(e.target.value)}>{others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
          {others.length === 0 && <p className="text-xs text-neg">Create another {cat.type.toLowerCase()} category first.</p>}</div>)}
    </Overlay>
  );
}
