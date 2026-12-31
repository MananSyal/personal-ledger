import { route, readJson, AppError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { accountSchema } from "@/lib/validation";

type P = { id: string };

async function txCount(accountId: string) {
  return prisma.transaction.count({ where: { OR: [{ accountId }, { toAccountId: accountId }] } });
}

export const PATCH = route<{ id: string }, P>(async ({ userId, req, params }) => {
  const acc = await prisma.account.findFirst({ where: { id: params.id, userId } });
  if (!acc) throw new AppError(404, "Account not found.");
  const input = accountSchema.parse(await readJson(req));
  if (input.currency !== acc.currency && (await txCount(acc.id)) > 0) {
    throw new AppError(409, "Currency can't be changed once an account has transactions.", { currency: "Locked: account has transactions" });
  }
  await prisma.account.update({
    where: { id: acc.id },
    data: { name: input.name, type: input.type, openingBalance: BigInt(input.openingBalance), currency: input.currency, description: input.description?.trim() || null },
  });
  return { id: acc.id };
});

export const DELETE = route<{ id: string }, P>(async ({ userId, params }) => {
  const acc = await prisma.account.findFirst({ where: { id: params.id, userId } });
  if (!acc) throw new AppError(404, "Account not found.");
  const count = await txCount(acc.id);
  if (count > 0) {
    throw new AppError(409, `This account has ${count} transaction${count === 1 ? "" : "s"}. Delete or edit them first so your history stays accurate.`);
  }
  await prisma.$transaction([
    prisma.user.updateMany({ where: { id: userId, defaultAccountId: acc.id }, data: { defaultAccountId: null } }),
    prisma.account.delete({ where: { id: acc.id } }),
  ]);
  return { id: acc.id };
});
