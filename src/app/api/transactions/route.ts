import { route, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { createTransactionSchema } from "@/lib/validation";
import { buildTransactionData, isUniqueViolation } from "@/lib/services";

export const POST = route(async ({ userId, req }) => {
  const input = createTransactionSchema.parse(await readJson(req));
  const data = await buildTransactionData(userId, input);
  const clientKey = input.clientKey ?? null;
  try {
    const tx = await prisma.transaction.create({ data: { ...data, userId, clientKey } });
    return { id: tx.id };
  } catch (e) {
    // Double click or network retry of the same submission: return the original.
    if (clientKey && isUniqueViolation(e)) {
      const existing = await prisma.transaction.findFirst({ where: { userId, clientKey } });
      if (existing) return { id: existing.id };
    }
    throw e;
  }
});
