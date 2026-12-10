"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCapability, requireSession } from "@/lib/auth";
import { deleteCustomLabel, saveCustomLabel } from "@/lib/procedures";
import { field } from "@/lib/validation";

export async function saveLabelAction(formData: FormData) {
  const session = await requireSession();
  const id = field(formData, "id") || null;
  const key = field(formData, "key");
  const value = field(formData, "value");
  const result = await saveCustomLabel({ shopId: session.shopId, id, key, value });
  revalidatePath("/labels");
  redirect(result.ok ? `/labels?flash=${encodeURIComponent(id ? "Label updated" : "Label saved")}` : `/labels?error=${encodeURIComponent(result.code === "duplicate_name" ? "Label key already exists." : "Label could not be saved.")}`);
}

export async function deleteLabelAction(id: string) {
  const session = await requireCapability("delete");
  const result = await deleteCustomLabel(session.shopId, id);
  revalidatePath("/labels");
  redirect(result.ok ? "/labels?flash=Label%20deleted" : "/labels?error=Label%20could%20not%20be%20deleted");
}
