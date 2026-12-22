"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { requireAccess, requireSession } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { prisma } from"@/lib/db";
import {
 deletePayment as deletePaymentProcedure,
 openPaymentDocuments,
 saveCredit,
 savePayment as savePaymentProcedure,
 saveRetainer,
 type PaymentAllocation,
 type PaymentDocRow,
 type PaymentKind,
} from"@/lib/procedures";
import {
 field,
 issuesToErrors,
 paymentAllocationsSchema,
 paymentSchema,
} from"@/lib/validation";

export type FormState = {
 status:"idle" |"error";
 message?: string;
 errors?: Record<string, string[]>;
};

const idle: FormState = { status:"idle" };
const round2 = (n: number) => Math.round(n * 100) / 100;

function mapPaymentError(code?: string): FormState {
 const map: Record<string, FormState> = {
   amount_required: { status: "error", message: "Enter the amount received.", errors: { amount: ["Enter the amount received."] } },
   account_required: { status: "error", message: "Choose an account for this payment.", errors: { accountId: ["Choose an account."] } },
   over_allocated: { status: "error", message: "The amounts applied cannot exceed the payment or the open balances.", errors: { allocations: ["Check the applied amounts."] } },
   bad_document: { status: "error", message: "One of the selected documents is no longer open for this account.", errors: { allocations: ["Select open documents only."] } },
   bad_type: { status: "error", message: "Choose a valid payment method." },
   insufficient_credit: { status: "error", message: "Insufficient available balance for this transaction.", errors: { amount: ["Insufficient available balance."] } },
   allocation_required: { status: "error", message: "Apply an amount to at least one open document.", errors: { allocations: ["Apply an amount to at least one document."] } },
 };
 return map[code ?? ""] ?? { status: "error", message: "The payment could not be saved." };
}

export async function savePayment(
 _prev: FormState = idle,
 formData: FormData
): Promise<FormState> {
 const session = await requireSession();

 const header = paymentSchema.safeParse({
 kind: field(formData,"kind"),
 accountId: field(formData,"accountId"),
 amount: field(formData,"amount"),
 payMethod: field(formData,"payMethod"),
 paymentDate: field(formData,"paymentDate"),
 memo: field(formData,"memo"),
 receiptNo: field(formData,"receiptNo"),
 });

 let rawAllocations: unknown = [];
 try {
 rawAllocations = JSON.parse(field(formData,"allocations") ||"[]");
 } catch {
 rawAllocations = [];
 }
 const allocations = paymentAllocationsSchema.safeParse(rawAllocations);

 if (!header.success || !allocations.success) {
 const errors: Record<string, string[]> = header.success
 ? {}
 : issuesToErrors(header.error.issues);
 if (!allocations.success) {
 errors.allocations = allocations.error.issues.map(
 (issue) => `Document ${Number(issue.path[0] ?? 0) + 1}: ${issue.message}`
 );
 }
 return {
 status:"error",
 message:"Please fix the fields below.",
 errors,
 };
 }

 const input = header.data;
 const allAllocs = allocations.data as PaymentAllocation[];
 const useCredit = field(formData, "useCredit") === "true";
 const creditAmount = Math.max(round2(Number(field(formData, "creditAmount") || 0)), 0);
 const cashAmount = input.amount;
 const effectiveCredit = useCredit ? creditAmount : 0;
 const totalFunds = cashAmount + effectiveCredit;
 const totalAllocated = round2(allAllocs.reduce((s, a) => s + a.amount, 0));

 if (totalFunds <= 0) {
   return { status: "error", message: "Enter a payment amount or use available credit.", errors: { amount: ["Enter an amount or use credit."] } };
 }

 if (totalAllocated > totalFunds + 0.01) {
   return { status: "error", message: "Allocations exceed the total funds (payment + credit).", errors: { allocations: ["Check the applied amounts."] } };
 }

 // Split allocations: cash covers first, credit covers remainder
 let cashAllocated = 0;
 const cashAllocs: PaymentAllocation[] = [];
 const creditAllocs: PaymentAllocation[] = [];
 for (const alloc of allAllocs) {
   const cashLeft = round2(cashAmount - cashAllocated);
   if (cashLeft >= alloc.amount) {
     cashAllocs.push(alloc);
     cashAllocated = round2(cashAllocated + alloc.amount);
   } else if (cashLeft > 0.005) {
     cashAllocs.push({ docId: alloc.docId, amount: cashLeft });
     creditAllocs.push({ docId: alloc.docId, amount: round2(alloc.amount - cashLeft) });
     cashAllocated = round2(cashAllocated + cashLeft);
   } else {
     creditAllocs.push(alloc);
   }
 }

 let result: { ok: boolean; code?: string; id?: string; unused?: number } = { ok: true };

 // 1. Save cash payment (if amount > 0)
 if (cashAmount > 0) {
   result = await savePaymentProcedure({
     shopId: session.shopId,
     kind: input.kind,
     accountId: input.accountId,
     amount: cashAmount,
     payMethod: input.payMethod,
     paymentDate: input.paymentDate,
     memo: input.memo,
     receiptNo: input.receiptNo,
     allocations: cashAllocs,
   });
 }

 if (!result.ok) {
   return mapPaymentError(result.code);
 }

 // Store split payment modes on the cash payment row
 let rawModes: unknown = [];
 try { rawModes = JSON.parse(field(formData,"paymentModes") ||"[]"); } catch { /* ignore */ }
 if (Array.isArray(rawModes) && rawModes.length > 0 && result.id) {
   await prisma.$executeRaw`UPDATE "Payment" SET "paymentModes" = ${JSON.stringify(rawModes)}::jsonb WHERE id = ${result.id}`;
 }

 // 2. Apply credit to documents (if credit used)
 if (useCredit && creditAmount > 0 && creditAllocs.length > 0) {
   const creditAllocTotal = round2(creditAllocs.reduce((s, a) => s + a.amount, 0));
   const saveFn = input.kind === "customer" ? saveRetainer : saveCredit;
   const creditResult = await saveFn({
     shopId: session.shopId,
     accountId: input.accountId,
     kind: "APPLY",
     amount: creditAllocTotal,
     date: input.paymentDate,
     memo: input.memo ? `Credit applied with payment: ${input.memo}` : "Credit applied with payment",
     receiptNo: input.receiptNo,
     allocations: creditAllocs,
   });
   if (!creditResult.ok) {
     return mapPaymentError(creditResult.code);
   }
 }

 revalidatePath("/payments");
 revalidatePath("/retainers");
 revalidatePath("/credits");
 revalidatePath("/invoices");
 revalidatePath("/bills");
 revalidatePath("/accounts");
 revalidatePath("/dashboard");
 const unused = Number(result.unused ?? 0);
 const flash = unused > 0 ? "Payment saved with unused amount" : creditAmount > 0 ? "Payment saved (credit applied)" : "Payment saved";
 redirect(
 `/payments?kind=${input.kind}&flash=${encodeURIComponent(flash)}`
 );
}

/** Used by the editor to load the account's open documents as the account changes. */
export async function paymentOpenDocuments(
 kind: PaymentKind,
 accountId: string
): Promise<PaymentDocRow[]> {
 const session = await requireSession();
 if (kind !=="customer" && kind !=="distributor") return [];
 if (!accountId) return [];
 const rows = await openPaymentDocuments(session.shopId, kind, accountId);
 // Server actions can only serialize plain values; convert raw numeric
 // columns (Prisma Decimal) before they cross the server/client boundary.
 return rows.map((row) => ({
 ...row,
 doc_amount: Number(row.doc_amount),
 balance: Number(row.balance),
 }));
}

export async function deletePayment(kind: PaymentKind, id: string) {
 const session = await requireAccess(MODULE.PAYMENTS, ACCESS.DELETE);
 const result = await deletePaymentProcedure(session.shopId, kind, id);

 if (!result.ok) {
 redirect(
 `/payments?kind=${kind}&error=${encodeURIComponent(
 result.code ==="not_found"
 ?"That payment no longer exists."
 : result.code ==="credit_used"
 ?"This payment's retainer or credit has already been used, so it cannot be deleted."
 :"The payment could not be deleted."
 )}`
 );
 }

 revalidatePath("/payments");
 revalidatePath("/invoices");
 revalidatePath("/bills");
 revalidatePath("/accounts");
 revalidatePath("/dashboard");
 redirect(`/payments?kind=${kind}&flash=${encodeURIComponent("Payment deleted")}`);
}





