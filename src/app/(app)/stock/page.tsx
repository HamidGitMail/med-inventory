import Link from"next/link";
import { History, Package, Search } from"lucide-react";

import { Badge } from"@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from"@/components/ui/card";
import { ExportMenu } from"@/components/ui/export-menu";
import { Flash } from"@/components/ui/flash";
import { Input } from"@/components/ui/form-controls";
import { ScrollableTable } from"@/components/ui/scrollable-table";
import { SplitWorkspace } from"@/components/ui/split-workspace";
import { labelDefaults, type LabelMap } from"@/components/labels-context";
import { requireSession } from"@/lib/auth";
import { getItemHistory, getLabelMap, listGroups, listItems, listReconciliations, listStock, nearExpiryReturnable } from"@/lib/procedures";
import { formatDate, formatDateTime, formatMoney } from"@/lib/utils";
import { GroupFilter } from"@/components/ui/group-filter";

import { HistoryDialog } from"./history-dialog";
import { ReconcileForm } from"./reconcile-form";

export const instant = false;

function daysUntil(value: Date | null) {
 return value ? Math.ceil((new Date(value).getTime() - Date.now()) / 86_400_000) : null;
}

export default async function StockPage({
 searchParams,
}: {
 searchParams: Promise<{ tab?: string; q?: string; flash?: string; history?: string; batch?: string; group?: string }>;
}) {
 const session = await requireSession();
 const { tab, q ="", flash, history, batch: batchFilter, group: activeGroup = "" } = await searchParams;
 const activeTab = tab === "returnable" ? "returnable" : tab === "reconciliations" ? "reconciliations" : "stock";

 const [allStock, reconciliations, items, movements, returnable, rawLabels, groups] = await Promise.all([
 activeTab === "stock" ? listStock(session.shopId, q) : Promise.resolve([]),
 activeTab === "stock" || activeTab === "reconciliations" ? listReconciliations(session.shopId, q) : Promise.resolve([]),
 activeTab === "stock" ? listItems(session.shopId,"") : Promise.resolve([]),
 activeTab === "stock" && history ? getItemHistory(session.shopId, history, batchFilter || undefined) : Promise.resolve([]),
 activeTab === "returnable" ? nearExpiryReturnable(session.shopId, 180) : Promise.resolve([]),
 getLabelMap(session.shopId),
 activeTab === "stock" ? listGroups(session.shopId, "", "ITEM") : Promise.resolve([]),
 ]);

 const itemGroupMap = new Map(items.filter(i => i.group_id).map(i => [i.id, i.group_id]));
 const stock = activeGroup
 ? allStock.filter((s) => itemGroupMap.get(s.item_id) === activeGroup)
 : allStock;
 const itemGroups = groups.map((g) => ({ id: g.id, name: g.name }));
 const cl = { ...labelDefaults, ...rawLabels } as LabelMap;

 const batches = history ? [...new Set(movements.map(m => m.batch).filter(Boolean) as string[])].sort() : [];
 let _running = 0;
 const withBalance = movements.map(m => { _running += Number(m.qty); return { ...m, balance: _running }; });
 const finalBalance = _running;
 const historyCurrentStock = history ? stock.filter(s => s.item_name === history && (!batchFilter || s.batch === batchFilter)).reduce((sum, s) => sum + Number(s.qty), 0) : 0;
 const historyMismatch = history && movements.length > 0 && Math.abs(finalBalance - historyCurrentStock) > 0.001;

 const tabs = [
 { key: "stock", label: "Stock" },
 { key: "returnable", label: "Near-expiry returnable" },
 { key: "reconciliations", label: "Reconciliation history" },
 ] as const;

 return (
 <div className="">
 <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
 <div>
 <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Stock</h1>
 <p className="mt-1 text-sm text-[var(--text-muted)]">On-hand stock from received bills, plus manual reconciliations.</p>
 </div>
 <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5" data-guide="stock-tabs">
 {tabs.map((t) => (
 <Link key={t.key} href={`/stock?tab=${t.key}`} className={activeTab === t.key ?"rounded-md bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-card" :"rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"}>{t.label}</Link>
 ))}
 </div>
 </div>
 <Flash message={flash} />

 {activeTab === "stock" ? (
 <SplitWorkspace
 editorLabel="Reconcile"
 toolbar={
 <div className="flex flex-wrap items-center gap-2">
 <form method="get" className="relative w-full sm:w-56" data-guide="stock-search">
 <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
 <input type="hidden" name="tab" value="stock" />
 {activeGroup ? <input type="hidden" name="group" value={activeGroup} /> : null}
 <Input name="q" defaultValue={q} placeholder={`${cl.ITEM} or ${cl.CODE.toLowerCase()}...`} className="pl-9" />
 </form>
 <GroupFilter groups={itemGroups} activeGroup={activeGroup} basePath="/stock" preserveParams={["tab", "q"]} />
 </div>
 }
 actions={<ExportMenu view="stock" />}
 >
 <div className="space-y-6">
 {history ? (
 <HistoryDialog closeHref="/stock">
 <Card className="overflow-hidden border-0 shadow-none" data-guide="stock-movements-reconcile">
 <CardHeader className="flex flex-wrap items-center justify-between gap-3">
 <div className="flex flex-wrap items-center gap-3">
 <CardTitle>Movements · {history}</CardTitle>
 {batches.length > 0 && (
 <form method="get" className="flex items-center gap-1.5">
 <input type="hidden" name="history" value={history} />
 <select name="batch" defaultValue={batchFilter ?? ""} className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)]">
 <option value="">All batches</option>
 {batches.map(b => <option key={b} value={b}>{b}</option>)}
 </select>
 <button type="submit" className="rounded bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] border border-[var(--border)]">Go</button>
 </form>
 )}
 </div>
 <Link href="/stock" className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]">Close</Link>
 </CardHeader>
 {historyMismatch && (
 <div className="mx-5 mb-2 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
 Running balance ({finalBalance}) does not match current stock ({historyCurrentStock}).
 </div>
 )}
 {movements.length === 0 ? (
 <CardBody><p className="text-sm text-[var(--text-muted)]">No history for this item yet.</p></CardBody>
 ) : (
 <div className="max-h-[calc(100vh-320px)] overflow-y-auto overflow-x-auto">
 <table className="w-full text-sm">
 <thead className="sticky top-0 z-10">
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">Date</th>
 <th className="px-3 py-3 font-semibold">Movement</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">{cl.CODE}</th>
 <th className="px-3 py-3 text-right font-semibold">Qty</th>
 <th className="px-3 py-3 text-right font-semibold hidden md:table-cell">Balance</th>
 <th className="px-5 py-3 text-right font-semibold">Amount</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]">
 {withBalance.map((m, index) => (
 <tr key={`${m.move_type}-${m.reference}-${index}`}>
 <td className="whitespace-nowrap px-5 py-3 text-[var(--text)]">{formatDateTime(m.move_date)}</td>
 <td className="px-3 py-3">
 <p className="font-medium text-[var(--text)]">{m.move_type}{m.reference ? ` #${m.reference}` : ""}</p>
 <p className="text-xs text-[var(--text-muted)]">{m.party}</p>
 </td>
 <td className="px-3 py-3 text-[var(--text)] hidden md:table-cell">{m.batch ??""}</td>
 <td className={`px-3 py-3 text-right font-medium ${Number(m.qty) < 0 ?"text-rose-600" :"text-[var(--color-teal)]"}`}>
 {Number(m.qty) > 0 ?"+" :""}{Number(m.qty)}
 </td>
 <td className="px-3 py-3 text-right tabular-nums text-[var(--text)] hidden md:table-cell">{m.balance}</td>
 <td className="px-5 py-3 text-right text-[var(--text)]">{formatMoney(m.amount)}</td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 )}
 </Card>
 </HistoryDialog>
 ) : null}

 <ScrollableTable
 total={stock.length}
 empty={<div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-6 py-12 text-center"><Package className="mx-auto mb-3 text-[var(--text-muted)]" size={28} /><p className="text-sm font-medium text-[var(--text)]">No stock yet.</p><p className="mt-1 text-sm text-[var(--text-muted)]">Saving a bill will add its lines to stock.</p></div>}
 className="overflow-hidden"
 data-guide="stock-onhand"
 head={
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">{cl.ITEM}</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">{cl.CODE}</th>
 <th className="px-3 py-3 text-right font-semibold">Qty</th>
 <th className="px-3 py-3 text-right font-semibold hidden md:table-cell">Units</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Expiry</th>
 <th className="px-5 py-3 text-right font-semibold hidden md:table-cell">MRP</th>
 <th className="w-10 px-2 py-3"></th>
 </tr>
 }
 >
 {stock.map((row) => {
 const daysLeft = daysUntil(row.exp_date);
 const tone = daysLeft === null ?"text-[var(--text)]" : daysLeft < 0 ?"text-rose-600 font-medium" : daysLeft <= 30 ?"text-amber-600 font-medium" :"text-[var(--text)]";
 return (
 <tr key={row.id}>
 <td className="px-5 py-3"><Link href={`/stock?history=${encodeURIComponent(row.item_name)}`} className="font-medium text-[var(--text)] hover:text-[var(--color-teal)]">{row.item_name}</Link><p className="text-xs text-[var(--text-muted)]">{row.pack ??""}</p></td>
 <td className="px-3 py-3 text-[var(--text)] hidden md:table-cell">{row.batch ??""}</td>
 <td className="px-3 py-3 text-right font-medium text-[var(--text)]">{Number(row.qty)}</td>
 <td className="px-3 py-3 text-right text-[var(--text)] hidden md:table-cell">{row.units}</td>
 <td className={`whitespace-nowrap px-3 py-3 hidden md:table-cell ${tone}`}>{formatDate(row.exp_date)}{daysLeft !== null ? <p className="text-xs">{daysLeft < 0 ? `Expired ${Math.abs(daysLeft)}d ago` : `${daysLeft}d left`}</p> : null}</td>
 <td className="px-5 py-3 text-right text-[var(--text)] hidden md:table-cell">{formatMoney(row.mrp)}</td>
 <td className="px-2 py-3"><Link href={`/stock?history=${encodeURIComponent(row.item_name)}`} className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)] inline-block" title="Item history"><History size={15} /></Link></td>
 </tr>
 );
 })}
 </ScrollableTable>
 </div>

 <Card className="h-fit" data-guide="stock-reconcile-form"><CardHeader><CardTitle>Reconcile stock</CardTitle></CardHeader><CardBody><ReconcileForm items={items.filter((i): i is typeof i & { id: string } => i.source === "item").map((i) => ({ id: i.id, name: i.name, pack: i.pack }))} stockBatches={(() => { const m: Record<string, { batch: string; qty: number }[]> = {}; for (const s of allStock) { (m[s.item_id] ??= []).push({ batch: s.batch ?? "", qty: Number(s.qty) }); } return m; })()} /></CardBody></Card>
 </SplitWorkspace>
 ) : activeTab === "returnable" ? (
 <ScrollableTable
 total={returnable.length}
 empty={<div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-6 py-12 text-center"><Package className="mx-auto mb-3 text-[var(--text-muted)]" size={28} /><p className="text-sm font-medium text-[var(--text)]">No near-expiry returnable items.</p><p className="mt-1 text-sm text-[var(--text-muted)]">Items expiring within 180 days with a known distributor will appear here.</p></div>}
 className="overflow-hidden"
 data-guide="stock-returnable"
 head={
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">{cl.ITEM}</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">{cl.CODE}</th>
 <th className="px-3 py-3 text-right font-semibold">Qty</th>
 <th className="px-3 py-3 text-right font-semibold hidden md:table-cell">Value</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Expiry</th>
 <th className="px-3 py-3 font-semibold hidden md:table-cell">Days left</th>
 <th className="px-5 py-3 font-semibold">Distributor</th>
 </tr>
 }
 >
 {returnable.map((row, i) => (
 <tr key={`${row.item_id}-${row.batch}-${i}`}>
 <td className="px-5 py-3 font-medium text-[var(--text)]">{row.item_name}</td>
 <td className="px-3 py-3 text-[var(--text)] hidden md:table-cell">{row.batch ?? "—"}</td>
 <td className="px-3 py-3 text-right text-[var(--text)]">{Number(row.qty)}</td>
 <td className="px-3 py-3 text-right text-[var(--text)] hidden md:table-cell">{formatMoney(row.stock_value)}</td>
 <td className="px-3 py-3 text-[var(--text)] hidden md:table-cell">{formatDate(row.exp_date)}</td>
 <td className={`px-3 py-3 hidden md:table-cell ${Number(row.days_left) <= 30 ? "font-medium text-rose-600" : Number(row.days_left) <= 90 ? "font-medium text-amber-600" : "text-[var(--text)]"}`}>{row.days_left}</td>
 <td className="px-5 py-3 text-[var(--text)]">{row.last_distributor_name ?? "—"}</td>
 </tr>
 ))}
 </ScrollableTable>
 ) : (
 <div className="space-y-4">
 <form method="get" className="relative w-full sm:w-56" data-guide="stock-search">
 <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
 <input type="hidden" name="tab" value="reconciliations" />
 <Input name="q" defaultValue={q} placeholder="Search…" className="pl-9" />
 </form>
 <ScrollableTable
 total={reconciliations.length}
 empty={<div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-6 py-12 text-center"><Package className="mx-auto mb-3 text-[var(--text-muted)]" size={28} /><p className="text-sm font-medium text-[var(--text)]">No reconciliations yet.</p><p className="mt-1 text-sm text-[var(--text-muted)]">Reconcile stock from the Stock tab to see history here.</p></div>}
 className="overflow-hidden"
 data-guide="stock-reconciliations"
 head={
 <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
 <th className="px-5 py-3 font-semibold">Date</th>
 <th className="px-3 py-3 font-semibold">{cl.ITEM}</th>
 <th className="px-3 py-3 font-semibold">{cl.CODE}</th>
 <th className="px-5 py-3 text-right font-semibold">Adjustment</th>
 </tr>
 }
 >
 {reconciliations.map((r) => (
 <tr key={r.id}>
 <td className="whitespace-nowrap px-5 py-3 text-[var(--text)]">{formatDateTime(r.created_at)}</td>
 <td className="px-3 py-3 font-medium text-[var(--text)]">{r.item_name ?? "Item"}</td>
 <td className="px-3 py-3 text-[var(--text)]">{r.batch ?? "—"}</td>
 <td className="px-5 py-3 text-right"><Badge tone={r.is_up ?"emerald" :"slate"}>{r.is_up ?"+" :"-"}{Number(r.qty)}</Badge></td>
 </tr>
 ))}
 </ScrollableTable>
 </div>
 )}
 </div>
 );
}
