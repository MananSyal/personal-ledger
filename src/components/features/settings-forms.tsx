"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Download } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Segmented, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { DemoControls } from "./common";
import { api, ApiClientError } from "@/lib/client";
import { CURRENCIES } from "@/lib/money";
import { DATE_FORMATS } from "@/lib/dates";

export function SettingsForms({ hasDemo }: { hasDemo: boolean }) {
  const { user, accounts } = useApp();
  const router = useRouter(); const toast = useToast();
  const [f, setF] = useState({ name: user.name, email: user.email, currency: user.currency, theme: user.theme as "light" | "dark" | "system", dateFormat: user.dateFormat, defaultAccountId: user.defaultAccountId ?? "" });
  const [err, setErr] = useState<Record<string, string>>({}); const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" }); const [pwErr, setPwErr] = useState<Record<string, string>>({}); const [pwBusy, setPwBusy] = useState(false);

  const [emailPw, setEmailPw] = useState("");
  const emailChanged = f.email.trim().toLowerCase() !== user.email;

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setErr({});
    try {
      await api("PATCH", "/api/settings", { ...f, defaultAccountId: f.defaultAccountId || null, currentPassword: emailChanged ? emailPw : null });
      const dark = f.theme === "dark" || (f.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
      document.cookie = `theme=${f.theme}; path=/; max-age=31536000; samesite=lax`;
      setEmailPw(""); toast.success("Settings saved."); router.refresh();
    } catch (e) { if (e instanceof ApiClientError) { setErr(e.fieldErrors); toast.error(e.message); } } finally { setSaving(false); }
  };
  const changePw = async (e: React.FormEvent) => {
    e.preventDefault(); setPwBusy(true); setPwErr({});
    try { await api("POST", "/api/settings/password", pw); await signIn("credentials", { email: user.email, password: pw.newPassword, redirect: false }); toast.success("Password updated. Other devices have been signed out."); setPw({ currentPassword: "", newPassword: "" }); }
    catch (e) { if (e instanceof ApiClientError) { setPwErr(e.fieldErrors); toast.error(e.message); } } finally { setPwBusy(false); }
  };
  const changedCurrency = f.currency !== user.currency;
  return (
    <div className="grid max-w-3xl gap-6">
      <form onSubmit={save} noValidate>
        <Card>
          <CardHeader title="Profile & preferences" subtitle="Applies across your whole ledger." />
          <div className="grid gap-5 p-5 sm:grid-cols-2">
            <Field label="Name" error={err.name}>{(p) => <Input {...p} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
            <Field label="Email" error={err.email}>{(p) => <Input {...p} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
            {emailChanged && <Field label="Current password" error={err.currentPassword} hint="Needed to change your sign-in email." className="sm:col-span-2">{(p) => <Input {...p} type="password" autoComplete="current-password" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} />}</Field>}
            <Field label="Preferred currency" error={err.currency} hint="Dashboard, budgets and analytics report in this currency.">{(p) => <Select {...p} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.symbol} {c.code} · {c.name}</option>)}</Select>}</Field>
            <Field label="Date format" error={err.dateFormat}>{(p) => <Select {...p} value={f.dateFormat} onChange={(e) => setF({ ...f, dateFormat: e.target.value })}>{DATE_FORMATS.map((d) => <option key={d.value} value={d.value}>{d.label} — {d.example}</option>)}</Select>}</Field>
            <Field label="Default account" error={err.defaultAccountId} hint="Pre-selected when adding a transaction.">{(p) => <Select {...p} value={f.defaultAccountId} onChange={(e) => setF({ ...f, defaultAccountId: e.target.value })}><option value="">First available</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>}</Field>
            <div><p className="mb-1.5 text-[13px] font-medium">Theme</p><Segmented label="Theme" value={f.theme} onChange={(theme) => setF({ ...f, theme })} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]} /></div>
            {changedCurrency && <p className="rounded-lg bg-warn-soft px-3 py-2.5 text-[13px] text-warn sm:col-span-2">Existing accounts keep their own currency and no conversion happens. Totals only include accounts in {f.currency}; accounts in other currencies are listed separately and excluded rather than silently mixed.</p>}
          </div>
          <div className="flex justify-end border-t border-line bg-surface-2 px-5 py-3.5"><Button type="submit" loading={saving}>Save changes</Button></div>
        </Card>
      </form>

      <form onSubmit={changePw} noValidate>
        <Card>
          <CardHeader title="Password" subtitle="Stored only as a bcrypt hash." />
          <div className="grid gap-5 p-5 sm:grid-cols-2">
            <Field label="Current password" error={pwErr.currentPassword}>{(p) => <Input {...p} type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />}</Field>
            <Field label="New password" error={pwErr.newPassword} hint="8+ characters, with a letter and a number.">{(p) => <Input {...p} type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />}</Field>
          </div>
          <div className="flex justify-end border-t border-line bg-surface-2 px-5 py-3.5"><Button type="submit" variant="secondary" loading={pwBusy}>Update password</Button></div>
        </Card>
      </form>

      <Card>
        <CardHeader title="Your data" subtitle="Export everything, or manage sample data." />
        <div className="flex flex-wrap items-center gap-3 p-5">
          <a href="/api/export" className={buttonClass("secondary")}><Download className="size-4" />Export transactions (CSV)</a>
          <DemoControls hasDemo={hasDemo} />
        </div>
      </Card>
    </div>
  );
}
