import bcrypt from "bcryptjs";
import { route, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/services";
import { passwordSchema } from "@/lib/validation";

export const POST = route(async ({ userId, req }) => {
  const input = passwordSchema.parse(await readJson(req));
  await verifyPassword(userId, input.currentPassword);
  // Bumping sessionVersion signs out every existing session; the client signs back in.
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await bcrypt.hash(input.newPassword, 12), sessionVersion: { increment: 1 } },
  });
  return { ok: true };
});
