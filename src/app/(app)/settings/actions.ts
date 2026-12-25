"use server";
import { hash } from"bcryptjs";
import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import type { SimpleFormState } from"@/lib/form-state";
import { policyError } from"@/lib/password-policy";
import {
 changeId as changeIdProc,
 deleteUser as delUser,
 restoreShop,
 saveCustomLabel,
 saveGlobalSetting,
 saveSettings as saveShop,
 saveShopLogo,
 saveUser as saveUserProc,
 toggleUserActive as toggleProc,
} from"@/lib/procedures";
import { field } from"@/lib/validation";

export async function saveSettings(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireAccess(MODULE.SETTINGS, ACCESS.WRITE);
 const result = await saveShop({
 shopId: session.shopId,
 name: field(formData,"name"),
 address: field(formData,"address"),
 city: field(formData,"city"),
 state: field(formData,"state"),
 phone: field(formData,"phone"),
 email: field(formData,"email"),
 pin: field(formData,"pin"),
 greeting: field(formData,"greeting"),
 license_number: field(formData,"licenseNumber"),
 gst_tin_number: field(formData,"gstTinNumber"),
 cst_number: field(formData,"cstNumber"),
 state_code: field(formData,"stateCode"),
 website: field(formData,"website"),
 });
 if (!result.ok) return { status:"error", message:"Settings could not be saved." };
 revalidatePath("/settings");
 revalidatePath("/dashboard");
 redirect("/settings?flash=Settings%20saved");
}

export async function saveUser(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireAccess(MODULE.USERS, ACCESS.WRITE);
 const password = field(formData,"password");
 const id = field(formData,"id") || null;
 if (!id && !password) return { status:"error", message:"Password is required for a new user." };
 if (password) {
 const pwErr = policyError(password, field(formData,"loginName"));
 if (pwErr) return { status:"error", message: pwErr };
 }
 const passwordHash = password ? await hash(password, 12) : null;
 const result = await saveUserProc({
 shopId: session.shopId,
 id,
 loginName: field(formData,"loginName"),
 displayName: field(formData,"displayName"),
 roleId: field(formData,"roleId"),
 passwordHash,
 });
 revalidatePath("/settings");
 if (!result.ok) {
 const message =
 result.code ==="duplicate_name"
 ?"That user is already in this shop."
 : result.code ==="password_required"
 ?"Password is required for a new user."
 :"User could not be saved.";
 return { status:"error", message };
 }
 const flash = id ?"User updated" : result.linked ?"Existing user linked to this shop" :"User added";
 redirect(`/settings?tab=users&flash=${encodeURIComponent(flash)}`);
}

export async function toggleUserActive(userId: string, active: boolean) {
 await requireAccess(MODULE.USERS, ACCESS.WRITE);
 await toggleProc(userId, active);
 revalidatePath("/settings");
 redirect(`/settings?tab=users&flash=${encodeURIComponent(active ?"User activated" :"User deactivated")}`);
}

export async function deleteUser(id: string) {
 const session = await requireAccess(MODULE.USERS, ACCESS.DELETE);
 const result = await delUser(session.shopId, id);
 revalidatePath("/settings");
 if (!result.ok) redirect(`/settings?tab=users&error=${encodeURIComponent(result.code ==="in_use" ?"You cannot delete the last user" :"User could not be deleted")}`);
 redirect("/settings?tab=users&flash=User%20deleted");
}

const changeIdMessages: Record<string, string> = {
 duplicate:"That ID is already in use.",
 not_found:"No record has that ID.",
 opening_document:"Opening balance documents cannot be renamed.",
 bad_number:"Invoice numbers must be positive whole numbers.",
 same_value:"The new ID is the same as the old one.",
 name_required:"Enter both the old and the new ID.",
 bad_type:"Choose what to change.",
};

export async function changeIdRecord(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireAccess(MODULE.SETTINGS, ACCESS.WRITE);
 const result = await changeIdProc(
 session.shopId,
 field(formData,"kind"),
 field(formData,"oldValue"),
 field(formData,"newValue")
 );
 if (!result.ok) {
 return { status:"error", message: changeIdMessages[result.code ??""] ??"The ID could not be changed." };
 }
 revalidatePath("/accounts");
 revalidatePath("/bills");
 revalidatePath("/invoices");
 revalidatePath("/items");
 revalidatePath("/stock");
 redirect("/settings?tab=change-id&flash=ID%20changed");
}

function uploadedText(formData: FormData, key: string) {
 const file = formData.get(key);
 return file instanceof File && file.size > 0 ? file.text() : Promise.resolve(null);
}

export async function uploadShopLogo(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireAccess(MODULE.SETTINGS, ACCESS.WRITE);
 const file = formData.get("logo");
 if (!(file instanceof File) || file.size === 0) return { status:"error", message:"Choose a PNG or JPEG image." };
 if (file.size > 1024 * 1024) return { status:"error", message:"The logo must be 1 MB or smaller." };

 const bytes = Buffer.from(await file.arrayBuffer());
 const isPng = bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
 const isJpeg = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
 if (!isPng && !isJpeg) return { status:"error", message:"The logo must be a PNG or JPEG image." };

 const result = await saveShopLogo(session.shopId, bytes);
 if (!result.ok) return { status:"error", message:"The logo could not be saved." };
 revalidatePath("/settings");
 revalidatePath("/dashboard");
 redirect(`/settings?tab=shop&flash=${encodeURIComponent("Logo saved")}`);
}

export async function restoreBackup(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireAccess(MODULE.SETTINGS, ACCESS.DELETE);
 if (field(formData,"confirm") !=="RESTORE") {
 return { status:"error", message:"Type RESTORE to confirm. The backup replaces everything in this shop." };
 }
 const text = await uploadedText(formData,"backup");
 if (text === null) return { status:"error", message:"Choose a backup file to restore." };

 let data: unknown;
 try {
 data = JSON.parse(text);
 } catch {
 return { status:"error", message:"That file is not a valid backup." };
 }

 const result = await restoreShop(session.shopId, data);
 if (!result.ok) {
 return {
 status:"error",
 message:
 result.code ==="bad_backup"
 ?"That file is not a HissaabBook backup for this shop."
 :"The backup could not be restored.",
 };
 }
 revalidatePath("/","layout");
 redirect(`/settings?tab=backup&flash=${encodeURIComponent("Backup restored")}`);
}

export async function saveGlobalSettings(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireAccess(MODULE.SETTINGS, ACCESS.WRITE);
 const tabName = field(formData,"tabName") ||"General";
 const entries = Array.from(formData.entries())
 .filter(([k, v]) => k.startsWith("gs__") && typeof v ==="string")
 .map(([k, v]) => ({ name: k.slice(4), value: String(v) }));
 for (const entry of entries) {
 const result = await saveGlobalSetting(session.shopId, entry.name, entry.value, tabName);
 if (!result.ok) return { status:"error", message: `Could not save ${entry.name}.` };
 }
 revalidatePath("/settings");
 redirect(`/settings?tab=global&flash=${encodeURIComponent("Global settings saved")}`);
}

const LABEL_KEYS = ["ITEM","CODE","MARKUP","MARKUPAMOUNT","HSNCODE"] as const;

export async function saveLabels(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireAccess(MODULE.LABELS, ACCESS.WRITE);
 for (const key of LABEL_KEYS) {
 const id = field(formData, `id_${key}`) || null;
 const value = field(formData, `val_${key}`);
 await saveCustomLabel({ shopId: session.shopId, id, key, value });
 }
 revalidatePath("/settings");
 redirect("/settings?tab=labels&flash=Labels%20saved");
}
