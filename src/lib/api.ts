import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { getSessionUserId } from "./auth";
import { fieldErrors } from "./validation";

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const NO_STORE = { "Cache-Control": "private, no-store" };

function fail(status: number, error: string, fields?: Record<string, string>) {
  return NextResponse.json<ApiResult<never>>({ ok: false, error, fieldErrors: fields }, { status, headers: NO_STORE });
}

function sameOrigin(req: NextRequest): boolean {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const origin = req.headers.get("origin");
  // Browsers always send Origin on cross-site writes; Sec-Fetch-Site covers the rest.
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

type Ctx<P> = { params: Promise<P> };

async function run<T>(fn: () => Promise<T>) {
  try {
    const data = await fn();
    return NextResponse.json<ApiResult<T>>({ ok: true, data }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof AppError) return fail(e.status, e.message, e.fields);
    if (e instanceof ZodError) return fail(400, "Please fix the highlighted fields.", fieldErrors(e));
    if (e instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2003", "P2025", "P2034"].includes(e.code)) {
      return fail(409, "This record was changed or is still in use. Refresh the page and try again.");
    }
    console.error("[api]", e);
    return fail(500, "Something went wrong on our side. Please try again.");
  }
}

/** Authenticated handler: every request is bound to the signed-in user's id. */
export function route<T, P = Record<string, string>>(
  handler: (a: { userId: string; req: NextRequest; params: P }) => Promise<T>,
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    if (!sameOrigin(req)) return fail(403, "Cross-origin request blocked.");
    return run(async () => {
      const userId = await getSessionUserId();
      if (!userId) throw new AppError(401, "Your session has expired. Please sign in again.");
      return handler({ userId, req, params: await ctx.params });
    });
  };
}

export function publicRoute<T>(handler: (req: NextRequest) => Promise<T>) {
  return async (req: NextRequest) => {
    if (!sameOrigin(req)) return fail(403, "Cross-origin request blocked.");
    return run(() => handler(req));
  };
}

export async function readJson(req: NextRequest): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? 0) > 50_000) throw new AppError(413, "Request is too large.");
  try {
    // PostgreSQL text can't hold NUL characters, so drop them on the way in.
    return JSON.parse(await req.text(), (_, v) => (typeof v === "string" ? v.replaceAll("\u0000", "") : v));
  } catch {
    throw new AppError(400, "Invalid request body.");
  }
}
