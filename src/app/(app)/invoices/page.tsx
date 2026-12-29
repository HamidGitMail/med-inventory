import Link from"next/link";
import { Plus, Receipt, Search } from"lucide-react";

import { buttonClasses } from"@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ExportMenu } from"@/components/ui/export-menu";
import { DateRangeFilter, validDateParam } from"@/components/ui/date-range";
import { Flash } from"@/components/ui/flash";
import { Input } from"@/components/ui/form-controls";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { accountDisplayName } from"@/lib/accounts";
import { requireSession } from"@/lib/auth";
import {
 getInvoice,
 getInvoiceDetails,
 getQuickInvoice,
 getSettings,
 listAccountItemRestrictions,
 listAccounts,
 listInvoices,
 globalSettingValue,
 listAvailableStockItems,
 listStock,
 nextInvoiceNumber,
 stockValuation,
} from"@/lib/procedures";
import { dateInput, formatMoney } from"@/lib/utils";

import { deleteInvoice, invoiceLineItems } from"./actions";
import { InvoiceForm, type LineDraft, type StockBatch } from"./invoice-form";
import { InvoiceTable } from"./invoice-table";

// Session and invoice data are read per request.
export const instant = false;

const filters = [
 { key:"all", label:"All" },
 { key:"unpaid", label:"Unpaid" },
 { key:"paid", label:"Paid" },
];


const decimal = (value: unknown) =>
 value === null || value === undefined ?"" : String(Number(value));

export default async function InvoicesPage({
 searchParams,
}: {
 searchParams: Promise<{
 q?: string;
 filter?: string;
 from?: string;
 to?: string;
 edit?: string;
 flash?: string;
 error?: string;
 }>;
}) {
 const session = await requireSession();
 const {
 q ="",
 filter ="all",
 from: fromParam,
 to: toParam,
 edit,
 flash,
 error,
 } = await searchParams;

 const activeFilter = filters.some((item) => item.key === filter)
 ? filter
 :"all";
 const from = validDateParam(fromParam);
 const to = validDateParam(toParam);

 const [invoices, accountRows, items, editingInvoice, editingLines, restrictionRows, settings] =
 await Promise.all([
 listInvoices(session.shopId, activeFilter, q, from, to),
 listAccounts(session.shopId,"customer",""),
 listAvailableStockItems(session.shopId,""),
 edit ? getInvoice(session.shopId, edit) : Promise.resolve(null),
 edit
 ? getInvoiceDetails(session.shopId, edit)
 : Promise.resolve([]),
 listAccountItemRestrictions(session.shopId),
 getSettings(session.shopId),
 ]);

 const restrictions: Record<string, string[]> = {};
 for (const row of restrictionRows) {
 (restrictions[row.account_id] ??= []).push(row.item_name);
 }
 const [stockRows, valuationRows, allowExpired] = await Promise.all([
  listStock(session.shopId,""),
  stockValuation(session.shopId),
  globalSettingValue(session.shopId,"AllowExpiredSale"),
 ]);
 const allowExpiredSale = allowExpired ==="1";
 const batches: Record<string, StockBatch[]> = {};
 for (const row of stockRows) {
 if (Number(row.qty) <= 0 && row.units <= 0) continue;
 (batches[row.item_name] ??= []).push({
 batch: row.batch ??"",
 qty: Number(row.qty),
 expDate: dateInput(row.exp_date),
 mrp: Number(row.mrp ?? 0),
 });
 }
 // Latest purchase rate per item + batch, matching the reports' cost definition.
 const costRates: Record<string, number> = {};
 for (const row of valuationRows) {
  const rate = Number(row.cost_rate ?? 0);
  if (rate > 0) costRates[`${row.item_name.trim().toLowerCase()}\0${(row.batch ?? "").trim()}`] = rate;
 }
 const quickInvoice =
 editingInvoice && editingInvoice.invoice_type === 2
 ? await getQuickInvoice(session.shopId, editingInvoice.invoice_number)
 : null;

 const shopStateCode = settings?.state_code ?? "";
 const accountStateCodes: Record<string, string> = {};
 const accounts = accountRows.map((row) => {
 if (row.state_code) accountStateCodes[row.id] = row.state_code;
 return {
 id: row.id,
 code: row.code,
 isCustomer: row.is_customer,
 name: accountDisplayName({
 salutation: row.salutation,
 firstName: row.first_name,
 middleName: row.middle_name,
 lastName: row.last_name,
 parent: row.parent,
 }),
 };
 });

 const lines: LineDraft[] = editingLines.map((line) => ({
 itemName: line.item_name ??"",
 pack: line.pack ??"",
 qty: decimal(line.qty),
 totalUnits: line.total_units === null ?"" : String(line.total_units),
 batch: line.batch ??"",
 mrp: decimal(line.mrp),
 expDate: dateInput(line.exp_date),
 rate: decimal(line.rate),
 discount: decimal(line.discount),
 vat: decimal(line.vat),
 free: decimal(line.free),
 hsnCode: line.hsn_code ??"",
 }));

 const editing = editingInvoice
 ? (() => {
 const total = Number(editingInvoice.total_amount ?? 0);
 const vat = Number(editingInvoice.vat_amount ?? 0);
 const discount = Number(editingInvoice.discount_amount ?? 0);
 return {
 id: editingInvoice.id,
 accountId: editingInvoice.account_id,
 invoiceType: editingInvoice.invoice_type,
 invoiceDate: dateInput(editingInvoice.invoice_date),
 memo: editingInvoice.memo,
 client: editingInvoice.client,
 amount: editingInvoice.invoice_type === 3 ? total : 0,
 markup: total > 0 ? (vat / total) * 100 : 0,
 discountPct: total + vat > 0 ? (discount / (total + vat)) * 100 : 0,
 };
 })()
 : null;

 const nextNumber = editing ? null : await nextInvoiceNumber(session.shopId);
 const openTotal = invoices.reduce(
 (sum, invoice) => sum + Number(invoice.balance),
 0
 );

 return (
 <div className="">
 <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
 Invoices
 </h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 {invoices.length} invoice{invoices.length === 1 ?"" :"s"}
 {q ? ` matching “${q}”` :""} · open balance {formatMoney(openTotal)}
 </p>
 </div>
 </div>

 <Flash message={flash} />

 {error ? (
 <p
 role="alert"
 className="mb-5 rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
 >
 {error}
 </p>
 ) : null}

 {edit && !editing ? (
 <p className="mb-5 rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
 That invoice could not be found. Pick another from the list below.
 </p>
 ) : null}

 <SplitWorkspace
 toolbar={
 <>
 <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5" data-guide="invoices-filters">
 {filters.map((item) => (
 <Link
 key={item.key}
 href={`/invoices?filter=${item.key}${q ? `&q=${encodeURIComponent(q)}` :""}${from ? `&from=${from}` :""}${to ? `&to=${to}` :""}`}
 className={
 activeFilter === item.key
 ?"rounded-md bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] shadow-card"
 :"rounded-md px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
 }
 >
 {item.label}
 </Link>
 ))}
 </div>
 <form method="get" className="relative w-full sm:w-56" data-guide="invoices-search">
 <Search
 size={15}
 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
 />
 <input type="hidden" name="filter" value={activeFilter} />
 {from ? <input type="hidden" name="from" value={from} /> : null}
 {to ? <input type="hidden" name="to" value={to} /> : null}
 <Input
 name="q"
 defaultValue={q}
 placeholder="Number, account, memo…"
 className="pl-9"
 />
 </form>
 <div data-guide="invoices-date-range">
 <DateRangeFilter
 action="/invoices"
 from={from}
 to={to}
 active={Boolean(from || to)}
 hidden={{ filter: activeFilter, q }}
 />
 </div>
 </>
 }
 actions={
 <div data-guide="invoices-actions" className="flex flex-wrap items-center gap-2">
 <ExportMenu view="sales" params={{ ...(from ? { from } : {}), ...(to ? { to } : {}) }} />
 {nextNumber ? (
 <span className="text-xs font-medium text-[var(--text-muted)]">
 Next #{nextNumber}
 </span>
 ) : null}
 <Link href="/invoices" className={buttonClasses("primary")}>
 <Plus size={16} />
 New invoice
 </Link>
 </div>
 }
 >
 <Card className="overflow-hidden" data-guide="invoices-table">

 {invoices.length === 0 ? (
 <CardBody>
 <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-6 py-12 text-center">
 <Receipt className="mx-auto mb-3 text-[var(--text-muted)]" size={28} />
 <p className="text-sm font-medium text-[var(--text)]">
 {from || to
 ?"No invoices in that date range."
 : q
 ?"No invoices match your search."
 : activeFilter ==="all"
 ?"No invoices yet."
 : `No ${activeFilter} invoices.`}
 </p>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 {from || to
 ?"Widen the dates or clear them to see more."
 : q
 ?"Try a different search, or clear the search box."
 :"Create your first invoice using the form on the right."}
 </p>
 </div>
 </CardBody>
 ) : (
 <InvoiceTable
 rows={invoices.map((inv) => ({
 id: inv.id,
 invoice_number: inv.invoice_number,
 invoice_type: inv.invoice_type,
 invoice_date: inv.invoice_date.toISOString(),
 account_id: inv.account_id,
 account_code: inv.account_code,
 account_name: inv.account_name,
 invoice_amount: Number(inv.invoice_amount),
 balance: Number(inv.balance),
 paid: inv.paid,
 memo: inv.memo,
 client: inv.client,
 created_by: inv.created_by,
 }))}
 deleteAction={deleteInvoice}
 lineItemsAction={invoiceLineItems}
 />
 )}
 </Card>

 <Card className="h-fit" data-guide="invoices-form">
 <CardHeader>
 <CardTitle>{editing ?"Edit invoice" :"New invoice"}</CardTitle>
 </CardHeader>
 <CardBody>
 <InvoiceForm
 key={editing?.id ?? `new-${nextNumber ?? 0}`}
 invoice={editing}
 lines={lines}
 accounts={(() => { const top = accounts.slice(0, 50); const editAccId = editing?.accountId; if (editAccId && !top.some(a => a.id === editAccId)) { const found = accounts.find(a => a.id === editAccId); if (found) top.unshift(found); } return top; })()}
 items={items.map((item) => ({ name: item.name, pack: item.pack, barcode: item.barcode, reorderLevel: item.reorder_level ? Number(item.reorder_level) : undefined, source: item.source, salt: item.salt }))}
 restrictions={restrictions}
 quickPhone={quickInvoice?.phone ??""}
 quickAddress={quickInvoice?.address ??""}
 quickEmail={quickInvoice?.email ??""}
 batches={batches}
 costRates={costRates}
 allowExpiredSale={allowExpiredSale}
 shopStateCode={shopStateCode}
 accountStateCodes={accountStateCodes}
 />
 </CardBody>
 </Card>
 </SplitWorkspace>
 </div>
 );
}

