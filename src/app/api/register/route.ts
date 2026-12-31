import bcrypt from "bcryptjs";
import { publicRoute, AppError, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { registerSchema } from "@/lib/validation";
import { DEFAULT_CATEGORIES } from "@/lib/defaults";
import { isUniqueViolation } from "@/lib/services";
import { allow, clientIp } from "@/lib/rate-limit";

export const POST = publicRoute(async (req) => {
  const input = registerSchema.parse(await readJson(req));
  if (!(await allow("register-ip", clientIp(req.headers), 10, 60 * 60))) throw new AppError(429, "Too many sign-ups from this network. Try again later.");
  const passwordHash = await bcrypt.hash(input.password, 12);
  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        categories: { create: DEFAULT_CATEGORIES },
        accounts: { create: { name: "Cash", type: "CASH", currency: "INR", openingBalance: 0 } },
      },
    });
    return { id: user.id };
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, "An account with this email already exists.", { email: "Email already registered" });
    throw e;
  }
});
