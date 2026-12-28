import Link from"next/link";

import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { requireSession } from"@/lib/auth";
import {
 ageing,
 dayBook,
 deadStockReport,
 getLabelMap,
 getReports,
 gstr1B2b,
 gstr1B2c,
 gstr1Hsn,
 gstr3bSummary,
 hsnSummary,
 itemSalesReport,
 profitLoss,
 stockValuation,
 topItemsByMargin,
} from"@/lib/procedures";
import { formatDate, formatMoney } from"@/lib/utils";

export const instant = false;

function Stat({ label, value }: { label: string; value: string | number }) {
 return <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3"><p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-[var(--text)]">{value}</p></div>;
}

const ranges = [
 { key:"all", label:"All time" },
 { key:"today", label:"Today" },
 { key:"yesterday", label:"Yesterday" },
 { key:"week", label:"This week" },
 { key:"last_week", label:"Last week" },
 { key:"month", label:"This month" },
 { key:"last_month", label:"Last month" },
 { key:"year", label:"This year" },
 { key:"last_year", label:"Last year" },
] as const;

const views = [
 { key:"overview", label:"Overview" },
 { key:"item-sales", label:"Item sales" },
 { key:"valuation", label:"Stock valuation" },
 { key:"hsn", label:"GST / HSN" },
 { key:"gstr1", label:"GSTR-1" },
 { key:"gstr3b", label:"GSTR-3B" },
 { key:"ageing", label:"Ageing" },
 { key:"day-book", label:"Day book" },
 { key:"profit-loss", label:"Profit & loss" },
 { key:"dead-stock", label:"Dead stock" },
 { key:"top-margin", label:"Top margin" },
] as const;

type View = (typeof views)[number]["key"];

function isoDate(date: Date) {
 const month = String(date.getMonth() + 1).padStart(2,"0");
 const day = String(date.getDate()).padStart(2,"0");
 return `${date.getFullYear()}-${month}-${day}`;
}

const validDate = (value: string | undefined) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

function resolveRange(key: string, from: string | undefined, to: string | undefined) {
 const today = new Date();
 const offset = (days: number) => {
 const date = new Date(today);
 date.setDate(date.getDate() + days);
 return date;
 };
 const weekday = (today.getDay() + 6) % 7;
 switch (key) {
 case"today":
 return { from: isoDate(today), to: isoDate(today) };
 case"yesterday":
 return { from: isoDate(offset(-1)), to: isoDate(offset(-1)) };
 case"week":
 return { from: isoDate(offset(-weekday)), to: isoDate(offset(6 - weekday)) };
 case"last_week":
 return { from: isoDate(offset(-weekday - 7)), to: isoDate(offset(-weekday - 1)) };
 case"month":
 return {
 from: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)),
 to: isoDate(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
 };
 case"last_month":
 return {
 from: isoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
 to: isoDate(new Date(today.getFullYear(), today.getMonth(), 0)),
 };
 case"year":
 return {
 from: isoDate(new Date(today.getFullYear(), 0, 1)),
 to: isoDate(new Date(today.getFullYear(), 11, 31)),
 };
 case"last_year":
 return {
 from: isoDate(new Date(today.getFullYear() - 1, 0, 1)),
 to: isoDate(new Date(today.getFullYear() - 1, 11, 31)),
 };
 case"custom":
 return { from: validDate(from), to: validDate(to) };
 default:
 return { from: null, to: null };
 }
}

const money = (value: unknown) => formatMoney(value);
const qty = (value: unknown) => Number(value ?? 0);

function ReportTable({ head, children }: { head: string[]; children: React.ReactNode }) {
 return (
 <div className="max-h-[calc(100vh-320px)] overflow-y-auto overflow-x-auto">
 <table className="w-full text-sm">
 <thead className="sticky top-0 z-10">
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
 {head.map((label, index) => (
 <th key={label} className={index === 0 ?"px-4 py-2 font-semibold" : index === head.length - 1 || index > 0 ?"px-4 py-2 text-right font-semibold" :"px-4 py-2 font-semibold"}>
 {label}
 </th>
 ))}
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]">{children}</tbody>
 </table>
 </div>
 );
}

const cell ="px-4 py-2";
const cellRight ="px-4 py-2 text-right tabular-nums";

export default async function ReportsPage({
 searchParams,
}: {
 searchParams: Promise<{ range?: string; from?: string; to?: string; view?: string; party?: string; asOf?: string; print?: string }>;
}) {
 const session = await requireSession();
 const {
 range ="all",
 from: fromParam,
 to: toParam,
 view,
 party ="customer",
 asOf: asOfParam,
 print,
 } = await searchParams;
 const activeRange = range ==="custom" || ranges.some((item) => item.key === range) ? range :"all";
 const bounds = resolveRange(activeRange, fromParam, toParam);
 const activeView: View = views.some((item) => item.key === view) ? (view as View) :"overview";
 const activeParty = party ==="distributor" ?"distributor" :"customer";
 const printMode = print ==="1";
 const today = isoDate(new Date());
 const asOf = validDate(asOfParam) ?? today;
 const qs = (extra: Record<string, string>) =>
 new URLSearchParams({
 view: activeView,
 range: activeRange,
 from: bounds.from ??"",
 to: bounds.to ??"",
 ...extra,
 }).toString();
 const exportHref = `/api/export/data?${qs({ view: activeView ==="ageing" ? `ageing-${activeParty}s` : activeView, ...(activeView ==="ageing" ? { asOf } : {}) })}`;

 const cl = await getLabelMap(session.shopId);
 const summary = activeView ==="overview" ? await getReports(session.shopId, bounds.from, bounds.to) : null;
 const itemSales = activeView ==="item-sales" ? await itemSalesReport(session.shopId, bounds.from, bounds.to) : null;
 const valuation = activeView ==="valuation" ? await stockValuation(session.shopId) : null;
 const hsn = activeView ==="hsn" ? await hsnSummary(session.shopId, bounds.from, bounds.to) : null;
 const ageingRows = activeView ==="ageing" ? await ageing(session.shopId, activeParty, asOf) : null;
 const days = activeView ==="day-book" ? await dayBook(session.shopId, bounds.from, bounds.to) : null;
 const pl = activeView ==="profit-loss" ? await profitLoss(session.shopId, bounds.from, bounds.to) : null;
 const gstr1b2b = activeView ==="gstr1" && bounds.from && bounds.to ? await gstr1B2b(session.shopId, bounds.from, bounds.to) : null;
 const gstr1b2c = activeView ==="gstr1" && bounds.from && bounds.to ? await gstr1B2c(session.shopId, bounds.from, bounds.to) : null;
 const gstr1hsn = activeView ==="gstr1" && bounds.from && bounds.to ? await gstr1Hsn(session.shopId, bounds.from, bounds.to) : null;
 const gstr3b = activeView ==="gstr3b" && bounds.from && bounds.to ? await gstr3bSummary(session.shopId, bounds.from, bounds.to) : null;
 const deadStock = activeView ==="dead-stock" ? await deadStockReport(session.shopId) : null;
 const topMargin = activeView ==="top-margin" ? await topItemsByMargin(session.shopId, bounds.from, bounds.to) : null;

 const rangeLabel =
 activeRange ==="custom"
 ? `${bounds.from ??"start"} to ${bounds.to ??"today"}`
 : ranges.find((item) => item.key === activeRange)?.label ??"All time";

 return (
 <div className="space-y-6">
 {printMode ? <div className="rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 print:hidden">Print view — use your browser Print / Save as PDF. <Link className="font-semibold underline" href={`/reports?${qs({ view: activeView })}`}>Back to normal view</Link></div> : null}

 <div className="flex flex-wrap items-end justify-between gap-3" data-guide="reports-header">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Reports</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">Sales, purchases, analysis and tax summaries.</p>
 </div>
 <div className="flex items-center gap-2" data-guide="reports-export-actions">
 {activeView !=="overview" ? (
 <>
 <a href={exportHref} className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface)]">CSV</a>
 <a href={`${exportHref}&format=xlsx`} className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface)]">Excel</a>
 </>
 ) : (
 <>
 <a href={`/api/export/report?range=${encodeURIComponent(activeRange)}&from=${encodeURIComponent(bounds.from ??"")}&to=${encodeURIComponent(bounds.to ??"")}`} className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface)]">CSV</a>
 <a href={`/api/export/report?range=${encodeURIComponent(activeRange)}&from=${encodeURIComponent(bounds.from ??"")}&to=${encodeURIComponent(bounds.to ??"")}&format=xlsx`} className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface)]">Excel</a>
 </>
 )}
 <Link href={`/reports?${qs({ view: activeView, print:"1" })}`} className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface)]">Print view</Link>
 </div>
 </div>

 <div className="flex flex-wrap gap-1 rounded-lg bg-[var(--surface-alt)] p-1 print:hidden" data-guide="reports-view-tabs">
 {views.map((item) => (
 <Link
 key={item.key}
 href={`/reports?${qs({ view: item.key, range: activeRange })}`}
 className={activeView === item.key ?"rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-card" :"rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:text-[var(--text)]"}
 >
 {item.label}
 </Link>
 ))}
 </div>

 <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
 <div className="flex flex-wrap gap-1 rounded-lg bg-[var(--surface-alt)] p-1" data-guide="reports-range-presets">
 {ranges.map((item) => (
 <Link key={item.key} href={`/reports?${qs({ range: item.key })}`} className={activeRange === item.key ?"rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-card" :"rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:text-[var(--text)]"}>{item.label}</Link>
 ))}
 </div>
 <form method="get" action="/reports" className="flex flex-wrap items-end gap-2 text-xs text-[var(--text)]" data-guide="reports-custom-range">
 <input type="hidden" name="view" value={activeView} />
 <input type="hidden" name="range" value="custom" />
 <label className="flex flex-col gap-1">From<input type="date" name="from" defaultValue={bounds.from ??""} className="rounded-md border border-[var(--border)] px-2 py-1.5 text-sm" /></label>
 <label className="flex flex-col gap-1">To<input type="date" name="to" defaultValue={bounds.to ??""} className="rounded-md border border-[var(--border)] px-2 py-1.5 text-sm" /></label>
 <button type="submit" className="rounded-md bg-[var(--color-teal)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">Apply</button>
 </form>
 </div>

 <p className="text-xs text-[var(--text-muted)]">
 Showing {rangeLabel}
 {bounds.from && bounds.to && activeRange !=="custom" ? ` (${bounds.from} to ${bounds.to})` :""}.
 </p>

 {summary ? <SummaryView r={summary} /> : null}

 {itemSales ? (
 <Card>
 <CardHeader><CardTitle>{cl.ITEM} sales</CardTitle></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={[cl.ITEM,"Qty","Sales","GST","Discount","Net","Cost","Profit"]}>
 {itemSales.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={8}>No sales in this period.</td></tr>
 ) : (
 itemSales.map((row) => (
 <tr key={row.item_name}>
 <td className={cell}>{row.item_name}</td>
 <td className={cellRight}>{qty(row.qty)}</td>
 <td className={cellRight}>{money(row.sales_amount)}</td>
 <td className={cellRight}>{money(row.vat_amount)}</td>
 <td className={cellRight}>{money(row.discount_amount)}</td>
 <td className={cellRight}>{money(row.net_amount)}</td>
 <td className={cellRight}>{money(row.cost)}</td>
 <td className={cellRight}>{money(row.profit)}</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {valuation ? (
 <Card>
 <CardHeader><CardTitle>Stock valuation</CardTitle></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={[cl.ITEM,cl.CODE,"Qty","MRP","Cost rate","Cost value","MRP value","Expiry"]}>
 {valuation.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={8}>No stock on hand.</td></tr>
 ) : (
 valuation.map((row, index) => (
 <tr key={`${row.item_name}-${row.batch ??""}-${index}`}>
 <td className={cell}>{row.item_name}</td>
 <td className={cell}>{row.batch ??"—"}</td>
 <td className={cellRight}>{qty(row.qty)} {row.units ? `(${row.units})` :""}</td>
 <td className={cellRight}>{money(row.mrp)}</td>
 <td className={cellRight}>{money(row.cost_rate)}</td>
 <td className={cellRight}>{money(row.cost_value)}</td>
 <td className={cellRight}>{money(row.mrp_value)}</td>
 <td className={cell}>{formatDate(row.exp_date)}</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {hsn ? (
 <Card>
 <CardHeader><CardTitle>GST / {cl.HSNCODE} summary</CardTitle></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={[cl.HSNCODE,"GST %","Taxable","GST","Total"]}>
 {hsn.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={5}>No sales in this period.</td></tr>
 ) : (
 hsn.map((row) => (
 <tr key={`${row.hsn_code}-${row.vat_rate}`}>
 <td className={cell}>{row.hsn_code}</td>
 <td className={cellRight}>{qty(row.vat_rate)}</td>
 <td className={cellRight}>{money(row.taxable)}</td>
 <td className={cellRight}>{money(row.vat)}</td>
 <td className={cellRight}>{money(row.total)}</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {ageingRows ? (
 <Card>
 <CardHeader className="flex flex-wrap items-center justify-between gap-3">
 <CardTitle>Ageing — {activeParty ==="customer" ?"customers" :"distributors"}</CardTitle>
 <div className="flex flex-wrap items-end gap-2">
 <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
 {(["customer","distributor"] as const).map((kind) => (
 <Link key={kind} href={`/reports?${qs({ view:"ageing", party: kind, asOf })}`} className={activeParty === kind ?"rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-card" :"rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"}>
 {kind ==="customer" ?"Customers" :"Distributors"}
 </Link>
 ))}
 </div>
 <form method="get" action="/reports" className="flex items-end gap-2 text-xs text-[var(--text)]">
 <input type="hidden" name="view" value="ageing" />
 <input type="hidden" name="party" value={activeParty} />
 <input type="hidden" name="range" value={activeRange} />
 <input type="hidden" name="from" value={bounds.from ??""} />
 <input type="hidden" name="to" value={bounds.to ??""} />
 <label className="flex flex-col gap-1">As on<input type="date" name="asOf" defaultValue={asOf} className="rounded-md border border-[var(--border)] px-2 py-1.5 text-sm" /></label>
 <button type="submit" className="rounded-md bg-[var(--color-teal)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">Apply</button>
 </form>
 </div>
 </CardHeader>
 <CardBody className="p-0">
 <ReportTable head={["Account","Code","Credit days","Not due","1–30","31–60","61–90","90+","Total"]}>
 {ageingRows.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={9}>No outstanding balances.</td></tr>
 ) : (
 ageingRows.map((row) => (
 <tr key={row.account_id}>
 <td className={cell}>{row.account_name}</td>
 <td className={cell}>{row.account_code}</td>
 <td className={cellRight}>{row.credit_days}</td>
 <td className={cellRight}>{money(row.not_due)}</td>
 <td className={cellRight}>{money(row.d1_30)}</td>
 <td className={cellRight}>{money(row.d31_60)}</td>
 <td className={cellRight}>{money(row.d61_90)}</td>
 <td className={cellRight}>{money(row.d90_plus)}</td>
 <td className={cellRight}>{money(row.total)}</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {days ? (
 <Card>
 <CardHeader><CardTitle>Day book</CardTitle></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={["Date","Receipts","Payments","Expenses","Net"]}>
 {days.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={5}>No cash movement in this period.</td></tr>
 ) : (
 days.map((row) => (
 <tr key={String(row.entry_date)}>
 <td className={cell}>{formatDate(row.entry_date)}</td>
 <td className={cellRight}>{money(row.receipts)}</td>
 <td className={cellRight}>{money(row.payments)}</td>
 <td className={cellRight}>{money(row.expenses)}</td>
 <td className={cellRight}>{money(row.net)}</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {pl ? (
 <Card>
 <CardHeader><CardTitle>Profit &amp; loss</CardTitle></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={["Line","Amount"]}>
 <tr><td className={cell}>Sales (net of discount)</td><td className={cellRight}>{money(pl.sales)}</td></tr>
 <tr><td className={cell}>Sales returns</td><td className={cellRight}>{money(pl.sales_returns)}</td></tr>
 <tr><td className={cell}>Net sales</td><td className={cellRight}>{money(pl.net_sales)}</td></tr>
 <tr><td className={cell}>Cost of sales (last purchase rate)</td><td className={cellRight}>{money(pl.cost_of_sales)}</td></tr>
 <tr><td className={`${cell} font-semibold`}>Gross profit</td><td className={`${cellRight} font-semibold`}>{money(pl.gross_profit)}</td></tr>
 <tr><td className={cell}>Expenses</td><td className={cellRight}>{money(pl.expenses)}</td></tr>
 <tr><td className={`${cell} font-semibold`}>Net profit</td><td className={`${cellRight} font-semibold`}>{money(pl.net_profit)}</td></tr>
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {activeView ==="gstr1" && !bounds.from ? (
 <Card><CardBody className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">Select a date range to generate GSTR-1 data.</CardBody></Card>
 ) : null}

 {gstr1b2b ? (
 <Card>
 <CardHeader><CardTitle>GSTR-1 — B2B (registered buyers)</CardTitle></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={["Invoice #","Date","Buyer GSTIN","Buyer",cl.HSNCODE,"Taxable","CGST","SGST","IGST","Total"]}>
 {gstr1b2b.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={10}>No B2B invoices in this period.</td></tr>
 ) : (
 gstr1b2b.map((row, i) => (
 <tr key={i}>
 <td className={cell}>{row.invoice_number}</td>
 <td className={cell}>{formatDate(row.invoice_date)}</td>
 <td className={cell}>{row.buyer_gstin}</td>
 <td className={cell}>{row.buyer_name}</td>
 <td className={cell}>{row.hsn_code}</td>
 <td className={cellRight}>{money(row.taxable_value)}</td>
 <td className={cellRight}>{money(row.cgst)}</td>
 <td className={cellRight}>{money(row.sgst)}</td>
 <td className={cellRight}>{money(row.igst)}</td>
 <td className={cellRight}>{money(row.invoice_value)}</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {gstr1b2c ? (
 <Card>
 <CardHeader><CardTitle>GSTR-1 — B2C (unregistered buyers)</CardTitle></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={["Invoice #","Date","Place of supply",cl.HSNCODE,"Taxable","CGST","SGST","IGST","Total"]}>
 {gstr1b2c.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={9}>No B2C invoices in this period.</td></tr>
 ) : (
 gstr1b2c.map((row, i) => (
 <tr key={i}>
 <td className={cell}>{row.invoice_number}</td>
 <td className={cell}>{formatDate(row.invoice_date)}</td>
 <td className={cell}>{row.place_of_supply}</td>
 <td className={cell}>{row.hsn_code}</td>
 <td className={cellRight}>{money(row.taxable_value)}</td>
 <td className={cellRight}>{money(row.cgst)}</td>
 <td className={cellRight}>{money(row.sgst)}</td>
 <td className={cellRight}>{money(row.igst)}</td>
 <td className={cellRight}>{money(row.invoice_value)}</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {gstr1hsn ? (
 <Card>
 <CardHeader><CardTitle>GSTR-1 — {cl.HSNCODE} summary</CardTitle></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={[cl.HSNCODE,"Description","UQC","Qty","Taxable","CGST","SGST","IGST","Total"]}>
 {gstr1hsn.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={9}>No {cl.HSNCODE} data in this period.</td></tr>
 ) : (
 gstr1hsn.map((row) => (
 <tr key={row.hsn_code}>
 <td className={cell}>{row.hsn_code}</td>
 <td className={cell}>{row.description}</td>
 <td className={cell}>{row.uqc}</td>
 <td className={cellRight}>{qty(row.total_qty)}</td>
 <td className={cellRight}>{money(row.taxable_value)}</td>
 <td className={cellRight}>{money(row.cgst)}</td>
 <td className={cellRight}>{money(row.sgst)}</td>
 <td className={cellRight}>{money(row.igst)}</td>
 <td className={cellRight}>{money(row.total_value)}</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {activeView ==="gstr3b" && !bounds.from ? (
 <Card><CardBody className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">Select a date range to generate GSTR-3B summary.</CardBody></Card>
 ) : null}

 {gstr3b ? (
 <Card>
 <CardHeader className="flex flex-wrap items-center justify-between gap-3">
 <CardTitle>GSTR-3B summary</CardTitle>
 <a href={`/api/export/gstr3b?from=${bounds.from}&to=${bounds.to}`} className="inline-flex items-center gap-1 rounded bg-[var(--color-teal)] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-teal-light)]" download>Download JSON</a>
 </CardHeader>
 <CardBody className="p-0">
 <ReportTable head={["Section","Description","Taxable value","IGST","CGST","SGST"]}>
 <tr><td className={cell}>3.1</td><td className={cell}>Outward taxable supplies</td><td className={cellRight}>{money(gstr3b.outward_taxable)}</td><td className={cellRight}>{money(gstr3b.outward_igst)}</td><td className={cellRight}>{money(gstr3b.outward_cgst)}</td><td className={cellRight}>{money(gstr3b.outward_sgst)}</td></tr>
 <tr><td className={cell}>4A</td><td className={cell}>ITC Available (from purchases)</td><td className={cellRight}>{money(gstr3b.inward_taxable)}</td><td className={cellRight}>{money(gstr3b.inward_igst)}</td><td className={cellRight}>{money(gstr3b.inward_cgst)}</td><td className={cellRight}>{money(gstr3b.inward_sgst)}</td></tr>
 <tr className="font-semibold bg-[var(--row-hover)]"><td className={cell}>5</td><td className={cell}>Tax payable (output − ITC)</td><td className={cellRight}></td><td className={cellRight}>{money(gstr3b.net_igst)}</td><td className={cellRight}>{money(gstr3b.net_cgst)}</td><td className={cellRight}>{money(gstr3b.net_sgst)}</td></tr>
 <tr className="font-bold bg-[var(--row-hover)]"><td className={cell} colSpan={2}>Total tax payable</td><td className={cellRight} colSpan={4}>{money(gstr3b.net_tax)}</td></tr>
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {deadStock ? (
 <Card>
 <CardHeader><CardTitle>Dead / slow-moving stock</CardTitle><p className="mt-0.5 text-xs text-[var(--text-muted)]">{cl.ITEM}s with no sales in last 90 days</p></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={[cl.ITEM,cl.CODE,"Qty","MRP","Stock value","Expiry","Last sale","Days idle"]}>
 {deadStock.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={8}>No dead stock found.</td></tr>
 ) : (
 deadStock.map((row, i) => (
 <tr key={`${row.item_id}-${row.batch}-${i}`}>
 <td className={cell}>{row.item_name}</td>
 <td className={cell}>{row.batch ?? "—"}</td>
 <td className={cellRight}>{qty(row.qty)}</td>
 <td className={cellRight}>{money(row.mrp)}</td>
 <td className={cellRight}>{money(row.stock_value)}</td>
 <td className={cell}>{formatDate(row.exp_date)}</td>
 <td className={cell}>{formatDate(row.last_sale_date)}</td>
 <td className={cellRight}>{row.days_since_sale ?? "—"}</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}

 {topMargin ? (
 <Card>
 <CardHeader><CardTitle>Top items by margin</CardTitle></CardHeader>
 <CardBody className="p-0">
 <ReportTable head={[cl.ITEM,"Qty sold","Revenue","Cost","Profit","Margin %"]}>
 {topMargin.length === 0 ? (
 <tr><td className="px-4 py-6 text-sm text-[var(--text-muted)]" colSpan={6}>No sales in this period.</td></tr>
 ) : (
 topMargin.map((row) => (
 <tr key={row.item_name}>
 <td className={cell}>{row.item_name}</td>
 <td className={cellRight}>{qty(row.qty)}</td>
 <td className={cellRight}>{money(row.revenue)}</td>
 <td className={cellRight}>{money(row.cost)}</td>
 <td className={cellRight}>{money(row.profit)}</td>
 <td className={cellRight}>{Number(row.margin_pct ?? 0).toFixed(1)}%</td>
 </tr>
 ))
 )}
 </ReportTable>
 </CardBody>
 </Card>
 ) : null}
 </div>
 );
}

function SummaryView({ r }: { r: Awaited<ReturnType<typeof getReports>> }) {
 const s = r.sales; const p = r.purchases; const pay = r.payments; const e = r.expenses;
 return (
 <>
 <Card><CardHeader><CardTitle>Sales</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Invoices" value={s?.invoice_count ?? 0} /><Stat label="Paid / Unpaid" value={`${s?.paid_count ?? 0} / ${s?.unpaid_count ?? 0}`} /><Stat label="Subtotal" value={formatMoney(s?.total_amount)} /><Stat label="GST" value={formatMoney(s?.total_vat)} /><Stat label="Discount" value={formatMoney(s?.total_discount)} /><Stat label="Invoice amount" value={formatMoney(s?.invoice_amount)} /><Stat label="Open balance" value={formatMoney(s?.balance)} /></CardBody></Card>
 <Card><CardHeader><CardTitle>Purchases</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Bills" value={p?.bill_count ?? 0} /><Stat label="Paid / Unpaid" value={`${p?.paid_count ?? 0} / ${p?.unpaid_count ?? 0}`} /><Stat label="Subtotal" value={formatMoney(p?.total_amount)} /><Stat label="GST" value={formatMoney(p?.total_vat)} /><Stat label="Discount" value={formatMoney(p?.total_discount)} /><Stat label="Bill amount" value={formatMoney(p?.bill_amount)} /><Stat label="Open balance" value={formatMoney(p?.balance)} /></CardBody></Card>
 <Card><CardHeader><CardTitle>Payments</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Customer receipts" value={pay?.customer_count ?? 0} /><Stat label="Cash received" value={formatMoney(pay?.customer_cash)} /><Stat label="Retainer applied" value={formatMoney(pay?.customer_retainer_applied)} /><Stat label="Refunded to customers" value={formatMoney(pay?.customer_refunded)} /><Stat label="Distributor payments" value={pay?.distributor_count ?? 0} /><Stat label="Cash paid out" value={formatMoney(pay?.distributor_cash)} /><Stat label="Credit applied" value={formatMoney(pay?.distributor_credit_applied)} /><Stat label="Refunded by distributors" value={formatMoney(pay?.distributor_refunded)} /></CardBody></Card>
 <Card><CardHeader><CardTitle>Expenses</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2"><Stat label="Log entries" value={e?.log_count ?? 0} /><Stat label="Total expense" value={formatMoney(e?.total_amount)} /></CardBody></Card>
 <p className="text-xs text-[var(--text-muted)]">Net cash movement (approx.): received {formatMoney((Number(pay?.customer_cash ?? 0)) - (Number(pay?.customer_refunded ?? 0)))} minus paid out {formatMoney((Number(pay?.distributor_cash ?? 0)) - (Number(pay?.distributor_refunded ?? 0)))} minus expenses {formatMoney(e?.total_amount)}.</p>
 </>
 );
}
