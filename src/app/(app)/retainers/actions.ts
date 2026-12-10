"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCapability, requireSession } from "@/lib/auth";
import { deletePayment, listAccounts, openPaymentDocuments, saveRetainer, type PaymentAllocation, type PaymentDocRow } from "@/lib/procedures";
import { field, issuesToErrors, paymentAllocationsSchema } from "@/lib/validation";
import { z } from "zod";

export type FormState = { status: "idle" | "error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status: "idle" };
const kinds = ["RECEIVE", "APPLY", "REFUND"] as const;
const schema = z.object({
  kind: z.enum(kinds),
  accountId: z.string().trim().min(1, "Choose a customer."),
  amount: z.coerce.number().positive("Enter an amount greater than zero."),
  date: z.string().trim().min(1, "Choose a date."),
  memo: z.string().trim().max(2000).default(""),
  receiptNo: z.string().trim().max(50).default(""),
});

function revalidate() {
  revalidatePath("/retainers"); revalidatePath("/payments"); revalidatePath("/invoices"); revalidatePath("/accounts"); revalidatePath("/dashboard"); revalidatePath("/reports");
}

export async function saveRetainerAction(_prev: FormState = idle, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const header = schema.safeParse({
    kind: field(formData, "kind"), accountId: field(formData, "accountId"), amount: field(formData, "amount"),
    date: field(formData, "date"), memo: field(formData, "memo"), receiptNo: field(formData, "receiptNo"),
  });
  let raw: unknown = [];
  try { raw = JSON.parse(field(formData, "allocations") || "[]"); } catch { raw = []; }
  const allocs = paymentAllocationsSchema.safeParse(raw);
  if (!header.success || !allocs.success) {
    const errors: Record<string, string[]> = header.success ? {} : issuesToErrors(header.error.issues);
    if (!allocs.success) errors.allocations = allocs.error.issues.map((i) => `Document ${Number(i.path[0] ?? 0) + 1}: ${i.message}`);
    return { status: "error", message: "Please fix the fields below.", errors };
  }
  const result = await saveRetainer({
    shopId: session.shopId, ...header.data, allocations: allocs.data as PaymentAllocation[],
  });
  if (!result.ok) {
    const code = result.code;
    if (code === "account_required") return { status: "error", message: "Choose a customer.", errors: { accountId: ["Choose a customer."] } };
    if (code === "amount_required") return { status: "error", message: "Enter an amount greater than zero.", errors: { amount: ["Enter an amount greater than zero."] } };
    if (code === "insufficient_credit") return { status: "error", message: "That amount exceeds the customer's available retainer.", errors: { amount: ["Exceeds available retainer."] } };
    if (code === "over_allocated") return { status: "error", message: "Applied amounts exceed the amount or the open invoice balance.", errors: { allocations: ["Check the applied amounts."] } };
    if (code === "allocation_required") return { status: "error", message: "Select the invoices to apply this retainer to.", errors: { allocations: ["Apply an amount to at least one invoice."] } };
    if (code === "bad_document") return { status: "error", message: "One of the selected invoices is no longer open for this customer.", errors: { allocations: ["Select open invoices only."] } };
    return { status: "error", message: "The retainer transaction could not be saved." };
  }
  revalidate();
  redirect(`/retainers?flash=${encodeURIComponent("Retainer transaction saved")}`);
}

export async function retainerOpenDocuments(accountId: string): Promise<PaymentDocRow[]> {
  const session = await requireSession();
  if (!accountId) return [];
  const rows = await openPaymentDocuments(session.shopId, "customer", accountId);
  return rows.map((row) => ({ ...row, doc_amount: Number(row.doc_amount), balance: Number(row.balance) }));
}

export async function retainerAccountBalance(accountId: string): Promise<number> {
  const session = await requireSession();
  if (!accountId) return 0;
  const { getAccountBalances } = await import("@/lib/procedures");
  const row = await getAccountBalances(session.shopId, accountId);
  return Number(row?.retainer_available ?? 0);
}

export async function deleteRetainer(id: string) {
  const session = await requireCapability("delete");
  const result = await deletePayment(session.shopId, "customer", id);
  if (!result.ok) {
    redirect(`/retainers?error=${encodeURIComponent(result.code === "credit_used" ? "This retainer has already been used, so it cannot be deleted." : result.code === "not_found" ? "That transaction no longer exists." : "The transaction could not be deleted.")}`);
  }
  revalidate();
  redirect(`/retainers?flash=${encodeURIComponent("Retainer transaction deleted")}`);
}

