import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/card";
import { CategoryManager } from "@/components/features/category-manager";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const user = await requireUser();
  const g = await prisma.transaction.groupBy({ by: ["categoryId"], where: { userId: user.id, categoryId: { not: null } }, _count: true });
  const counts = Object.fromEntries(g.map((r) => [r.categoryId!, r._count]));
  return (<><PageHeader title="Categories" subtitle="Rename, recolor or add your own. Categories in use can only be deleted after moving their transactions." /><CategoryManager counts={counts} /></>);
}
