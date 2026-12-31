import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/card";
import { AccountManager } from "@/components/features/account-manager";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const user = await requireUser();
  const [a, b] = await Promise.all([
    prisma.transaction.groupBy({ by: ["accountId"], where: { userId: user.id }, _count: true }),
    prisma.transaction.groupBy({ by: ["toAccountId"], where: { userId: user.id, toAccountId: { not: null } }, _count: true }),
  ]);
  const counts: Record<string, number> = {};
  for (const r of a) counts[r.accountId] = (counts[r.accountId] ?? 0) + r._count;
  for (const r of b) counts[r.toAccountId!] = (counts[r.toAccountId!] ?? 0) + r._count;
  return (<><PageHeader title="Accounts" subtitle="Balances are always derived: opening balance + income − expenses ± transfers." /><AccountManager txCounts={counts} /></>);
}
