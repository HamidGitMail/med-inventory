"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCapability, requireSession } from "@/lib/auth";
import { deleteDistributorCreditNote, saveDistributorCreditNote } from "@/lib/procedures";
import { field } from "@/lib/validation";

export type FormState = { status: "idle" | "error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status: "idle" };
function fail(message: string): FormState { return { status: "error", message }; }

export async function saveDistributorCreditNoteAction(_prev: FormState = idle, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const id = field(formData, "id") || null;
  const accountId = field(formData, "accountId");
  const noteNumber = field(formData, "noteNumber");
  const noteDate = field(formData, "noteDate");
  const memo = field(formData, "memo");
  let lines: unknown[] = [];
  try { lines = JSON.parse(field(formData, "lines") || "[]"); } catch { return fail("Line items are invalid."); }
  const result = await saveDistributorCreditNote({ shopId: session.shopId, id, accountId, noteNumber, noteDate, memo, lines });
  if (!result.ok) {
    const msg = result.code === "account_required" ? "Choose a distributor." : result.code === "number_required" ? "Enter note number." : result.code === "duplicate_number" ? "That note number already exists." : result.code === "no_items" ? "Add at least one line." : "Credit note could not be saved.";
    return fail(msg);
  }
  revalidatePath("/distributor-credit-notes"); revalidatePath("/accounts"); revalidatePath("/reports");
  redirect(`/distributor-credit-notes?flash=${encodeURIComponent(id ? "Credit note updated" : `Credit note ${result.credit_note_number} saved`)}`);
}

export async function deleteDistributorCreditNoteAction(id: string) {
  const session = await requireCapability("delete");
  const result = await deleteDistributorCreditNote(session.shopId, id);
  revalidatePath("/distributor-credit-notes"); revalidatePath("/accounts"); revalidatePath("/reports");
  redirect(result.ok ? "/distributor-credit-notes?flash=Credit%20note%20deleted" : "/distributor-credit-notes?error=Credit%20note%20could%20not%20be%20deleted");
}
