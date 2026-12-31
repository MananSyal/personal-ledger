"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { BarChart3, LayoutDashboard, Loader2, LogOut, Menu, PiggyBank, Plus, Settings, ArrowLeftRight, Tags, Wallet, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useApp } from "@/components/app-context";
import { Wordmark, Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { useLedger } from "@/components/features/transaction-dialogs";
import { IconButton } from "@/components/ui/button";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/budgets", label: "Budgets", icon: PiggyBank },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/categories", label: "Categories", icon: Tags },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Loading feedback on the link being opened. The current page stays visible instead of flashing a skeleton. */
function NavPending() {
  const { pending } = useLinkStatus();
  return <Loader2 className={cn("ml-auto size-3.5 text-faint transition-opacity delay-100", pending ? "animate-spin opacity-100" : "opacity-0")} aria-hidden />;
}

function NavList() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={cn("group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors", active ? "bg-ink/[.07] text-ink" : "text-muted hover:bg-ink/[.04] hover:text-ink")}>
            <Icon className={cn("size-[18px]", active ? "text-accent" : "text-faint group-hover:text-muted")} strokeWidth={active ? 2.1 : 1.8} />
            {label}
            <NavPending />
          </Link>
        );
      })}
    </nav>
  );
}

function UserArea() {
  const { user } = useApp();
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="flex items-center gap-3 border-t border-line p-4">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/12 text-xs font-semibold text-accent" aria-hidden>{initials}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{user.name}</p>
        <p className="truncate text-xs text-muted">{user.email}</p>
      </div>
      <ThemeToggle />
      <IconButton label="Sign out" onClick={() => signOut({ callbackUrl: "/login" })}><LogOut className="size-4" /></IconButton>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // The drawer belongs to the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean) => setOpenOn(v ? pathname : null);
  const { openAdd } = useLedger();
  const { user } = useApp();
  // On a new device there is no theme cookie yet: apply the saved preference once.
  useEffect(() => {
    if (/(?:^|; )theme=/.test(document.cookie)) return;
    document.cookie = `theme=${user.theme}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.classList.toggle("dark", user.theme === "dark" || (user.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches));
  }, [user.theme]);
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    document.getElementById("mobile-nav")?.querySelector<HTMLElement>("a,button")?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("keydown", k); opener?.focus(); };
  }, [open]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-ink">Skip to content</a>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-surface lg:flex">
        <div className="px-5 pb-6 pt-6"><Link href="/dashboard" aria-label="Personal Ledger home"><Wordmark /></Link></div>
        <div className="flex-1 overflow-y-auto px-3"><NavList /></div>
        <UserArea />
      </aside>

      {/* Mobile top bar */}
      <header inert={open} className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/90 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open} className="-ml-2 inline-flex size-10 items-center justify-center rounded-md text-ink hover:bg-ink/5"><Menu className="size-5" /></button>
        <Link href="/dashboard" className="flex items-center gap-2" aria-label="Personal Ledger home"><Logo size={26} /><span className="font-display text-xl">Personal Ledger</span></Link>
        <ThemeToggle />
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="anim-fade absolute inset-0 bg-black/40" onClick={() => setOpen(false)} aria-hidden />
          <aside id="mobile-nav" className="anim-left absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col bg-surface shadow-pop" role="dialog" aria-modal="true" aria-label="Navigation">
            <div className="flex items-center justify-between px-5 pb-4 pt-5"><Wordmark /><IconButton label="Close navigation" onClick={() => setOpen(false)}><X className="size-4" /></IconButton></div>
            <div className="flex-1 overflow-y-auto px-3" onClick={(e) => { if ((e.target as HTMLElement).closest("a")?.getAttribute("href") === pathname) setOpen(false); }}><NavList /></div>
            <UserArea />
          </aside>
        </div>
      )}

      <main id="main" inert={open} className="min-w-0 px-4 pb-28 pt-6 sm:px-8 lg:px-10 lg:pb-16 lg:pt-9">
        <div className="mx-auto w-full max-w-[1320px]">{children}</div>
      </main>

      {/* Mobile quick-add */}
      <button onClick={() => openAdd()} aria-label="Add transaction"
        className="fixed bottom-5 right-5 z-30 inline-flex size-14 items-center justify-center rounded-full bg-primary text-primary-ink shadow-pop transition-transform active:scale-95 lg:hidden">
        <Plus className="size-6" />
      </button>
    </div>
  );
}
