"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireSession } from "@/lib/auth";
import {
  deleteInvoice as deleteInvoiceProcedure,
  listAccountItems,
  saveInvoice as saveInvoiceProcedure,
  saveQuickInvoice as saveQuickInvoiceProcedure,
} from "@/lib/procedures";
import {
  field,
  invoiceLinesSchema,
  invoiceSchema,
  issuesToErrors,
} from "@/lib/validation";

export type FormState = {
  status: "idle" | "error";
  message?: string;
  errors?: Record<string, string[]>;
};

const idle: FormState = { status: "idle" };

export async function saveInvoice(
  _prev: FormState = idle,
  formData: FormData
): Promise<FormState> {
  const session = await requireSession();

  const header = invoiceSchema.safeParse({
    id: field(formData, "id") || undefined,
    accountId: field(formData, "accountId"),
    invoiceType: field(formData, "invoiceType"),
    invoiceDate: field(formData, "invoiceDate"),
    memo: field(formData, "memo"),
    client: field(formData, "client"),
    amountPaid: field(formData, "amountPaid") || "0",
    receiptNo: field(formData, "receiptNo"),
    useCredit: field(formData, "useCredit") === "on",
    clientPhone: field(formData, "clientPhone"),
    clientAddress: field(formData, "clientAddress"),
    clientEmail: field(formData, "clientEmail"),
  });

  let rawLines: unknown = [];
  try {
    rawLines = JSON.parse(field(formData, "lines") || "[]");
  } catch {
    rawLines = [];
  }

  const lines = invoiceLinesSchema.safeParse(rawLines);

  if (!header.success || !lines.success) {
    const errors: Record<string, string[]> = header.success
      ? {}
      : issuesToErrors(header.error.issues);

    if (!lines.success) {
      errors.lines = lines.error.issues.map(
        (issue) => `Line ${Number(issue.path[0] ?? 0) + 1}: ${issue.message}`
      );
    }

    return {
      status: "error",
      message: "Please fix the fields below.",
      errors,
    };
  }

  const input = header.data;
  const allowedRows = await listAccountItems(session.shopId, input.accountId);
  if (allowedRows.length > 0) {
    const permitted = new Set(allowedRows.map((row) => row.item_name));
    const blocked = [...new Set(lines.data.map((line) => line.itemName).filter((name) => !permitted.has(name)))];
    if (blocked.length > 0) {
      return {
        status: "error",
        message: "Some items are not allowed for this account.",
        errors: { lines: blocked.map((name) => `${name} is not in this account's allowed items.`) },
      };
    }
  }
  const result = await saveInvoiceProcedure({
    shopId: session.shopId,
    id: input.id,
    accountId: input.accountId,
    invoiceType: input.invoiceType,
    invoiceDate: input.invoiceDate,
    memo: input.memo,
    client: input.client,
    lines: lines.data,
    amountPaid: input.amountPaid,
    receiptNo: input.receiptNo,
    useCredit: input.useCredit,
  });

  if (!result.ok) {
    if (result.code === "account_required") {
      return {
        status: "error",
        message: "Choose an account for this invoice.",
        errors: { accountId: ["Choose an account."] },
      };
    }
    if (result.code === "no_items") {
      return {
        status: "error",
        message: "Add at least one line item.",
        errors: { lines: ["Add at least one line item."] },
      };
    }
    if (result.code === "bad_type") {
      return {
        status: "error",
        message: "Choose a valid invoice type.",
        errors: { invoiceType: ["Choose a valid invoice type."] },
      };
    }
    if (result.code === "not_found") {
      return { status: "error", message: "That invoice no longer exists." };
    }
    return { status: "error", message: "The invoice could not be saved." };
  }

  if (input.invoiceType === 2 && result.invoice_number) {
    await saveQuickInvoiceProcedure(session.shopId, Number(result.invoice_number), {
      name: input.client,
      phone: input.clientPhone,
      address: input.clientAddress,
      email: input.clientEmail,
    });
  }

  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  revalidatePath("/accounts");
  revalidatePath("/stock");
  redirect(
    `/invoices?flash=${encodeURIComponent(
      input.id ? "Invoice updated" : `Invoice #${result.invoice_number} saved`
    )}`
  );
}

export async function deleteInvoice(id: string) {
  const session = await requireSession();
  const result = await deleteInvoiceProcedure(session.shopId, id);

  if (!result.ok) {
    redirect(
      `/invoices?error=${encodeURIComponent(
        result.code === "not_found"
          ? "That invoice no longer exists."
          : "The invoice could not be deleted."
      )}`
    );
  }

  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  revalidatePath("/accounts");
  revalidatePath("/stock");
  redirect("/invoices?flash=Invoice%20deleted");
}
