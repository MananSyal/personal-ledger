import { route, readJson, AppError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { transactionSchema } from "@/lib/validation";
import { buildTransactionData } from "@/lib/services";

type P = { id: string };

export const PATCH = route<{ id: string }, P>(async ({ userId, req, params }) => {
  const existing = await prisma.transaction.findFirst({ where: { id: params.id, userId } });
  if (!existing) throw new AppError(404, "Transaction not found.");
  const input = transactionSchema.parse(await readJson(req));
  const data = await buildTransactionData(userId, input);
  // Balances are derived from transactions, so updating the row is the whole
  // reversal + re-application of its effect: nothing else to keep in sync.
  await prisma.transaction.update({ where: { id: existing.id }, data });
  return { id: existing.id };
});

export const DELETE = route<{ id: string }, P>(async ({ userId, params }) => {
  const res = await prisma.transaction.deleteMany({ where: { id: params.id, userId } });
  if (res.count === 0) throw new AppError(404, "Transaction not found.");
  return { id: params.id };
});
