"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { requireAccess, requireSession } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import {
 deleteExpenseCode as deleteCode,
 deleteExpenseLog as deleteLog,
 getExpenseCode as getCode,
 saveExpenseCode as saveCode,
 saveExpenseLog as saveLog,
} from"@/lib/procedures";
import { expenseCodeSchema, expenseLogSchema, field, issuesToErrors } from"@/lib/validation";

export type FormState = { status:"idle" |"error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status:"idle" };

export async function saveExpenseCode(_prev: FormState = idle, formData: FormData): Promise<FormState> {
 const session = await requireSession();
 const parsed = expenseCodeSchema.safeParse({
 id: field(formData,"id") || undefined,
 expense: field(formData,"expense"),
 description: field(formData,"description"),
 rate: field(formData,"rate") ||"0",
 });
 if (!parsed.success) {
 return { status:"error", message:"Please fix the fields below.", errors: issuesToErrors(parsed.error.issues) };
 }
 const result = await saveCode({ shopId: session.shopId, ...parsed.data });
 if (!result.ok) {
 if (result.code ==="duplicate_name") return { status:"error", message:"That expense already exists.", errors: { expense: ["Use a different name."] } };
 if (result.code ==="not_found") return { status:"error", message:"That expense no longer exists." };
 return { status:"error", message:"The expense could not be saved." };
 }
 revalidatePath("/expenses");
 redirect(`/expenses?tab=codes&flash=${encodeURIComponent(parsed.data.id ?"Expense updated" :"Expense added")}`);
}

export async function deleteExpenseCode(id: string) {
 const session = await requireAccess(MODULE.EXPENSES, ACCESS.DELETE);
 const result = await deleteCode(session.shopId, id);
 revalidatePath("/expenses");
 if (!result.ok) redirect(`/expenses?tab=codes&error=${encodeURIComponent(result.code ==="in_use" ?"This expense is used in logs." :"The expense could not be deleted.")}`);
 redirect("/expenses?tab=codes&flash=Expense%20deleted");
}

export async function saveExpenseLog(_prev: FormState = idle, formData: FormData): Promise<FormState> {
 const session = await requireSession();
 const parsed = expenseLogSchema.safeParse({
 id: field(formData,"id") || undefined,
 code: field(formData,"code"),
 date: field(formData,"date"),
 method: field(formData,"method") || "CASH",
 rate: field(formData,"rate"),
 qty: field(formData,"qty") || "1",
 markup: field(formData,"markup") || "0",
 discount: field(formData,"discount") || "0",
 description: field(formData,"description"),
 });
 if (!parsed.success) {
 return { status:"error", message:"Please fix the fields below.", errors: issuesToErrors(parsed.error.issues) };
 }
 const code = await getCode(session.shopId, parsed.data.code);
 if (!code) {
 return { status:"error", message:"That expense no longer exists.", errors: { code: ["Select a valid expense."] } };
 }
 const tag = parsed.data.method && parsed.data.method !=="CASH" ? `[${parsed.data.method}] ` : "";
 const result = await saveLog({
 shopId: session.shopId,
 id: parsed.data.id,
 expense: code.expense,
 description: `${tag}${parsed.data.description}`,
 entryDate: parsed.data.date,
 discount: parsed.data.discount,
 markup: parsed.data.markup,
 rate: parsed.data.rate,
 qty: parsed.data.qty,
 });
 if (!result.ok) return { status:"error", message:"The expense log could not be saved." };
 revalidatePath("/expenses");
 redirect(`/expenses?tab=logs&flash=${encodeURIComponent(parsed.data.id ?"Log updated" :"Log added")}`);
}

export async function deleteExpenseLog(id: string) {
 const session = await requireAccess(MODULE.EXPENSES, ACCESS.DELETE);
 await deleteLog(session.shopId, id);
 revalidatePath("/expenses");
 redirect("/expenses?tab=logs&flash=Log%20deleted");
}
