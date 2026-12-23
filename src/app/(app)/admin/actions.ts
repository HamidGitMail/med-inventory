"use server";
import { hash } from"bcryptjs";
import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { createSession, requireSuperAdmin } from"@/lib/auth";
import type { SimpleFormState } from"@/lib/form-state";
import { createShop as createShopProc, createSuperAdmin as createSuperAdminProc, getShop, saveSettings } from"@/lib/procedures";
import { policyError } from"@/lib/password-policy";
import { field } from"@/lib/validation";

const errorMessages: Record<string, string> = {
 name_required:"Shop name, owner login name and password are required",
 duplicate_name:"That login name is already used",
 password_required:"Password is required",
};

export async function openShop(shopId: string) {
 const session = await requireSuperAdmin();
 const shop = await getShop(shopId);
 if (!shop) redirect(`/admin?error=${encodeURIComponent("Shop not found")}`);
 await createSession({ ...session, shopId: shop.id });
 redirect("/dashboard");
}

export async function createShop(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 await requireSuperAdmin();
 const password = field(formData,"ownerPassword");
 const ownerLogin = field(formData,"ownerLoginName");
 if (password) {
  const pwErr = policyError(password, ownerLogin);
  if (pwErr) return { status:"error", message: pwErr };
 }
 const result = await createShopProc({
 name: field(formData,"name"),
 city: field(formData,"city"),
 phone: field(formData,"phone"),
 ownerLogin,
 ownerDisplayName: field(formData,"ownerDisplayName"),
 ownerPasswordHash: password ? await hash(password, 12) :"",
 });
 revalidatePath("/admin");
 if (!result.ok) {
 return { status:"error", message: errorMessages[result.code ??""] ??"Shop could not be created" };
 }
 redirect(`/admin?flash=${encodeURIComponent("Shop created")}`);
}

export async function updateShop(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 await requireSuperAdmin();
 const shopId = field(formData, "shopId");
 if (!shopId) return { status: "error", message: "Shop not found." };

 const result = await saveSettings({
  shopId,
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
  state_code: field(formData, "stateCode"),
  website: field(formData, "website"),
 });
 revalidatePath("/admin");
 revalidatePath("/settings");
 if (!result.ok) return { status: "error", message: "Shop could not be updated." };
 redirect(`/admin?flash=${encodeURIComponent("Shop updated")}`);
}

export async function createSuperAdmin(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 await requireSuperAdmin();
 const password = field(formData,"password");
 const loginName = field(formData,"loginName");
 if (password) {
  const pwErr = policyError(password, loginName);
  if (pwErr) return { status:"error", message: pwErr };
 }
 const result = await createSuperAdminProc({
 loginName,
 displayName: field(formData,"displayName"),
 passwordHash: password ? await hash(password, 12) :"",
 });
 revalidatePath("/admin");
 if (!result.ok) {
 return { status:"error", message: errorMessages[result.code ??""] ??"Super admin could not be added" };
 }
 redirect(`/admin?flash=${encodeURIComponent("Super admin added")}`);
}

/** Return from an opened shop to the global all-shops view. */
export async function closeShop() {
 const session = await requireSuperAdmin();
 await createSession({ ...session, shopId: "", roleId: "" });
 redirect("/admin");
}
