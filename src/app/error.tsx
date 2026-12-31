"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center" role="alert">
      <h1 className="font-display text-4xl tracking-tight">Something went wrong</h1>
      <p className="mt-3 max-w-sm text-sm text-muted">Your data is safe. This is usually temporary, so try again in a moment.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </main>
  );
}
