import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

// Fast redirect for signed-out visitors plus a per-request CSP nonce.
// This is NOT the authorization layer: pages and API routes re-check the session
// against the database themselves.
const PROTECTED = /^\/(dashboard|transactions|budgets|analytics|accounts|categories|settings)(\/|$)/;

export default async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PROTECTED.test(pathname) && !(await getToken({ req }))) {
    const url = new URL("/login", req.url);
    if (pathname !== "/dashboard" || search) url.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(url);
  }

  const dev = process.env.NODE_ENV === "development";
  const nonce = btoa(crypto.randomUUID());
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", // charts and category colors use inline styles
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("content-security-policy", csp);
  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|ico|txt)$).*)"],
};
