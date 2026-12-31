import type { Metadata } from "next";
import { Receipt, Download } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { PAGE_SIZE, queryTransactions } from "@/lib/data";
import { single, type RawParams } from "@/lib/params";
import { formatMoney } from "@/lib/money";
import { Card, PageHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { AddTransactionButton } from "@/components/features/common";
import { TransactionFilters } from "@/components/features/transaction-filters";
import { TransactionRow } from "@/components/features/transaction-row";
import { Pagination } from "@/components/features/pagination";

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const sp = single(await searchParams);
  const user = await requireUser();
  const res = await queryTransactions(user.id, user.currency, { ...sp, page: Number(sp.page) || 1 });
  const filtered = ["q", "type", "categoryId", "accountId", "from", "to"].some((k) => sp[k]);
  const money = (v: number) => formatMoney(v, user.currency);
  return (
    <>
      <PageHeader title="Transactions" subtitle="Every movement of money, searchable and editable."
        actions={<><a href="/api/export" className={buttonClass("secondary")}><Download className="size-4" />Export CSV</a><AddTransactionButton /></>} />
      <Card className="overflow-hidden">
        <TransactionFilters />
        {res.total > 0 && (
          <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-line bg-surface-2 px-5 py-2.5 text-[13px] text-muted">
            <span><strong className="tnum font-semibold text-ink">{res.total}</strong> {filtered ? "matching " : ""}transaction{res.total === 1 ? "" : "s"}</span>
            <span>Income <strong className="tnum font-semibold text-pos">{money(res.income)}</strong></span>
            <span>Expenses <strong className="tnum font-semibold text-ink">{money(res.expenses)}</strong></span>
            <span className="text-muted">{user.currency} accounts only, transfers excluded.</span>
          </div>
        )}
        {res.items.length === 0 ? (
          <EmptyState icon={Receipt} title={filtered ? "No transactions match these filters" : "No transactions yet"}
            body={filtered ? "Try widening the date range or clearing a filter." : "Add your first income or expense to start building your ledger."}
            action={!filtered && <AddTransactionButton />} />
        ) : (
          <div className="divide-y divide-line">{res.items.map((t) => <TransactionRow key={t.id} tx={t} />)}</div>
        )}
        {res.total > PAGE_SIZE && <Pagination page={res.page} pages={res.pages} total={res.total} pageSize={PAGE_SIZE} />}
      </Card>
    </>
  );
}
