import { cookies } from "next/headers";
import { route, readJson, AppError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { profileSchema } from "@/lib/validation";
import { isUniqueViolation, verifyPassword } from "@/lib/services";

export const PATCH = route(async ({ userId, req }) => {
  const input = profileSchema.parse(await readJson(req));
  const me = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (input.email !== me.email) {
    // The email is the sign-in identity, so changing it needs the password.
    if (!input.currentPassword) throw new AppError(400, "Enter your current password to change your email.", { currentPassword: "Required to change email" });
    await verifyPassword(userId, input.currentPassword);
  }
  let defaultAccountId: string | null = null;
  if (input.defaultAccountId) {
    const acc = await prisma.account.findFirst({ where: { id: input.defaultAccountId, userId } });
    if (!acc) throw new AppError(400, "Default account not found.", { defaultAccountId: "Invalid account" });
    defaultAccountId = acc.id;
  }
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { name: input.name, email: input.email, currency: input.currency, theme: input.theme, dateFormat: input.dateFormat, defaultAccountId },
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, "That email is already in use.", { email: "Email already in use" });
    throw e;
  }
  (await cookies()).set("theme", input.theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return { ok: true };
});
