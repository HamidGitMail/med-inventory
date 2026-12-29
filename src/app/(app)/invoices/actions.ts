"use server";

import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import type { DocumentLine } from"@/components/ui/line-items-dialog";
import { requireAccess, requireSession } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { lineDiscountPct } from "@/lib/line-pricing";
import { computeInvoiceProfit, MIN_PROFIT_PCT } from "@/lib/invoice-profit";
import { dateInput } from"@/lib/utils";
import {
 checkInvoiceStock,
 deleteInvoice as deleteInvoiceProcedure,
 ensureQuickAccount,
 getInvoiceDetails,
 globalSettingValue,
 itemLastCost,
 listAccountItems,
 listItems,
 saveInvoice as saveInvoiceProcedure,
 saveQuickInvoice as saveQuickInvoiceProcedure,
 type StockCheckRow,
} from"@/lib/procedures";
import {
 field,
 invoiceLinesSchema,
 invoiceSchema,
 issuesToErrors,
} from"@/lib/validation";

export type FormState = {
 status:"idle" |"error";
 message?: string;
 errors?: Record<string, string[]>;
};

const idle: FormState = { status:"idle" };

function describeShortage(row: StockCheckRow) {
 const batch = row.batch ? ` (batch ${row.batch})` :"";
 if (row.expired) {
 const expiry = row.exp_date ? dateInput(row.exp_date) :"an earlier date";
 return `${row.item_name}${batch} expired on ${expiry} and cannot be sold.`;
 }
 return `${row.item_name}${batch}: ${Number(row.have_qty)} in stock, ${Number(row.need_qty)} needed.`;
}

export async function saveInvoice(
 _prev: FormState = idle,
 formData: FormData
): Promise<FormState> {
 const session = await requireSession();

 const header = invoiceSchema.safeParse({
 id: field(formData,"id") || undefined,
 accountId: field(formData,"accountId"),
 invoiceType: field(formData,"invoiceType"),
 invoiceDate: field(formData,"invoiceDate"),
 memo: field(formData,"memo"),
 client: field(formData,"client"),
 amountPaid: field(formData,"amountPaid") ||"0",
 payMethod: field(formData,"payMethod") ||"1",
 receiptNo: field(formData,"receiptNo"),
 clientPhone: field(formData,"clientPhone"),
 clientAddress: field(formData,"clientAddress"),
 clientEmail: field(formData,"clientEmail"),
 amount: field(formData,"amount") ||"0",
 markup: field(formData,"markup") ||"0",
 discountPct: field(formData,"discountPct") ||"0",
 });

 let rawLines: unknown = [];
 try {
 rawLines = JSON.parse(field(formData,"lines") ||"[]");
 } catch {
 rawLines = [];
 }

 const lines = invoiceLinesSchema.safeParse(rawLines);

 if (!header.success || !lines.success) {
 const errors: Record<string, string[]> = header.success
 ? {}
 : issuesToErrors(header.error.issues);

 if (!lines.success) {
 errors.lines = lines.error.issues.map(
 (issue) => `Line ${Number(issue.path[0] ?? 0) + 1}: ${issue.message}`
 );
 }

 return {
 status:"error",
 message:"Please fix the fields below.",
 errors,
 };
 }

 const input = header.data;
 const isQuick = input.invoiceType === 2;
 const isManual = input.invoiceType === 3;

 if (!isManual && lines.data.length === 0) {
 return {
 status:"error",
 message:"Add at least one line item.",
 errors: { lines: ["Add at least one line item."] },
 };
 }

 // Quick invoices post to the synthetic QuickInvoice account, like the legacy app.
 let accountId = input.accountId;
 if (isQuick) {
 accountId = (await ensureQuickAccount(session.shopId, true)) ??"";
 if (!accountId) {
 return { status:"error", message:"Quick invoices are unavailable for this shop." };
 }
 }

 if (!isManual && lines.data.length > 0) {
 const allowedRows = await listAccountItems(session.shopId, accountId);
 if (allowedRows.length > 0) {
 const permitted = new Set(allowedRows.map((row) => row.item_name));
 const blocked = [...new Set(lines.data.map((line) => line.itemName).filter((name) => !permitted.has(name)))];
 if (blocked.length > 0) {
 return {
 status:"error",
 message:"Some items are not allowed for this account.",
 errors: { lines: blocked.map((name) => `${name} is not in this account's allowed items.`) },
 };
 }
 }
 }
 const shortages = isManual ? [] : await checkInvoiceStock(session.shopId, input.id ?? null, lines.data);
 if (shortages.length > 0) {
 const allowNegative = (await globalSettingValue(session.shopId,"NegativeStock")) ==="1";
 const allowExpired = (await globalSettingValue(session.shopId,"AllowExpiredSale")) ==="1";
 // Free-text lines (quick/manual invoices) have no catalogue item and no stock to check.
 const catalogue = new Set(
 (await listItems(session.shopId,"")).map((item) => item.name.trim().toLowerCase())
 );
 const blocking = shortages.filter(
 (row) =>
 catalogue.has(row.item_name.trim().toLowerCase()) &&
 ((!allowNegative && (Number(row.have_qty) < Number(row.need_qty) || row.have_units < row.need_units)) ||
 (!allowExpired && row.expired))
 );
 if (blocking.length > 0) {
 return {
 status:"error",
 message:"Some lines cannot be sold from the stock on hand.",
 errors: { lines: blocking.map(describeShortage) },
 };
 }
 }

 // Minimum-margin guard, using the same latest purchase cost as reports.
 if (!isManual && input.invoiceType !== 4 && lines.data.length > 0) {
  const costs = await Promise.all(
   lines.data.map((line) => itemLastCost(session.shopId, line.itemName, line.batch))
  );
  const profit = computeInvoiceProfit(
   lines.data.map((line, index) => ({
    itemName: line.itemName,
    qty: line.qty,
    free: line.free,
    rate: line.rate,
    vat: line.vat,
    costRate: costs[index] > 0 ? costs[index] : null,
   }))
  );
  if (profit.belowMin) {
   const low = profit.lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => line.belowMin)
    .map(({ line, index }) => `Line ${index + 1} (${lines.data[index].itemName}): ${line.pct}% profit`);
   return {
    status:"error",
    message:`Saving stopped: profit is below ${MIN_PROFIT_PCT}%. Increase the rate before saving.`,
    errors: {
     lines: low.length > 0
      ? low
      : [`Overall profit is ${profit.pct ?? 0}%, below the ${MIN_PROFIT_PCT}% minimum.`],
    },
   };
  }
 }

 const result = await saveInvoiceProcedure({
 shopId: session.shopId,
 id: input.id,
 accountId,
 invoiceType: input.invoiceType,
 invoiceDate: input.invoiceDate,
 memo: input.memo,
 client: input.client,
 lines: isManual ? [] : lines.data,
 amountPaid: input.amountPaid,
 payMethod: input.payMethod,
 receiptNo: input.receiptNo,
 amount: isManual ? input.amount : 0,
 markup: isManual ? input.markup : 0,
 discountPct: isManual ? input.discountPct : 0,
 });

 if (!result.ok) {
 if (result.code ==="account_required") {
 return {
 status:"error",
 message:"Choose an account for this invoice.",
 errors: { accountId: ["Choose an account."] },
 };
 }
 if (result.code ==="no_items") {
 return {
 status:"error",
 message: isManual ?"Enter an amount for this manual invoice." :"Add at least one line item.",
 errors: isManual
 ? { amount: ["Enter an amount."] }
 : { lines: ["Add at least one line item."] },
 };
 }
 if (result.code ==="bad_type") {
 return {
 status:"error",
 message:"Choose a valid invoice type.",
 errors: { invoiceType: ["Choose a valid invoice type."] },
 };
 }
 if (result.code ==="bad_pay_method") {
 return {
 status:"error",
 message:"Choose a valid payment method.",
 errors: { payMethod: ["Choose a payment method."] },
 };
 }
 if (result.code ==="not_found") {
 return { status:"error", message:"That invoice no longer exists." };
 }
 return { status:"error", message:"The invoice could not be saved." };
 }

 if (input.invoiceType === 2 && result.invoice_number) {
 await saveQuickInvoiceProcedure(session.shopId, Number(result.invoice_number), {
 name: input.client,
 phone: input.clientPhone,
 address: input.clientAddress,
 email: input.clientEmail,
 });
 }

 revalidatePath("/invoices");
 revalidatePath("/dashboard");
 revalidatePath("/accounts");
 revalidatePath("/stock");
 revalidatePath("/payments");
 redirect(
 `/invoices?flash=${encodeURIComponent(
 input.id ?"Invoice updated" : `Invoice #${result.invoice_number} saved`
 )}`
 );
}

/** Loads an invoice's line items for the list popup, converted to plain values. */
export async function invoiceLineItems(id: string): Promise<DocumentLine[]> {
 const session = await requireSession();
 const rows = await getInvoiceDetails(session.shopId, id);
 return rows.map((row) => ({
 id: row.id,
 itemName: row.item_name ??"",
 pack: row.pack ??"",
 batch: row.batch ??"",
 qty: Number(row.qty ?? 0),
 units: row.total_units,
 rate: Number(row.rate ?? 0),
 discount: lineDiscountPct(row.mrp, row.rate, row.discount),
 vat: Number(row.vat ?? 0),
 amount: Number(row.amount ?? 0),
 free: Number(row.free ?? 0),
 hsnCode: row.hsn_code ??"",
 expDate: row.exp_date ? dateInput(row.exp_date) :"",
 }));
}

export async function deleteInvoice(id: string) {
 const session = await requireAccess(MODULE.INVOICES, ACCESS.DELETE);
 const result = await deleteInvoiceProcedure(session.shopId, id);

 if (!result.ok) {
 redirect(
 `/invoices?error=${encodeURIComponent(
 result.code ==="not_found"
 ?"That invoice no longer exists."
 :"The invoice could not be deleted."
 )}`
 );
 }

 revalidatePath("/invoices");
 revalidatePath("/dashboard");
 revalidatePath("/accounts");
 revalidatePath("/stock");
 redirect("/invoices?flash=Invoice%20deleted");
}



