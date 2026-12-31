# Personal Ledger

A personal finance web app: accounts, transactions, transfers, budgets, categories, analytics and rule-based insights, with light and dark themes.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · PostgreSQL + Prisma 6 · NextAuth v4 (credentials, bcrypt) · Zod · Recharts · Lucide.

## Run it locally

Node 20+ is the only prerequisite; a local PostgreSQL is bundled as a dev dependency.

```bash
npm install
cp .env.example .env        # skip if you already have one; then set NEXTAUTH_SECRET
npm run db:local            # starts PostgreSQL on port 5433; leave it running
npx prisma migrate deploy   # in a second terminal
npm run dev                 # http://localhost:3000
```

Data from the earlier SQLite version can be copied over with
`node --experimental-sqlite --env-file=.env scripts/import-sqlite.mjs prisma/dev.db`.

## Checks

| Command | What it covers |
| --- | --- |
| `npm run typecheck`, `npm run lint` | Static checks |
| `npm test` | Money parsing, date and finance unit tests |
| `npm run test:e2e` | API and database tests: calculations, isolation, concurrency, abuse cases. Local only; needs the server and database running |
| `npm run test:ui` | Real-browser walkthrough at desktop, tablet and mobile sizes. Needs Chrome. `BASE_URL=https://…` runs it against a deployment (it leaves one throwaway `ui_…@example.com` user behind) |

## Design decisions

- **Money is integer minor units** (paise or cents, `BIGINT`). Input is parsed from strings, never through floats.
- **Balances are derived, never stored:** `opening + income − expenses + transfers in − transfers out`. Editing or deleting a transaction can't leave a balance out of step.
- **Transfers** are a separate type and never count as income or expenses.
- **Future-dated entries are "Scheduled":** they affect balances, totals and budgets only from their date.
- **Mid-month comparisons** use the same number of days of the previous month.
- **Currencies are never mixed.** Totals use the base currency; accounts in other currencies are labelled and excluded.
- **One submission, one record.** Each form carries an idempotency key, and the database enforces it, along with positive amounts, valid transfer shapes and one budget per category per month.
- **Sample data** is labelled "Demo", counts towards totals while loaded, and can be removed in one click without touching real records.

## Security

- Every row belongs to a user, and every page and API route checks the session against the database and scopes its queries to that user.
- Passwords are hashed with bcrypt. Changing the password signs out other sessions; changing the email requires the password.
- Sign-in, sign-up and password checks are rate limited in PostgreSQL, so limits hold across serverless instances.
- Nonce-based Content-Security-Policy, HSTS, frame blocking and same-origin checks on all writes.

## Deploy (Vercel + Neon, free tiers)

1. Create a Vercel project and add the Neon integration to it. It sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
2. Add `NEXTAUTH_SECRET` (`openssl rand -base64 32`). `NEXTAUTH_URL` is optional on Vercel.
3. Deploy. `vercel-build` applies pending migrations with `prisma migrate deploy`, then builds.

Connect a separate database branch before enabling preview deployments, because each build migrates the database it is given.

## Not included

Bank connections, payments, currency conversion, recurring transactions, email verification, password reset by email and self-service account deletion.
