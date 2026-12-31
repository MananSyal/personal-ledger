import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { AppError } from "./api";
import { parseDay } from "./dates";
import { allow } from "./rate-limit";
import type { TransactionInput } from "./validation";

export async function ownedAccount(userId: string, id: string, field = "accountId") {
  const acc = await prisma.account.findFirst({ where: { id, userId } });
  if (!acc) throw new AppError(400, "That account no longer exists.", { [field]: "Select a valid account" });
  return acc;
}

/** Validates every foreign key belongs to the user and builds the Prisma payload. */
export async function buildTransactionData(userId: string, input: TransactionInput) {
  const account = await ownedAccount(userId, input.accountId);
  let toAccountId: string | null = null;
  let categoryId: string | null = null;

  if (input.type === "TRANSFER") {
    const to = await ownedAccount(userId, input.toAccountId!, "toAccountId");
    if (to.currency !== account.currency) {
      throw new AppError(400, "Transfers between accounts with different currencies aren't supported.", {
        toAccountId: `Currency mismatch (${account.currency} → ${to.currency})`,
      });
    }
    toAccountId = to.id;
  } else {
    const cat = await prisma.category.findFirst({ where: { id: input.categoryId!, userId } });
    if (!cat) throw new AppError(400, "That category no longer exists.", { categoryId: "Select a valid category" });
    if (cat.type !== input.type) {
      throw new AppError(400, `Choose an ${input.type.toLowerCase()} category.`, { categoryId: `Not an ${input.type.toLowerCase()} category` });
    }
    categoryId = cat.id;
  }

  return {
    title: input.title,
    amount: BigInt(input.amount),
    type: input.type,
    date: parseDay(input.date),
    notes: input.notes?.trim() || null,
    tags: [...new Set(input.tags.map((t) => t.replace(/,/g, " ").trim()).filter(Boolean))].join(","),
    accountId: account.id,
    toAccountId,
    categoryId,
  };
}

/** Re-authenticates before a sensitive change. Rate limited per user. */
export async function verifyPassword(userId: string, password: string) {
  if (!(await allow("verify-password", userId, 10, 15 * 60))) throw new AppError(429, "Too many attempts. Try again in a few minutes.");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(400, "Your current password is incorrect.", { currentPassword: "Incorrect password" });
  }
}

export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}
