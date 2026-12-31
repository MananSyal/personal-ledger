export interface DefaultCategory {
  name: string;
  type: "INCOME" | "EXPENSE";
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: "Food & Dining", type: "EXPENSE", icon: "UtensilsCrossed", color: "#C2410C" },
  { name: "Groceries", type: "EXPENSE", icon: "ShoppingBasket", color: "#65A30D" },
  { name: "Shopping", type: "EXPENSE", icon: "ShoppingBag", color: "#DB2777" },
  { name: "Transportation", type: "EXPENSE", icon: "Car", color: "#2563EB" },
  { name: "Housing", type: "EXPENSE", icon: "House", color: "#7C3AED" },
  { name: "Bills & Utilities", type: "EXPENSE", icon: "Receipt", color: "#0891B2" },
  { name: "Health", type: "EXPENSE", icon: "HeartPulse", color: "#DC2626" },
  { name: "Entertainment", type: "EXPENSE", icon: "Clapperboard", color: "#9333EA" },
  { name: "Education", type: "EXPENSE", icon: "GraduationCap", color: "#0D9488" },
  { name: "Travel", type: "EXPENSE", icon: "Plane", color: "#0284C7" },
  { name: "Personal Care", type: "EXPENSE", icon: "Sparkles", color: "#E11D48" },
  { name: "Other", type: "EXPENSE", icon: "Ellipsis", color: "#78716C" },
  { name: "Salary", type: "INCOME", icon: "Banknote", color: "#047857" },
  { name: "Freelance", type: "INCOME", icon: "Laptop", color: "#0F766E" },
  { name: "Business", type: "INCOME", icon: "Store", color: "#1D4ED8" },
  { name: "Investments", type: "INCOME", icon: "TrendingUp", color: "#15803D" },
  { name: "Gifts", type: "INCOME", icon: "Gift", color: "#BE185D" },
  { name: "Other", type: "INCOME", icon: "Ellipsis", color: "#78716C" },
];

export const CATEGORY_COLORS = [
  "#C2410C", "#B45309", "#65A30D", "#15803D", "#047857", "#0F766E",
  "#0891B2", "#0284C7", "#2563EB", "#4F46E5", "#7C3AED", "#9333EA",
  "#DB2777", "#E11D48", "#DC2626", "#78716C",
];

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  CASH: "Cash",
  BANK: "Bank Account",
  SAVINGS: "Savings Account",
  CREDIT_CARD: "Credit Card",
  WALLET: "Digital Wallet",
};
