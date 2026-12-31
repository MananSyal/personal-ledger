"use client";
import { AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Card role="alert">
      <EmptyState icon={AlertTriangle} title="We couldn't load this page" body="Your data is safe. This is usually temporary, so try again in a moment." action={<Button onClick={reset}>Try again</Button>} />
    </Card>
  );
}
