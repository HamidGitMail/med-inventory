"use server";
import { hash } from"bcryptjs";
import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { requireAccess, requireSuperAdmin } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import type { SimpleFormState } from"@/lib/form-state";
import { createUserWithShops, listUserShops, toggleUserActive as toggleProc, updateUserWithShops } from"@/lib/procedures";
import { policyError } from"@/lib/password-policy";
import { field } from"@/lib/validation";

function assignmentsFrom(formData: FormData) {
 const shopIds = formData.getAll("shopId").map(String);
 const roleIds = formData.getAll("roleId").map(String);
 if (shopIds.length === 0 || shopIds.length !== roleIds.length || shopIds.some((id) => !id) || roleIds.some((id) => !id)) {
  return null;
 }
 return shopIds.map((shopId, i) => ({ shopId, roleId: roleIds[i] }));
}

export async function createUser(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireAccess(MODULE.USERS, ACCESS.WRITE);
 const loginName = field(formData,"loginName");
 const displayName = field(formData,"displayName");
 const password = field(formData,"password");
 if (!loginName || !password) return { status:"error", message:"Login name and password are required." };
 const pwErr = policyError(password, loginName);
 if (pwErr) return { status:"error", message: pwErr };

 const assignments = assignmentsFrom(formData);
 if (!assignments) return { status:"error", message:"Choose a shop and role for each assignment." };
 if (!session.isSuperAdmin && assignments.some((a) => a.shopId !== session.shopId)) {
  return { status:"error", message:"You can only assign users to your own shop." };
 }

 const passwordHash = await hash(password, 12);
 const result = await createUserWithShops({ loginName, displayName, passwordHash, assignments });

 revalidatePath("/users");
 revalidatePath("/settings");
 if (!result.ok) {
  const message =
  result.code ==="duplicate_name" ?"That login name is already in use."
  : result.code ==="bad_assignment" ?"Choose a valid shop and role for each assignment."
  : result.code ==="password_required" ?"Password is required."
  :"User could not be created.";
  return { status:"error", message };
 }
 redirect(`/users?flash=${encodeURIComponent("User created")}`);
}

export async function updateUser(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 await requireSuperAdmin();
 const userId = field(formData,"userId");
 const loginName = field(formData,"loginName");
 const displayName = field(formData,"displayName");
 const password = field(formData,"password");
 const isActive = formData.get("isActive") === "true";
 const assignments = assignmentsFrom(formData);

 if (!userId || !loginName) return { status:"error", message:"Login name is required." };
 if (!assignments) return { status:"error", message:"Choose a shop and role for each assignment." };
 if (password) {
  const pwErr = policyError(password, loginName);
  if (pwErr) return { status:"error", message: pwErr };
 }

 const passwordHash = password ? await hash(password, 12) : null;
 const result = await updateUserWithShops({ userId, loginName, displayName, passwordHash, isActive, assignments });

 revalidatePath("/users");
 revalidatePath("/settings");
 if (!result.ok) {
  const message =
  result.code ==="duplicate_name" ?"That login name is already in use."
  : result.code ==="bad_assignment" ?"Choose a valid shop and role for each assignment."
  : result.code ==="name_required" ?"Login name is required."
  :"User could not be updated.";
  return { status:"error", message };
 }
 redirect(`/users?flash=${encodeURIComponent("User updated")}`);
}

export async function toggleUserActive(userId: string, active: boolean) {
 const session = await requireAccess(MODULE.USERS, ACCESS.WRITE);
 if (!session.isSuperAdmin) {
  const userShops = await listUserShops(userId);
  if (!userShops.some((shop) => shop.shop_id === session.shopId)) {
   redirect(`/users?error=${encodeURIComponent("That user is not in your shop.")}`);
  }
 }
 await toggleProc(userId, active);
 revalidatePath("/users");
 revalidatePath("/settings");
 redirect(`/users?flash=${encodeURIComponent(active ?"User activated" :"User deactivated")}`);
}
