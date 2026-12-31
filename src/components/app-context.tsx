"use client";
import { createContext, useContext, useMemo } from "react";
import { formatDay } from "@/lib/dates";
import { formatMoney, type FormatOptions } from "@/lib/money";
import type { AccountDTO, CategoryDTO, UserDTO } from "@/lib/types";

interface AppCtx {
  user: UserDTO;
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  /** The user's local calendar day (YYYY-MM-DD). */
  today: string;
  /** Format minor units in the user's base currency. */
  fmt: (minor: number, opts?: FormatOptions) => string;
  /** Format minor units in a specific currency. */
  fmtIn: (minor: number, currency: string, opts?: FormatOptions) => string;
  date: (day: string) => string;
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ user, accounts, categories, today, children }: { user: UserDTO; accounts: AccountDTO[]; categories: CategoryDTO[]; today: string; children: React.ReactNode }) {
  const value = useMemo<AppCtx>(
    () => ({
      user, accounts, categories, today,
      fmt: (m, o) => formatMoney(m, user.currency, o),
      fmtIn: (m, c, o) => formatMoney(m, c, o),
      date: (d) => formatDay(d, user.dateFormat),
    }),
    [user, accounts, categories, today],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp must be used within AppProvider");
  return c;
}
