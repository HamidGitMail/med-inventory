"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCapability, requireSession } from "@/lib/auth";
import { deleteCustomerCreditNote, saveCustomerCreditNote } from "@/lib/procedures";
import { field } from "@/lib/validation";

export type FormState = { status: "idle" | "error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status: "idle" };
function fail(message: string, errors?: Record<string, string[]>): FormState { return { status: "error", message, errors }; }

export async function saveCustomerCreditNoteAction(_prev: FormState = idle, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const id = field(formData, "id") || null;
  const accountId = field(formData, "accountId");
  const noteDate = field(formData, "noteDate");
  const memo = field(formData, "memo");
  const client = field(formData, "client");
  let lines: unknown[] = [];
  try { lines = JSON.parse(field(formData, "lines") || "[]"); } catch { return fail("Line items are invalid."); }
  const result = await saveCustomerCreditNote({ shopId: session.shopId, id, accountId, noteDate, memo, client, lines });
  if (!result.ok) {
    const msg = result.code === "account_required" ? "Choose a customer." : result.code === "no_items" ? "Add at least one line." : "Credit note could not be saved.";
    return fail(msg);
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
