import { requireUser } from "@/lib/auth";
import { getAccounts, getCategories, toUserDTO } from "@/lib/data";
import { userToday } from "@/lib/today";
import { AppProvider } from "@/components/app-context";
import { LedgerDialogsProvider } from "@/components/features/transaction-dialogs";
import { AppShell } from "@/components/shell/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const row = await requireUser();
  const user = toUserDTO(row);
  const { today } = await userToday();
  const [accounts, categories] = await Promise.all([getAccounts(user.id, today), getCategories(user.id)]);
  return (
    <AppProvider user={user} accounts={accounts} categories={categories} today={today}>
      <LedgerDialogsProvider>
        <AppShell>{children}</AppShell>
      </LedgerDialogsProvider>
    </AppProvider>
  );
}
