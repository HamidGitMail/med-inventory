import"server-only";

import { Prisma } from"@prisma/client";

import { prisma } from"@/lib/db";
import { DEFAULT_LABELS } from"@/lib/labels";
import { getSession } from"@/lib/session";

/**
 * Every database operation goes through a stored procedure; see
 * prisma/migrations/20261203120000_stored_procedures/migration.sql.
 * This module is the only place that knows the function names and shapes,
 * so pages and actions never build SQL themselves.
 */

export type WriteCode =
 |"exceeds_purchased"
 |"duplicate_name"
 |"duplicate_code"
 |"not_found"
 |"name_required"
 |"bad_type"
 |"bad_pay_method"
 |"bad_domain"
 |"code_exhausted"
 |"in_use"
 |"account_required"
 |"no_items"
 |"number_required"
 |"duplicate_number"
 |"amount_required"
 |"over_allocated"
 |"bad_document"
 |"password_required"
 |"insufficient_credit"
 |"allocation_required"
 |"has_payments"
 |"credit_used"
 |"duplicate"
 |"opening_document"
 |"opening_in_use"
 |"bad_number"
 |"same_value"
 |"balance_held"
 |"duplicate_barcode"
 |"bad_backup"
 |"system_role"
 |"has_users"
 |"bad_assignment"
 |"bad_method"
 |"bad_source"
 |"target_required"
 |"over_reversed"
 |"insufficient_stock"
 |"bad_line"
 |"batch_required"
 |"system_group";

export type WriteResult = {
 ok: boolean;
 code?: WriteCode;
 id?: string;
 linked?: boolean;
 account_code?: string;
 invoices?: number;
 bills?: number;
 invoice_number?: number;
 invoice_amount?: number;
 bill_number?: string;
 bill_amount?: number;
 credit_note_number?: number | string;
 balance?: number;
 amount?: number;
 allocated?: number;
 unused?: number;
 receipts?: number;
 credit_notes?: number;
 retainer?: number;
 credit?: number;
 item?: string;
 batch?: string;
};

export type LoginRow = {
 user_id: string;
 login_name: string;
 password_hash: string;
 is_active: boolean;
 is_super_admin: boolean;
 shop_count: number;
};

export type DashboardRow = {
 shop_name: string | null;
 greeting: string | null;
 item_count: number;
 group_count: number;
 account_count: number;
 invoice_count: number;
 bill_count: number;
 payment_count: number;
 expense_total: unknown;
};

export type RecentItemRow = {
 id: string;
 name: string;
 pack: string | null;
 group_name: string | null;
 updated_at: Date;
};

export type DashboardMonthlyRow = {
 month_start: Date;
 sales: unknown;
 purchases: unknown;
 expenses: unknown;
 received: unknown;
 paid_out: unknown;
};

export type DashboardExpenseSplitRow = {
 expense: string;
 amount: unknown;
};

export type DashboardTopItemRow = {
 item_name: string;
 qty: unknown;
 amount: unknown;
};

export type DashboardTopAccountRow = {
 account_name: string;
 balance: unknown;
};

export type ItemRow = {
 id: string | null;
 name: string;
 pack: string | null;
 location: string | null;
 manufacturer: string | null;
 description: string | null;
 group_id: string | null;
 group_name: string | null;
 group_names: string | null;
 updated_at: Date;
 barcode: string | null;
 reorder_level: unknown;
 source: string;
 medicine_id: number | null;
 salt: string | null;
 price: number | null;
 group_ids?: string[];
};

export type GroupRow = {
 id: string;
 name: string;
 description: string | null;
 domain:"CUSTOMER" |"DISTRIBUTOR" |"ITEM";
 item_count: number;
 account_count: number;
 is_system: boolean;
};

export type AccountRow = {
 id: string;
 code: string;
 salutation: string | null;
 first_name: string | null;
 middle_name: string | null;
 last_name: string | null;
 parent: string | null;
 group_id: string | null;
 group_name: string | null;
 is_customer: boolean;
 status: number;
 website: string | null;
 memo: string | null;
 updated_at: Date;
 phone: string | null;
 mobile: string | null;
 email: string | null;
 address1: string | null;
 address2: string | null;
 city: string | null;
 state: string | null;
 country: string | null;
 zip: string | null;
 longitude: unknown;
 latitude: unknown;
 opening_balance?: unknown;
 retainer_available?: unknown;
 credit_available?: unknown;
 balance?: unknown;
 state_code?: string | null;
};

export type AccountDetailRow = AccountRow & {
 opening_balance: unknown;
 license_number: string | null;
 gst_tin_number: string | null;
 cst_number: string | null;
 credit_days: number;
 opening_date: Date | null;
 state_code: string | null;
};

const text = (value: string | null | undefined) => value ?? null;

const WRITE_FUNCTION = /\bselect\s+hb_([a-z_]+?)\(/i;

async function write(query: Prisma.Sql): Promise<WriteResult> {
 const session = await getSession();
 const uid = session?.userId ?? null;
 const rows = await prisma.$transaction(async (tx) => {
  if (uid) await tx.$executeRawUnsafe(`SET LOCAL app.current_user_id = '${uid.replace(/'/g, "''")}'`);
  return tx.$queryRaw<{ result: WriteResult }[]>(query);
 });
 const result = rows[0]?.result ?? { ok: false, code:"not_found" };
 if (result.ok) await recordWrite(query.sql, result);
 return result;
}

async function recordWrite(sql: string, result: WriteResult) {
 const match = WRITE_FUNCTION.exec(sql);
 if (!match) return;
 const session = await getSession();
 if (!session || session.isSuperAdmin || !session.shopId) return;

 const name = match[1];
 const cut = name.lastIndexOf("_");
 const entity = cut > 0 ? name.slice(0, cut) : name;
 const action = cut > 0 ? name.slice(cut + 1) :"save";
 const summary = [result.account_code, result.invoice_number, result.bill_number, result.credit_note_number]
 .filter((value) => value !== undefined && value !== null && value !=="")
 .join("") || null;

 const { ok: _ok, code: _code, ...rest } = result;
 const data = Object.keys(rest).length > 0 ? JSON.stringify({ action: action === "delete" ? "DELETE" : result.id ? "CREATE" : "UPDATE", changes: rest }) : null;

 await prisma.$queryRaw(
 Prisma.sql`select hb_audit_add(${session.shopId}::text, ${session.userId}::text, ${session.loginName}::text, ${action}::text, ${entity}::text, ${result.id ?? null}::text, ${summary}::text, ${data}::jsonb) as result`
 );
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

export async function loginLookup(loginName: string) {
 const rows = await prisma.$queryRaw<LoginRow[]>(
 Prisma.sql`select * from hb_login_lookup(${loginName}::text)`
 );
 return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

export type ShopRow = {
 id: string; name: string; greeting: string | null; address: string | null; city: string | null;
 state: string | null; phone: string | null; email: string | null; pin: string | null;
 website: string | null; license_number: string | null; gst_tin_number: string | null; cst_number: string | null;
 state_code: string | null; is_distributor: boolean;
};

export async function getShop(shopId: string) {
 const rows = await prisma.$queryRaw<ShopRow[]>(Prisma.sql`select * from hb_shop_get(${shopId}::text)`);
 return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export async function getDashboard(shopId: string) {
 const rows = await prisma.$queryRaw<DashboardRow[]>(
 Prisma.sql`select * from hb_dashboard(${shopId}::text)`
 );
 return rows[0] ?? null;
}

export async function listRecentItems(shopId: string, limit = 5) {
 return prisma.$queryRaw<RecentItemRow[]>(
 Prisma.sql`select * from hb_recent_items(${shopId}::text, ${limit}::int)`
 );
}

/**
 * Chart series for the dashboard. Rows are flattened to plain numbers and
 * short month labels here so the client chart component receives only
 * serialisable values (Prisma returns numerics as Decimal objects).
 */
export async function getDashboardCharts(shopId: string, months = 6) {
 const [monthly, expenseSplit, topItems, topAccounts] = await Promise.all([
 prisma.$queryRaw<DashboardMonthlyRow[]>(
 Prisma.sql`select * from hb_dashboard_monthly(${shopId}::text, ${months}::int)`
 ),
 prisma.$queryRaw<DashboardExpenseSplitRow[]>(
 Prisma.sql`select * from hb_dashboard_expense_split(${shopId}::text, ${months}::int, 6::int)`
 ),
 prisma.$queryRaw<DashboardTopItemRow[]>(
 Prisma.sql`select * from hb_dashboard_top_items(${shopId}::text, ${months}::int, 5::int)`
 ),
 prisma.$queryRaw<DashboardTopAccountRow[]>(
 Prisma.sql`select * from hb_dashboard_top_accounts(${shopId}::text, 'customer'::text, 5::int)`
 ),
 ]);

 return {
 monthly: monthly.map((row) => {
 const monthStart = new Date(row.month_start);
 return {
 month: `${monthStart.toLocaleDateString(undefined, {
 month:"short",
 timeZone:"UTC",
 })} '${String(monthStart.getUTCFullYear()).slice(2)}`,
 sales: Number(row.sales),
 purchases: Number(row.purchases),
 expenses: Number(row.expenses),
 received: Number(row.received),
 paidOut: Number(row.paid_out),
 };
 }),
 expenses: expenseSplit.map((row) => ({
 expense: row.expense,
 amount: Number(row.amount),
 })),
 topItems: topItems.map((row) => ({
 item: row.item_name,
 qty: Number(row.qty),
 amount: Number(row.amount),
 })),
 topAccounts: topAccounts.map((row) => ({
 account: row.account_name,
 balance: Number(row.balance),
 })),
 };
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export async function listItems(shopId: string, search ="", myOnly = false) {
 return prisma.$queryRaw<ItemRow[]>(
 Prisma.sql`select * from hb_items_list(${shopId}::text, ${search}::text, ${myOnly}::boolean)`
 );
}

export async function getItem(shopId: string, id: string) {
 const rows = await prisma.$queryRaw<ItemRow[]>(
 Prisma.sql`select * from hb_item_get(${shopId}::text, ${id}::text)`
 );
 return rows[0] ?? null;
}

export async function saveItem(input: {
 shopId: string;
 id?: string | null;
 name: string;
 pack: string;
 location: string;
 manufacturer: string;
 description: string;
 groupIds: string[];
 barcode: string;
 reorderLevel: number | null;
 medicineId?: number | null;
}) {
 return write(Prisma.sql`
 select hb_item_save(
 ${input.shopId}::text, ${text(input.id)}::text, ${input.name}::text,
 ${input.pack}::text, ${input.location}::text,
 ${input.manufacturer}::text, ${input.description}::text,
 ${JSON.stringify(input.groupIds)}::jsonb, ${input.barcode}::text, ${input.reorderLevel}::numeric,
 ${input.medicineId ?? null}::integer
 ) as result
 `);
}

export async function deleteItem(shopId: string, id: string) {
 return write(
 Prisma.sql`select hb_item_delete(${shopId}::text, ${id}::text) as result`
 );
}

// ---------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------

export async function listGroups(shopId: string, search = "", domain = "") {
 return prisma.$queryRaw<GroupRow[]>(
 Prisma.sql`select * from hb_groups_list(${shopId}::text, ${search}::text, ${domain}::text)`
 );
}

export async function getGroup(shopId: string, id: string) {
 const rows = await prisma.$queryRaw<Omit<GroupRow,"item_count" |"account_count">[]>(
 Prisma.sql`select * from hb_group_get(${shopId}::text, ${id}::text)`
 );
 return rows[0] ?? null;
}

export async function saveGroup(input: {
 shopId: string;
 id?: string | null;
 name: string;
 description: string;
 domain:"CUSTOMER" |"DISTRIBUTOR" |"ITEM";
}) {
 return write(Prisma.sql`
 select hb_group_save(
 ${input.shopId}::text, ${text(input.id)}::text, ${input.name}::text,
 ${input.description}::text, ${input.domain}::text
 ) as result
 `);
}

export async function deleteGroup(shopId: string, id: string) {
 return write(
 Prisma.sql`select hb_group_delete(${shopId}::text, ${id}::text) as result`
 );
}

// ---------------------------------------------------------------------------
// Accounts (customers and distributors)
// ---------------------------------------------------------------------------

export async function listAccounts(shopId: string, kind ="all", search ="") {
 return prisma.$queryRaw<AccountRow[]>(
 Prisma.sql`select * from hb_accounts_list(${shopId}::text, ${kind}::text, ${search}::text)`
 );
}

export async function accountCounts(shopId: string) {
 const rows = await prisma.$queryRaw<
 { customers: number; distributors: number }[]
 >(Prisma.sql`select * from hb_accounts_counts(${shopId}::text)`);
 return rows[0] ?? { customers: 0, distributors: 0 };
}

export async function getAccount(shopId: string, id: string) {
 const rows = await prisma.$queryRaw<AccountDetailRow[]>(
 Prisma.sql`select * from hb_account_get(${shopId}::text, ${id}::text)`
 );
 return rows[0] ?? null;
}

export async function nextAccountCodes(shopId: string) {
 const rows = await prisma.$queryRaw<{ customer: string; distributor: string }[]>(
 Prisma.sql`select hb_account_next_code(${shopId}::text, true) as customer, hb_account_next_code(${shopId}::text, false) as distributor`
 );
 return rows[0] ?? { customer:"C-1000", distributor:"D-1000" };
}
export async function saveAccount(input: {
 shopId: string;
 id?: string | null;
 type:"CUSTOMER" |"DISTRIBUTOR";
 code: string;
 salutation: string;
 firstName: string;
 middleName: string;
 lastName: string;
 parent: string;
 groupId: string;
 status: number;
 phone: string;
 mobile: string;
 email: string;
 website: string;
 address1: string;
 city: string;
 state: string;
 zip: string;
 memo: string;
 openingBalance: number;
 licenseNumber: string;
 gstTinNumber: string;
 cstNumber: string;
 stateCode?: string;
 creditDays: number;
 openingDate: string | null;
}) {
 return write(Prisma.sql`
 select hb_account_save(
 ${input.shopId}::text, ${text(input.id)}::text, ${input.type}::text,
 ${input.code}::text, ${input.salutation}::text,
 ${input.firstName}::text, ${input.middleName}::text, ${input.lastName}::text,
 ${input.parent}::text, ${input.groupId}::text, ${input.status}::int,
 ${input.phone}::text, ${input.mobile}::text, ${input.email}::text,
 ${input.website}::text, ${input.address1}::text, ${input.city}::text,
 ${input.state}::text, ${input.zip}::text, ${input.memo}::text,
 ${input.openingBalance}::numeric,
 ${input.licenseNumber}::text, ${input.gstTinNumber}::text, ${input.cstNumber}::text,
 ${input.creditDays}::int, ${input.openingDate}::date,
 ${text(input.stateCode)}::text
 ) as result
 `);
}

export async function deleteAccount(shopId: string, id: string) {
 return write(
 Prisma.sql`select hb_account_delete(${shopId}::text, ${id}::text) as result`
 );
}

/** Extra address columns on the account's primary address row (address 2, country, coordinates). */
export async function saveAccountAddress(input: {
 shopId: string;
 accountId: string;
 address2: string;
 country: string;
 longitude: number | null;
 latitude: number | null;
}) {
 return write(Prisma.sql`
 select hb_account_address_save(
 ${input.shopId}::text, ${input.accountId}::text, ${input.address2}::text, ${input.country}::text,
 ${input.longitude}::numeric, ${input.latitude}::numeric
 ) as result
 `);
}

/** Synthetic account used by quick invoices (QuickInvoice) and quick bills (QuickBill). */
export async function ensureQuickAccount(shopId: string, isCustomer: boolean) {
 const rows = await prisma.$queryRaw<{ id: string }[]>(
 Prisma.sql`select hb_quick_account(${shopId}::text, ${isCustomer}::boolean) as id`
 );
 return rows[0]?.id ?? null;
}

/** Items each account has already bought (customers) or sold to (distributors). */
export async function listAccountItemHistory(shopId: string) {
 return prisma.$queryRaw<{ account_id: string; item_name: string }[]>(
 Prisma.sql`select * from hb_account_item_history(${shopId}::text)`
 );
}


// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

export type InvoiceRow = {
 id: string;
 invoice_number: number;
 invoice_type: number;
 invoice_date: Date;
 account_id: string;
 account_code: string;
 account_name: string;
 total_amount: unknown;
 vat_amount: unknown;
 discount_amount: unknown;
 invoice_amount: unknown;
 paid_amount: unknown;
 balance: unknown;
 paid: boolean;
 memo: string | null;
 client: string | null;
 detail_count: number;
 created_at: Date;
 created_by: string | null;
 totalCgst?: unknown;
 totalSgst?: unknown;
 totalIgst?: unknown;
};

export type InvoiceDetailRow = {
 id: string;
 item_name: string | null;
 pack: string | null;
 qty: unknown;
 total_units: number | null;
 batch: string | null;
 mrp: unknown;
 exp_date: Date | null;
 rate: unknown;
 discount: unknown;
 vat: unknown;
 cgstAmount?: unknown;
 sgstAmount?: unknown;
 igstAmount?: unknown;
 amount: unknown;
 free: unknown;
 hsn_code: string | null;
};

export type InvoiceLineInput = {
 itemName: string;
 pack: string;
 qty: number;
 totalUnits: number | null;
 batch: string;
 mrp: number | null;
 expDate: string | null;
 rate: number;
 discount: number;
 vat: number;
 free: number | null;
 hsnCode: string;
};

export async function listInvoices(
 shopId: string,
 filter ="all",
 search ="",
 from: string | null = null,
 to: string | null = null
) {
 return prisma.$queryRaw<InvoiceRow[]>(
 Prisma.sql`select * from hb_invoices_list(${shopId}::text, ${filter}::text, ${search}::text, ${from}::date, ${to}::date)`
 );
}

export async function getInvoice(shopId: string, id: string) {
 const rows = await prisma.$queryRaw<InvoiceRow[]>(
 Prisma.sql`select * from hb_invoice_get(${shopId}::text, ${id}::text)`
 );
 return rows[0] ?? null;
}

export async function getInvoiceDetails(shopId: string, invoiceId: string) {
 return prisma.$queryRaw<InvoiceDetailRow[]>(
 Prisma.sql`select * from hb_invoice_details(${shopId}::text, ${invoiceId}::text)`
 );
}

export async function nextInvoiceNumber(shopId: string) {
 const rows = await prisma.$queryRaw<{ next: number }[]>(
 Prisma.sql`select hb_invoice_next_number(${shopId}::text) as next`
 );
 return rows[0]?.next ?? 1;
}

export async function saveInvoice(input: {
 shopId: string;
 id?: string | null;
 accountId: string;
 invoiceType: number;
 invoiceDate: string;
 memo: string;
 client: string;
 lines: InvoiceLineInput[];
 amountPaid: number;
 payMethod: number;
 receiptNo: string;
 amount?: number;
 markup?: number;
 discountPct?: number;
}) {
 return write(Prisma.sql`
 select hb_invoice_save(
 ${input.shopId}::text, ${text(input.id)}::text, ${input.accountId}::text,
 ${input.invoiceType}::int, ${input.invoiceDate}::timestamp,
 ${input.memo}::text, ${input.client}::text, ${JSON.stringify(input.lines)}::jsonb,
 ${input.amountPaid}::numeric, ${text(input.receiptNo)}::text, false::boolean,
 ${input.amount ?? 0}::numeric, ${input.markup ?? 0}::numeric, ${input.discountPct ?? 0}::numeric,
 p_pay_method => ${input.payMethod}::int
 ) as result
 `);
}

export async function deleteInvoice(shopId: string, id: string) {
 return write(
 Prisma.sql`select hb_invoice_delete(${shopId}::text, ${id}::text) as result`
 );
}

export type AccountDocLine = {
 item_name: string;
 pack: string | null;
 qty: number;
 total_units: number | null;
 batch: string | null;
 mrp: number | null;
 exp_date: string | null;
 rate: number | null;
 discount: number | null;
 vat: number | null;
 free: number | null;
};

/** A purchased item + batch; `qty` is what the customer can still return. */
export type ReturnableLine = AccountDocLine & { sold_qty: number };

export async function listCustomerReturnableLines(shopId: string, accountId: string, noteId: string | null = null) {
 return prisma.$queryRaw<ReturnableLine[]>(
   Prisma.sql`select * from hb_customer_returnable_lines(${shopId}::text, ${accountId}::text, ${noteId}::text)`
 );
}

export async function listAccountBillLines(shopId: string, accountId: string) {
 return prisma.$queryRaw<AccountDocLine[]>(Prisma.sql`
   select d."itemName" as item_name, d.pack, d.qty::float8 as qty, d."totalUnits" as total_units,
          d.batch, d.mrp::float8 as mrp, d."expDate"::text as exp_date,
          d.rate::float8 as rate, d.discount::float8 as discount, d.vat::float8 as vat, d.free::int as free
   from "BillDetail" d join "Bill" b on d."billId" = b.id
   where b."shopId" = ${shopId} and b."accountId" = ${accountId}
   order by b."billDate" desc, d."sortOrder"
 `);
}

// ---------------------------------------------------------------------------
// Bills
// ---------------------------------------------------------------------------

export type BillRow = {
 id: string;
 bill_number: string;
 bill_type: number;
 bill_date: Date;
 account_id: string;
 account_code: string;
 account_name: string;
 total_amount: unknown;
 vat_amount: unknown;
 discount_amount: unknown;
 bill_amount: unknown;
 paid_amount: unknown;
 balance: unknown;
 paid: boolean;
 memo: string | null;
 client: string | null;
 detail_count: number;
 created_at: Date;
 created_by: string | null;
 totalCgst?: unknown;
 totalSgst?: unknown;
 totalIgst?: unknown;
};

export type BillDetailRow = {
 id: string;
 item_name: string | null;
 pack: string | null;
 qty: unknown;
 total_units: number | null;
 batch: string | null;
 mrp: unknown;
 exp_date: Date | null;
 rate: unknown;
 discount: unknown;
 vat: unknown;
 cgstAmount?: unknown;
 sgstAmount?: unknown;
 igstAmount?: unknown;
 amount: unknown;
 free: number | null;
 hsn_code: string | null;
};

export type BillLineInput = InvoiceLineInput;

export async function listBills(
 shopId: string,
 filter ="all",
 search ="",
 from: string | null = null,
 to: string | null = null
) {
 return prisma.$queryRaw<BillRow[]>(
 Prisma.sql`select * from hb_bills_list(${shopId}::text, ${filter}::text, ${search}::text, ${from}::date, ${to}::date)`
 );
}

export async function getBill(shopId: string, id: string) {
 const rows = await prisma.$queryRaw<BillRow[]>(
 Prisma.sql`select * from hb_bill_get(${shopId}::text, ${id}::text)`
 );
 return rows[0] ?? null;
}

export async function getBillDetails(shopId: string, billId: string) {
 return prisma.$queryRaw<BillDetailRow[]>(
 Prisma.sql`select * from hb_bill_details(${shopId}::text, ${billId}::text)`
 );
}

export async function nextBillNumber(shopId: string) {
 const rows = await prisma.$queryRaw<{ next: string }[]>(
 Prisma.sql`select hb_bill_next_number(${shopId}::text) as next`
 );
 return rows[0]?.next ??"1";
}

export async function saveBill(input: {
 shopId: string;
 id?: string | null;
 accountId: string;
 billNumber: string;
 billType: number;
 billDate: string;
 memo: string;
 client: string;
 lines: BillLineInput[];
 amountPaid: number;
 payMethod: number;
 receiptNo: string;
 amount?: number;
 markup?: number;
 discountPct?: number;
}) {
 return write(Prisma.sql`
 select hb_bill_save(
 ${input.shopId}::text, ${text(input.id)}::text, ${input.accountId}::text,
 ${input.billNumber}::text, ${input.billType}::int, ${input.billDate}::timestamp,
 ${input.memo}::text, ${input.client}::text, ${JSON.stringify(input.lines)}::jsonb,
 ${input.amountPaid}::numeric, ${text(input.receiptNo)}::text, false::boolean,
 ${input.amount ?? 0}::numeric, ${input.markup ?? 0}::numeric, ${input.discountPct ?? 0}::numeric,
 p_pay_method => ${input.payMethod}::int
 ) as result
 `);
}

export async function deleteBill(shopId: string, id: string) {
 return write(
 Prisma.sql`select hb_bill_delete(${shopId}::text, ${id}::text) as result`
 );
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export type PaymentKind ="customer" |"distributor";

export type PaymentRow = {
 id: string;
 kind: PaymentKind;
 receipt_no: string | null;
 account_id: string;
 account_code: string;
 account_name: string;
 amount: unknown;
 allocated: unknown;
 unused: unknown;
 pay_method: number;
 payment_date: Date;
 memo: string | null;
 detail_count: number;
 created_at: Date;
 created_by: string | null;
 credit_source: string | null;
 reversal_of: string | null;
};

export type PaymentDocRow = {
 doc_id: string;
 doc_number: string;
 doc_date: Date;
 doc_amount: unknown;
 balance: unknown;
};

export type PaymentDetailRow = {
 doc_id: string;
 doc_number: string;
 doc_date: Date;
 amount_paid: unknown;
 doc_balance: unknown;
};

export type PaymentAllocation = { docId: string; amount: number };

export type AccountBalancesRow = {
 account_id: string;
 is_customer: boolean;
 balance: unknown;
 opening_balance: unknown;
 retainer_available: unknown;
 credit_available: unknown;
};

export type AccountStatementRow = {
 entry_kind:"document" |"payment" |"opening" |"credit_note";
 entry_id: string;
 entry_date: Date;
 reference: string;
 amount: unknown;
 doc_balance: unknown;
 paid: boolean | null;
 pay_method: number | null;
 unused: unknown;
};

export async function getAccountBalances(shopId: string, accountId: string) {
 const rows = await prisma.$queryRaw<AccountBalancesRow[]>(
 Prisma.sql`select * from hb_account_balances(${shopId}::text, ${accountId}::text)`
 );
 return rows[0] ?? null;
}

export async function getAccountStatement(shopId: string, accountId: string) {
 return prisma.$queryRaw<AccountStatementRow[]>(
 Prisma.sql`select * from hb_account_statement(${shopId}::text, ${accountId}::text)`
 );
}

export async function listPayments(
 shopId: string,
 kind: PaymentKind ="customer",
 search ="",
 from: string | null = null,
 to: string | null = null
) {
 return prisma.$queryRaw<PaymentRow[]>(
 Prisma.sql`select * from hb_payments_list(${shopId}::text, ${kind}::text, ${search}::text, ${from}::date, ${to}::date)`
 );
}

export async function getPayment(
 shopId: string,
 kind: PaymentKind,
 id: string
) {
 const rows = await prisma.$queryRaw<PaymentRow[]>(
 Prisma.sql`select * from hb_payment_get(${shopId}::text, ${kind}::text, ${id}::text)`
 );
 return rows[0] ?? null;
}

export async function getPaymentDetails(
 shopId: string,
 kind: PaymentKind,
 id: string
) {
 return prisma.$queryRaw<PaymentDetailRow[]>(
 Prisma.sql`select * from hb_payment_details(${shopId}::text, ${kind}::text, ${id}::text)`
 );
}

export async function openPaymentDocuments(
 shopId: string,
 kind: PaymentKind,
 accountId: string
) {
 return prisma.$queryRaw<PaymentDocRow[]>(
 Prisma.sql`select * from hb_payment_open_docs(${shopId}::text, ${kind}::text, ${accountId}::text)`
 );
}

export async function savePayment(input: {
 shopId: string;
 kind: PaymentKind;
 accountId: string;
 amount: number;
 payMethod: number;
 paymentDate: string;
 memo: string;
 receiptNo: string;
 allocations: PaymentAllocation[];
 source?: string;
 userId?: string | null;
}) {
 const session = await getSession();
 return write(Prisma.sql`
 select hb_payment_save(
 ${input.shopId}::text, ${input.kind}::text, ${input.accountId}::text,
 ${input.amount}::numeric, ${input.payMethod}::int,
 ${input.paymentDate}::timestamp, ${input.memo}::text,
 ${text(input.receiptNo)}::text, ${JSON.stringify(input.allocations)}::jsonb,
 ${input.source ?? "PAYMENT"}::text, ${text(input.userId ?? session?.userId)}::text
 ) as result
 `);
}

export async function deletePayment(
 shopId: string,
 kind: PaymentKind,
 id: string
) {
 return write(
 Prisma.sql`select hb_payment_delete(${shopId}::text, ${kind}::text, ${id}::text) as result`
 );
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

export type ExpenseCodeRow = {
 id: string; expense: string; description: string | null; rate: unknown; created_at: Date;
};
export type ExpenseLogRow = {
 id: string; expense: string; description: string | null; entry_date: Date;
 discount: unknown; markup: unknown; rate: unknown; qty: unknown; amount: unknown;
 created_at?: Date; created_by?: string | null;
};

export async function listExpenseCodes(shopId: string, search ="") {
 return prisma.$queryRaw<ExpenseCodeRow[]>(Prisma.sql`select * from hb_expense_codes_list(${shopId}::text, ${search}::text)`);
}
export async function getExpenseCode(shopId: string, id: string) {
 const rows = await prisma.$queryRaw<Omit<ExpenseCodeRow,"created_at">[]>(Prisma.sql`select * from hb_expense_code_get(${shopId}::text, ${id}::text)`);
 return rows[0] ?? null;
}
export async function saveExpenseCode(input: { shopId: string; id?: string | null; expense: string; description: string; rate: number }) {
 return write(Prisma.sql`select hb_expense_code_save(${input.shopId}::text, ${text(input.id)}::text, ${input.expense}::text, ${input.description}::text, ${input.rate}::numeric) as result`);
}
export async function deleteExpenseCode(shopId: string, id: string) {
 return write(Prisma.sql`select hb_expense_code_delete(${shopId}::text, ${id}::text) as result`);
}
export async function listExpenseLogs(shopId: string, search ="") {
 return prisma.$queryRaw<ExpenseLogRow[]>(Prisma.sql`select * from hb_expense_logs_list(${shopId}::text, ${search}::text)`);
}
export async function getExpenseLog(shopId: string, id: string) {
 const rows = await prisma.$queryRaw<ExpenseLogRow[]>(Prisma.sql`select * from hb_expense_log_get(${shopId}::text, ${id}::text)`);
 return rows[0] ?? null;
}
export async function saveExpenseLog(input: {
 shopId: string; id?: string | null; expense: string; description: string; entryDate: string;
 discount: number; markup: number; rate: number; qty: number;
}) {
 return write(Prisma.sql`select hb_expense_log_save(${input.shopId}::text, ${text(input.id)}::text, ${input.expense}::text, ${input.description}::text, ${input.entryDate}::timestamp, ${input.discount}::numeric, ${input.markup}::numeric, ${input.rate}::numeric, ${input.qty}::numeric) as result`);
}
export async function deleteExpenseLog(shopId: string, id: string) {
 return write(Prisma.sql`select hb_expense_log_delete(${shopId}::text, ${id}::text) as result`);
}

// ---------------------------------------------------------------------------
// Settings / Users / Reports
// ---------------------------------------------------------------------------

export type SettingsRow = {
 id: string; name: string; address: string | null; city: string | null; state: string | null;
 phone: string | null; email: string | null; pin: string | null; greeting: string | null;
 license_number: string | null; gst_tin_number: string | null; cst_number: string | null; website: string | null;
 state_code: string | null;
};
export type UserRow = { id: string; login_name: string; display_name: string | null; role_id: string; role_name: string; is_active: boolean; is_super_admin: boolean; created_at: Date };
export type SalesReportRow = { invoice_count: number; paid_count: number; unpaid_count: number; total_amount: unknown; total_vat: unknown; total_discount: unknown; invoice_amount: unknown; balance: unknown };
export type PurchaseReportRow = { bill_count: number; paid_count: number; unpaid_count: number; total_amount: unknown; total_vat: unknown; total_discount: unknown; bill_amount: unknown; balance: unknown };
export type PaymentReportRow = { customer_count: number; customer_cash: unknown; customer_retainer_applied: unknown; customer_refunded: unknown; customer_retainer_created: unknown; distributor_count: number; distributor_cash: unknown; distributor_credit_applied: unknown; distributor_refunded: unknown; distributor_credit_created: unknown };
export type ExpenseReportRow = { log_count: number; total_amount: unknown };

export async function getSettings(shopId: string) {
 const rows = await prisma.$queryRaw<SettingsRow[]>(Prisma.sql`select * from hb_settings_get(${shopId}::text)`);
 return rows[0] ?? null;
}
export async function saveSettings(input: { shopId: string } & Omit<SettingsRow,"id">) {
 return write(Prisma.sql`select hb_settings_save(${input.shopId}::text, ${input.name}::text, ${text(input.address)}::text, ${text(input.city)}::text, ${text(input.state)}::text, ${text(input.phone)}::text, ${text(input.email)}::text, ${text(input.pin)}::text, ${text(input.greeting)}::text, ${text(input.license_number)}::text, ${text(input.gst_tin_number)}::text, ${text(input.cst_number)}::text, ${text(input.website)}::text, ${text(input.state_code)}::text) as result`);
}
export async function listUsers(shopId: string) {
 return prisma.$queryRaw<UserRow[]>(Prisma.sql`select * from hb_users_list(${shopId}::text)`);
}
export async function saveUser(input: { shopId: string; id?: string | null; loginName: string; displayName: string; roleId: string; passwordHash: string | null }) {
 return write(Prisma.sql`select hb_user_save(${input.shopId}::text, ${text(input.id)}::text, ${input.loginName}::text, ${input.displayName}::text, ${text(input.passwordHash)}::text, ${input.roleId}::text) as result`);
}
export async function deleteUser(shopId: string, id: string) {
 return write(Prisma.sql`select hb_user_delete(${shopId}::text, ${id}::text) as result`);
}
export async function toggleUserActive(userId: string, active: boolean) {
 return write(Prisma.sql`select hb_user_toggle_active(${userId}::text, ${active}::boolean) as result`);
}

export type AllUserRow = { id: string; login_name: string; display_name: string | null; is_active: boolean; is_super_admin: boolean; created_at: Date };

export async function listAllUsers() {
 return prisma.$queryRaw<AllUserRow[]>(Prisma.sql`select * from hb_users_all_list()`);
}
export async function createUserWithShops(input: { loginName: string; displayName: string; passwordHash: string; assignments: { shopId: string; roleId: string }[] }) {
 return write(Prisma.sql`select hb_user_create(${input.loginName}::text, ${text(input.displayName)}::text, ${input.passwordHash}::text, ${JSON.stringify(input.assignments)}::jsonb) as result`);
}
export async function updateUserWithShops(input: { userId: string; loginName: string; displayName: string; passwordHash: string | null; isActive: boolean; assignments: { shopId: string; roleId: string }[] }) {
 return write(Prisma.sql`select hb_user_update(${input.userId}::text, ${input.loginName}::text, ${text(input.displayName)}::text, ${text(input.passwordHash)}::text, ${input.isActive}::boolean, ${JSON.stringify(input.assignments)}::jsonb) as result`);
}

export type ShopListRow = { id: string; name: string; city: string | null; phone: string | null; created_at: Date; user_count: number };
export type SuperAdminRow = { id: string; login_name: string; display_name: string | null; is_active: boolean; created_at: Date };

export async function listShops() {
 return prisma.$queryRaw<ShopListRow[]>(Prisma.sql`select * from hb_shops_list()`);
}
export async function createShop(input: { name: string; city: string; phone: string; ownerLogin: string; ownerDisplayName: string; ownerPasswordHash: string }) {
 return write(Prisma.sql`select hb_shop_create(${input.name}::text, ${text(input.city)}::text, ${text(input.phone)}::text, ${input.ownerLogin}::text, ${input.ownerDisplayName}::text, ${input.ownerPasswordHash}::text) as result`);
}
export async function listSuperAdmins() {
 return prisma.$queryRaw<SuperAdminRow[]>(Prisma.sql`select * from hb_super_admins_list()`);
}
export async function createSuperAdmin(input: { loginName: string; displayName: string; passwordHash: string }) {
 return write(Prisma.sql`select hb_super_admin_create(${input.loginName}::text, ${input.displayName}::text, ${input.passwordHash}::text) as result`);
}

// ---------------------------------------------------------------------------
// User shops (multi-shop support)
// ---------------------------------------------------------------------------

export type UserShopRow = { shop_id: string; shop_name: string; city: string | null; role_id: string; role_name: string };

export async function listUserShops(userId: string) {
 return prisma.$queryRaw<UserShopRow[]>(Prisma.sql`select * from hb_user_shops(${userId}::text)`);
}

// ---------------------------------------------------------------------------
// Roles & module access
// ---------------------------------------------------------------------------

export type RoleRow = { id: string; name: string; description: string | null; is_system: boolean; user_count: number; created_at: Date };
export type ModuleRow = { id: string; name: string; display_name: string; sort_order: number };
export type RoleAccessRow = { module_name: string; access: number };

export async function listRoles(shopId: string) {
 return prisma.$queryRaw<RoleRow[]>(Prisma.sql`select * from hb_roles_list(${shopId}::text)`);
}
export async function listModules() {
 return prisma.$queryRaw<ModuleRow[]>(Prisma.sql`select * from hb_modules_list()`);
}
export async function getRoleAccess(roleId: string) {
 return prisma.$queryRaw<RoleAccessRow[]>(Prisma.sql`select * from hb_role_module_access(${roleId}::text)`);
}
export async function saveRole(shopId: string, id: string | null, name: string, description: string) {
 return write(Prisma.sql`select hb_role_save(${shopId}::text, ${text(id)}::text, ${name}::text, ${description}::text) as result`);
}
export async function deleteRole(shopId: string, roleId: string) {
 return write(Prisma.sql`select hb_role_delete(${shopId}::text, ${roleId}::text) as result`);
}
export async function saveRoleAccess(roleId: string, access: Record<string, number>) {
 return write(Prisma.sql`select hb_role_access_save(${roleId}::text, ${JSON.stringify(access)}::jsonb) as result`);
}

export async function getReports(shopId: string, from: string | null = null, to: string | null = null) {
 const [sales, purchases, payments, expenses] = await Promise.all([
 prisma.$queryRaw<SalesReportRow[]>(Prisma.sql`select * from hb_report_sales(${shopId}::text, ${from}::date, ${to}::date)`),
 prisma.$queryRaw<PurchaseReportRow[]>(Prisma.sql`select * from hb_report_purchases(${shopId}::text, ${from}::date, ${to}::date)`),
 prisma.$queryRaw<PaymentReportRow[]>(Prisma.sql`select * from hb_report_payments(${shopId}::text, ${from}::date, ${to}::date)`),
 prisma.$queryRaw<ExpenseReportRow[]>(Prisma.sql`select * from hb_report_expenses(${shopId}::text, ${from}::date, ${to}::date)`),
 ]);
 return { sales: sales[0], purchases: purchases[0], payments: payments[0], expenses: expenses[0] };
}



// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

export type StockRow = {
 id: string; item_id: string; item_name: string; batch: string | null; pack: string | null;
 qty: unknown; units: number; mrp: unknown; exp_date: Date | null; updated_at: Date;
};
export type ReconciliationRow = {
 id: string; is_up: boolean; item_name: string | null; qty: unknown; total_units: unknown; batch: string | null; created_at: Date;
};

export async function listStock(shopId: string, search ="") {
 return prisma.$queryRaw<StockRow[]>(Prisma.sql`select * from hb_stock_list(${shopId}::text, ${search}::text)`);
}

export type AvailableStockItem = {
 name: string; pack: string | null; barcode: string | null;
 reorder_level: unknown; source: string; salt: string | null;
};

/** Catalogue items with available stock on hand (same qty/units rule as hb_stock_list batches). */
export async function listAvailableStockItems(shopId: string, search = "") {
 const q = search.trim();
 return prisma.$queryRaw<AvailableStockItem[]>(Prisma.sql`
  select distinct i.name, i.pack, i.barcode, i."reorderLevel", 'item'::text as source, m.salt
  from "ItemStock" s
  join "Item" i on i.id = s."itemId" and i."shopId" = s."shopId"
  left join "Medicine" m on m.id = i."medicineId"
  where s."shopId" = ${shopId}
    and (s.qty > 0 or coalesce(s.units, 0) > 0)
    and (
      ${q} = ''
      or i.name ilike '%' || ${q} || '%'
      or coalesce(i.barcode, '') ilike '%' || ${q} || '%'
      or coalesce(i.manufacturer, '') ilike '%' || ${q} || '%'
      or coalesce(m.salt, '') ilike '%' || ${q} || '%'
    )
  order by i.name
  limit 100
 `);
}
export type ItemHistoryRow = {
 move_date: Date;
 move_type:"Purchase" |"Sale" |"Credit Note (Distributor)" |"Credit Note (Customer)" |"Reconciliation";
 reference: string;
 party: string;
 qty: unknown;
 units: number | null;
 batch: string | null;
 amount: unknown;
};

export async function getItemHistory(shopId: string, itemName: string, batch?: string) {
 if (batch) {
 return prisma.$queryRaw<ItemHistoryRow[]>(
 Prisma.sql`select * from hb_item_history(${shopId}::text, ${itemName}::text, ${batch}::text)`
 );
 }
 return prisma.$queryRaw<ItemHistoryRow[]>(
 Prisma.sql`select * from hb_item_history(${shopId}::text, ${itemName}::text)`
 );
}

export type AccountHistoryRow = {
 entry_date: Date;
 entry_type: string;
 reference: string;
 debit: unknown;
 credit: unknown;
 balance: unknown;
 memo: string | null;
};

export async function getCustomerHistory(shopId: string, accountId: string) {
 return prisma.$queryRaw<AccountHistoryRow[]>(
 Prisma.sql`select * from hb_customer_history(${shopId}::text, ${accountId}::text)`
 );
}

export async function getDistributorHistory(shopId: string, accountId: string) {
 return prisma.$queryRaw<AccountHistoryRow[]>(
 Prisma.sql`select * from hb_distributor_history(${shopId}::text, ${accountId}::text)`
 );
}

export async function reconcileStock(input: { shopId: string; itemId: string; batch: string; newQty: number; newUnits: number }) {
 return write(Prisma.sql`select hb_stock_reconcile(${input.shopId}::text, ${input.itemId}::text, ${text(input.batch)}::text, ${input.newQty}::numeric, ${input.newUnits}::int) as result`);
}
export async function listReconciliations(shopId: string, search ="") {
 return prisma.$queryRaw<ReconciliationRow[]>(Prisma.sql`select * from hb_reconciliations_list(${shopId}::text, ${search}::text)`);
}

// ---------------------------------------------------------------------------
// Item default prices & taxes, per-account item lists, Change ID, quick docs
// ---------------------------------------------------------------------------

export type ItemDefaultRow = {
 id: string;
 item_id: string;
 item_name: string;
 batch: string | null;
 bill_discount: unknown;
 bill_vat: unknown;
 invoice_discount: unknown;
 invoice_markup: unknown;
 default_rate: unknown;
 default_mrp: unknown;
};

export type ItemDefaults = {
 default_rate: unknown;
 default_mrp: unknown;
 bill_discount: unknown;
 bill_vat: unknown;
 invoice_discount: unknown;
 invoice_markup: unknown;
};

export async function listItemDefaults(shopId: string) {
 return prisma.$queryRaw<ItemDefaultRow[]>(
 Prisma.sql`select * from hb_item_tax_list(${shopId}::text)`
 );
}

export async function saveItemDefault(input: {
 shopId: string;
 id?: string | null;
 itemId: string;
 batch: string;
 billDiscount: number | null;
 billVat: number | null;
 invoiceDiscount: number | null;
 invoiceMarkup: number | null;
 defaultRate: number | null;
 defaultMrp: number | null;
}) {
 return write(Prisma.sql`
 select hb_item_tax_save(
 ${input.shopId}::text, ${text(input.id)}::text, ${input.itemId}::text, ${text(input.batch)}::text,
 ${input.billDiscount}::numeric, ${input.billVat}::numeric,
 ${input.invoiceDiscount}::numeric, ${input.invoiceMarkup}::numeric,
 ${input.defaultRate}::numeric, ${input.defaultMrp}::numeric
 ) as result
 `);
}

export async function deleteItemDefault(shopId: string, id: string) {
 return write(Prisma.sql`select hb_item_tax_delete(${shopId}::text, ${id}::text) as result`);
}

export async function lookupItemDefaults(shopId: string, itemName: string, batch: string) {
 const rows = await prisma.$queryRaw<ItemDefaults[]>(
 Prisma.sql`select * from hb_item_defaults_lookup(${shopId}::text, ${itemName}::text, ${batch}::text)`
 );
 return rows[0] ?? null;
}

/** Latest purchase rate for an item + batch, matching stock valuation and profit reports. */
export async function itemLastCost(shopId: string, itemName: string, batch: string) {
  const rows = await prisma.$queryRaw<{ cost: unknown }[]>(
    Prisma.sql`select hb_item_last_cost(${shopId}::text, ${itemName}::text, ${batch}::text) as cost`
  );
  return Number(rows[0]?.cost ?? 0);
}

export async function listAccountItemRestrictions(shopId: string) {
 return prisma.$queryRaw<{ account_id: string; item_name: string }[]>(
 Prisma.sql`select * from hb_account_item_restrictions(${shopId}::text)`
 );
}

export async function listAccountItems(shopId: string, accountId: string) {
 return prisma.$queryRaw<{ item_name: string }[]>(
 Prisma.sql`select * from hb_account_items_list(${shopId}::text, ${accountId}::text)`
 );
}

export async function saveAccountItems(shopId: string, accountId: string, items: string[]) {
 return write(Prisma.sql`
 select hb_account_items_save(${shopId}::text, ${accountId}::text, ${JSON.stringify(items)}::jsonb) as result
 `);
}

export async function changeId(shopId: string, kind: string, oldValue: string, newValue: string) {
 return write(Prisma.sql`
 select hb_change_id(${shopId}::text, ${kind}::text, ${oldValue}::text, ${newValue}::text) as result
 `);
}

export type QuickContact = { name: string | null; address: string | null; phone: string | null; email: string | null };

export async function saveQuickBill(
 shopId: string,
 billNumber: string,
 contact: { name: string; address?: string; phone: string; email?: string }
) {
 return write(Prisma.sql`
 select hb_quick_bill_save(${shopId}::text, ${billNumber}::text, ${contact.name}::text,
 ${contact.address ??""}::text, ${contact.phone}::text, ${contact.email ??""}::text) as result
 `);
}

export async function getQuickBill(shopId: string, billNumber: string) {
 const rows = await prisma.$queryRaw<QuickContact[]>(
 Prisma.sql`select * from hb_quick_bill_get(${shopId}::text, ${billNumber}::text)`
 );
 return rows[0] ?? null;
}

export async function saveQuickInvoice(
 shopId: string,
 invoiceNumber: number,
 contact: { name: string; address?: string; phone: string; email?: string }
) {
 return write(Prisma.sql`
 select hb_quick_invoice_save(${shopId}::text, ${invoiceNumber}::int, ${contact.name}::text,
 ${contact.address ??""}::text, ${contact.phone}::text, ${contact.email ??""}::text) as result
 `);
}

export async function getQuickInvoice(shopId: string, invoiceNumber: number) {
 const rows = await prisma.$queryRaw<QuickContact[]>(
 Prisma.sql`select * from hb_quick_invoice_get(${shopId}::text, ${invoiceNumber}::int)`
 );
 return rows[0] ?? null;
}

/** Contact details for a quick (unlinked) customer credit note. */
export async function saveQuickCustomerNote(
 shopId: string,
 noteNumber: number,
 contact: { name: string; address?: string; phone: string }
) {
 return write(Prisma.sql`
 select hb_quick_customer_note_save(${shopId}::text, ${noteNumber}::int, ${contact.name}::text,
 ${contact.address ??""}::text, ${contact.phone}::text) as result
 `);
}

export async function getQuickCustomerNote(shopId: string, noteNumber: number) {
 const rows = await prisma.$queryRaw<QuickContact[]>(
 Prisma.sql`select * from hb_quick_customer_note_get(${shopId}::text, ${noteNumber}::int)`
 );
 return rows[0] ?? null;
}

/** Contact details for a quick (unlinked) distributor credit note. */
export async function saveQuickDistributorNote(
 shopId: string,
 noteNumber: string,
 contact: { name: string; address?: string; phone: string }
) {
 return write(Prisma.sql`
 select hb_quick_distributor_note_save(${shopId}::text, ${noteNumber}::text, ${contact.name}::text,
 ${contact.address ??""}::text, ${contact.phone}::text) as result
 `);
}

export async function getQuickDistributorNote(shopId: string, noteNumber: string) {
 const rows = await prisma.$queryRaw<QuickContact[]>(
 Prisma.sql`select * from hb_quick_distributor_note_get(${shopId}::text, ${noteNumber}::text)`
 );
 return rows[0] ?? null;
}

export type AccountContactRow = {
 home: string | null;
 work_contact: string | null;
 fax: string | null;
 skype: string | null;
 facebook: string | null;
};

export async function getAccountContacts(shopId: string, accountId: string) {
 const rows = await prisma.$queryRaw<AccountContactRow[]>(
 Prisma.sql`select * from hb_account_contacts_get(${shopId}::text, ${accountId}::text)`
 );
 return rows[0] ?? null;
}

export async function saveAccountContacts(
 shopId: string,
 accountId: string,
 contacts: { home: string; work: string; fax: string; skype: string; facebook: string }
) {
 return write(Prisma.sql`
 select hb_account_contacts_save(${shopId}::text, ${accountId}::text, ${contacts.home}::text,
 ${contacts.work}::text, ${contacts.fax}::text, ${contacts.skype}::text, ${contacts.facebook}::text) as result
 `);
}
export type RetainerRow = {
 id: string; entry_date: Date; account_id: string; account_code: string; account_name: string;
 kind:"RECEIVE" |"APPLY" |"REFUND" |"OPENING" |"REVERSE_APPLY" |"REVERSE_REFUND";
 amount: unknown; applied: unknown;
 balance_effect: unknown; method: number | null; memo: string | null; reference: string | null;
 source: string | null; remaining: unknown; reversal_of: string | null; created_by: string | null;
};
export type CreditRow = RetainerRow;

export type CreditLotRow = {
 lot_id: string; entry_date: Date; source: string; original: unknown; applied: unknown;
 refunded: unknown; remaining: unknown; reference: string | null; memo: string | null;
};

export type CreditTransactionKind =
 |"RECEIVE" |"APPLY" |"REFUND" |"REVERSE_APPLY" |"REVERSE_REFUND";

export async function listRetainers(shopId: string, search ="", from: string | null = null, to: string | null = null) {
 return prisma.$queryRaw<RetainerRow[]>(Prisma.sql`select * from hb_retainers_list(${shopId}::text, ${search}::text, ${from}::date, ${to}::date)`);
}
export async function listCredits(shopId: string, search ="", from: string | null = null, to: string | null = null) {
 return prisma.$queryRaw<CreditRow[]>(Prisma.sql`select * from hb_credits_list(${shopId}::text, ${search}::text, ${from}::date, ${to}::date)`);
}
export async function listCreditLots(shopId: string, kind: PaymentKind, accountId: string) {
 return prisma.$queryRaw<CreditLotRow[]>(
  Prisma.sql`select * from hb_credit_lots(${shopId}::text, ${kind}::text, ${accountId}::text)`
 );
}

export type CreditTransactionInput = {
 shopId: string;
 accountId: string;
 kind: CreditTransactionKind;
 amount: number;
 date: string;
 memo: string;
 receiptNo: string;
 allocations: PaymentAllocation[];
 source?: string;
 lotId?: string | null;
 method?: number;
 userId?: string | null;
};

export async function saveRetainer(input: CreditTransactionInput) {
 const session = await getSession();
 return write(Prisma.sql`select hb_retainer_save(
  ${input.shopId}::text, ${input.accountId}::text, ${input.kind}::text, ${input.amount}::numeric,
  ${input.date}::timestamp, ${input.memo}::text, ${text(input.receiptNo)}::text,
  ${JSON.stringify(input.allocations)}::jsonb, ${input.source ?? "PAYMENT"}::text,
  ${text(input.lotId)}::text, ${input.method ?? 1}::int, ${text(input.userId ?? session?.userId)}::text
 ) as result`);
}
export async function saveCredit(input: CreditTransactionInput) {
 const session = await getSession();
 return write(Prisma.sql`select hb_credit_save(
  ${input.shopId}::text, ${input.accountId}::text, ${input.kind}::text, ${input.amount}::numeric,
  ${input.date}::timestamp, ${input.memo}::text, ${text(input.receiptNo)}::text,
  ${JSON.stringify(input.allocations)}::jsonb, ${input.source ?? "PAYMENT"}::text,
  ${text(input.lotId)}::text, ${input.method ?? 1}::int, ${text(input.userId ?? session?.userId)}::text
 ) as result`);
}



export type GlobalSettingRow = { param_name: string; param_value: string | null; tab_name: string | null };

export async function listGlobalSettings(shopId: string) {
 return prisma.$queryRaw<GlobalSettingRow[]>(Prisma.sql`select * from hb_global_settings_list(${shopId}::text)`);
}

export async function saveGlobalSetting(shopId: string, paramName: string, paramValue: string, tabName ="General") {
 return write(Prisma.sql`select hb_global_setting_save(${shopId}::text, ${paramName}::text, ${paramValue}::text, ${tabName}::text) as result`);
}

// ---------------------------------------------------------------------------
// Credit notes
// ---------------------------------------------------------------------------

export type CustomerCreditNoteRow = {
 id: string; credit_note_number: number; note_date: Date; account_id: string; account_code: string; account_name: string;
 total_amount: unknown; vat_amount: unknown; discount_amount: unknown; note_amount: unknown; balance: unknown; paid: boolean; memo: string | null; client: string | null; detail_count: number;
 total_qty: unknown; total_units: number | null; batches: string | null;
 created_at: Date; created_by: string | null;
 totalCgst?: unknown; totalSgst?: unknown; totalIgst?: unknown;
};
export type DistributorCreditNoteRow = {
 id: string; credit_note_number: string; note_date: Date; account_id: string; account_code: string; account_name: string;
 total_amount: unknown; vat_amount: unknown; discount_amount: unknown; note_amount: unknown; balance: unknown; paid: boolean; memo: string | null; detail_count: number;
 total_qty: unknown; total_units: number | null; batches: string | null;
 created_at: Date; created_by: string | null;
 totalCgst?: unknown; totalSgst?: unknown; totalIgst?: unknown;
};
export type CreditNoteDetailRow = {
 id: string; item_name: string | null; pack: string | null; qty: unknown; total_units: number | null; batch: string | null; mrp: unknown; exp_date: Date | null;
 rate?: unknown; discount: unknown; vat: unknown; cgstAmount?: unknown; sgstAmount?: unknown; igstAmount?: unknown; amount: unknown; free?: number | null;
};

export async function listCustomerCreditNotes(shopId: string, filter ="all", search ="", from: string | null = null, to: string | null = null) {
 return prisma.$queryRaw<CustomerCreditNoteRow[]>(Prisma.sql`select * from hb_customer_credit_notes_list(${shopId}::text, ${filter}::text, ${search}::text, ${from}::date, ${to}::date)`);
}
export async function getCustomerCreditNote(shopId: string, id: string) {
 const rows = await prisma.$queryRaw<CustomerCreditNoteRow[]>(Prisma.sql`select * from hb_customer_credit_note_get(${shopId}::text, ${id}::text)`);
 return rows[0] ?? null;
}
export async function getCustomerCreditNoteDetails(shopId: string, noteId: string) {
 return prisma.$queryRaw<CreditNoteDetailRow[]>(Prisma.sql`select * from hb_customer_credit_note_details(${shopId}::text, ${noteId}::text)`);
}
export async function nextCustomerCreditNoteNumber(shopId: string) {
 const rows = await prisma.$queryRaw<{ hb_next_customer_credit_note_number: number }[]>(Prisma.sql`select hb_next_customer_credit_note_number(${shopId}::text)`);
 return rows[0]?.hb_next_customer_credit_note_number ?? 1;
}
export async function saveCustomerCreditNote(input: { shopId: string; id?: string | null; accountId: string; noteDate: string; memo: string; client: string; lines: unknown[]; amountPaid?: number; receiptNo?: string; userId?: string; payMethod?: number }) {
 return write(Prisma.sql`select hb_customer_credit_note_save(${input.shopId}::text, ${text(input.id)}::text, ${input.accountId}::text, ${input.noteDate}::timestamp, ${text(input.memo)}::text, ${text(input.client)}::text, ${JSON.stringify(input.lines)}::jsonb, ${input.amountPaid ?? 0}::numeric, ${text(input.receiptNo)}::text, ${text(input.userId)}::text, ${input.payMethod ?? 1}::integer) as result`);
}
export async function deleteCustomerCreditNote(shopId: string, id: string) {
 return write(Prisma.sql`select hb_customer_credit_note_delete(${shopId}::text, ${id}::text) as result`);
}

export async function listDistributorCreditNotes(shopId: string, filter ="all", search ="", from: string | null = null, to: string | null = null) {
 return prisma.$queryRaw<DistributorCreditNoteRow[]>(Prisma.sql`select * from hb_distributor_credit_notes_list(${shopId}::text, ${filter}::text, ${search}::text, ${from}::date, ${to}::date)`);
}
export async function getDistributorCreditNote(shopId: string, id: string) {
 const rows = await prisma.$queryRaw<DistributorCreditNoteRow[]>(Prisma.sql`select * from hb_distributor_credit_note_get(${shopId}::text, ${id}::text)`);
 return rows[0] ?? null;
}
export async function getDistributorCreditNoteDetails(shopId: string, noteId: string) {
 return prisma.$queryRaw<CreditNoteDetailRow[]>(Prisma.sql`select * from hb_distributor_credit_note_details(${shopId}::text, ${noteId}::text)`);
}
export async function saveDistributorCreditNote(input: { shopId: string; id?: string | null; accountId: string; noteNumber: string; noteDate: string; memo: string; lines: unknown[]; amountPaid?: number; receiptNo?: string; userId?: string; payMethod?: number }) {
 return write(Prisma.sql`select hb_distributor_credit_note_save(${input.shopId}::text, ${text(input.id)}::text, ${input.accountId}::text, ${input.noteNumber}::text, ${input.noteDate}::timestamp, ${text(input.memo)}::text, ${JSON.stringify(input.lines)}::jsonb, ${input.amountPaid ?? 0}::numeric, ${text(input.receiptNo)}::text, ${text(input.userId)}::text, ${input.payMethod ?? 1}::integer) as result`);
}
export async function deleteDistributorCreditNote(shopId: string, id: string) {
 return write(Prisma.sql`select hb_distributor_credit_note_delete(${shopId}::text, ${id}::text) as result`);
}

// ---------------------------------------------------------------------------
// Custom labels (legacy key/value labels)
// ---------------------------------------------------------------------------

export type CustomLabelRow = { id: string; label_key: string; label_value: string | null };

export async function listCustomLabels(shopId: string) {
 return prisma.$queryRaw<CustomLabelRow[]>(Prisma.sql`select * from hb_custom_labels_list(${shopId}::text)`);
}
export async function saveCustomLabel(input: { shopId: string; id?: string | null; key: string; value: string }) {
 return write(Prisma.sql`select hb_custom_label_save(${input.shopId}::text, ${text(input.id)}::text, ${input.key}::text, ${text(input.value)}::text) as result`);
}
export async function getLabelMap(shopId: string): Promise<Record<string, string>> {
 const rows = await listCustomLabels(shopId);
 const map: Record<string, string> = { ...DEFAULT_LABELS };
 for (const r of rows) if (r.label_value) map[r.label_key] = r.label_value;
 return map;
}
// ---------------------------------------------------------------------------
// Users, sessions and login throttling
// ---------------------------------------------------------------------------

export type UserStatusRow = {
 role_id: string;
 role_name: string;
 is_active: boolean;
 login_name: string;
 display_name: string | null;
 is_super_admin: boolean;
};

export async function getUserStatus(shopId: string, userId: string) {
 const rows = await prisma.$queryRaw<UserStatusRow[]>(
 Prisma.sql`select * from hb_user_status(${shopId}::text, ${userId}::text)`
 );
 return rows[0] ?? null;
}

export type GlobalUserStatusRow = {
 is_active: boolean;
 login_name: string;
 display_name: string | null;
 is_super_admin: boolean;
};

/** Super admins have no shop link, so their status comes from the user row itself. */
export async function getUserGlobalStatus(userId: string) {
 const rows = await prisma.$queryRaw<GlobalUserStatusRow[]>(
 Prisma.sql`select u."isActive" as is_active, u."loginName" as login_name, u."displayName" as display_name, u."isSuperAdmin" as is_super_admin from "User" u where u.id = ${userId}::text limit 1`
 );
 return rows[0] ?? null;
}

export async function loginThrottle(loginName: string) {
 const rows = await prisma.$queryRaw<{ locked_until: Date | null; failed_logins: number }[]>(
 Prisma.sql`select * from hb_login_throttle(${loginName}::text)`
 );
 return rows[0] ?? null;
}

export async function recordLoginFailure(loginName: string) {
 const rows = await prisma.$queryRaw<{ result: { locked: boolean; attemptsLeft?: number } }[]>(
 Prisma.sql`select hb_login_failed(${loginName}::text) as result`
 );
 return rows[0]?.result ?? { locked: false };
}

export async function recordLoginSuccess(userId: string) {
 await prisma.$queryRaw(Prisma.sql`select hb_login_succeeded(${userId}::text) as result`);
}

export async function setUserPassword(shopId: string, userId: string, passwordHash: string) {
 return write(
 Prisma.sql`select hb_user_password_set(${shopId}::text, ${userId}::text, ${passwordHash}::text) as result`
 );
}

export type AuditRow = {
 id: string;
 created_at: Date;
 user_name: string | null;
 action: string;
 entity: string | null;
 entity_id: string | null;
 summary: string | null;
 data: unknown;
};

export async function listAuditLog(shopId: string, limit = 200) {
 return prisma.$queryRaw<AuditRow[]>(
 Prisma.sql`select * from hb_audit_list(${shopId}::text, ${limit}::integer)`
 );
}

export async function globalSettingValue(shopId: string, paramName: string) {
 const rows = await prisma.$queryRaw<GlobalSettingRow[]>(
 Prisma.sql`select * from hb_global_settings_list(${shopId}::text)`
 );
 return rows.find((row) => row.param_name === paramName)?.param_value ?? null;
}

// ---------------------------------------------------------------------------
// Backup, logo and global search
// ---------------------------------------------------------------------------

export async function backupShop(shopId: string) {
 const rows = await prisma.$queryRaw<{ result: unknown }[]>(
 Prisma.sql`select hb_shop_backup(${shopId}::text) as result`
 );
 return rows[0]?.result ?? null;
}

export async function restoreShop(shopId: string, data: unknown) {
 return write(
 Prisma.sql`select hb_shop_restore(${shopId}::text, ${JSON.stringify(data)}::jsonb) as result`
 );
}

export async function saveShopLogo(shopId: string, logo: Buffer) {
 return write(Prisma.sql`select hb_shop_logo_save(${shopId}::text, ${logo}::bytea) as result`);
}

export async function getShopLogo(shopId: string) {
 const rows = await prisma.$queryRaw<{ logo: Buffer | null }[]>(
 Prisma.sql`select hb_shop_logo_get(${shopId}::text) as logo`
 );
 return rows[0]?.logo ?? null;
}

/** Only checks whether a logo is set, so prints don't transfer the image bytes. */
export async function hasShopLogo(shopId: string) {
 const rows = await prisma.$queryRaw<{ has_logo: boolean | null }[]>(
 Prisma.sql`select hb_shop_logo_exists(${shopId}::text) as has_logo`
 );
 return rows[0]?.has_logo ?? false;
}

export type SearchRow = { kind: string; id: string; label: string; detail: string | null };

export async function globalSearch(shopId: string, query: string) {
 return prisma.$queryRaw<SearchRow[]>(
 Prisma.sql`select * from hb_global_search(${shopId}::text, ${query}::text)`
 );
}

// ---------------------------------------------------------------------------
// Stock alerts and the invoice stock check
// ---------------------------------------------------------------------------

export type StockAlertRow = {
 kind:"EXPIRED" |"NEAR_EXPIRY" |"LOW_STOCK";
 item_id: string;
 item_name: string;
 batch: string | null;
 qty: unknown;
 units: number | null;
 exp_date: Date | null;
 days_left: number | null;
 threshold: unknown;
};

export async function listStockAlerts(shopId: string, expiryDays: number, lowThreshold: number) {
 return prisma.$queryRaw<StockAlertRow[]>(
 Prisma.sql`select * from hb_stock_alerts(${shopId}::text, ${expiryDays}::integer, ${lowThreshold}::numeric)`
 );
}

export async function upsertStock(input: {
 shopId: string;
 itemName: string;
 pack: string;
 batch: string;
 qty: number;
 units: number;
 mrp: number | null;
 expDate: string | null;
}) {
 await prisma.$executeRaw(
 Prisma.sql`select hb_item_stock_upsert(${input.shopId}::text, ${input.itemName}::text, ${input.pack}::text, ${input.batch}::text, ${input.qty}::numeric, ${input.units}::integer, ${input.mrp}::numeric, ${input.expDate}::timestamp)`
 );
}

export type StockCheckRow = {
 item_name: string;
 batch: string | null;
 need_qty: unknown;
 have_qty: unknown;
 need_units: number;
 have_units: number;
 exp_date: Date | null;
 expired: boolean;
};

export async function checkInvoiceStock(shopId: string, invoiceId: string | null, lines: unknown[]) {
 return prisma.$queryRaw<StockCheckRow[]>(
 Prisma.sql`select * from hb_invoice_stock_check(${shopId}::text, ${invoiceId}::text, ${JSON.stringify(lines)}::jsonb)`
 );
}

// ---------------------------------------------------------------------------
// Analysis reports
// ---------------------------------------------------------------------------

export type ItemSalesRow = {
 item_name: string;
 qty: unknown;
 sales_amount: unknown;
 vat_amount: unknown;
 discount_amount: unknown;
 net_amount: unknown;
 cost: unknown;
 profit: unknown;
};

export async function itemSalesReport(shopId: string, from: string | null, to: string | null) {
 return prisma.$queryRaw<ItemSalesRow[]>(
 Prisma.sql`select * from hb_item_sales_report(${shopId}::text, ${from}::date, ${to}::date)`
 );
}

export type StockValuationRow = {
 item_name: string;
 batch: string | null;
 qty: unknown;
 units: number;
 mrp: unknown;
 cost_rate: unknown;
 cost_value: unknown;
 mrp_value: unknown;
 exp_date: Date | null;
};

export async function stockValuation(shopId: string) {
 return prisma.$queryRaw<StockValuationRow[]>(
 Prisma.sql`select * from hb_stock_valuation(${shopId}::text)`
 );
}

export type HsnRow = { hsn_code: string; vat_rate: unknown; taxable: unknown; vat: unknown; total: unknown };

export async function hsnSummary(shopId: string, from: string | null, to: string | null) {
 return prisma.$queryRaw<HsnRow[]>(
 Prisma.sql`select * from hb_hsn_summary(${shopId}::text, ${from}::date, ${to}::date)`
 );
}

export type AgeingRow = {
 account_id: string;
 account_code: string;
 account_name: string;
 phone: string | null;
 credit_days: number;
 not_due: unknown;
 d1_30: unknown;
 d31_60: unknown;
 d61_90: unknown;
 d90_plus: unknown;
 total: unknown;
};

export async function ageing(shopId: string, kind:"customer" |"distributor", asOf: string) {
 return prisma.$queryRaw<AgeingRow[]>(
 Prisma.sql`select * from hb_ageing(${shopId}::text, ${kind}::text, ${asOf}::date)`
 );
}

export type DayBookRow = { entry_date: Date; receipts: unknown; payments: unknown; expenses: unknown; net: unknown };

export async function dayBook(shopId: string, from: string | null, to: string | null) {
 return prisma.$queryRaw<DayBookRow[]>(
 Prisma.sql`select * from hb_day_book(${shopId}::text, ${from}::date, ${to}::date)`
 );
}

export type ProfitLossRow = {
 sales: unknown;
 sales_returns: unknown;
 net_sales: unknown;
 cost_of_sales: unknown;
 gross_profit: unknown;
 expenses: unknown;
 net_profit: unknown;
};

export async function profitLoss(shopId: string, from: string | null, to: string | null) {
 const rows = await prisma.$queryRaw<ProfitLossRow[]>(
 Prisma.sql`select * from hb_profit_loss(${shopId}::text, ${from}::date, ${to}::date)`
 );
 return rows[0] ?? null;
}

export async function deleteCustomLabel(shopId: string, id: string) {
 return write(Prisma.sql`select hb_custom_label_delete(${shopId}::text, ${id}::text) as result`);
}

// ---------------------------------------------------------------------------
// FEFO batch list (sorted by expiry, nearest first)
// ---------------------------------------------------------------------------

export type FefoBatchRow = {
 batch: string | null; qty: unknown; units: number; mrp: unknown;
 exp_date: Date | null; days_left: number | null; expired: boolean;
};

export async function listBatchesFefo(shopId: string, itemName: string) {
 return prisma.$queryRaw<FefoBatchRow[]>(
 Prisma.sql`select * from hb_item_batches_fefo(${shopId}::text, ${itemName}::text)`
 );
}

// ---------------------------------------------------------------------------
// Daily cash closing
// ---------------------------------------------------------------------------

export type DayClosureSummaryRow = {
 cash_received: unknown; cash_paid: unknown; expenses: unknown;
 net_cash: unknown; is_closed: boolean; counted_cash: unknown;
 variance: unknown; closure_note: string | null;
};

export async function getDayClosureSummary(shopId: string, date: string) {
 const rows = await prisma.$queryRaw<DayClosureSummaryRow[]>(
 Prisma.sql`select * from hb_day_closure_summary(${shopId}::text, ${date}::date)`
 );
 return rows[0] ?? null;
}

export async function saveDayClosure(shopId: string, userId: string, date: string, systemCash: number, countedCash: number, note: string) {
 return write(Prisma.sql`select hb_day_closure_save(${shopId}::text, ${userId}::text, ${date}::date, ${systemCash}::numeric, ${countedCash}::numeric, ${note}::text) as result`);
}

// ---------------------------------------------------------------------------
// Dead / slow-moving stock
// ---------------------------------------------------------------------------

export type DeadStockRow = {
 item_id: string; item_name: string; batch: string | null; qty: unknown;
 mrp: unknown; stock_value: unknown; exp_date: Date | null;
 last_sale_date: Date | null; days_since_sale: number | null;
};

export async function deadStockReport(shopId: string, days = 90) {
 return prisma.$queryRaw<DeadStockRow[]>(
 Prisma.sql`select * from hb_dead_stock_report(${shopId}::text, ${days}::integer)`
 );
}

// ---------------------------------------------------------------------------
// Expiry value at risk
// ---------------------------------------------------------------------------

export type ExpiryRiskRow = {
 total_batches: number; total_qty: unknown; total_mrp_value: unknown;
 total_cost_value: unknown; expired_batches: number; expired_value: unknown;
 expiring_batches: number; expiring_value: unknown;
};

export async function expiryValueAtRisk(shopId: string, days = 90) {
 const rows = await prisma.$queryRaw<ExpiryRiskRow[]>(
 Prisma.sql`select * from hb_expiry_value_at_risk(${shopId}::text, ${days}::integer)`
 );
 return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// GSTR-1 export data
// ---------------------------------------------------------------------------

export type Gstr1B2bRow = {
 invoice_number: number; invoice_date: Date; invoice_value: unknown;
 place_of_supply: string; reverse_charge: string;
 buyer_gstin: string; buyer_name: string;
 hsn_code: string; taxable_value: unknown; igst: unknown; cgst: unknown; sgst: unknown;
 gst_rate: unknown;
};

export type Gstr1B2cRow = {
 invoice_number: number; invoice_date: Date; invoice_value: unknown;
 place_of_supply: string;
 hsn_code: string; taxable_value: unknown; igst: unknown; cgst: unknown; sgst: unknown;
 gst_rate: unknown;
};

export type Gstr1HsnRow = {
 hsn_code: string; description: string; uqc: string; total_qty: unknown;
 taxable_value: unknown; igst: unknown; cgst: unknown; sgst: unknown;
 total_value: unknown;
};

export async function gstr1B2b(shopId: string, from: string, to: string) {
 return prisma.$queryRaw<Gstr1B2bRow[]>(
 Prisma.sql`select * from hb_gstr1_b2b(${shopId}::text, ${from}::date, ${to}::date)`
 );
}

export async function gstr1B2c(shopId: string, from: string, to: string) {
 return prisma.$queryRaw<Gstr1B2cRow[]>(
 Prisma.sql`select * from hb_gstr1_b2c(${shopId}::text, ${from}::date, ${to}::date)`
 );
}

export async function gstr1Hsn(shopId: string, from: string, to: string) {
 return prisma.$queryRaw<Gstr1HsnRow[]>(
 Prisma.sql`select * from hb_gstr1_hsn(${shopId}::text, ${from}::date, ${to}::date)`
 );
}

// ---------------------------------------------------------------------------
// GSTR-3B summary
// ---------------------------------------------------------------------------

export type Gstr3bSummary = {
  outward_taxable: number; outward_igst: number; outward_cgst: number; outward_sgst: number;
  inward_taxable: number; inward_igst: number; inward_cgst: number; inward_sgst: number;
  net_igst: number; net_cgst: number; net_sgst: number; net_tax: number;
};

export async function gstr3bSummary(shopId: string, from: string, to: string): Promise<Gstr3bSummary> {
  const [invoices] = await prisma.$queryRaw<{ taxable: number; igst: number; cgst: number; sgst: number }[]>(
    Prisma.sql`SELECT COALESCE(SUM("totalAmount"), 0)::float8 as taxable, COALESCE(SUM("totalIgst"), 0)::float8 as igst, COALESCE(SUM("totalCgst"), 0)::float8 as cgst, COALESCE(SUM("totalSgst"), 0)::float8 as sgst FROM "Invoice" WHERE "shopId" = ${shopId} AND "invoiceDate" >= ${from}::date AND "invoiceDate" <= ${to}::date`
  );
  const [bills] = await prisma.$queryRaw<{ taxable: number; igst: number; cgst: number; sgst: number }[]>(
    Prisma.sql`SELECT COALESCE(SUM("totalAmount"), 0)::float8 as taxable, COALESCE(SUM("totalIgst"), 0)::float8 as igst, COALESCE(SUM("totalCgst"), 0)::float8 as cgst, COALESCE(SUM("totalSgst"), 0)::float8 as sgst FROM "Bill" WHERE "shopId" = ${shopId} AND "billDate" >= ${from}::date AND "billDate" <= ${to}::date`
  );
  const o = invoices ?? { taxable: 0, igst: 0, cgst: 0, sgst: 0 };
  const i = bills ?? { taxable: 0, igst: 0, cgst: 0, sgst: 0 };
  return {
    outward_taxable: o.taxable, outward_igst: o.igst, outward_cgst: o.cgst, outward_sgst: o.sgst,
    inward_taxable: i.taxable, inward_igst: i.igst, inward_cgst: i.cgst, inward_sgst: i.sgst,
    net_igst: Math.max(o.igst - i.igst, 0), net_cgst: Math.max(o.cgst - i.cgst, 0), net_sgst: Math.max(o.sgst - i.sgst, 0),
    net_tax: Math.max(o.igst - i.igst, 0) + Math.max(o.cgst - i.cgst, 0) + Math.max(o.sgst - i.sgst, 0),
  };
}

// ---------------------------------------------------------------------------
// Top items by margin
// ---------------------------------------------------------------------------

export type TopMarginRow = {
 item_name: string; qty: unknown; revenue: unknown; cost: unknown;
 profit: unknown; margin_pct: unknown;
};

export async function topItemsByMargin(shopId: string, from: string | null, to: string | null, limit = 20) {
 return prisma.$queryRaw<TopMarginRow[]>(
 Prisma.sql`select * from hb_top_items_by_margin(${shopId}::text, ${from}::date, ${to}::date, ${limit}::integer)`
 );
}

// ---------------------------------------------------------------------------
// Near-expiry returnable to distributor
// ---------------------------------------------------------------------------

export type NearExpiryReturnableRow = {
 item_id: string; item_name: string; batch: string | null; qty: unknown;
 mrp: unknown; stock_value: unknown; exp_date: Date | null; days_left: number;
 last_distributor_name: string | null; last_distributor_id: string | null;
};

export async function nearExpiryReturnable(shopId: string, days = 180) {
 return prisma.$queryRaw<NearExpiryReturnableRow[]>(
 Prisma.sql`select * from hb_near_expiry_returnable(${shopId}::text, ${days}::integer)`
 );
}

