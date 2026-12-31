import { z } from "zod";
import { CURRENCY_CODES, parseAmountToMinor } from "./money";
import { DATE_FORMATS, isValidDay, isValidMonth } from "./dates";

const positiveAmount = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const minor = parseAmountToMinor(v);
  if (minor === null || minor <= 0) {
    ctx.addIssue({ code: "custom", message: "Enter an amount greater than zero (up to 2 decimals)" });
    return z.NEVER;
  }
  return minor;
});

const signedAmount = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const minor = parseAmountToMinor(v === "" ? "0" : v, true);
  if (minor === null) {
    ctx.addIssue({ code: "custom", message: "Enter a valid amount (up to 2 decimals)" });
    return z.NEVER;
  }
  return minor;
});

export const dayString = z.string().refine(isValidDay, "Enter a valid date");
const currency = z.enum(CURRENCY_CODES as [string, ...string[]], { message: "Unsupported currency" });
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid color");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(60),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(120),
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .refine((p) => new TextEncoder().encode(p).length <= 72, "Use at most 72 characters") // bcrypt ignores bytes past 72
    .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number"),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(100),
});

export const transactionSchema = z
  .object({
    title: z.string().trim().min(1, "Give this transaction a title").max(80, "Keep the title under 80 characters"),
    amount: positiveAmount,
    type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
    date: dayString,
    accountId: z.string().min(1, "Select an account"),
    toAccountId: z.string().nullish(),
    categoryId: z.string().nullish(),
    notes: z.string().trim().max(500, "Notes are limited to 500 characters").nullish(),
    tags: z.array(z.string().trim().min(1).max(24)).max(8, "Up to 8 tags").default([]),
  })
  .superRefine((v, ctx) => {
    if (v.type === "TRANSFER") {
      if (!v.toAccountId) ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Select the destination account" });
      else if (v.toAccountId === v.accountId)
        ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Choose a different account to transfer to" });
    } else if (!v.categoryId) {
      ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Select a category" });
    }
  });
export const createTransactionSchema = z.intersection(transactionSchema, z.object({ clientKey: z.string().min(8).max(64).nullish() }));
export type TransactionInput = z.infer<typeof transactionSchema>;

export const ACCOUNT_TYPES = ["CASH", "BANK", "SAVINGS", "CREDIT_CARD", "WALLET"] as const;
export const accountSchema = z.object({
  name: z.string().trim().min(1, "Name your account").max(50),
  type: z.enum(ACCOUNT_TYPES),
  openingBalance: signedAmount,
  currency,
  description: z.string().trim().max(200).nullish(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(30, "Keep it under 30 characters"),
  type: z.enum(["INCOME", "EXPENSE"]),
  icon: z.string().regex(/^[A-Z][A-Za-z0-9]{1,29}$/, "Invalid icon"),
  color: hexColor,
});
export const categoryUpdateSchema = categorySchema.omit({ type: true });

export const budgetSchema = z.object({
  month: z.string().refine(isValidMonth, "Invalid month"),
  categoryId: z.string().nullish(),
  amount: positiveAmount,
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(60),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(120),
  currency,
  theme: z.enum(["light", "dark", "system"]),
  dateFormat: z.enum(DATE_FORMATS.map((d) => d.value) as [string, ...string[]]),
  defaultAccountId: z.string().nullish(),
  currentPassword: z.string().max(100).nullish(), // required only when the email changes
});

export const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: registerSchema.shape.password,
});

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
