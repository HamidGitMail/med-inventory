import { NextResponse } from"next/server";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { buildExcel } from"@/lib/excel";
import { getReports } from"@/lib/procedures";

function csvEscape(v: unknown) {
 const s = String(v ??"");
 return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: Request) {
 const session = await requireAccess(MODULE.REPORTS, ACCESS.READ);
 const url = new URL(request.url);
 const from = url.searchParams.get("from");
 const to = url.searchParams.get("to");
 const range = url.searchParams.get("range") ??"all";
 const r = await getReports(session.shopId, from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : null, to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : null);
 const rows: (string | number)[][] = [
 ["Report","Metric","Value"],
 ["Meta","Range", range],
 ["Meta","From", from ??""],
 ["Meta","To", to ??""],
 ["Sales","Invoices", r.sales?.invoice_count ?? 0],
 ["Sales","Paid", r.sales?.paid_count ?? 0],
 ["Sales","Unpaid", r.sales?.unpaid_count ?? 0],
 ["Sales","Total amount", Number(r.sales?.total_amount ?? 0)],
 ["Sales","GST", Number(r.sales?.total_vat ?? 0)],
 ["Sales","Discount", Number(r.sales?.total_discount ?? 0)],
 ["Sales","Invoice amount", Number(r.sales?.invoice_amount ?? 0)],
 ["Sales","Balance", Number(r.sales?.balance ?? 0)],
 ["Purchases","Bills", r.purchases?.bill_count ?? 0],
 ["Purchases","Paid", r.purchases?.paid_count ?? 0],
 ["Purchases","Unpaid", r.purchases?.unpaid_count ?? 0],
 ["Purchases","Bill amount", Number(r.purchases?.bill_amount ?? 0)],
 ["Purchases","Balance", Number(r.purchases?.balance ?? 0)],
 ["Payments","Customer receipts count", r.payments?.customer_count ?? 0],
 ["Payments","Cash received", Number(r.payments?.customer_cash ?? 0)],
 ["Payments","Retainer applied", Number(r.payments?.customer_retainer_applied ?? 0)],
 ["Payments","Refunded to customers", Number(r.payments?.customer_refunded ?? 0)],
 ["Payments","Distributor payments count", r.payments?.distributor_count ?? 0],
 ["Payments","Cash paid out", Number(r.payments?.distributor_cash ?? 0)],
 ["Payments","Credit applied", Number(r.payments?.distributor_credit_applied ?? 0)],
 ["Payments","Refunded by distributors", Number(r.payments?.distributor_refunded ?? 0)],
 ["Expenses","Log entries", r.expenses?.log_count ?? 0],
 ["Expenses","Total expense", Number(r.expenses?.total_amount ?? 0)],
 ];
 const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
 const [header, ...dataRows] = rows;

 if (format === "xlsx") {
 const buffer = await buildExcel("Report", header as string[], dataRows);
 return new NextResponse(new Blob([buffer as BlobPart]), {
 headers: {
"content-type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
"content-disposition": `attachment; filename="hissaabbook-report-${range}.xlsx"`,
"cache-control":"no-store",
 },
 });
 }

 const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\n");
 return new NextResponse(csv, { headers: {"content-type":"text/csv; charset=utf-8","content-disposition": `attachment; filename="hissaabbook-report-${range}.csv"` } });
}
