import Link from"next/link";
import {
 ArrowRight,
 ArrowUpRight,
 Banknote,
 FileText,
 FolderTree,
 Package,
 Plus,
 Receipt,
 Users,
 Wallet,
} from"lucide-react";

import { DashboardCharts } from"@/components/dashboard-charts";
import { Badge } from"@/components/ui/badge";
import {
 Card,
 CardBody,
 CardHeader,
 CardTitle,
} from"@/components/ui/card";
import { labelDefaults, type LabelMap } from"@/components/labels-context";
import { requireSession } from"@/lib/auth";
import {
 getDashboard,
 getDashboardCharts,
 expiryValueAtRisk,
 getLabelMap,
 listGlobalSettings,
 listRecentItems,
 listStockAlerts,
} from"@/lib/procedures";
import { formatDate, formatMoney } from"@/lib/utils";

export const instant = false;

const kpiAccent = {
 teal:"before:bg-[var(--color-teal)]",
 coral:"before:bg-[var(--color-coral)]",
 amber:"before:bg-[var(--color-amber)]",
 violet:"before:bg-[var(--color-violet)]",
 navy:"before:bg-[var(--color-navy)]",
 success:"before:bg-[var(--color-success)]",
} as const;

const kpiIcon = {
 teal:"text-[var(--color-teal)]",
 coral:"text-[var(--color-coral)]",
 amber:"text-[var(--color-amber)]",
 violet:"text-[var(--color-violet)]",
 navy:"text-[var(--color-navy)]",
 success:"text-[var(--color-success)]",
} as const;

const quickActions = [
 { href:"/invoices", label:"New invoice", icon: FileText },
 { href:"/items", label:"Add item", icon: Plus },
 { href:"/payments", label:"Record payment", icon: Wallet },
];

export default async function DashboardPage() {
 const session = await requireSession();

 const [summary, recentItems, charts, globalRows, rawLabels] = await Promise.all([
 getDashboard(session.shopId),
 listRecentItems(session.shopId, 5),
 getDashboardCharts(session.shopId, 6),
 listGlobalSettings(session.shopId),
 getLabelMap(session.shopId),
 ]);
 const cl = { ...labelDefaults, ...rawLabels } as LabelMap;

 const globalSettings = new Map(globalRows.map((row) => [row.param_name, row.param_value ??""]));
 const expiryDays = Number(globalSettings.get("ExpiryAlertBefore") ?? 30);
 const lowThreshold = Number(globalSettings.get("LowStockAlert") ?? 0);
 const expiryRisk = await expiryValueAtRisk(session.shopId, Number.isFinite(expiryDays) ? expiryDays : 90);
 const stockAlerts = await listStockAlerts(
 session.shopId,
 Number.isFinite(expiryDays) ? expiryDays : 30,
 Number.isFinite(lowThreshold) ? lowThreshold : 0
 );
 const expired = stockAlerts.filter((alert) => alert.kind ==="EXPIRED");
 const nearExpiry = stockAlerts.filter((alert) => alert.kind ==="NEAR_EXPIRY");
 const lowStock = stockAlerts.filter((alert) => alert.kind ==="LOW_STOCK");
 const topAlerts = [...expired, ...nearExpiry, ...lowStock].slice(0, 6);

 const stats = [
 { label: cl.ITEM + "s", value: summary?.item_count ?? 0, icon: Package, accent:"teal" as const, href:"/items" },
 { label:"Groups", value: summary?.group_count ?? 0, icon: FolderTree, accent:"violet" as const, href:"/groups" },
 { label:"Accounts", value: summary?.account_count ?? 0, icon: Users, accent:"success" as const, href:"/accounts" },
 { label:"Invoices", value: summary?.invoice_count ?? 0, icon: FileText, accent:"navy" as const, href:"/invoices" },
 { label:"Bills", value: summary?.bill_count ?? 0, icon: Receipt, accent:"amber" as const, href:"/bills" },
 { label:"Payments", value: summary?.payment_count ?? 0, icon: Banknote, accent:"coral" as const, href:"/payments" },
 ];

 return (
 <div className="space-y-6">
 <section className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-card sm:p-6" data-guide="dashboard-hero">
 <div className="min-w-0 flex-1">
 <h1 className="font-serif text-[22px] text-[var(--text)]">
 {summary?.greeting ??"Welcome back"}
 </h1>
 <p className="mt-1 text-[12px] text-[var(--text-muted)]">
 A live snapshot of your catalogue, sales and cash position.
 </p>
 </div>
 <div className="flex shrink-0 flex-wrap items-center gap-3">
 {quickActions.map((action) => {
 const Icon = action.icon;
 return (
 <Link
 key={action.href}
 href={action.href}
 className="inline-flex items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-[12px] font-semibold text-[var(--text)] transition-all hover:border-[var(--color-teal)] hover:text-[var(--color-teal)] hover:-translate-y-px"
 >
 <Icon size={15} />
 {action.label}
 </Link>
 );
 })}
 <Link
 href="/expenses"
 className="inline-flex items-center gap-2 rounded-[var(--radius)] bg-[var(--color-teal)] px-4 py-2.5 text-[12px] font-semibold text-white shadow-glow transition-all hover:bg-[var(--color-teal-light)] hover:-translate-y-px"
 >
 <Wallet size={15} />
 Expenses {formatMoney(summary?.expense_total)}
 </Link>
 </div>
 </section>

 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-guide="dashboard-kpis">
 {stats.map((stat) => {
 const Icon = stat.icon;
 return (
 <Link
 key={stat.label}
 href={stat.href}
 className={`group relative overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift before:absolute before:inset-x-0 before:top-0 before:h-[3px] ${kpiAccent[stat.accent]}`}
 >
 <div className="flex items-start justify-between gap-3">
 <div>
 <p className="text-[9.5px] font-bold uppercase tracking-[.1em] text-[var(--text-faint)]">
 {stat.label}
 </p>
 <p className="mt-2 font-serif text-3xl tabular-nums text-[var(--text)]">
 {stat.value}
 </p>
 </div>
 <span className={`opacity-15 ${kpiIcon[stat.accent]}`}>
 <Icon size={36} />
 </span>
 </div>
 <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] transition-colors group-hover:text-[var(--color-teal)]">
 View {stat.label.toLowerCase()} <ArrowUpRight size={13} />
 </span>
 </Link>
 );
 })}
 </div>

 {stockAlerts.length > 0 ? (
 <Card className="overflow-hidden border-[var(--color-amber)]/20" data-guide="dashboard-stock-alerts">
 <CardHeader className="flex flex-wrap items-center justify-between gap-3">
 <div>
 <CardTitle>Stock needs attention</CardTitle>
 <p className="mt-0.5 text-xs text-[var(--text-muted)]">
 {expired.length} expired batch{expired.length === 1 ?"" :"es"} · {nearExpiry.length} expiring soon ·{""}
 {lowStock.length} low on stock
 </p>
 </div>
 <Link
 href="/stock"
 className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--color-teal)] transition-colors hover:text-[var(--color-teal-light)]"
 >
 Review stock <ArrowRight size={13} />
 </Link>
 </CardHeader>

 <CardBody className="p-0">
 <ul className="divide-y divide-[var(--border)]">
 {topAlerts.map((alert, index) => {
 const detail =
 alert.kind ==="EXPIRED"
 ? `Expired ${formatDate(alert.exp_date)}`
 : alert.kind ==="NEAR_EXPIRY"
 ? `Expires ${formatDate(alert.exp_date)} (${alert.days_left}d)`
 : `In stock ${Number(alert.qty)} · reorder at ${Number(alert.threshold)}`;
 return (
 <li key={`${alert.kind}-${alert.item_id}-${alert.batch ?? index}`} className="flex items-center gap-3 px-5 py-3">
 <span className="min-w-0 flex-1">
 <span className="block truncate text-sm font-semibold text-[var(--text)]">
 {alert.item_name}
 {alert.batch ? <span className="font-normal text-[var(--text-muted)]"> · {alert.batch}</span> : null}
 </span>
 <span className="block truncate text-xs text-[var(--text-muted)]">{detail}</span>
 </span>
 <Badge tone={alert.kind ==="EXPIRED" ?"rose" : alert.kind ==="NEAR_EXPIRY" ?"amber" :"slate"}>
 {alert.kind ==="EXPIRED" ?"Expired" : alert.kind ==="NEAR_EXPIRY" ?"Expiring" :"Low stock"}
 </Badge>
 </li>
 );
 })}
 </ul>
 </CardBody>
 </Card>
 ) : null}

 {lowStock.length > 0 ? (
 <Card className="overflow-hidden" data-guide="dashboard-reorder">
 <CardHeader className="flex flex-wrap items-center justify-between gap-3">
 <div>
 <CardTitle>Reorder suggestions</CardTitle>
 <p className="mt-0.5 text-xs text-[var(--text-muted)]">
 {lowStock.length} item{lowStock.length === 1 ? "" : "s"} below reorder level
 </p>
 </div>
 <Link
 href="/stock"
 className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--color-teal)] transition-colors hover:text-[var(--color-teal-light)]"
 >
 View stock <ArrowRight size={13} />
 </Link>
 </CardHeader>
 <CardBody className="p-0">
 <table className="w-full text-left text-sm">
 <thead><tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
 <th className="px-5 py-2.5">{cl.ITEM}</th>
 <th className="px-3 py-2.5 text-right">In stock</th>
 <th className="px-3 py-2.5 text-right">Reorder at</th>
 <th className="px-5 py-2.5 text-right">Suggested order</th>
 </tr></thead>
 <tbody className="divide-y divide-[var(--border)]">
 {lowStock.slice(0, 10).map((item, i) => {
 const current = Number(item.qty);
 const level = Number(item.threshold);
 const suggest = Math.max(level - current, 0);
 return (
 <tr key={`${item.item_id}-${item.batch ?? i}`} className="hover:bg-[var(--row-hover)]">
 <td className="px-5 py-2.5 font-medium text-[var(--text)]">{item.item_name}{item.batch ? <span className="ml-1 text-xs text-[var(--text-muted)]">· {item.batch}</span> : null}</td>
 <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text)]">{current}{item.units ? <span className="ml-0.5 text-xs text-[var(--text-muted)]">({item.units})</span> : null}</td>
 <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text-muted)]">{level}</td>
 <td className="px-5 py-2.5 text-right"><Badge tone="amber">{suggest}</Badge></td>
 </tr>
 );
 })}
 </tbody>
 </table>
 {lowStock.length > 10 ? <p className="border-t border-[var(--border)] px-5 py-2.5 text-xs text-[var(--text-muted)]">+ {lowStock.length - 10} more items</p> : null}
 </CardBody>
 </Card>
 ) : null}

 {expiryRisk && (Number(expiryRisk.expired_value) > 0 || Number(expiryRisk.expiring_value) > 0) ? (
 <Card data-guide="dashboard-expiry-risk">
 <CardHeader>
 <CardTitle>Expiry value at risk</CardTitle>
 <p className="mt-0.5 text-xs text-[var(--text-muted)]">
 Stock that is expired or expiring within {expiryDays} days
 </p>
 </CardHeader>
 <CardBody className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
 <div className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3">
 <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-700">Expired</p>
 <p className="mt-1 text-xl font-semibold tabular-nums text-rose-800">{formatMoney(expiryRisk.expired_value)}</p>
 <p className="text-xs text-rose-600">{Number(expiryRisk.expired_batches)} batch{Number(expiryRisk.expired_batches) === 1 ? "" : "es"}</p>
 </div>
 <div className="rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-4 py-3">
 <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-700">Expiring soon</p>
 <p className="mt-1 text-xl font-semibold tabular-nums text-amber-800">{formatMoney(expiryRisk.expiring_value)}</p>
 <p className="text-xs text-amber-600">{Number(expiryRisk.expiring_batches)} batch{Number(expiryRisk.expiring_batches) === 1 ? "" : "es"}</p>
 </div>
 <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
 <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Total at risk (MRP)</p>
 <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--text)]">{formatMoney(expiryRisk.total_mrp_value)}</p>
 <p className="text-xs text-[var(--text-muted)]">{Number(expiryRisk.total_batches)} batch{Number(expiryRisk.total_batches) === 1 ? "" : "es"}</p>
 </div>
 <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
 <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Total at risk (cost)</p>
 <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--text)]">{formatMoney(expiryRisk.total_cost_value)}</p>
 </div>
 </CardBody>
 </Card>
 ) : null}

 <div data-guide="dashboard-charts"><DashboardCharts data={charts} /></div>

 <Card className="overflow-hidden" data-guide="dashboard-recent-items">
 <CardHeader className="flex items-center justify-between gap-3">
 <div>
 <CardTitle>Recently updated</CardTitle>
 <p className="mt-0.5 text-xs text-[var(--text-muted)]">
 Latest catalogue activity
 </p>
 </div>
 <Link
 href="/items"
 className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--color-teal)] transition-colors hover:text-[var(--color-teal-light)]"
 >
 View all <ArrowRight size={13} />
 </Link>
 </CardHeader>
 <CardBody className="p-0">
 {recentItems.length === 0 ? (
 <div className="px-6 py-12 text-center">
 <span className="mx-auto grid h-12 w-12 place-items-center rounded-[var(--radius)] bg-[var(--surface-alt)] text-[var(--text-faint)]">
 <Package size={22} />
 </span>
 <p className="mt-4 text-sm font-semibold text-[var(--text)]">
 Your catalogue is empty
 </p>
 <p className="mt-1 text-sm text-[var(--text-muted)]">
 Items and groups are ready — add your first item.
 </p>
 <Link
 href="/items"
 className="mt-5 inline-flex items-center gap-2 rounded-[var(--radius)] bg-[var(--color-teal)] px-4 py-2.5 text-sm font-semibold text-white shadow-glow transition hover:bg-[var(--color-teal-light)]"
 >
 <Plus size={16} />
 Add an item
 </Link>
 </div>
 ) : (
 <ul className="divide-y divide-[var(--border)]">
 {recentItems.map((item) => (
 <li
 key={item.id}
 className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--row-hover)]"
 >
 <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--text-muted)]">
 {item.name.slice(0, 1).toUpperCase()}
 </span>
 <div className="min-w-0 flex-1">
 <p className="truncate text-sm font-semibold text-[var(--text)]">
 {item.name}
 </p>
 <p className="truncate text-xs text-[var(--text-muted)]">
 {item.group_name ??"Ungrouped"} · {formatDate(item.updated_at)}
 </p>
 </div>
 <Badge tone="slate">{item.pack ??"—"}</Badge>
 </li>
 ))}
 </ul>
 )}
 </CardBody>
 </Card>
 </div>
 );
}
