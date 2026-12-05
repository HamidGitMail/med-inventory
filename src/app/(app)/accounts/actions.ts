"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { accountStatusValue } from "@/lib/accounts";
import type { SimpleFormState } from "@/lib/form-state";
import { requireSession } from "@/lib/auth";
import {
  deleteAccount as deleteAccountProcedure,
  saveAccount as saveAccountProcedure,
  saveAccountContacts as saveAccountContactsProcedure,
  saveAccountItems as saveAccountItemsProcedure,
} from "@/lib/procedures";
import { accountSchema, field, issuesToErrors } from "@/lib/validation";

export type FormState = {
  status: "idle" | "error";
  message?: string;
  errors?: Record<string, string[]>;
};

const idle: FormState = { status: "idle" };

export async function saveAccount(
  _prev: FormState = idle,
  formData: FormData
): Promise<FormState> {
  const session = await requireSession();

  const parsed = accountSchema.safeParse({
    id: field(formData, "id") || undefined,
    type: field(formData, "type"),
    code: field(formData, "code"),
    salutation: field(formData, "salutation"),
    firstName: field(formData, "firstName"),
    middleName: field(formData, "middleName"),
    lastName: field(formData, "lastName"),
    parent: field(formData, "parent"),
    groupId: field(formData, "groupId"),
    status: field(formData, "status"),
    phone: field(formData, "phone"),
    mobile: field(formData, "mobile"),
    email: field(formData, "email"),
    website: field(formData, "website"),
    address1: field(formData, "address1"),
    city: field(formData, "city"),
    state: field(formData, "state"),
    zip: field(formData, "zip"),
    memo: field(formData, "memo"),
    openingBalance: field(formData, "openingBalance") || "0",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the fields below.",
      errors: issuesToErrors(parsed.error.issues),
    };
  }

  const input = parsed.data;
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
  });

  if (!result.ok) {
    if (result.code === "duplicate_code") {
      return {
        status: "error",
        message: "That account code is already in use.",
        errors: { code: ["That account code is already in use."] },
      };
    }
    if (result.code === "not_found") {
      return { status: "error", message: "That account no longer exists." };
    }
    return { status: "error", message: "The account could not be saved." };
  }

  const accountId = input.id ?? result.id;
  if (accountId) {
    await saveAccountContactsProcedure(session.shopId, accountId, {
      home: field(formData, "home"),
      work: field(formData, "workContact"),
      fax: field(formData, "fax"),
      skype: field(formData, "skype"),
      facebook: field(formData, "facebook"),
    });
  }

  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  redirect(
    `/accounts?flash=${encodeURIComponent(input.id ? "Account updated" : "Account added")}`
  );
}

/** Legacy rule: an account with invoices or bills attached cannot be deleted. */
export async function deleteAccount(id: string) {
  const session = await requireSession();
  const result = await deleteAccountProcedure(session.shopId, id);

  if (!result.ok) {
    let message = "The account could not be deleted.";
    if (result.code === "not_found") {
      message = "That account no longer exists.";
    } else if (result.code === "in_use") {
      const invoices = result.invoices ?? 0;
      const bills = result.bills ?? 0;
      message =
        invoices > 0
          ? `${result.account_code} has ${invoices} invoice(s) attached. Delete or settle them first.`
          : `${result.account_code} has ${bills} bill(s) attached. Delete or settle them first.`;
    }
    redirect(`/accounts?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  redirect("/accounts?flash=Account%20deleted");
}

export async function saveAccountItems(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireSession();
  const accountId = field(formData, "accountId");
  const items = formData.getAll("items").map((value) => String(value));
  const result = await saveAccountItemsProcedure(session.shopId, accountId, items);

  if (!result.ok) {
    return {
      status: "error",
      message: result.code === "not_found" ? "That account no longer exists." : "The item list could not be saved.",
    };
  }

  revalidatePath("/invoices");
  revalidatePath("/bills");
  redirect(`/accounts?items=${encodeURIComponent(accountId)}&flash=${encodeURIComponent("Allowed items saved")}`);
}
