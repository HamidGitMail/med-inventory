"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { requireAccess, requireShopSession } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import {
 deleteItem as deleteItemProcedure,
 itemLastCost as itemLastCostProcedure,
 deleteItemDefault as deleteItemDefaultProcedure,
 getItemHistory as getItemHistoryProcedure,
 lookupItemDefaults as lookupItemDefaultsProcedure,
 listAvailableStockItems as listAvailableStockItemsProcedure,
 saveItem as saveItemProcedure,
 saveItemDefault as saveItemDefaultProcedure,
} from"@/lib/procedures";
import type { SimpleFormState } from"@/lib/form-state";
import { field, issuesToErrors, itemSchema } from"@/lib/validation";

export type FormState = {
 status:"idle" |"error";
 message?: string;
 errors?: Record<string, string[]>;
};

const idle: FormState = { status:"idle" };

export async function saveItem(
 _prev: FormState = idle,
 formData: FormData
): Promise<FormState> {
 const session = await requireShopSession();

 const parsed = itemSchema.safeParse({
 id: field(formData,"id") || undefined,
 name: field(formData,"name"),
 pack: field(formData,"pack"),
 location: field(formData,"location"),
 manufacturer: field(formData,"manufacturer"),
 description: field(formData,"description"),
 groupIds: formData.getAll("groupIds").map(String).filter(Boolean),
 barcode: field(formData,"barcode"),
 reorderLevel: field(formData,"reorderLevel"),
 });

 if (!parsed.success) {
 return {
 status:"error",
 message:"Please fix the fields below.",
 errors: issuesToErrors(parsed.error.issues),
 };
 }

 const input = parsed.data;
 const rawMedId = field(formData, "medicineId");
 const medicineId = rawMedId ? Number(rawMedId) : null;
 const result = await saveItemProcedure({
 shopId: session.shopId,
 id: input.id,
 name: input.name,
 pack: input.pack,
 location: input.location,
 manufacturer: input.manufacturer,
 description: input.description,
 groupIds: input.groupIds,
 barcode: input.barcode,
 reorderLevel: input.reorderLevel ==="" ? null : Number(input.reorderLevel),
 medicineId: !input.id ? medicineId : undefined,
 });

 if (!result.ok) {
 if (result.code ==="duplicate_barcode") {
 return {
 status:"error",
 message:"Another item already uses that barcode.",
 errors: { barcode: ["Another item already uses that barcode."] },
 };
 }
 if (result.code ==="duplicate_name") {
 return {
 status:"error",
 message:"An item with that name already exists.",
 errors: { name: ["An item with that name already exists."] },
 };
 }
 if (result.code ==="not_found") {
 return { status:"error", message:"That item no longer exists." };
 }
 return { status:"error", message:"The item could not be saved." };
 }

 revalidatePath("/items");
 redirect(
 `/items?flash=${encodeURIComponent(input.id ?"Item updated" :"Item added")}`
 );
}

export async function deleteItem(id: string) {
 await requireShopSession();
 const session = await requireAccess(MODULE.ITEMS, ACCESS.DELETE);
 await deleteItemProcedure(session.shopId, id);
 revalidatePath("/items");
 revalidatePath("/dashboard");
 redirect("/items?flash=Item%20deleted");
}

function optionalNumber(formData: FormData, name: string): number | null |"invalid" {
 const raw = field(formData, name).trim();
 if (raw ==="") return null;
 const parsed = Number(raw);
 return Number.isFinite(parsed) && parsed >= 0 ? parsed :"invalid";
}

export async function saveItemDefault(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireShopSession();
 const itemId = field(formData,"itemId");
 const values = {
 defaultRate: optionalNumber(formData,"defaultRate"),
 defaultMrp: optionalNumber(formData,"defaultMrp"),
 billDiscount: optionalNumber(formData,"billDiscount"),
 billVat: optionalNumber(formData,"billVat"),
 invoiceDiscount: optionalNumber(formData,"invoiceDiscount"),
 invoiceMarkup: optionalNumber(formData,"invoiceMarkup"),
 };
 const invalid = Object.values(values).includes("invalid");
 if (invalid) {
 return { status:"error", message:"Enter zero or a positive number in every default." };
 }

 const result = await saveItemDefaultProcedure({
 shopId: session.shopId,
 id: field(formData,"id") || null,
 itemId,
 batch: field(formData,"batch").trim(),
 defaultRate: values.defaultRate as number | null,
 defaultMrp: values.defaultMrp as number | null,
 billDiscount: values.billDiscount as number | null,
 billVat: values.billVat as number | null,
 invoiceDiscount: values.invoiceDiscount as number | null,
 invoiceMarkup: values.invoiceMarkup as number | null,
 });

 if (!result.ok) {
 return {
 status:"error",
 message:
 result.code ==="duplicate"
 ?"A default for this item and batch already exists."
 :"The defaults could not be saved.",
 };
 }

 revalidatePath("/items");
 redirect(`/items?defaults=${encodeURIComponent(itemId)}&flash=${encodeURIComponent("Defaults saved")}`);
}

export async function deleteItemDefault(itemId: string, id: string) {
 await requireShopSession();
 const session = await requireAccess(MODULE.ITEMS, ACCESS.DELETE);
 const result = await deleteItemDefaultProcedure(session.shopId, id);
 if (!result.ok) {
 redirect(`/items?defaults=${encodeURIComponent(itemId)}&error=${encodeURIComponent("The defaults could not be deleted.")}`);
 }
 revalidatePath("/items");
 redirect(`/items?defaults=${encodeURIComponent(itemId)}&flash=${encodeURIComponent("Defaults deleted")}`);
}

export async function loadItemHistory(itemName: string) {
 const session = await requireShopSession();
 const rows = await getItemHistoryProcedure(session.shopId, itemName);
 return rows.map((r) => ({
 move_date: r.move_date.toISOString(),
 move_type: r.move_type,
 reference: r.reference,
 party: r.party,
 qty: Number(r.qty),
 units: r.units,
 batch: r.batch,
 amount: Number(r.amount),
 }));
}

/** Invoice item picker: only catalogue items with stock on hand. */
export async function searchStockItems(query: string) {
 const session = await requireShopSession();
 const rows = await listAvailableStockItemsProcedure(session.shopId, query);
 return rows.map((r) => ({
  name: r.name,
  pack: r.pack,
  barcode: r.barcode,
  reorderLevel: r.reorder_level ? Number(r.reorder_level) : undefined,
  source: r.source,
  salt: r.salt,
 }));
}

/** Invoice barcode scanner: resolves only items that are in stock. */
export async function lookupStockItemByBarcode(code: string) {
 const session = await requireShopSession();
 const byBarcode = await listAvailableStockItemsProcedure(session.shopId, code);
 const exact = byBarcode.find((r) => r.barcode === code)
  ?? byBarcode.find((r) => r.name.toLowerCase() === code.toLowerCase());
 return exact ? { name: exact.name, pack: exact.pack } : null;
}

/** Called by bill/invoice forms to search items + medicines with debounce. */
export async function searchItems(query: string, myOnly = false) {
  const session = await requireShopSession();
  const rows = await (await import("@/lib/procedures")).listItems(session.shopId, query, myOnly);
  return rows.map((r) => ({ name: r.name, pack: r.pack, source: r.source, salt: r.salt, price: r.price }));
}

export async function lookupByBarcode(code: string) {
  const session = await requireShopSession();
  const { listItems } = await import("@/lib/procedures");
  const rows = await listItems(session.shopId, code);
  // Try exact barcode match first, then case-insensitive name match
  const byBarcode = rows.find((r) => r.barcode === code);
  if (byBarcode) return { name: byBarcode.name, pack: byBarcode.pack };
  const lc = code.toLowerCase();
  const byName = rows.find((r) => r.name.toLowerCase() === lc);
  if (byName) return { name: byName.name, pack: byName.pack };
  // Fallback: full scan when search index misses
  const all = await listItems(session.shopId, "");
  const fallbackBarcode = all.find((r) => r.barcode === code);
  if (fallbackBarcode) return { name: fallbackBarcode.name, pack: fallbackBarcode.pack };
  const fallbackName = all.find((r) => r.name.toLowerCase() === lc);
  return fallbackName ? { name: fallbackName.name, pack: fallbackName.pack } : null;
}

/** Latest purchase rate for an item + batch, used by the invoice live profit check. */
export async function lookupItemCost(itemName: string, batch: string) {
 const session = await requireShopSession();
 return itemLastCostProcedure(session.shopId, itemName, batch);
}

/** Called by the bill and invoice forms when an item is picked. */
export async function lookupItemDefaults(itemName: string, batch: string) {
 const session = await requireShopSession();
 const row = await lookupItemDefaultsProcedure(session.shopId, itemName, batch);
 if (!row) return null;
 return {
 defaultRate: Number(row.default_rate ?? 0),
 defaultMrp: Number(row.default_mrp ?? 0),
 billDiscount: Number(row.bill_discount ?? 0),
 billVat: Number(row.bill_vat ?? 0),
 invoiceDiscount: Number(row.invoice_discount ?? 0),
 invoiceMarkup: Number(row.invoice_markup ?? 0),
 };
}
