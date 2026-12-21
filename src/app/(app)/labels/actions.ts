"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";
import { requireSession } from"@/lib/auth";
import { saveCustomLabel } from"@/lib/procedures";
import { field } from"@/lib/validation";

export type FormState = { status: "idle" | "error"; message?: string };

const LABEL_KEYS = ["ITEM", "CODE", "MARKUP", "MARKUPAMOUNT", "HSNCODE"] as const;

export async function saveLabelsAction(_prev: FormState, formData: FormData): Promise<FormState> {
 const session = await requireSession();
 for (const key of LABEL_KEYS) {
  const id = field(formData, `id_${key}`) || null;
  const value = field(formData, `val_${key}`);
  await saveCustomLabel({ shopId: session.shopId, id, key, value });
 }
 revalidatePath("/labels");
 redirect("/labels?flash=Labels%20saved");
}
