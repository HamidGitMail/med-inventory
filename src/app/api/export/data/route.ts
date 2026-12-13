import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import {
  ageing,
  dayBook,
  getAccountStatement,
  hsnSummary,
  itemSalesReport,
  listAccounts,
  listBills,
  listInvoices,
  listItems,
  listStock,
  profitLoss,
  stockValuation,
} from "@/lib/procedures";

type Cell = string | number | null | undefined;

const dateParam = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
const day = (value: Date | string | null | undefined) => (value ? new Date(value).toISOString().slice(0, 10) : "");
const amount = (value: unknown) => Number(value ?? 0).toFixed(2);

/** One CSV per list or report view, for spreadsheets and accountants. */
export async function GET(request: Request) {
  const session = await requireSession();
  const shopId = session.shopId;
  const url = new URL(request.url);
  const view = url.searchParams.get("view") ?? "";
  const from = dateParam(url.searchParams.get("from"));
  const to = dateParam(url.searchParams.get("to"));
  const today = new Date().toISOString().slice(0, 10);

  let header: string[] = [];
  let rows: Cell[][] = [];

  switch (view) {
    case "items": {
      header = ["Name", "Pack", "Group", "Manufacturer", "Location", "Barcode", "Reorder level"];
      rows = (await listItems(shopId, "")).map((item) => [
        item.name,
        item.pack,
        item.group_name,
        item.manufacturer,
        item.location,
        item.barcode,
        item.reorder_level === null ? "" : Number(item.reorder_level),
      ]);
      break;
    }
    case "accounts": {
      header = ["Code", "Type", "Name", "Phone", "Mobile", "Email", "Opening", "Retainer available", "Credit available", "Balance due", "Website", "Address", "City", "State", "PIN/ZIP"];
      rows = (await listAccounts(shopId, "all", "")).map((account) => [
        account.code,
        account.is_customer ? "Customer" : "Distributor",
        [account.salutation, account.first_name, account.middle_name, account.last_name].filter(Boolean).join(" ") || account.parent,
        account.phone,
        account.mobile,
        account.email,
        amount(account.opening_balance),
        amount(account.retainer_available),
        amount(account.credit_available),
        amount(account.balance),
        account.website,
        account.address1,
        account.city,
        account.state,
        account.zip,
      ]);
      break;
    }
    case "stock": {
      header = ["Item", "Batch", "Pack", "Qty", "Units", "MRP", "Expiry"];
      rows = (await listStock(shopId, "")).map((row) => [
        row.item_name,
        row.batch,
        row.pack,
        Number(row.qty),
        row.units,
        amount(row.mrp),
        day(row.exp_date),
      ]);
      break;
    }
    case "sales": {
      header = ["Invoice", "Date", "Account", "Client", "Total", "GST", "Discount", "Amount", "Balance"];
      rows = (await listInvoices(shopId, "all", "", from, to)).map((invoice) => [
        invoice.invoice_number,
        day(invoice.invoice_date),
        invoice.account_name,
        invoice.client,
        amount(invoice.total_amount),
        amount(invoice.vat_amount),
        amount(invoice.discount_amount),
        amount(invoice.invoice_amount),
        amount(invoice.balance),
      ]);
      break;
    }
    case "purchases": {
      header = ["Bill", "Date", "Distributor", "Client", "Total", "GST", "Discount", "Amount", "Balance"];
      rows = (await listBills(shopId, "all", "", from, to)).map((bill) => [
        bill.bill_number,
        day(bill.bill_date),
        bill.account_name,
        bill.client,
        amount(bill.total_amount),
        amount(bill.vat_amount),
        amount(bill.discount_amount),
        amount(bill.bill_amount),
        amount(bill.balance),
      ]);
      break;
    }
    case "ageing-customers":
    case "ageing-distributors": {
      header = ["Account", "Code", "Phone", "Credit days", "Not due", "1-30 days", "31-60 days", "61-90 days", "Over 90 days", "Total"];
      const asOf = dateParam(url.searchParams.get("asOf")) ?? today;
      rows = (await ageing(shopId, view === "ageing-customers" ? "customer" : "distributor", asOf)).map((row) => [
        row.account_name,
        row.account_code,
        row.phone,
        row.credit_days,
        amount(row.not_due),
        amount(row.d1_30),
        amount(row.d31_60),
        amount(row.d61_90),
        amount(row.d90_plus),
        amount(row.total),
      ]);
      break;
    }
    case "item-sales": {
      header = ["Item", "Qty", "Sales", "GST", "Discount", "Net", "Cost", "Profit"];
      rows = (await itemSalesReport(shopId, from, to)).map((row) => [
        row.item_name,
        Number(row.qty),
        amount(row.sales_amount),
        amount(row.vat_amount),
        amount(row.discount_amount),
        amount(row.net_amount),
        amount(row.cost),
        amount(row.profit),
      ]);
      break;
    }
    case "hsn": {
      header = ["HSN", "GST %", "Taxable", "GST", "Total"];
      rows = (await hsnSummary(shopId, from, to)).map((row) => [
        row.hsn_code,
        Number(row.vat_rate),
        amount(row.taxable),
        amount(row.vat),
        amount(row.total),
      ]);
      break;
    }
    case "valuation": {
      header = ["Item", "Batch", "Qty", "Units", "MRP", "Cost rate", "Cost value", "MRP value", "Expiry"];
      rows = (await stockValuation(shopId)).map((row) => [
        row.item_name,
        row.batch,
        Number(row.qty),
        row.units,
        amount(row.mrp),
        amount(row.cost_rate),
        amount(row.cost_value),
        amount(row.mrp_value),
        day(row.exp_date),
      ]);
      break;
    }
    case "day-book": {
      header = ["Date", "Receipts", "Payments", "Expenses", "Net"];
      rows = (await dayBook(shopId, from, to)).map((row) => [
        day(row.entry_date),
        amount(row.receipts),
        amount(row.payments),
        amount(row.expenses),
        amount(row.net),
      ]);
      break;
    }
    case "profit-loss": {
      const row = await profitLoss(shopId, from, to);
      header = ["Line", "Amount"];
      rows = row
        ? [
            ["Sales (net of discount)", amount(row.sales)],
            ["Sales returns", amount(row.sales_returns)],
            ["Net sales", amount(row.net_sales)],
            ["Cost of sales (last purchase rate)", amount(row.cost_of_sales)],
            ["Gross profit", amount(row.gross_profit)],
            ["Expenses", amount(row.expenses)],
            ["Net profit", amount(row.net_profit)],
          ]
        : [];
      break;
    }
    case "statement": {
      const accountId = url.searchParams.get("id") ?? "";
      header = ["Date", "Entry", "Reference", "Amount", "Doc balance", "Paid", "Unused"];
      rows = (await getAccountStatement(shopId, accountId)).map((row) => [
        day(row.entry_date),
        row.entry_kind,
        row.reference,
        amount(row.amount),
        row.doc_balance === null ? "" : amount(row.doc_balance),
        row.paid === null ? "" : row.paid ? "yes" : "no",
        row.unused === null ? "" : amount(row.unused),
      ]);
      break;
    }
    default:
      return new NextResponse("Unknown export", { status: 404 });
  }

  return new NextResponse(toCsv([header, ...rows]), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${view}-${today}.csv"`,
      "cache-control": "no-store",
    },
  });
}
