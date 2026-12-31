import { route, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { accountSchema } from "@/lib/validation";

export const POST = route(async ({ userId, req }) => {
  const input = accountSchema.parse(await readJson(req));
  const acc = await prisma.account.create({
    data: { userId, name: input.name, type: input.type, openingBalance: BigInt(input.openingBalance), currency: input.currency, description: input.description?.trim() || null },
  });
  return { id: acc.id };
});
