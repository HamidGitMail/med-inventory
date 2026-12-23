"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { accountStatusValue } from"@/lib/accounts";
import type { SimpleFormState } from"@/lib/form-state";
import { requireAccess, requireSession } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import {
 deleteAccount as deleteAccountProcedure,
 listAccounts,
 saveAccount as saveAccountProcedure,
 saveAccountContacts as saveAccountContactsProcedure,
 saveAccountItems as saveAccountItemsProcedure,
} from"@/lib/procedures";
import { accountSchema, field, issuesToErrors, normalizeEmail, normalizePhone } from"@/lib/validation";

export type FormState = {
 status:"idle" |"error";
 message?: string;
 errors?: Record<string, string[]>;
};

const idle: FormState = { status:"idle" };

export async function saveAccount(
 _prev: FormState = idle,
 formData: FormData
): Promise<FormState> {
 const session = await requireSession();

 const parsed = accountSchema.safeParse({
 id: field(formData,"id") || undefined,
 type: field(formData,"type"),
 code: field(formData,"code"),
 salutation: field(formData,"salutation"),
 firstName: field(formData,"firstName"),
 middleName: "",
 lastName: "",
 parent: field(formData,"parent"),
 groupId: field(formData,"groupId"),
 status: field(formData,"status"),
 phone: field(formData,"phone"),
 mobile: field(formData,"mobile"),
 email: field(formData,"email"),
 website: field(formData,"website"),
 address1: field(formData,"address1"),
 city: field(formData,"city"),
 state: field(formData,"state"),
 zip: field(formData,"zip"),
 memo: field(formData,"memo"),
 openingBalance: field(formData,"openingBalance") ||"0",
 licenseNumber: field(formData,"licenseNumber"),
 gstTinNumber: field(formData,"gstTinNumber"),
 cstNumber: field(formData,"cstNumber"),
 stateCode: field(formData,"stateCode"),
 creditDays: field(formData,"creditDays") ||"0",
 openingDate: field(formData,"openingDate"),
 });

 if (!parsed.success) {
 return {
 status:"error",
 message:"Please fix the fields below.",
 errors: issuesToErrors(parsed.error.issues),
 };
 }

 const input = parsed.data;

 const existingAccounts = await listAccounts(session.shopId,"all","");
 const phone = normalizePhone(input.phone);
 const mobile = normalizePhone(input.mobile);
 const email = normalizeEmail(input.email);
 const others = existingAccounts.filter((row) => row.id !== input.id);
 const usedPhones = new Set(
 others.flatMap((row) =>
 [normalizePhone(row.phone ?? ""), normalizePhone(row.mobile ?? "")].filter(Boolean)
 )
 );
 const usedEmails = new Set(
 others.map((row) => normalizeEmail(row.email ??"")).filter(Boolean)
 );
 const duplicatePhone = Boolean((phone && usedPhones.has(phone)) || (mobile && usedPhones.has(mobile)));
 const duplicateEmail = Boolean(email && usedEmails.has(email));

 if (duplicatePhone || duplicateEmail) {
 const errors: Record<string,string[]> = {};
 if (phone && usedPhones.has(phone)) errors.phone = ["Another account already uses this phone number."];
 if (mobile && usedPhones.has(mobile)) errors.mobile = ["Another account already uses this phone number."];
 if (duplicateEmail) errors.email = ["Another account already uses this email address."];
 return {
 status:"error",
 message:"Another account already uses those contact details.",
 errors,
 };
 }

 const result = await saveAccountProcedure({
 shopId: session.shopId,
 id: input.id,
 type: input.type,
 code: input.code,
 salutation: input.salutation,
 firstName: input.firstName,
 middleName: input.middleName,
 lastName: input.lastName,
 parent: input.parent,
 groupId: input.groupId,
 status: accountStatusValue[input.status],
 phone: input.phone,
 mobile: input.mobile,
 email: input.email,
 website: input.website,
 address1: input.address1,
 city: input.city,
 state: input.state,
 zip: input.zip,
 memo: input.memo,
 openingBalance: input.openingBalance,
 licenseNumber: input.licenseNumber,
 gstTinNumber: input.gstTinNumber,
 cstNumber: input.cstNumber,
 stateCode: input.stateCode,
 creditDays: input.creditDays,
 openingDate: input.openingDate || null,
 });

 if (!result.ok) {
 if (result.code ==="name_required") {
 return { status:"error", message:"Account name is required.", errors: { firstName: ["Name is required."] } };
 }
 if (result.code ==="duplicate_code") {
 return {
 status:"error",
 message:"That account code is already in use.",
 errors: { code: ["That account code is already in use."] },
 };
 }
 if (result.code ==="not_found") {
 return { status:"error", message:"That account no longer exists." };
 }
 if (result.code ==="opening_in_use") {
 return {
 status:"error",
 message:
"The opening cannot go below the retainer or credit already used. Refund or apply it first, then try again.",
 errors: {
 openingBalance: ["This opening has already been used and cannot be reduced."],
 },
 };
 }
 return { status:"error", message:"The account could not be saved." };
 }

 const accountId = input.id ?? result.id;
 if (accountId) {
 await saveAccountContactsProcedure(session.shopId, accountId, {
 home: field(formData,"home"),
 work: field(formData,"workContact"),
 fax: field(formData,"fax"),
 skype: field(formData,"skype"),
 facebook: field(formData,"facebook"),
 });
 }

 revalidatePath("/accounts");
 revalidatePath("/dashboard");
 redirect(
 `/accounts?flash=${encodeURIComponent(input.id ?"Account updated" :"Account added")}`
 );
}

/** Legacy rule: an account with invoices or bills attached cannot be deleted. */
export async function deleteAccount(id: string) {
 const session = await requireAccess(MODULE.ACCOUNTS, ACCESS.DELETE);
 const result = await deleteAccountProcedure(session.shopId, id);

 if (!result.ok) {
 let message ="The account could not be deleted.";
 if (result.code ==="not_found") {
 message ="That account no longer exists.";
 } else if (result.code ==="in_use") {
 const attached = [
 result.invoices ? `${result.invoices} invoice(s)` : null,
 result.bills ? `${result.bills} bill(s)` : null,
 result.receipts ? `${result.receipts} payment(s)` : null,
 result.credit_notes ? `${result.credit_notes} credit note(s)` : null,
 ].filter(Boolean);
 message = `${result.account_code} has ${attached.join(",")} on record. Accounts with history cannot be deleted.`;
 } else if (result.code ==="balance_held") {
 const held = Number(result.retainer ?? 0) + Number(result.credit ?? 0);
 message = `${result.account_code} still holds ${held.toFixed(2)} of retainer or credit. Refund or apply it before deleting.`;
 }
 redirect(`/accounts?error=${encodeURIComponent(message)}`);
 }

 revalidatePath("/accounts");
 revalidatePath("/dashboard");
 redirect("/accounts?flash=Account%20deleted");
}

export async function saveAccountItems(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireSession();
 const accountId = field(formData,"accountId");
 const items = formData.getAll("items").map((value) => String(value));
 const result = await saveAccountItemsProcedure(session.shopId, accountId, items);

 if (!result.ok) {
 return {
 status:"error",
 message: result.code ==="not_found" ?"That account no longer exists." :"The item list could not be saved.",
 };
 }

 revalidatePath("/invoices");
 revalidatePath("/bills");
 redirect(`/accounts?items=${encodeURIComponent(accountId)}&flash=${encodeURIComponent("Allowed items saved")}`);
}
