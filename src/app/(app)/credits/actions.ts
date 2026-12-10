"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCapability, requireSession } from "@/lib/auth";
import { deletePayment, openPaymentDocuments, saveCredit, type PaymentAllocation, type PaymentDocRow } from "@/lib/procedures";
import { field, issuesToErrors, paymentAllocationsSchema } from "@/lib/validation";
import { z } from "zod";

export type FormState = { status: "idle" | "error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status: "idle" };
const kinds = ["RECEIVE", "APPLY", "REFUND"] as const;
const schema = z.object({
  kind: z.enum(kinds),
  accountId: z.string().trim().min(1, "Choose a distributor."),
  amount: z.coerce.number().positive("Enter an amount greater than zero."),
  date: z.string().trim().min(1, "Choose a date."),
  memo: z.string().trim().max(2000).default(""),
  receiptNo: z.string().trim().max(50).default(""),
});

function revalidate() {
  revalidatePath("/credits"); revalidatePath("/payments"); revalidatePath("/bills"); revalidatePath("/accounts"); revalidatePath("/dashboard"); revalidatePath("/reports");
}

export async function saveCreditAction(_prev: FormState = idle, formData: FormData): Promise<FormState> {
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
  const result = await saveCredit({
    shopId: session.shopId, ...header.data, allocations: allocs.data as PaymentAllocation[],
  });
  if (!result.ok) {
    const code = result.code;
    if (code === "account_required") return { status: "error", message: "Choose a distributor.", errors: { accountId: ["Choose a distributor."] } };
    if (code === "amount_required") return { status: "error", message: "Enter an amount greater than zero.", errors: { amount: ["Enter an amount greater than zero."] } };
    if (code === "insufficient_credit") return { status: "error", message: "That amount exceeds the distributor's available credit.", errors: { amount: ["Exceeds available credit."] } };
    if (code === "over_allocated") return { status: "error", message: "Applied amounts exceed the amount or the open bill balance.", errors: { allocations: ["Check the applied amounts."] } };
    if (code === "allocation_required") return { status: "error", message: "Select the bills to apply this credit to.", errors: { allocations: ["Apply an amount to at least one bill."] } };
    if (code === "bad_document") return { status: "error", message: "One of the selected bills is no longer open for this distributor.", errors: { allocations: ["Select open bills only."] } };
    return { status: "error", message: "The credit transaction could not be saved." };
  }
  revalidate();
  redirect(`/credits?flash=${encodeURIComponent("Credit transaction saved")}`);
}

export async function creditOpenDocuments(accountId: string): Promise<PaymentDocRow[]> {
  const session = await requireSession();
  if (!accountId) return [];
  const rows = await openPaymentDocuments(session.shopId, "distributor", accountId);
  return rows.map((row) => ({ ...row, doc_amount: Number(row.doc_amount), balance: Number(row.balance) }));
}

export async function creditAccountBalance(accountId: string): Promise<number> {
  const session = await requireSession();
  if (!accountId) return 0;
  const { getAccountBalances } = await import("@/lib/procedures");
  const row = await getAccountBalances(session.shopId, accountId);
  return Number(row?.credit_available ?? 0);
}

export async function deleteCredit(id: string) {
  const session = await requireCapability("delete");
  const result = await deletePayment(session.shopId, "distributor", id);
  if (!result.ok) {
    redirect(`/credits?error=${encodeURIComponent(result.code === "credit_used" ? "This credit has already been used, so it cannot be deleted." : result.code === "not_found" ? "That transaction no longer exists." : "The transaction could not be deleted.")}`);
  }
  revalidate();
  redirect(`/credits?flash=${encodeURIComponent("Credit transaction deleted")}`);
}

