"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { api, ApiClientError } from "@/lib/client";

/** Only same-site paths are followed after sign-in (no open redirects). */
function safePath(p: string | null): string {
  if (!p || !p.startsWith("/") || p.startsWith("//") || p.includes("\\")) return "/dashboard";
  return p;
}

async function login(email: string, password: string): Promise<string | null> {
  const res = await signIn("credentials", { email, password, redirect: false });
  if (!res || res.error) return res?.error && res.error !== "CredentialsSignin" ? res.error : "Incorrect email or password.";
  return null;
}

export function LoginForm() {
  const router = useRouter();
  const next = safePath(useSearchParams().get("callbackUrl"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return setError("Enter your email and password.");
    setLoading(true); setError("");
    const err = await login(email, password);
    if (err) { setError(err); setLoading(false); return; }
    router.replace(next); router.refresh();
  };
  return (
    <div>
      <h1 className="font-display text-[40px] leading-none tracking-tight">Welcome back</h1>
      <p className="mt-2 text-sm text-muted">Sign in to your ledger.</p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        {error && <p role="alert" className="rounded-md bg-neg-soft px-3 py-2.5 text-sm text-neg">{error}</p>}
        <Field label="Email">{(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} data-autofocus placeholder="you@example.com" />}</Field>
        <Field label="Password">{(p) => <Input {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <Button type="submit" size="lg" loading={loading} className="w-full">Sign in</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">New here? <Link href="/register" className="font-medium text-ink underline underline-offset-4">Create an account</Link></p>
    </div>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setErrors({}); setFormError("");
    try {
      await api("POST", "/api/register", f);
      const err = await login(f.email, f.password);
      if (err) throw new ApiClientError(err);
      router.replace("/dashboard"); router.refresh();
    } catch (e) {
      if (e instanceof ApiClientError) { setErrors(e.fieldErrors); setFormError(Object.keys(e.fieldErrors).length ? "" : e.message); }
      else setFormError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };
  return (
    <div>
      <h1 className="font-display text-[40px] leading-none tracking-tight">Create your ledger</h1>
      <p className="mt-2 text-sm text-muted">Free, private, and ready in under a minute.</p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        {formError && <p role="alert" className="rounded-md bg-neg-soft px-3 py-2.5 text-sm text-neg">{formError}</p>}
        <Field label="Full name" error={errors.name}>{(p) => <Input {...p} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-autofocus />}</Field>
        <Field label="Email" error={errors.email}>{(p) => <Input {...p} type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="you@example.com" />}</Field>
        <Field label="Password" error={errors.password} hint="At least 8 characters with a letter and a number.">{(p) => <Input {...p} type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>
        <Button type="submit" size="lg" loading={loading} className="w-full">Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">Already have an account? <Link href="/login" className="font-medium text-ink underline underline-offset-4">Sign in</Link></p>
    </div>
  );
}
