import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <h1 className="font-display text-4xl tracking-tight">Page not found</h1>
      <p className="mt-3 max-w-sm text-sm text-muted">That page doesn&apos;t exist or has moved.</p>
      <Link href="/dashboard" className={buttonClass("primary", "md", "mt-6")}>Go to dashboard</Link>
    </main>
  );
}
