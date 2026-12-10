"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireCapability, requireSession } from "@/lib/auth";
import {
  deletePayment as deletePaymentProcedure,
  openPaymentDocuments,
  savePayment as savePaymentProcedure,
  type PaymentAllocation,
  type PaymentDocRow,
  type PaymentKind,
} from "@/lib/procedures";
import {
  field,
  issuesToErrors,
  paymentAllocationsSchema,
  paymentSchema,
} from "@/lib/validation";

export type FormState = {
  status: "idle" | "error";
  message?: string;
  errors?: Record<string, string[]>;
};

const idle: FormState = { status: "idle" };

export async function savePayment(
  _prev: FormState = idle,
  formData: FormData
): Promise<FormState> {
  const session = await requireSession();

  const header = paymentSchema.safeParse({
    kind: field(formData, "kind"),
    accountId: field(formData, "accountId"),
    amount: field(formData, "amount"),
    payMethod: field(formData, "payMethod"),
    paymentDate: field(formData, "paymentDate"),
    memo: field(formData, "memo"),
    receiptNo: field(formData, "receiptNo"),
  });

  let rawAllocations: unknown = [];
  try {
    rawAllocations = JSON.parse(field(formData, "allocations") || "[]");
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
      status: "error",
      message: "Please fix the fields below.",
      errors,
    };
  }

  const input = header.data;
  const result = await savePaymentProcedure({
    shopId: session.shopId,
    kind: input.kind,
    accountId: input.accountId,
    amount: input.amount,
    payMethod: input.payMethod,
    paymentDate: input.paymentDate,
    memo: input.memo,
    receiptNo: input.receiptNo,
    allocations: allocations.data as PaymentAllocation[],
  });

  if (!result.ok) {
    if (result.code === "amount_required") {
      return {
        status: "error",
        message: "Enter the amount received.",
        errors: { amount: ["Enter the amount received."] },
      };
    }
    if (result.code === "account_required") {
      return {
        status: "error",
        message: "Choose an account for this payment.",
        errors: { accountId: ["Choose an account."] },
      };
    }
    if (result.code === "over_allocated") {
      return {
        status: "error",
        message: "The amounts applied cannot exceed the payment or the open balances.",
        errors: { allocations: ["Check the applied amounts."] },
      };
    }
    if (result.code === "bad_document") {
      return {
        status: "error",
        message: "One of the selected documents is no longer open for this account.",
        errors: { allocations: ["Select open documents only."] },
      };
    }
    if (result.code === "bad_type") {
      return { status: "error", message: "Choose a valid payment method." };
    }
    if (result.code === "insufficient_credit") {
      return {
        status: "error",
        message: "Insufficient available balance for this transaction.",
        errors: { amount: ["Insufficient available balance."] },
      };
    }
    if (result.code === "allocation_required") {
      return {
        status: "error",
        message: "Select the documents to apply this payment to.",
        errors: { allocations: ["Apply an amount to at least one document."] },
      };
    }
    return { status: "error", message: "The payment could not be saved." };
  }

  revalidatePath("/payments");
  revalidatePath("/invoices");
  revalidatePath("/bills");
  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  const unused = Number(result.unused ?? 0);
  const flash = unused > 0 ? "Payment saved with unused amount" : "Payment saved";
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
  if (kind !== "customer" && kind !== "distributor") return [];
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
  const session = await requireCapability("delete");
  const result = await deletePaymentProcedure(session.shopId, kind, id);

  if (!result.ok) {
    redirect(
      `/payments?kind=${kind}&error=${encodeURIComponent(
        result.code === "not_found"
          ? "That payment no longer exists."
          : result.code === "credit_used"
            ? "This payment's retainer or credit has already been used, so it cannot be deleted."
            : "The payment could not be deleted."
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





