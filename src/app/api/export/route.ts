import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toDay } from "@/lib/dates";
import { minorToInput } from "@/lib/money";

// Prevent spreadsheet formula injection from user-entered text.
function cell(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const rows = await prisma.transaction.findMany({
    where: { userId },
    include: { account: true, toAccount: true, category: true },
    orderBy: { date: "desc" },
  });
  const header = ["Date", "Title", "Type", "Amount", "Currency", "Category", "Account", "To account", "Tags", "Notes", "Demo"];
  const lines = rows.map((t) =>
    [toDay(t.date), t.title, t.type, minorToInput(Number(t.amount)), t.account.currency, t.category?.name ?? "", t.account.name, t.toAccount?.name ?? "", t.tags.split(",").join("; "), t.notes ?? "", t.isDemo ? "yes" : "no"]
      .map(cell)
      .join(","),
  );
  return new NextResponse("\uFEFF" + [header.map(cell).join(","), ...lines].join("\r\n"), {
    headers: { "Cache-Control": "private, no-store", "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="personal-ledger-${toDay(new Date())}.csv"` },
  });
}
