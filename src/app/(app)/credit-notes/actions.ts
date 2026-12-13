"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCapability, requireSession } from "@/lib/auth";
import {
  deleteCustomerCreditNote,
  ensureQuickAccount,
  listAccountItems,
  saveCustomerCreditNote,
  saveQuickCustomerNote,
} from "@/lib/procedures";
import { field } from "@/lib/validation";

export type FormState = { status: "idle" | "error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status: "idle" };
function fail(message: string, errors?: Record<string, string[]>): FormState { return { status: "error", message, errors }; }

export async function saveCustomerCreditNoteAction(_prev: FormState = idle, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const id = field(formData, "id") || null;
  const quick = field(formData, "quick") === "on";
  const noteDate = field(formData, "noteDate");
  const memo = field(formData, "memo");
  const client = field(formData, "client");
  const clientPhone = field(formData, "clientPhone");
  const clientAddress = field(formData, "clientAddress");

  let lines: { itemName?: string }[] = [];
  try { lines = JSON.parse(field(formData, "lines") || "[]"); } catch { return fail("Line items are invalid."); }
  if (lines.length === 0) return fail("Add at least one line.");

  if (quick && (!client || !clientPhone)) {
    return fail("A quick credit note needs the customer name and phone.", {
      client: client ? [] : ["Enter the customer name."],
      clientPhone: clientPhone ? [] : ["Enter the customer phone."],
    });
  }

  // Quick notes post to the synthetic QuickInvoice account, like the legacy app.
  const accountId = quick
    ? (await ensureQuickAccount(session.shopId, true)) ?? ""
    : field(formData, "accountId");
  if (!accountId) return fail(quick ? "Quick credit notes are unavailable for this shop." : "Choose a customer.", { accountId: ["Choose a customer."] });

  if (!quick) {
    const allowedRows = await listAccountItems(session.shopId, accountId);
    if (allowedRows.length > 0) {
      const permitted = new Set(allowedRows.map((row) => row.item_name));
      const blocked = [...new Set(lines.map((line) => line.itemName ?? "").filter((name) => name && !permitted.has(name)))];
      if (blocked.length > 0) {
        return fail("Some items are not allowed for this account.", {
          lines: blocked.map((name) => `${name} is not in this account's allowed items.`),
        });
      }
    }
  }

  const result = await saveCustomerCreditNote({ shopId: session.shopId, id, accountId, noteDate, memo, client, lines });
  if (!result.ok) {
    const msg = result.code === "account_required" ? "Choose a customer." : result.code === "no_items" ? "Add at least one line." : "Credit note could not be saved.";
    return fail(msg);
  }

  if (quick && result.credit_note_number) {
    await saveQuickCustomerNote(session.shopId, Number(result.credit_note_number), {
      name: client,
      phone: clientPhone,
      address: clientAddress,
    });
  }

  revalidatePath("/credit-notes"); revalidatePath("/accounts"); revalidatePath("/reports");
  redirect(`/credit-notes?flash=${encodeURIComponent(id ? "Credit note updated" : `Credit note #${result.credit_note_number} saved`)}`);
}

export async function deleteCustomerCreditNoteAction(id: string) {
  const session = await requireCapability("delete");
  const result = await deleteCustomerCreditNote(session.shopId, id);
  revalidatePath("/credit-notes"); revalidatePath("/accounts"); revalidatePath("/reports");
  redirect(result.ok ? "/credit-notes?flash=Credit%20note%20deleted" : "/credit-notes?error=Credit%20note%20could%20not%20be%20deleted");
}
