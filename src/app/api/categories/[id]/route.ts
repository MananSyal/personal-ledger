import { z } from "zod";
import { route, readJson, AppError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { categoryUpdateSchema } from "@/lib/validation";
import { isUniqueViolation } from "@/lib/services";

type P = { id: string };

export const PATCH = route<{ id: string }, P>(async ({ userId, req, params }) => {
  const input = categoryUpdateSchema.parse(await readJson(req));
  try {
    const res = await prisma.category.updateMany({ where: { id: params.id, userId }, data: input });
    if (res.count === 0) throw new AppError(404, "Category not found.");
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, "You already have a category with this name.", { name: "Name already used" });
    throw e;
  }
  return { id: params.id };
});

const deleteSchema = z.object({ reassignTo: z.string().nullish() });

export const DELETE = route<{ id: string; reassigned: number }, P>(async ({ userId, req, params }) => {
  const body = deleteSchema.parse(await req.json().catch(() => ({})));
  // Atomic: either every transaction is moved and the category removed, or nothing changes.
  return prisma.$transaction(async (db) => {
    const cat = await db.category.findFirst({ where: { id: params.id, userId } });
    if (!cat) throw new AppError(404, "Category not found.");
    const used = await db.transaction.count({ where: { categoryId: cat.id, userId } });
    let reassigned = 0;
    if (used > 0) {
      if (!body.reassignTo) {
        throw new AppError(409, `${used} transaction${used === 1 ? " uses" : "s use"} this category. Move them to another category before deleting.`);
      }
      const target = await db.category.findFirst({ where: { id: body.reassignTo, userId, type: cat.type } });
      if (!target || target.id === cat.id) throw new AppError(400, "Choose a different category of the same type.");
      reassigned = (await db.transaction.updateMany({ where: { categoryId: cat.id, userId }, data: { categoryId: target.id } })).count;
    }
    await db.category.delete({ where: { id: cat.id } }); // its budgets cascade
    return { id: cat.id, reassigned };
  });
});
