"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";
import { requireAccess, requireSession } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import {
 deleteDistributorCreditNote,
 ensureQuickAccount,
 listAccountItems,
 listAccountBillLines,
 saveDistributorCreditNote,
 saveQuickDistributorNote,
 type AccountDocLine,
} from"@/lib/procedures";
import { field } from"@/lib/validation";

export type FormState = { status:"idle" |"error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status:"idle" };
function fail(message: string, errors?: Record<string, string[]>): FormState { return { status:"error", message, errors }; }

export async function saveDistributorCreditNoteAction(_prev: FormState = idle, formData: FormData): Promise<FormState> {
 const session = await requireSession();
 const id = field(formData,"id") || null;
 const quick = field(formData,"quick") ==="on";
 const noteNumber = field(formData,"noteNumber");
 const noteDate = field(formData,"noteDate");
 const memo = field(formData,"memo");
 const client = field(formData,"client");
 const clientPhone = field(formData,"clientPhone");
 const clientAddress = field(formData,"clientAddress");

 let lines: { itemName?: string }[] = [];
 try { lines = JSON.parse(field(formData,"lines") ||"[]"); } catch { return fail("Line items are invalid."); }
 if (lines.length === 0) return fail("Add at least one line.");
 if (!noteNumber) return fail("Enter note number.");

 if (quick && (!client || !clientPhone)) {
 return fail("A quick credit note needs the distributor name and phone.", {
 client: client ? [] : ["Enter the distributor name."],
 clientPhone: clientPhone ? [] : ["Enter the distributor phone."],
 });
 }

 // Quick notes post to the synthetic QuickBill account, like the legacy app.
 const accountId = quick
 ? (await ensureQuickAccount(session.shopId, false)) ??""
 : field(formData,"accountId");
 if (!accountId) return fail(quick ?"Quick credit notes are unavailable for this shop." :"Choose a distributor.", { accountId: ["Choose a distributor."] });

 if (!quick) {
 const allowedRows = await listAccountItems(session.shopId, accountId);
 if (allowedRows.length > 0) {
 const permitted = new Set(allowedRows.map((row) => row.item_name));
 const blocked = [...new Set(lines.map((line) => line.itemName ??"").filter((name) => name && !permitted.has(name)))];
 if (blocked.length > 0) {
 return fail("Some items are not allowed for this account.", {
 lines: blocked.map((name) => `${name} is not in this account's allowed items.`),
 });
 }
 }
 }

 const amountPaid = Number(field(formData, "amountPaid") || "0") || 0;
 const receiptNo = field(formData, "receiptNo");
 const payMethod = Number(field(formData, "payMethod") || "1") || 1;
 const result = await saveDistributorCreditNote({ shopId: session.shopId, id, accountId, noteNumber, noteDate, memo, lines, amountPaid, receiptNo, userId: session.userId, payMethod });
 if (!result.ok) {
 const msg = result.code ==="account_required" ?"Choose a distributor." : result.code ==="number_required" ?"Enter note number." : result.code ==="duplicate_number" ?"That note number already exists." : result.code ==="no_items" ?"Add at least one line." : result.code ==="bad_pay_method" ?"Choose a payment method." : result.code ==="insufficient_stock" ? `Not enough stock for ${result.item ?? "an item"}${result.batch ? ` (batch ${result.batch})` : ""}.` :"Credit note could not be saved.";
 return fail(msg);
 }

 if (quick) {
 await saveQuickDistributorNote(session.shopId, noteNumber, {
 name: client,
 phone: clientPhone,
 address: clientAddress,
 });
 }

 revalidatePath("/distributor-credit-notes"); revalidatePath("/accounts"); revalidatePath("/reports"); revalidatePath("/stock");
 redirect(`/distributor-credit-notes?flash=${encodeURIComponent(id ?"Credit note updated" : `Credit note ${result.credit_note_number} saved`)}`);
}

export async function fetchDistributorBillLines(accountId: string): Promise<AccountDocLine[]> {
 const session = await requireSession();
 return listAccountBillLines(session.shopId, accountId);
}

export async function deleteDistributorCreditNoteAction(id: string) {
 const session = await requireAccess(MODULE.DIST_CREDIT_NOTES, ACCESS.DELETE);
 const result = await deleteDistributorCreditNote(session.shopId, id);
 revalidatePath("/distributor-credit-notes"); revalidatePath("/accounts"); revalidatePath("/reports"); revalidatePath("/stock");
 const msg = !result.ok && result.code === "insufficient_stock" ? "Cannot delete: not enough stock to reverse this credit note."
 : !result.ok && result.code === "credit_used" ? "Cannot delete: the credit from this credit note has already been used."
 : !result.ok ? "Credit note could not be deleted." : null;
 redirect(msg ? `/distributor-credit-notes?error=${encodeURIComponent(msg)}` : "/distributor-credit-notes?flash=Credit%20note%20deleted");
}
