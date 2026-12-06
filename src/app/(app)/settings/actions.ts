"use server";
import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireSession } from "@/lib/auth";
import type { SimpleFormState } from "@/lib/form-state";
import { changeId as changeIdProc, deleteUser as delUser, saveGlobalSetting, saveSettings as saveShop, saveUser as saveUserProc } from "@/lib/procedures";
import { field } from "@/lib/validation";

export async function saveSettings(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireSession();
  const result = await saveShop({
    shopId: session.shopId,
    name: field(formData, "name"),
    address: field(formData, "address"),
    city: field(formData, "city"),
    state: field(formData, "state"),
    phone: field(formData, "phone"),
    email: field(formData, "email"),
    pin: field(formData, "pin"),
    greeting: field(formData, "greeting"),
    license_number: field(formData, "licenseNumber"),
    gst_tin_number: field(formData, "gstTinNumber"),
    cst_number: field(formData, "cstNumber"),
    website: field(formData, "website"),
  });
  if (!result.ok) return { status: "error", message: "Settings could not be saved." };
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  redirect("/settings?flash=Settings%20saved");
}

export async function saveUser(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireSession();
  const password = field(formData, "password");
  const id = field(formData, "id") || null;
  if (!id && !password) return { status: "error", message: "Password is required for a new user." };
  const passwordHash = password ? await hash(password, 12) : null;
  const result = await saveUserProc({
    shopId: session.shopId,
    id,
    loginName: field(formData, "loginName"),
    displayName: field(formData, "displayName"),
    role: field(formData, "role") || "STAFF",
    passwordHash,
    isActive: field(formData, "isActive") === "on",
  });
  revalidatePath("/settings");
  if (!result.ok) {
    const message =
      result.code === "duplicate_name"
        ? "That login name is already used."
        : result.code === "password_required"
          ? "Password is required for a new user."
          : "User could not be saved.";
    return { status: "error", message };
  }
  redirect(`/settings?tab=users&flash=${encodeURIComponent(id ? "User updated" : "User added")}`);
}

export async function deleteUser(id: string) {
  const session = await requireSession();
  const result = await delUser(session.shopId, id);
  revalidatePath("/settings");
  if (!result.ok) redirect(`/settings?tab=users&error=${encodeURIComponent(result.code === "in_use" ? "You cannot delete the last user" : "User could not be deleted")}`);
  redirect("/settings?tab=users&flash=User%20deleted");
}

const changeIdMessages: Record<string, string> = {
  duplicate: "That ID is already in use.",
  not_found: "No record has that ID.",
  opening_document: "Opening balance documents cannot be renamed.",
  bad_number: "Invoice numbers must be positive whole numbers.",
  same_value: "The new ID is the same as the old one.",
  name_required: "Enter both the old and the new ID.",
  bad_type: "Choose what to change.",
};

export async function changeIdRecord(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireSession();
  const result = await changeIdProc(
    session.shopId,
    field(formData, "kind"),
    field(formData, "oldValue"),
    field(formData, "newValue")
  );
  if (!result.ok) {
    return { status: "error", message: changeIdMessages[result.code ?? ""] ?? "The ID could not be changed." };
  }
  revalidatePath("/accounts");
  revalidatePath("/bills");
  revalidatePath("/invoices");
  revalidatePath("/items");
  revalidatePath("/stock");
  redirect("/settings?tab=change-id&flash=ID%20changed");
}

export async function saveGlobalSettings(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireSession();
  const tabName = field(formData, "tabName") || "General";
  const entries = Array.from(formData.entries())
    .filter(([k, v]) => k.startsWith("gs__") && typeof v === "string")
    .map(([k, v]) => ({ name: k.slice(4), value: String(v) }));
  for (const entry of entries) {
    const result = await saveGlobalSetting(session.shopId, entry.name, entry.value, tabName);
    if (!result.ok) return { status: "error", message: `Could not save ${entry.name}.` };
  }
  revalidatePath("/settings");
  redirect(`/settings?tab=global&flash=${encodeURIComponent("Global settings saved")}`);
}
