"use server";

import { revalidatePath } from "next/cache";
import { accountDisplayName } from "@/lib/accounts";
import { requireShopSession } from "@/lib/auth";
import {
  listAccounts,
  nextAccountCodes,
  saveAccount as saveAccountProcedure,
  saveItem as saveItemProcedure,
} from "@/lib/procedures";

export type QuickAddResult = { ok: true; id: string; name: string; code?: string } | { ok: false; message: string };

export async function getNextAccountCode(type: "CUSTOMER" | "DISTRIBUTOR"): Promise<string> {
  const session = await requireShopSession();
  const codes = await nextAccountCodes(session.shopId);
  return type === "CUSTOMER" ? codes.customer : codes.distributor;
}

export async function searchAccounts(kind: "customer" | "distributor" | "all", query: string): Promise<{ id: string; name: string; code: string }[]> {
  const session = await requireShopSession();
  const rows = await listAccounts(session.shopId, kind, query);
  return rows.slice(0, 50).map((r) => ({ id: r.id, name: accountDisplayName({ salutation: r.salutation, firstName: r.first_name, middleName: r.middle_name, lastName: r.last_name, parent: r.parent }), code: r.code }));
}

export async function quickAddAccount(data: {
  type: "CUSTOMER" | "DISTRIBUTOR";
  name: string;
  phone: string;
}): Promise<QuickAddResult> {
  const session = await requireShopSession();
  if (!data.name.trim()) return { ok: false, message: "Name is required." };

  const result = await saveAccountProcedure({
    shopId: session.shopId,
    id: null,
    type: data.type,
    code: "",
    salutation: "",
    firstName: data.name.trim(),
    middleName: "",
    lastName: "",
    parent: "",
    groupId: "",
    status: 1,
    phone: data.phone.trim(),
    mobile: "",
    email: "",
    website: "",
    address1: "",
    city: "",
    state: "",
    zip: "",
    memo: "",
    openingBalance: 0,
    licenseNumber: "",
    gstTinNumber: "",
    cstNumber: "",
    stateCode: "",
    creditDays: 0,
    openingDate: null,
  });

  if (!result.ok) {
    if (result.code === "duplicate_code") return { ok: false, message: "That account code is already in use." };
    if (result.code === "name_required") return { ok: false, message: "Name is required." };
    return { ok: false, message: "Could not create account." };
  }

  revalidatePath("/accounts");
  const accounts = await listAccounts(session.shopId, data.type === "CUSTOMER" ? "customer" : "distributor", "");
  const created = accounts.find((a) => a.id === result.id);
  return { ok: true, id: result.id!, name: data.name.trim(), code: created?.code ?? "" };
}

export async function quickAddItem(data: {
  name: string;
  pack: string;
}): Promise<QuickAddResult> {
  const session = await requireShopSession();
  if (!data.name.trim()) return { ok: false, message: "Item name is required." };

  const result = await saveItemProcedure({
    shopId: session.shopId,
    id: null,
    name: data.name.trim(),
    pack: data.pack.trim(),
    location: "",
    manufacturer: "",
    description: "",
    groupIds: [],
    barcode: "",
    reorderLevel: null,
  });

  if (!result.ok) {
    if (result.code === "duplicate_name") return { ok: false, message: "An item with that name already exists." };
    if (result.code === "duplicate_barcode") return { ok: false, message: "Barcode conflict." };
    return { ok: false, message: "Could not create item." };
  }

  revalidatePath("/items");
  return { ok: true, id: result.id!, name: data.name.trim() };
}
