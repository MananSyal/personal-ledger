import { z } from "zod";
import { cookies } from "next/headers";
import { route, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";

export const PATCH = route(async ({ userId, req }) => {
  const { theme } = z.object({ theme: z.enum(["light", "dark", "system"]) }).parse(await readJson(req));
  await prisma.user.update({ where: { id: userId }, data: { theme } });
  (await cookies()).set("theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return { ok: true };
});
