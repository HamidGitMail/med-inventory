import { Package, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Flash } from "@/components/ui/flash";
import { Input } from "@/components/ui/form-controls";
import { SplitWorkspace } from "@/components/ui/split-workspace";
import { requireSession } from "@/lib/auth";
import { listItems, listReconciliations, listStock } from "@/lib/procedures";
import { formatDate, formatMoney } from "@/lib/utils";

import { ReconcileForm } from "./reconcile-form";

export const instant = false;

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; flash?: string }>;
}) {
  const session = await requireSession();
  const { q = "", flash } = await searchParams;
  const [stock, reconciliations, items] = await Promise.all([
    listStock(session.shopId, q),
    listReconciliations(session.shopId, q),
    listItems(session.shopId, ""),
  ]);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Stock</h1>
        <p className="mt-1 text-sm text-slate-500">On-hand stock from received bills, plus manual reconciliations.</p>
      </div>
      <Flash message={flash} />

      <SplitWorkspace gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Stock on hand</CardTitle>
              <form method="get" className="relative w-full sm:w-56">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input name="q" defaultValue={q} placeholder="Item or batch…" className="pl-9" />
              </form>
            </CardHeader>
            {stock.length === 0 ? (
              <CardBody><div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center"><Package className="mx-auto mb-3 text-slate-300" size={28} /><p className="text-sm font-medium text-slate-700">No stock yet.</p><p className="mt-1 text-sm text-slate-500">Saving a bill will add its lines to stock.</p></div></CardBody>
            ) : (
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-semibold">Item</th><th className="px-3 py-3 font-semibold">Batch</th><th className="px-3 py-3 text-right font-semibold">Qty</th><th className="px-3 py-3 text-right font-semibold">Units</th><th className="px-5 py-3 text-right font-semibold">MRP</th></tr></thead><tbody className="divide-y divide-slate-100">{stock.map((row) => (<tr key={row.id}><td className="px-5 py-3"><p className="font-medium text-slate-900">{row.item_name}</p><p className="text-xs text-slate-500">{row.pack ?? "—"}</p></td><td className="px-3 py-3 text-slate-600">{row.batch ?? "—"}</td><td className="px-3 py-3 text-right font-medium text-slate-800">{Number(row.qty)}</td><td className="px-3 py-3 text-right text-slate-600">{row.units}</td><td className="px-5 py-3 text-right text-slate-600">{formatMoney(row.mrp)}</td></tr>))}</tbody></table></div>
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
