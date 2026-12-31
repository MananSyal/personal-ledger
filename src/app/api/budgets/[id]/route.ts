import { route, readJson, AppError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { budgetSchema } from "@/lib/validation";

type P = { id: string };
const patchSchema = budgetSchema.pick({ amount: true });

export const PATCH = route<{ id: string }, P>(async ({ userId, req, params }) => {
  const input = patchSchema.parse(await readJson(req));
  const res = await prisma.budget.updateMany({ where: { id: params.id, userId }, data: { amount: BigInt(input.amount) } });
  if (res.count === 0) throw new AppError(404, "Budget not found.");
  return { id: params.id };
});

export const DELETE = route<{ id: string }, P>(async ({ userId, params }) => {
  const res = await prisma.budget.deleteMany({ where: { id: params.id, userId } });
  if (res.count === 0) throw new AppError(404, "Budget not found.");
  return { id: params.id };
});

