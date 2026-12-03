import "server-only";

import { Prisma, type UserRole } from "@prisma/client";

import { prisma } from "@/lib/db";

/**
 * Every database operation goes through a stored procedure; see
 * prisma/migrations/20261203120000_stored_procedures/migration.sql.
 * This module is the only place that knows the function names and shapes,
 * so pages and actions never build SQL themselves.
 */

export type WriteCode =
  | "duplicate_name"
  | "duplicate_code"
  | "not_found"
  | "name_required"
  | "bad_type"
  | "bad_domain"
  | "code_exhausted"
  | "in_use"
  | "account_required"
  | "no_items"
  | "number_required"
  | "duplicate_number";

export type WriteResult = {
  ok: boolean;
  code?: WriteCode;
  id?: string;
  account_code?: string;
  invoices?: number;
  bills?: number;
  invoice_number?: number;
  invoice_amount?: number;
  bill_number?: string;
  bill_amount?: number;
  balance?: number;
};

export type LoginRow = {
  user_id: string;
  shop_id: string;
  role: UserRole;
  login_name: string;
  password_hash: string;
  is_active: boolean;
};

export type DashboardRow = {
  shop_name: string | null;
  greeting: string | null;
  item_count: number;
  group_count: number;
  account_count: number;
  invoice_count: number;
};

export type RecentItemRow = {
  id: string;
  name: string;
  pack: string | null;
  group_name: string | null;
  updated_at: Date;
};

export type ItemRow = {
  id: string;
  name: string;
  pack: string | null;
  location: string | null;
  manufacturer: string | null;
  description: string | null;
  group_id: string | null;
  group_name: string | null;
  updated_at: Date;
};

export type GroupRow = {
  id: string;
  name: string;
  description: string | null;
  domain: "CUSTOMER" | "DISTRIBUTOR" | "ITEM";
  item_count: number;
  account_count: number;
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
};

export type AccountDetailRow = AccountRow & {
  address1: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
};

const text = (value: string | null | undefined) => value ?? null;

async function write(query: Prisma.Sql): Promise<WriteResult> {
  const rows = await prisma.$queryRaw<{ result: WriteResult }[]>(query);
  return rows[0]?.result ?? { ok: false, code: "not_found" };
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

export async function getShop(shopId: string) {
  const rows = await prisma.$queryRaw<
    { id: string; name: string; greeting: string | null }[]
  >(Prisma.sql`select * from hb_shop_get(${shopId}::text)`);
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

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export async function listItems(shopId: string, search = "") {
  return prisma.$queryRaw<ItemRow[]>(
    Prisma.sql`select * from hb_items_list(${shopId}::text, ${search}::text)`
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
  groupId: string;
}) {
  return write(Prisma.sql`
    select hb_item_save(
      ${input.shopId}::text, ${text(input.id)}::text, ${input.name}::text,
      ${input.pack}::text, ${input.location}::text,
      ${input.manufacturer}::text, ${input.description}::text,
      ${input.groupId}::text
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

export async function listGroups(shopId: string) {
  return prisma.$queryRaw<GroupRow[]>(
    Prisma.sql`select * from hb_groups_list(${shopId}::text)`
  );
}

export async function getGroup(shopId: string, id: string) {
  const rows = await prisma.$queryRaw<Omit<GroupRow, "item_count" | "account_count">[]>(
    Prisma.sql`select * from hb_group_get(${shopId}::text, ${id}::text)`
  );
  return rows[0] ?? null;
}

export async function saveGroup(input: {
  shopId: string;
  id?: string | null;
  name: string;
  description: string;
  domain: "CUSTOMER" | "DISTRIBUTOR" | "ITEM";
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

export async function listAccounts(shopId: string, kind = "all", search = "") {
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

export async function saveAccount(input: {
  shopId: string;
  id?: string | null;
  type: "CUSTOMER" | "DISTRIBUTOR";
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
}) {
  return write(Prisma.sql`
    select hb_account_save(
      ${input.shopId}::text, ${text(input.id)}::text, ${input.type}::text,
      ${input.code}::text, ${input.salutation}::text,
      ${input.firstName}::text, ${input.middleName}::text, ${input.lastName}::text,
      ${input.parent}::text, ${input.groupId}::text, ${input.status}::int,
      ${input.phone}::text, ${input.mobile}::text, ${input.email}::text,
      ${input.website}::text, ${input.address1}::text, ${input.city}::text,
      ${input.state}::text, ${input.zip}::text, ${input.memo}::text
    ) as result
  `);
}

export async function deleteAccount(shopId: string, id: string) {
  return write(
    Prisma.sql`select hb_account_delete(${shopId}::text, ${id}::text) as result`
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
  filter = "all",
  search = ""
) {
  return prisma.$queryRaw<InvoiceRow[]>(
    Prisma.sql`select * from hb_invoices_list(${shopId}::text, ${filter}::text, ${search}::text)`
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
  receiptNo: string;
}) {
  return write(Prisma.sql`
    select hb_invoice_save(
      ${input.shopId}::text, ${text(input.id)}::text, ${input.accountId}::text,
      ${input.invoiceType}::int, ${input.invoiceDate}::timestamp,
      ${input.memo}::text, ${input.client}::text, ${JSON.stringify(input.lines)}::jsonb,
      ${input.amountPaid}::numeric, ${text(input.receiptNo)}::text
    ) as result
  `);
}

export async function deleteInvoice(shopId: string, id: string) {
  return write(
    Prisma.sql`select hb_invoice_delete(${shopId}::text, ${id}::text) as result`
  );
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
  amount: unknown;
  free: number | null;
  hsn_code: string | null;
};

export type BillLineInput = InvoiceLineInput;

export async function listBills(shopId: string, filter = "all", search = "") {
  return prisma.$queryRaw<BillRow[]>(
    Prisma.sql`select * from hb_bills_list(${shopId}::text, ${filter}::text, ${search}::text)`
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
  return rows[0]?.next ?? "1";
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
  receiptNo: string;
}) {
  return write(Prisma.sql`
    select hb_bill_save(
      ${input.shopId}::text, ${text(input.id)}::text, ${input.accountId}::text,
      ${input.billNumber}::text, ${input.billType}::int, ${input.billDate}::timestamp,
      ${input.memo}::text, ${input.client}::text, ${JSON.stringify(input.lines)}::jsonb,
      ${input.amountPaid}::numeric, ${text(input.receiptNo)}::text
    ) as result
  `);
}

export async function deleteBill(shopId: string, id: string) {
  return write(
    Prisma.sql`select hb_bill_delete(${shopId}::text, ${id}::text) as result`
  );
}
