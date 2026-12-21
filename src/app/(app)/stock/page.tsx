import Link from"next/link";
import { Package, Search } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ExportMenu } from"@/components/ui/export-menu";
import { Flash } from"@/components/ui/flash";
import { Input } from"@/components/ui/form-controls";
import { ScrollableTable } from"@/components/ui/scrollable-table";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { requireSession } from"@/lib/auth";
import { getItemHistory, listItems, listReconciliations, listStock, nearExpiryReturnable } from"@/lib/procedures";
import { formatDate, formatMoney } from"@/lib/utils";

import { ReconcileForm } from"./reconcile-form";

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
 const { q ="", flash, history } = await searchParams;
 const [stock, reconciliations, items, movements, returnable] = await Promise.all([
 listStock(session.shopId, q),
 listReconciliations(session.shopId, q),
 listItems(session.shopId,""),
 history ? getItemHistory(session.shopId, history) : Promise.resolve([]),
 nearExpiryReturnable(session.shopId, 180),
 ]);

 return (
 <div className=" space-y-6">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Stock</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">On-hand stock from received bills, plus manual reconciliations.</p>
 </div>
 <Flash message={flash} />

 <SplitWorkspace
 gridClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]"
 toolbar={
 <form method="get" className="relative w-full sm:w-56" data-guide="stock-search">
 <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
 <Input name="q" defaultValue={q} placeholder="Item or batch..." className="pl-9" />
 </form>
 }
 actions={<ExportMenu view="stock" />}
 >
 <div className="space-y-6">
 {history ? (
 <Card className="overflow-hidden" data-guide="stock-movements-reconcile">
 <CardHeader className="flex flex-wrap items-center justify-between gap-3">
 <CardTitle>Movements · {history}</CardTitle>
 <Link href="/stock" className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]">Close</Link>
 </CardHeader>
 {movements.length === 0 ? (
 <CardBody><p className="text-sm text-[var(--text-muted)]">No purchases or sales for this item yet.</p></CardBody>
 ) : (
 <div className="max-h-[calc(100vh-320px)] overflow-y-auto overflow-x-auto">
 <table className="w-full text-sm">
 <thead className="sticky top-0 z-10">
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">Date</th>
 <th className="px-3 py-3 font-semibold">Movement</th>
 <th className="px-3 py-3 font-semibold">Batch</th>
 <th className="px-3 py-3 text-right font-semibold">Qty</th>
 <th className="px-5 py-3 text-right font-semibold">Amount</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]">
 {movements.map((m, index) => (
 <tr key={`${m.move_type}-${m.reference}-${index}`}>
 <td className="whitespace-nowrap px-5 py-3 text-[var(--text)]">{formatDate(m.move_date)}</td>
 <td className="px-3 py-3">
 <p className="font-medium text-[var(--text)]">{m.move_type} #{m.reference}</p>
 <p className="text-xs text-[var(--text-muted)]">{m.party}</p>
 </td>
 <td className="px-3 py-3 text-[var(--text)]">{m.batch ??""}</td>
 <td className={`px-3 py-3 text-right font-medium ${Number(m.qty) < 0 ?"text-rose-600" :"text-[var(--color-teal)]"}`}>
 {Number(m.qty) > 0 ?"+" :""}{Number(m.qty)}
 </td>
 <td className="px-5 py-3 text-right text-[var(--text)]">{formatMoney(m.amount)}</td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 )}
 </Card>
 ) : null}

 <ScrollableTable
 total={stock.length}
 empty={<div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-6 py-12 text-center"><Package className="mx-auto mb-3 text-[var(--text-muted)]" size={28} /><p className="text-sm font-medium text-[var(--text)]">No stock yet.</p><p className="mt-1 text-sm text-[var(--text-muted)]">Saving a bill will add its lines to stock.</p></div>}
 className="overflow-hidden"
 data-guide="stock-onhand"
 head={
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">Item</th>
 <th className="px-3 py-3 font-semibold">Batch</th>
 <th className="px-3 py-3 text-right font-semibold">Qty</th>
 <th className="px-3 py-3 text-right font-semibold">Units</th>
 <th className="px-3 py-3 font-semibold">Expiry</th>
 <th className="px-5 py-3 text-right font-semibold">MRP</th>
 </tr>
 }
 >
 {stock.map((row) => {
 const daysLeft = daysUntil(row.exp_date);
 const tone = daysLeft === null ?"text-[var(--text)]" : daysLeft < 0 ?"text-rose-600 font-medium" : daysLeft <= 30 ?"text-amber-600 font-medium" :"text-[var(--text)]";
 return (
 <tr key={row.id}>
 <td className="px-5 py-3"><Link href={`/stock?history=${encodeURIComponent(row.item_name)}`} className="font-medium text-[var(--text)] hover:text-[var(--color-teal)]">{row.item_name}</Link><p className="text-xs text-[var(--text-muted)]">{row.pack ??""}</p></td>
 <td className="px-3 py-3 text-[var(--text)]">{row.batch ??""}</td>
 <td className="px-3 py-3 text-right font-medium text-[var(--text)]">{Number(row.qty)}</td>
 <td className="px-3 py-3 text-right text-[var(--text)]">{row.units}</td>
 <td className={`whitespace-nowrap px-3 py-3 ${tone}`}>{formatDate(row.exp_date)}{daysLeft !== null ? <p className="text-xs">{daysLeft < 0 ? `Expired ${Math.abs(daysLeft)}d ago` : `${daysLeft}d left`}</p> : null}</td>
 <td className="px-5 py-3 text-right text-[var(--text)]">{formatMoney(row.mrp)}</td>
 </tr>
 );
 })}
 </ScrollableTable>

 <Card className="overflow-hidden">
 <CardHeader><CardTitle>Recent reconciliations</CardTitle></CardHeader>
 <CardBody className="p-0">
 {reconciliations.length === 0 ? <p className="px-5 py-8 text-sm text-[var(--text-muted)]">No reconciliations yet.</p> : (
 <ul className="divide-y divide-[var(--border)]">{reconciliations.map((r) => (<li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><div><p className="font-medium text-[var(--text)]">{r.item_name ??"Item"} {r.batch ? <span className="text-[var(--text-muted)]">· {r.batch}</span> : null}</p><p className="text-xs text-[var(--text-muted)]">{formatDate(r.created_at)}</p></div><Badge tone={r.is_up ?"emerald" :"slate"}>{r.is_up ?"+" :"-"}{Number(r.qty)}</Badge></li>))}</ul>
 )}
 </CardBody>
 </Card>

 {returnable.length > 0 ? (
 <Card className="overflow-hidden" data-guide="stock-returnable">
 <CardHeader><CardTitle>Near-expiry returnable</CardTitle><p className="mt-0.5 text-xs text-[var(--text-muted)]">Items expiring within 180 days with a known last distributor</p></CardHeader>
 <div className="max-h-[calc(100vh-320px)] overflow-y-auto overflow-x-auto"><table className="w-full text-sm"><thead className="sticky top-0 z-10"><tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]"><th className="px-5 py-3 font-semibold">Item</th><th className="px-3 py-3 font-semibold">Batch</th><th className="px-3 py-3 text-right font-semibold">Qty</th><th className="px-3 py-3 text-right font-semibold">Value</th><th className="px-3 py-3 font-semibold">Expiry</th><th className="px-3 py-3 font-semibold">Days left</th><th className="px-5 py-3 font-semibold">Distributor</th></tr></thead>
 <tbody className="divide-y divide-[var(--border)]">{returnable.map((row, i) => (
 <tr key={`${row.item_id}-${row.batch}-${i}`}>
 <td className="px-5 py-3 font-medium text-[var(--text)]">{row.item_name}</td>
 <td className="px-3 py-3 text-[var(--text)]">{row.batch ?? "—"}</td>
 <td className="px-3 py-3 text-right text-[var(--text)]">{Number(row.qty)}</td>
 <td className="px-3 py-3 text-right text-[var(--text)]">{formatMoney(row.stock_value)}</td>
 <td className="px-3 py-3 text-[var(--text)]">{formatDate(row.exp_date)}</td>
 <td className={`px-3 py-3 ${Number(row.days_left) <= 30 ? "font-medium text-rose-600" : Number(row.days_left) <= 90 ? "font-medium text-amber-600" : "text-[var(--text)]"}`}>{row.days_left}</td>
 <td className="px-5 py-3 text-[var(--text)]">{row.last_distributor_name ?? "—"}</td>
 </tr>
 ))}</tbody></table></div>
 </Card>
 ) : null}
 </div>

 <Card className="h-fit" data-guide="stock-reconcile-form"><CardHeader><CardTitle>Reconcile stock</CardTitle></CardHeader><CardBody><ReconcileForm items={items.map((i) => ({ id: i.id, name: i.name, pack: i.pack }))} /></CardBody></Card>
 </SplitWorkspace>
 </div>
 );
}
