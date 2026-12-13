"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { DocumentLine } from "@/components/ui/line-items-dialog";
import { requireCapability, requireSession } from "@/lib/auth";
import {
  deleteBill as deleteBillProcedure,
  ensureQuickAccount,
  getBillDetails,
  listAccountItems,
  saveBill as saveBillProcedure,
  saveQuickBill as saveQuickBillProcedure,
} from "@/lib/procedures";
import {
  billLinesSchema,
  billSchema,
  field,
  issuesToErrors,
} from "@/lib/validation";

export type FormState = {
  status: "idle" | "error";
  message?: string;
  errors?: Record<string, string[]>;
};

const idle: FormState = { status: "idle" };

export async function saveBill(
  _prev: FormState = idle,
  formData: FormData
): Promise<FormState> {
  const session = await requireSession();

  const header = billSchema.safeParse({
    id: field(formData, "id") || undefined,
    accountId: field(formData, "accountId"),
    billNumber: field(formData, "billNumber"),
    billType: field(formData, "billType"),
    billDate: field(formData, "billDate"),
    memo: field(formData, "memo"),
    client: field(formData, "client"),
    amountPaid: field(formData, "amountPaid") || "0",
    receiptNo: field(formData, "receiptNo"),
    clientPhone: field(formData, "clientPhone"),
    clientAddress: field(formData, "clientAddress"),
    clientEmail: field(formData, "clientEmail"),
    amount: field(formData, "amount") || "0",
    markup: field(formData, "markup") || "0",
    discountPct: field(formData, "discountPct") || "0",
  });

  let rawLines: unknown = [];
  try {
    rawLines = JSON.parse(field(formData, "lines") || "[]");
  } catch {
    rawLines = [];
  }

  const lines = billLinesSchema.safeParse(rawLines);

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
  const isQuick = input.billType === 2;
  const isManual = input.billType === 3;

  if (!isManual && lines.data.length === 0) {
    return {
      status: "error",
      message: "Add at least one line item.",
      errors: { lines: ["Add at least one line item."] },
    };
  }

  // Quick bills post to the synthetic QuickBill account, like the legacy app.
  let accountId = input.accountId;
  if (isQuick) {
    accountId = (await ensureQuickAccount(session.shopId, false)) ?? "";
    if (!accountId) {
      return { status: "error", message: "Quick bills are unavailable for this shop." };
    }
  }

  if (!isManual && lines.data.length > 0) {
    const allowedRows = await listAccountItems(session.shopId, accountId);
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
  }
  const result = await saveBillProcedure({
    shopId: session.shopId,
    id: input.id,
    accountId,
    billNumber: input.billNumber,
    billType: input.billType,
    billDate: input.billDate,
    memo: input.memo,
    client: input.client,
    lines: isManual ? [] : lines.data,
    amountPaid: input.amountPaid,
    receiptNo: input.receiptNo,
    amount: isManual ? input.amount : 0,
    markup: isManual ? input.markup : 0,
    discountPct: isManual ? input.discountPct : 0,
  });

  if (!result.ok) {
    if (result.code === "account_required") {
      return {
        status: "error",
        message: "Choose a distributor for this bill.",
        errors: { accountId: ["Choose a distributor."] },
      };
    }
    if (result.code === "number_required") {
      return {
        status: "error",
        message: "Enter the distributor bill number.",
        errors: { billNumber: ["Enter a bill number."] },
      };
    }
    if (result.code === "duplicate_number") {
      return {
        status: "error",
        message: "That bill number is already used in this shop.",
        errors: { billNumber: ["This bill number already exists."] },
      };
    }
    if (result.code === "no_items") {
      return {
        status: "error",
        message: isManual ? "Enter an amount for this manual bill." : "Add at least one line item.",
        errors: isManual
          ? { amount: ["Enter an amount."] }
          : { lines: ["Add at least one line item."] },
      };
    }
    if (result.code === "bad_type") {
      return {
        status: "error",
        message: "Choose a valid bill type.",
        errors: { billType: ["Choose a valid bill type."] },
      };
    }
    if (result.code === "has_payments") {
      return {
        status: "error",
        message: "This bill has payments attached. Delete its payments before editing it.",
      };
    }
    if (result.code === "not_found") {
      return { status: "error", message: "That bill no longer exists." };
    }
    return { status: "error", message: "The bill could not be saved." };
  }

  if (input.billType === 2) {
    await saveQuickBillProcedure(session.shopId, result.bill_number ?? input.billNumber, {
      name: input.client,
      phone: input.clientPhone,
      address: input.clientAddress,
      email: input.clientEmail,
    });
  }

  revalidatePath("/bills");
  revalidatePath("/dashboard");
  revalidatePath("/accounts");
  revalidatePath("/stock");
  redirect(
    `/bills?flash=${encodeURIComponent(
      input.id ? "Bill updated" : `Bill ${result.bill_number} saved`
    )}`
  );
}

/** Loads a bill's line items for the list popup, converted to plain values. */
export async function billLineItems(id: string): Promise<DocumentLine[]> {
  const session = await requireSession();
  const rows = await getBillDetails(session.shopId, id);
  return rows.map((row) => ({
    id: row.id,
    itemName: row.item_name ?? "",
    pack: row.pack ?? "",
    batch: row.batch ?? "",
    qty: Number(row.qty ?? 0),
    units: row.total_units,
    rate: Number(row.rate ?? 0),
    discount: Number(row.discount ?? 0),
    vat: Number(row.vat ?? 0),
    amount: Number(row.amount ?? 0),
    free: Number(row.free ?? 0),
    hsnCode: row.hsn_code ?? "",
    expDate: row.exp_date ? new Date(row.exp_date).toISOString().slice(0, 10) : "",
  }));
}

export async function deleteBill(id: string) {
  const session = await requireCapability("delete");
  const result = await deleteBillProcedure(session.shopId, id);

  if (!result.ok) {
    redirect(
      `/bills?error=${encodeURIComponent(
        result.code === "not_found"
          ? "That bill no longer exists."
          : result.code === "has_payments"
            ? "This bill has payments attached. Delete its payments first."
            : "The bill could not be deleted."
      )}`
    );
  }

  revalidatePath("/bills");
  revalidatePath("/dashboard");
  revalidatePath("/accounts");
  revalidatePath("/stock");
  redirect("/bills?flash=Bill%20deleted");
}



