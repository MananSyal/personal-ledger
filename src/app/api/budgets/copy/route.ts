import { z } from "zod";
import { route, readJson, AppError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { isValidMonth } from "@/lib/dates";

const schema = z.object({
  from: z.string().refine(isValidMonth),
  to: z.string().refine(isValidMonth),
});

export const POST = route(async ({ userId, req }) => {
  const { from, to } = schema.parse(await readJson(req));
  if (from === to) throw new AppError(400, "Choose a different month to copy from.");
  const [source, existing] = await Promise.all([
    prisma.budget.findMany({ where: { userId, month: from } }),
    prisma.budget.findMany({ where: { userId, month: to } }),
  ]);
  if (source.length === 0) throw new AppError(404, "The previous month has no budgets to copy.");
  const have = new Set(existing.map((b) => b.categoryId ?? "overall"));
  const fresh = source.filter((b) => !have.has(b.categoryId ?? "overall"));
  if (fresh.length) {
    await prisma.budget.createMany({ data: fresh.map((b) => ({ userId, month: to, categoryId: b.categoryId, amount: b.amount, isDemo: false })) });
  }
  return { copied: fresh.length };
});
