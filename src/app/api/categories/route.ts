import { route, readJson, AppError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { categorySchema } from "@/lib/validation";
import { isUniqueViolation } from "@/lib/services";

export const POST = route(async ({ userId, req }) => {
  const input = categorySchema.parse(await readJson(req));
  try {
    const c = await prisma.category.create({ data: { ...input, userId } });
    return { id: c.id };
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, "You already have a category with this name.", { name: "Name already used" });
    throw e;
  }
});
