"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { requireAccess, requireSession } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import {
 deleteGroup as deleteGroupProcedure,
 saveGroup as saveGroupProcedure,
} from"@/lib/procedures";
import { field, groupSchema, issuesToErrors } from"@/lib/validation";

export type FormState = {
 status:"idle" |"error";
 message?: string;
 errors?: Record<string, string[]>;
};

const idle: FormState = { status:"idle" };

export async function saveGroup(
 _prev: FormState = idle,
 formData: FormData
): Promise<FormState> {
 const session = await requireSession();

 const parsed = groupSchema.safeParse({
 id: field(formData,"id") || undefined,
 name: field(formData,"name"),
 description: field(formData,"description"),
 domain: field(formData,"domain"),
 });

 if (!parsed.success) {
 return {
 status:"error",
 message:"Please fix the fields below.",
 errors: issuesToErrors(parsed.error.issues),
 };
 }

 const input = parsed.data;
 const result = await saveGroupProcedure({
 shopId: session.shopId,
 id: input.id,
 name: input.name,
 description: input.description,
 domain: input.domain,
 });

 if (!result.ok) {
 if (result.code ==="duplicate_name") {
 return {
 status:"error",
 message:"A group with that name already exists for this type.",
 errors: { name: ["That name is already used for this group type."] },
 };
 }
 if (result.code ==="not_found") {
 return { status:"error", message:"That group no longer exists." };
 }
 return { status:"error", message:"The group could not be saved." };
 }

 revalidatePath("/groups");
 revalidatePath("/items");
 revalidatePath("/accounts");
 redirect(
 `/groups?flash=${encodeURIComponent(input.id ?"Group updated" :"Group added")}`
 );
}

export async function deleteGroup(id: string) {
 const session = await requireAccess(MODULE.GROUPS, ACCESS.DELETE);
 const result = await deleteGroupProcedure(session.shopId, id);
 if (!result.ok && result.code === "system_group") {
  redirect("/groups?flash=" + encodeURIComponent("System groups cannot be deleted."));
 }
 revalidatePath("/groups");
 revalidatePath("/items");
 revalidatePath("/accounts");
 redirect("/groups?flash=Group%20deleted");
}
