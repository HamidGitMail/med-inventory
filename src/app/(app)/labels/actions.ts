"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";
import { requireAccess, requireSession } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { deleteCustomLabel, saveCustomLabel } from"@/lib/procedures";
import { field } from"@/lib/validation";

export type FormState = { status: "idle" | "error"; message?: string; errors?: Record<string, string[]> };

export async function saveLabelAction(_prev: FormState, formData: FormData): Promise<FormState> {
 const session = await requireSession();
 const id = field(formData,"id") || null;
 const key = field(formData,"labelKey");
 const value = field(formData,"labelValue");
 const result = await saveCustomLabel({ shopId: session.shopId, id, key, value });
 revalidatePath("/labels");
 redirect(result.ok ? `/labels?flash=${encodeURIComponent(id ?"Label updated" :"Label saved")}` : `/labels?error=${encodeURIComponent(result.code ==="duplicate_name" ?"Label key already exists." :"Label could not be saved.")}`);
}

export async function deleteLabelAction(id: string) {
 const session = await requireAccess(MODULE.LABELS, ACCESS.DELETE);
 const result = await deleteCustomLabel(session.shopId, id);
 revalidatePath("/labels");
 redirect(result.ok ?"/labels?flash=Label%20deleted" :"/labels?error=Label%20could%20not%20be%20deleted");
}
