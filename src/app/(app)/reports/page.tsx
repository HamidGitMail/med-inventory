import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSession } from "@/lib/auth";
import { getReports } from "@/lib/procedures";
import { formatMoney } from "@/lib/utils";

export const instant = false;

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl border border-slate-200/70 bg-slate-50/60 px-4 py-3"><p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-slate-900">{value}</p></div>;
}

const ranges = [
  { key: "all", label: "All time" },
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This week" },
  { key: "last_week", label: "Last week" },
  { key: "month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "year", label: "This year" },
  { key: "last_year", label: "Last year" },
] as const;

function isoDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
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
    case "today":
      return { from: isoDate(today), to: isoDate(today) };
    case "yesterday":
      return { from: isoDate(offset(-1)), to: isoDate(offset(-1)) };
    case "week":
      return { from: isoDate(offset(-weekday)), to: isoDate(offset(6 - weekday)) };
    case "last_week":
      return { from: isoDate(offset(-weekday - 7)), to: isoDate(offset(-weekday - 1)) };
    case "month":
      return {
        from: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)),
        to: isoDate(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
      };
    case "last_month":
      return {
        from: isoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
        to: isoDate(new Date(today.getFullYear(), today.getMonth(), 0)),
      };
    case "year":
      return {
        from: isoDate(new Date(today.getFullYear(), 0, 1)),
        to: isoDate(new Date(today.getFullYear(), 11, 31)),
      };
    case "last_year":
      return {
        from: isoDate(new Date(today.getFullYear() - 1, 0, 1)),
        to: isoDate(new Date(today.getFullYear() - 1, 11, 31)),
      };
    case "custom":
      return { from: validDate(from), to: validDate(to) };
    default:
      return { from: null, to: null };
  }
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string; print?: string }>;
}) {
  const session = await requireSession();
  const { range = "all", from: fromParam, to: toParam, print } = await searchParams;
  const activeRange = range === "custom" || ranges.some((item) => item.key === range) ? range : "all";
  const bounds = resolveRange(activeRange, fromParam, toParam);
  const r = await getReports(session.shopId, bounds.from, bounds.to);
  const s = r.sales; const p = r.purchases; const pay = r.payments; const e = r.expenses;
  const printMode = print === "1";
  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {printMode ? <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 print:hidden">Print view — use your browser Print / Save as PDF. <a className="font-semibold underline" href={`/reports?range=${encodeURIComponent(activeRange)}&from=${encodeURIComponent(bounds.from ?? "")}&to=${encodeURIComponent(bounds.to ?? "")}`}>Back to normal view</a></div> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight text-slate-900">Reports</h1><p className="mt-1 text-sm text-slate-500">Summary of sales, purchases, payments and expenses.</p></div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {ranges.map((item) => (
            <a key={item.key} href={`/reports?range=${item.key}`} className={activeRange === item.key ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm" : "rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"}>{item.label}</a>
          ))}
        </div>
        <form method="get" className="flex flex-wrap items-end gap-2 text-xs text-slate-600">
          <input type="hidden" name="range" value="custom" />
          <label className="flex flex-col gap-1">From<input type="date" name="from" defaultValue={bounds.from ?? ""} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" /></label>
          <label className="flex flex-col gap-1">To<input type="date" name="to" defaultValue={bounds.to ?? ""} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" /></label>
          <button type="submit" className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700">Apply</button>
        </form>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Showing {activeRange === "custom" ? `${bounds.from ?? "start"} to ${bounds.to ?? "today"}` : ranges.find((item) => item.key === activeRange)?.label ?? "All time"}
          {bounds.from && bounds.to ? ` (${bounds.from} to ${bounds.to})` : ""}.
        </p>
        <div className="flex items-center gap-2">
          <a href={`/api/export/report?range=${encodeURIComponent(activeRange)}&from=${encodeURIComponent(bounds.from ?? "")}&to=${encodeURIComponent(bounds.to ?? "")}`} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Export CSV</a>
          <a href={`/reports?range=${encodeURIComponent(activeRange)}&from=${encodeURIComponent(bounds.from ?? "")}&to=${encodeURIComponent(bounds.to ?? "")}&print=1`} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Print view</a>
        </div>
      </div>
      <Card><CardHeader><CardTitle>Sales</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Invoices" value={s?.invoice_count ?? 0} /><Stat label="Paid / Unpaid" value={`${s?.paid_count ?? 0} / ${s?.unpaid_count ?? 0}`} /><Stat label="Subtotal" value={formatMoney(s?.total_amount)} /><Stat label="VAT" value={formatMoney(s?.total_vat)} /><Stat label="Discount" value={formatMoney(s?.total_discount)} /><Stat label="Invoice amount" value={formatMoney(s?.invoice_amount)} /><Stat label="Open balance" value={formatMoney(s?.balance)} /></CardBody></Card>
      <Card><CardHeader><CardTitle>Purchases</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Bills" value={p?.bill_count ?? 0} /><Stat label="Paid / Unpaid" value={`${p?.paid_count ?? 0} / ${p?.unpaid_count ?? 0}`} /><Stat label="Subtotal" value={formatMoney(p?.total_amount)} /><Stat label="VAT" value={formatMoney(p?.total_vat)} /><Stat label="Discount" value={formatMoney(p?.total_discount)} /><Stat label="Bill amount" value={formatMoney(p?.bill_amount)} /><Stat label="Open balance" value={formatMoney(p?.balance)} /></CardBody></Card>
      <Card><CardHeader><CardTitle>Payments</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Customer receipts" value={pay?.customer_count ?? 0} /><Stat label="Cash received" value={formatMoney(pay?.customer_cash)} /><Stat label="Retainer applied" value={formatMoney(pay?.customer_retainer_applied)} /><Stat label="Refunded to customers" value={formatMoney(pay?.customer_refunded)} /><Stat label="Distributor payments" value={pay?.distributor_count ?? 0} /><Stat label="Cash paid out" value={formatMoney(pay?.distributor_cash)} /><Stat label="Credit applied" value={formatMoney(pay?.distributor_credit_applied)} /><Stat label="Refunded by distributors" value={formatMoney(pay?.distributor_refunded)} /></CardBody></Card>
      <Card><CardHeader><CardTitle>Expenses</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2"><Stat label="Log entries" value={e?.log_count ?? 0} /><Stat label="Total expense" value={formatMoney(e?.total_amount)} /></CardBody></Card>
      <p className="text-xs text-slate-400">Net cash movement (approx.): received {formatMoney((Number(pay?.customer_cash ?? 0)) - (Number(pay?.customer_refunded ?? 0)))} minus paid out {formatMoney((Number(pay?.distributor_cash ?? 0)) - (Number(pay?.distributor_refunded ?? 0)))} minus expenses {formatMoney(e?.total_amount)}.</p>
    </div>
  );
}
