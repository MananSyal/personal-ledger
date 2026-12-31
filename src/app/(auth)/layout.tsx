import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { Wordmark } from "@/components/shell/logo";
import { CheckCircle2, LockKeyhole, ShieldCheck, Sparkles } from "lucide-react";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getSessionUser()) redirect("/dashboard");
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-primary-ink lg:flex">
        <div className="[&_*]:!text-primary-ink"><Wordmark /></div>
        <div className="max-w-md">
          <h2 className="font-display text-[56px] leading-[1.02] tracking-tight">Know where every rupee goes.</h2>
          <p className="mt-5 text-[15px] leading-relaxed opacity-70">One calm place for your balances, spending, budgets and savings — calculated from your real transactions, never estimated.</p>
          <ul className="mt-10 space-y-4 text-sm">
            {[[CheckCircle2, "Exact money maths in integer minor units — no rounding drift"], [Sparkles, "Insights that only appear when your data supports them"], [ShieldCheck, "Every record is private to your account and checked on the server"]].map(([Icon, t]) => {
              const I = Icon as typeof CheckCircle2;
              return <li key={t as string} className="flex items-start gap-3"><I className="mt-0.5 size-[18px] shrink-0 opacity-80" />{t as string}</li>;
            })}
          </ul>
        </div>
        <p className="flex items-center gap-2 text-xs opacity-50"><LockKeyhole className="size-3.5" />Passwords are hashed with bcrypt. No bank connections.</p>
        <div className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full border border-current opacity-[.07]" />
        <div className="pointer-events-none absolute -bottom-40 -right-10 size-[520px] rounded-full border border-current opacity-[.07]" />
      </aside>
      <div className="flex min-h-screen items-center justify-center px-5 py-12">
        <div className="w-full max-w-[400px]">
          <div className="mb-10 lg:hidden"><Wordmark /></div>
          {children}
        </div>
      </div>
    </div>
  );
}
