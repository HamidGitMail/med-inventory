import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSession } from "@/lib/auth";
import { getReports } from "@/lib/procedures";
import { formatMoney } from "@/lib/utils";

export const instant = false;

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"><p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold text-slate-900">{value}</p></div>;
}

export default async function ReportsPage() {
  const session = await requireSession();
  const r = await getReports(session.shopId);
  const s = r.sales; const p = r.purchases; const pay = r.payments; const e = r.expenses;
  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight text-slate-900">Reports</h1><p className="mt-1 text-sm text-slate-500">Summary of sales, purchases, payments and expenses.</p></div>
      <Card><CardHeader><CardTitle>Sales</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Invoices" value={s?.invoice_count ?? 0} /><Stat label="Paid / Unpaid" value={`${s?.paid_count ?? 0} / ${s?.unpaid_count ?? 0}`} /><Stat label="Invoice amount" value={formatMoney(s?.invoice_amount)} /><Stat label="Open balance" value={formatMoney(s?.balance)} /></CardBody></Card>
      <Card><CardHeader><CardTitle>Purchases</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Bills" value={p?.bill_count ?? 0} /><Stat label="Paid / Unpaid" value={`${p?.paid_count ?? 0} / ${p?.unpaid_count ?? 0}`} /><Stat label="Bill amount" value={formatMoney(p?.bill_amount)} /><Stat label="Open balance" value={formatMoney(p?.balance)} /></CardBody></Card>
      <Card><CardHeader><CardTitle>Payments</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Customer receipts" value={pay?.customer_count ?? 0} /><Stat label="Received" value={formatMoney(pay?.customer_amount)} /><Stat label="Distributor payments" value={pay?.distributor_count ?? 0} /><Stat label="Paid out" value={formatMoney(pay?.distributor_amount)} /></CardBody></Card>
      <Card><CardHeader><CardTitle>Expenses</CardTitle></CardHeader><CardBody className="grid gap-3 sm:grid-cols-2"><Stat label="Log entries" value={e?.log_count ?? 0} /><Stat label="Total expense" value={formatMoney(e?.total_amount)} /></CardBody></Card>
    </div>
  );
}
