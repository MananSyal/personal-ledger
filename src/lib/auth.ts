import { type NextAuthOptions, getServerSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { loginSchema } from "./validation";
import { allow, clearLimit, clientIp } from "./rate-limit";

// Real hash computed once: compared when the user doesn't exist so response
// time doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);
const WINDOW = 10 * 60;

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/login", error: "/login" },
  providers: [
    Credentials({
      name: "Email and password",
      credentials: { email: {}, password: {} },
      async authorize(raw, req) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        const ip = clientIp(req?.headers);
        // Per person+network, per network, and a looser global cap per email
        // (so a distributed guess is slowed without letting anyone lock you out easily).
        const checks = await Promise.all([
          allow("login-pair", `${email}|${ip}`, 8, WINDOW),
          allow("login-ip", ip, 60, WINDOW),
          allow("login-email", email, 60, WINDOW),
        ]);
        if (checks.includes(false)) throw new Error("Too many attempts. Try again in a few minutes.");
        const user = await prisma.user.findUnique({ where: { email } });
        const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !ok) return null;
        await clearLimit("login-pair", `${email}|${ip}`);
        return { id: user.id, name: user.name, email: user.email, sv: user.sessionVersion };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.sv = user.sv;
      }
      return token;
    },
    session({ session, token }) {
      if (token.uid) session.user.id = token.uid;
      session.user.sv = token.sv ?? 0;
      return session;
    },
  },
};

/** The signed-in user, verified against the database (deleted users and revoked sessions return null). */
export const getSessionUser = cache(async () => {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user || user.sessionVersion !== session.user.sv) return null;
  return user;
});

/** For pages: resolves the signed-in user or redirects to /login. */
export async function requireUser() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function getSessionUserId(): Promise<string | null> {
  return (await getSessionUser())?.id ?? null;
}
