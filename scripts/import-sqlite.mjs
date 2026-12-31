// One-off copy of a pre-PostgreSQL local database into the current DATABASE_URL.
//   node --experimental-sqlite --env-file=.env scripts/import-sqlite.mjs prisma/dev.db [--skip-domain example.com]
// Reads the SQLite file read-only, runs in one transaction, and skips users that already exist.
import { DatabaseSync } from "node:sqlite";
import { PrismaClient } from "@prisma/client";

const file = process.argv[2];
const skip = process.argv.includes("--skip-domain") ? process.argv[process.argv.indexOf("--skip-domain") + 1] : null;
if (!file) throw new Error("Usage: import-sqlite.mjs <file.db>");
const lite = new DatabaseSync(file, { readOnly: true });
const prisma = new PrismaClient();
const rows = (table, userId) => {
  const st = lite.prepare(`SELECT * FROM "${table}" WHERE ${table === "User" ? "1=1" : '"userId" = ?'}`);
  st.setReadBigInts(true);
  return (userId ? st.all(userId) : st.all()).map((r) => {
    const o = { ...r };
    for (const k of ["createdAt", "updatedAt", "date"]) if (k in o) o[k] = new Date(typeof o[k] === "bigint" ? Number(o[k]) : o[k]);
    if ("isDemo" in o) o.isDemo = Boolean(Number(o.isDemo));
    return o;
  });
};
try {
  for (const u of rows("User")) {
    if (skip && u.email.endsWith("@" + skip)) continue;
    if (await prisma.user.findUnique({ where: { email: u.email } })) { console.log("skipped a user that already exists"); continue; }
    const [accounts, categories, tx, budgets] = ["Account", "Category", "Transaction", "Budget"].map((t) => rows(t, u.id));
    await prisma.$transaction([
      prisma.user.create({ data: u }),
      prisma.account.createMany({ data: accounts }),
      prisma.category.createMany({ data: categories }),
      prisma.transaction.createMany({ data: tx }),
      prisma.budget.createMany({ data: budgets }),
    ]);
    console.log(`imported 1 user: ${accounts.length} accounts, ${categories.length} categories, ${tx.length} transactions, ${budgets.length} budgets`);
  }
} finally { await prisma.$disconnect(); lite.close(); }
