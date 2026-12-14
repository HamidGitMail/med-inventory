import "server-only";

import {
  listAccounts,
  listGroups,
  listItems,
  saveAccount as saveAccountProc,
  saveItem as saveItemProc,
  upsertStock,
} from "@/lib/procedures";

export type ImportResult = {
  saved: number;
  skipped: string[];
};

export type ProgressCallback = (processed: number, success: number, failed: number) => Promise<void>;

function num(value: string | undefined) {
  if (value === undefined || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function importItemRecords(
  shopId: string,
  records: Record<string, string>[],
  onProgress?: ProgressCallback
): Promise<ImportResult> {
  const groups = await listGroups(shopId);
  let saved = 0;
  const skipped: string[] = [];

  for (const [index, row] of records.entries()) {
    const line = index + 2;
    const name = row.name ?? "";
    if (!name) {
      skipped.push(`Row ${line}: name is missing.`);
      if (onProgress) await onProgress(index + 1, saved, skipped.length);
      continue;
    }

    const existing = (await listItems(shopId, name)).find(
      (item) => item.name.toLowerCase() === name.toLowerCase()
    );
    const groupName = (row.group ?? "").toUpperCase();
    const groupId = groups.find((group) => group.domain === "ITEM" && group.name.toUpperCase() === groupName)?.id ?? "";

    const result = await saveItemProc({
      shopId,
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
      if (onProgress) await onProgress(index + 1, saved, skipped.length);
      continue;
    }
    saved++;

    const qty = num(row.qty) ?? 0;
    const units = num(row.units) ?? 0;
    if (qty > 0 || units > 0) {
      await upsertStock({
        shopId,
        itemName: name,
        pack: row.pack ?? "",
        batch: (row.batch ?? "").toUpperCase(),
        qty,
        units: Math.round(units),
        mrp: num(row.mrp),
        expDate: row.exp_date || null,
      });
    }

    if (onProgress) await onProgress(index + 1, saved, skipped.length);
  }

  return { saved, skipped };
}

export async function importAccountRecords(
  shopId: string,
  records: Record<string, string>[],
  onProgress?: ProgressCallback
): Promise<ImportResult> {
  const groups = await listGroups(shopId);
  const existingAccountIds = new Map(
    (await listAccounts(shopId, "all", "")).map(
      (account) => [account.code.toUpperCase(), account.id] as const
    )
  );
  let saved = 0;
  const skipped: string[] = [];

  for (const [index, row] of records.entries()) {
    const line = index + 2;
    const firstName = row.first_name ?? "";
    const lastName = row.last_name ?? "";
    if (!firstName || !lastName) {
      skipped.push(`Row ${line}: first and last name are required.`);
      if (onProgress) await onProgress(index + 1, saved, skipped.length);
      continue;
    }

    const type = (row.type ?? "").toUpperCase().startsWith("D") ? "DISTRIBUTOR" : "CUSTOMER";
    const groupName = (row.group ?? "").toUpperCase();
    const groupId = groups.find((group) => group.domain === type && group.name.toUpperCase() === groupName)?.id ?? "";
    const code = row.code ?? "";
    const existingId = code ? existingAccountIds.get(code.toUpperCase()) : undefined;
    const statusName = (row.status ?? "").toUpperCase();

    const result = await saveAccountProc({
      shopId,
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
      if (onProgress) await onProgress(index + 1, saved, skipped.length);
      continue;
    }
    if (!existingId && code && result.id) {
      existingAccountIds.set(code.toUpperCase(), result.id);
    }
    saved++;

    if (onProgress) await onProgress(index + 1, saved, skipped.length);
  }

  return { saved, skipped };
}
