import { createHash } from "node:crypto";
import { prisma } from "./db";

// Fixed-window counters in PostgreSQL, so limits hold across serverless instances.
const hashKey = (scope: string, id: string) =>
  createHash("sha256").update(`${scope}:${id}:${process.env.NEXTAUTH_SECRET ?? ""}`).digest("hex");

/** Counts one attempt atomically. Returns false once the limit for the window is exceeded. */
export async function allow(scope: string, id: string, limit: number, windowSeconds: number): Promise<boolean> {
  const key = hashKey(scope, id);
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" < ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" < ${now} THEN ${resetAt} ELSE "RateLimit"."resetAt" END
    RETURNING "count"`;
  if (Math.random() < 0.02) await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: now } } });
  return Number(rows[0].count) <= limit;
}

export async function clearLimit(scope: string, id: string) {
  await prisma.rateLimit.deleteMany({ where: { key: hashKey(scope, id) } });
}

type HeaderSource = Headers | Record<string, string | string[] | undefined> | undefined;

/** Client IP. On Vercel these headers are set by the platform and can't be spoofed. */
export function clientIp(h: HeaderSource): string {
  const get = (k: string) => (h instanceof Headers ? h.get(k) : [h?.[k]].flat()[0]) ?? "";
  return (get("x-real-ip") || get("x-forwarded-for").split(",")[0] || "unknown").trim();
}
