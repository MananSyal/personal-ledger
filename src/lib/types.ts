export type TxType = "INCOME" | "EXPENSE" | "TRANSFER";
export type AccountType = "CASH" | "BANK" | "SAVINGS" | "CREDIT_CARD" | "WALLET";

export interface UserDTO {
  id: string;
  name: string;
  email: string;
  currency: string;
  theme: string;
  dateFormat: string;
  defaultAccountId: string | null;
}

export interface CategoryDTO {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  icon: string;
  color: string;
}

export interface AccountDTO {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  description: string | null;
  openingBalance: number;
  balance: number;
  isDemo: boolean;
}

export interface TxDTO {
  id: string;
  title: string;
  amount: number;
  type: TxType;
  date: string;
  notes: string | null;
  tags: string[];
  isDemo: boolean;
  accountId: string;
  accountName: string;
  toAccountId: string | null;
  toAccountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
}
