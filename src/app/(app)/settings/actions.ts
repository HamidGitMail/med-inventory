"use server";
import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { deleteUser as delUser, saveSettings as saveShop, saveUser as saveUserProc } from "@/lib/procedures";
import { field } from "@/lib/validation";

export async function saveSettings(formData: FormData) {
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
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  redirect(`/settings?flash=${encodeURIComponent(result.ok ? "Settings saved" : "Settings could not be saved")}`);
}

export async function saveUser(formData: FormData) {
  const session = await requireSession();
  const password = field(formData, "password");
  const id = field(formData, "id") || null;
  if (!id && !password) redirect("/settings?tab=users&error=Password%20is%20required%20for%20a%20new%20user");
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
    const msg = result.code === "duplicate_name" ? "That login name is already used" : result.code === "password_required" ? "Password is required for a new user" : "User could not be saved";
    redirect(`/settings?tab=users&error=${encodeURIComponent(msg)}`);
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
