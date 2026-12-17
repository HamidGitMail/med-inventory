"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { requireSuperAdmin } from"@/lib/auth";
import type { SimpleFormState } from"@/lib/form-state";
import { deleteRole as deleteRoleProc, listShops, saveRole as saveRoleProc, saveRoleAccess as saveRoleAccessProc } from"@/lib/procedures";
import { field } from"@/lib/validation";

/** Super admins can configure any shop, so honour the selected shop on the form. */
async function targetShop(formData: FormData, fallback: string) {
 const requested = field(formData,"shopId") || fallback;
 const shops = await listShops();
 return shops.some((shop) => shop.id === requested) ? requested : fallback;
}

export async function saveRole(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireSuperAdmin();
 const id = field(formData,"id") || null;
 const name = field(formData,"name");
 const description = field(formData,"description");
 if (!name) return { status:"error", message:"Role name is required." };

 const shopId = await targetShop(formData, session.shopId);
 const result = await saveRoleProc(shopId, id, name, description);
 revalidatePath("/roles");
 if (!result.ok) {
 const msg = result.code === "duplicate_name" ? "A role with that name already exists." : "Role could not be saved.";
 return { status:"error", message: msg };
 }
 redirect(`/roles?shopId=${shopId}&flash=${encodeURIComponent(id ? "Role updated" : "Role created")}`);
}

export async function deleteRole(roleId: string, formData: FormData) {
 const session = await requireSuperAdmin();
 const shopId = await targetShop(formData, session.shopId);
 const result = await deleteRoleProc(shopId, roleId);
 revalidatePath("/roles");
 if (!result.ok) {
 const msg = result.code === "system_role" ? "System roles cannot be deleted." : result.code === "has_users" ? "Remove all users from this role first." : "Role could not be deleted.";
 redirect(`/roles?shopId=${shopId}&error=${encodeURIComponent(msg)}`);
 }
 redirect(`/roles?shopId=${shopId}&flash=${encodeURIComponent("Role deleted")}`);
}

export async function saveAccessGridAction(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 await saveAccessGrid(formData);
 return { status: "idle" };
}

export async function saveAccessGrid(formData: FormData) {
 const session = await requireSuperAdmin();
 const shopId = await targetShop(formData, session.shopId);
 const roleId = field(formData,"roleId");
 if (!roleId) return;

 // Collect all module names from hidden markers
 const moduleNames = new Set<string>();
 for (const key of formData.keys()) {
 if (key.startsWith("m__")) moduleNames.add(key.slice(3));
 }

 const access: Record<string, number> = {};
 for (const mod of moduleNames) {
 let bits = 0;
 if (formData.get(`r__${mod}`) === "on") bits |= 1;
 if (formData.get(`w__${mod}`) === "on") bits |= 2;
 if (formData.get(`d__${mod}`) === "on") bits |= 4;
 access[mod] = bits;
 }

 await saveRoleAccessProc(roleId, access);
 revalidatePath("/roles");
 redirect(`/roles?shopId=${shopId}&id=${roleId}&flash=${encodeURIComponent("Permissions saved")}`);
}
