import Link from "next/link";
import { Package, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Flash } from "@/components/ui/flash";
import { Input } from "@/components/ui/form-controls";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { requireSession } from "@/lib/auth";
import { getItemHistory, listItems, listReconciliations, listStock } from "@/lib/procedures";
import { formatDate, formatMoney } from "@/lib/utils";

import { ReconcileForm } from "./reconcile-form";

export const instant = false;

function daysUntil(value: Date | null) {
  return value ? Math.ceil((new Date(value).getTime() - Date.now()) / 86_400_000) : null;
}

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; flash?: string; history?: string }>;
}) {
  const session = await requireSession();
  const { q = "", flash, history } = await searchParams;
  const [stock, reconciliations, items, movements] = await Promise.all([
    listStock(session.shopId, q),
    listReconciliations(session.shopId, q),
    listItems(session.shopId, ""),
    history ? getItemHistory(session.shopId, history) : Promise.resolve([]),
  ]);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Stock</h1>
        <p className="mt-1 text-sm text-slate-500">On-hand stock from received bills, plus manual reconciliations.</p>
      </div>
      <Flash message={flash} />

      <SplitWorkspace
        gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]"
        toolbar={
          <form method="get" className="relative w-full sm:w-56">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input name="q" defaultValue={q} placeholder="Item or batch…" className="pl-9" />
          </form>
        }
      >
        <div className="space-y-6">
          {history ? (
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle>Movements · {history}</CardTitle>
                <Link href="/stock" className="text-xs font-medium text-slate-500 hover:text-slate-900">Close</Link>
              </CardHeader>
              {movements.length === 0 ? (
                <CardBody><p className="text-sm text-slate-500">No purchases or sales for this item yet.</p></CardBody>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                        <th className="px-5 py-3 font-semibold">Date</th>
                        <th className="px-3 py-3 font-semibold">Movement</th>
                        <th className="px-3 py-3 font-semibold">Batch</th>
                        <th className="px-3 py-3 text-right font-semibold">Qty</th>
                        <th className="px-5 py-3 text-right font-semibold">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {movements.map((m, index) => (
                        <tr key={`${m.move_type}-${m.reference}-${index}`}>
                          <td className="whitespace-nowrap px-5 py-3 text-slate-600">{formatDate(m.move_date)}</td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-slate-900">{m.move_type} #{m.reference}</p>
                            <p className="text-xs text-slate-500">{m.party}</p>
                          </td>
                          <td className="px-3 py-3 text-slate-600">{m.batch ?? "—"}</td>
                          <td className={`px-3 py-3 text-right font-medium ${Number(m.qty) < 0 ? "text-rose-600" : "text-emerald-700"}`}>
                            {Number(m.qty) > 0 ? "+" : ""}{Number(m.qty)}
                          </td>
                          <td className="px-5 py-3 text-right text-slate-600">{formatMoney(m.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : null}

          <Card className="overflow-hidden">
            {stock.length === 0 ? (
              <CardBody><div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center"><Package className="mx-auto mb-3 text-slate-300" size={28} /><p className="text-sm font-medium text-slate-700">No stock yet.</p><p className="mt-1 text-sm text-slate-500">Saving a bill will add its lines to stock.</p></div></CardBody>
            ) : (
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500"><th className="px-5 py-3 font-semibold">Item</th><th className="px-3 py-3 font-semibold">Batch</th><th className="px-3 py-3 text-right font-semibold">Qty</th><th className="px-3 py-3 text-right font-semibold">Units</th><th className="px-3 py-3 font-semibold">Expiry</th><th className="px-5 py-3 text-right font-semibold">MRP</th></tr></thead><tbody className="divide-y divide-slate-100">{stock.map((row) => {
                  const daysLeft = daysUntil(row.exp_date);
                  const tone = daysLeft === null ? "text-slate-600" : daysLeft < 0 ? "text-rose-600 font-medium" : daysLeft <= 30 ? "text-amber-600 font-medium" : "text-slate-600";
                  return (
                    <tr key={row.id}>
                      <td className="px-5 py-3"><Link href={`/stock?history=${encodeURIComponent(row.item_name)}`} className="font-medium text-slate-900 hover:text-emerald-700">{row.item_name}</Link><p className="text-xs text-slate-500">{row.pack ?? "—"}</p></td>
                      <td className="px-3 py-3 text-slate-600">{row.batch ?? "—"}</td>
                      <td className="px-3 py-3 text-right font-medium text-slate-800">{Number(row.qty)}</td>
                      <td className="px-3 py-3 text-right text-slate-600">{row.units}</td>
                      <td className={`whitespace-nowrap px-3 py-3 ${tone}`}>{formatDate(row.exp_date)}{daysLeft !== null ? <p className="text-xs">{daysLeft < 0 ? `Expired ${Math.abs(daysLeft)}d ago` : `${daysLeft}d left`}</p> : null}</td>
                      <td className="px-5 py-3 text-right text-slate-600">{formatMoney(row.mrp)}</td>
                    </tr>
                  );
                })}</tbody></table></div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardHeader><CardTitle>Recent reconciliations</CardTitle></CardHeader>
            <CardBody className="p-0">
              {reconciliations.length === 0 ? <p className="px-5 py-8 text-sm text-slate-500">No reconciliations yet.</p> : (
                <ul className="divide-y divide-slate-100">{reconciliations.map((r) => (<li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><div><p className="font-medium text-slate-900">{r.item_name ?? "Item"} {r.batch ? <span className="text-slate-400">· {r.batch}</span> : null}</p><p className="text-xs text-slate-500">{formatDate(r.created_at)}</p></div><Badge tone={r.is_up ? "emerald" : "slate"}>{r.is_up ? "+" : "-"}{Number(r.qty)}</Badge></li>))}</ul>
              )}
            </CardBody>
          </Card>
        </div>

        <Card className="h-fit"><CardHeader><CardTitle>Reconcile stock</CardTitle></CardHeader><CardBody><ReconcileForm items={items.map((i) => ({ id: i.id, name: i.name }))} /></CardBody></Card>
      </SplitWorkspace>
    </div>
  );
}
