"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireCapability, requireSession } from "@/lib/auth";
import {
  deleteExpenseCode as deleteCode,
  deleteExpenseLog as deleteLog,
  saveExpenseCode as saveCode,
  saveExpenseLog as saveLog,
} from "@/lib/procedures";
import { expenseCodeSchema, expenseLogSchema, field, issuesToErrors } from "@/lib/validation";

export type FormState = { status: "idle" | "error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status: "idle" };

export async function saveExpenseCode(_prev: FormState = idle, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const parsed = expenseCodeSchema.safeParse({
    id: field(formData, "id") || undefined,
    expense: field(formData, "expense"),
    description: field(formData, "description"),
    rate: field(formData, "rate") || "0",
  });
  if (!parsed.success) {
    return { status: "error", message: "Please fix the fields below.", errors: issuesToErrors(parsed.error.issues) };
  }
  const result = await saveCode({ shopId: session.shopId, ...parsed.data });
  if (!result.ok) {
    if (result.code === "duplicate_name") return { status: "error", message: "That expense already exists.", errors: { expense: ["Use a different name."] } };
    if (result.code === "not_found") return { status: "error", message: "That expense no longer exists." };
    return { status: "error", message: "The expense could not be saved." };
  }
  revalidatePath("/expenses");
  redirect(`/expenses?tab=codes&flash=${encodeURIComponent(parsed.data.id ? "Expense updated" : "Expense added")}`);
}

export async function deleteExpenseCode(id: string) {
  const session = await requireCapability("delete");
  const result = await deleteCode(session.shopId, id);
  revalidatePath("/expenses");
  if (!result.ok) redirect(`/expenses?tab=codes&error=${encodeURIComponent(result.code === "in_use" ? "This expense is used in logs." : "The expense could not be deleted.")}`);
  redirect("/expenses?tab=codes&flash=Expense%20deleted");
}

export async function saveExpenseLog(_prev: FormState = idle, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const parsed = expenseLogSchema.safeParse({
    id: field(formData, "id") || undefined,
    expense: field(formData, "expense"),
    description: field(formData, "description"),
    entryDate: field(formData, "entryDate"),
    discount: field(formData, "discount") || "0",
    markup: field(formData, "markup") || "0",
    rate: field(formData, "rate") || "0",
    qty: field(formData, "qty") || "1",
  });
  if (!parsed.success) {
    return { status: "error", message: "Please fix the fields below.", errors: issuesToErrors(parsed.error.issues) };
  }
  const result = await saveLog({ shopId: session.shopId, ...parsed.data });
  if (!result.ok) return { status: "error", message: "The expense log could not be saved." };
  revalidatePath("/expenses");
  redirect(`/expenses?tab=logs&flash=${encodeURIComponent(parsed.data.id ? "Log updated" : "Log added")}`);
}

export async function deleteExpenseLog(id: string) {
  const session = await requireCapability("delete");
  await deleteLog(session.shopId, id);
  revalidatePath("/expenses");
  redirect("/expenses?tab=logs&flash=Log%20deleted");
}
