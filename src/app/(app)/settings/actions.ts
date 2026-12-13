"use server";
import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireCapability } from "@/lib/auth";
import type { SimpleFormState } from "@/lib/form-state";
import {
  changeId as changeIdProc,
  deleteUser as delUser,
  listGroups,
  listItems,
  listAccounts,
  restoreShop,
  saveAccount as saveAccountProc,
  saveGlobalSetting,
  saveItem as saveItemProc,
  saveSettings as saveShop,
  saveShopLogo,
  saveUser as saveUserProc,
  upsertStock,
} from "@/lib/procedures";
import { recordsFromCsv } from "@/lib/csv";
import { field } from "@/lib/validation";

export async function saveSettings(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireCapability("manage");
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
  const session = await requireCapability("owner");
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
  const session = await requireCapability("owner");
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
  const session = await requireCapability("manage");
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

function num(value: string | undefined) {
  if (value === undefined || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function uploadedText(formData: FormData, key: string) {
  const file = formData.get(key);
  return file instanceof File && file.size > 0 ? file.text() : Promise.resolve(null);
}

export async function uploadShopLogo(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireCapability("manage");
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) return { status: "error", message: "Choose a PNG or JPEG image." };
  if (file.size > 1024 * 1024) return { status: "error", message: "The logo must be 1 MB or smaller." };

  const bytes = Buffer.from(await file.arrayBuffer());
  const isPng = bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const isJpeg = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (!isPng && !isJpeg) return { status: "error", message: "The logo must be a PNG or JPEG image." };

  const result = await saveShopLogo(session.shopId, bytes);
  if (!result.ok) return { status: "error", message: "The logo could not be saved." };
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  redirect(`/settings?tab=shop&flash=${encodeURIComponent("Logo saved")}`);
}

export async function restoreBackup(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireCapability("owner");
  if (field(formData, "confirm") !== "RESTORE") {
    return { status: "error", message: "Type RESTORE to confirm. The backup replaces everything in this shop." };
  }
  const text = await uploadedText(formData, "backup");
  if (text === null) return { status: "error", message: "Choose a backup file to restore." };

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { status: "error", message: "That file is not a valid backup." };
  }

  const result = await restoreShop(session.shopId, data);
  if (!result.ok) {
    return {
      status: "error",
      message:
        result.code === "bad_backup"
          ? "That file is not a HissaabBook backup for this shop."
          : "The backup could not be restored.",
    };
  }
  revalidatePath("/", "layout");
  redirect(`/settings?tab=backup&flash=${encodeURIComponent("Backup restored")}`);
}

function importMessage(kind: string, saved: number, skipped: string[]) {
  const detail = skipped.length > 0 ? ` ${skipped.length} row(s) skipped. ${skipped.slice(0, 3).join(" ")}` : "";
  return `${saved} ${kind} imported.${detail}`;
}

export async function importItems(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireCapability("manage");
  const text = await uploadedText(formData, "file");
  if (text === null) return { status: "error", message: "Choose a CSV file to import." };

  const groups = await listGroups(session.shopId);
  let saved = 0;
  const skipped: string[] = [];

  for (const [index, row] of recordsFromCsv(text).entries()) {
    const line = index + 2;
    const name = row.name ?? "";
    if (!name) {
      skipped.push(`Row ${line}: name is missing.`);
      continue;
    }

    const existing = (await listItems(session.shopId, name)).find(
      (item) => item.name.toLowerCase() === name.toLowerCase()
    );
    const groupName = (row.group ?? "").toUpperCase();
    const groupId = groups.find((group) => group.domain === "ITEM" && group.name.toUpperCase() === groupName)?.id ?? "";

    const result = await saveItemProc({
      shopId: session.shopId,
      id: existing?.id ?? null,
      name,
      pack: row.pack ?? "",
      location: row.location ?? "",
      manufacturer: row.manufacturer ?? "",
      description: row.description ?? "",
      groupId,
      barcode: row.barcode ?? "",
      reorderLevel: num(row.reorder_level),
    });
    if (!result.ok) {
      skipped.push(`Row ${line}: ${result.code === "duplicate_barcode" ? "barcode already used" : "could not be saved"}.`);
      continue;
    }
    saved++;

    const qty = num(row.qty) ?? 0;
    const units = num(row.units) ?? 0;
    if (qty > 0 || units > 0) {
      await upsertStock({
        shopId: session.shopId,
        itemName: name,
        pack: row.pack ?? "",
        batch: (row.batch ?? "").toUpperCase(),
        qty,
        units: Math.round(units),
        mrp: num(row.mrp),
        expDate: row.exp_date || null,
      });
    }
  }

  revalidatePath("/items");
  revalidatePath("/stock");
  redirect(`/settings?tab=import&flash=${encodeURIComponent(importMessage("items", saved, skipped))}`);
}

export async function importAccounts(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireCapability("manage");
  const text = await uploadedText(formData, "file");
  if (text === null) return { status: "error", message: "Choose a CSV file to import." };

  const groups = await listGroups(session.shopId);
  // One account lookup for the whole file instead of one query per row.
  const existingAccountIds = new Map(
    (await listAccounts(session.shopId, "all", "")).map(
      (account) => [account.code.toUpperCase(), account.id] as const
    )
  );
  let saved = 0;
  const skipped: string[] = [];

  for (const [index, row] of recordsFromCsv(text).entries()) {
    const line = index + 2;
    const firstName = row.first_name ?? "";
    const lastName = row.last_name ?? "";
    if (!firstName || !lastName) {
      skipped.push(`Row ${line}: first and last name are required.`);
      continue;
    }

    const type = (row.type ?? "").toUpperCase().startsWith("D") ? "DISTRIBUTOR" : "CUSTOMER";
    const groupName = (row.group ?? "").toUpperCase();
    const groupId = groups.find((group) => group.domain === type && group.name.toUpperCase() === groupName)?.id ?? "";
    const code = row.code ?? "";
    const existingId = code ? existingAccountIds.get(code.toUpperCase()) : undefined;
    const statusName = (row.status ?? "").toUpperCase();

    const result = await saveAccountProc({
      shopId: session.shopId,
      id: existingId ?? null,
      type,
      code,
      salutation: row.salutation ?? "",
      firstName,
      middleName: row.middle_name ?? "",
      lastName,
      parent: row.parent ?? "",
      groupId,
      status: statusName === "INACTIVE" ? 2 : statusName === "CLOSED" ? 3 : 1,
      phone: row.phone ?? "",
      mobile: row.mobile ?? "",
      email: row.email ?? "",
      website: row.website ?? "",
      address1: row.address1 ?? "",
      city: row.city ?? "",
      state: row.state ?? "",
      zip: row.zip ?? "",
      memo: row.memo ?? "",
      openingBalance: Math.max(num(row.opening_balance) ?? 0, 0),
      licenseNumber: row.licence ?? row.license ?? "",
      gstTinNumber: row.gstin ?? "",
      cstNumber: row.cst ?? "",
      creditDays: Math.max(Math.round(num(row.credit_days) ?? 0), 0),
      openingDate: row.opening_date || null,
    });
    if (!result.ok) {
      skipped.push(`Row ${line}: ${result.code === "duplicate_code" ? "account code already used" : "could not be saved"}.`);
      continue;
    }
    if (!existingId && code && result.id) {
      // Later rows in the same file update this account instead of inserting a duplicate.
      existingAccountIds.set(code.toUpperCase(), result.id);
    }
    saved++;
  }

  revalidatePath("/accounts");
  redirect(`/settings?tab=import&flash=${encodeURIComponent(importMessage("accounts", saved, skipped))}`);
}

export async function saveGlobalSettings(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  const session = await requireCapability("manage");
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
