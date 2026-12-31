import { route, readJson, AppError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { budgetSchema } from "@/lib/validation";

export const POST = route(async ({ userId, req }) => {
  const input = budgetSchema.parse(await readJson(req));
  const categoryId = input.categoryId || null;
  if (categoryId) {
    const cat = await prisma.category.findFirst({ where: { id: categoryId, userId, type: "EXPENSE" } });
    if (!cat) throw new AppError(400, "Choose a valid expense category.", { categoryId: "Invalid category" });
  }
  const dup = await prisma.budget.findFirst({ where: { userId, month: input.month, categoryId } });
  if (dup) throw new AppError(409, "A budget for this category already exists in this month. Edit it instead.", { categoryId: "Already has a budget" });
  const b = await prisma.budget.create({ data: { userId, month: input.month, categoryId, amount: BigInt(input.amount) } });
  return { id: b.id };
});
