import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  FileText,
  FolderTree,
  Package,
  Plus,
  Receipt,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

import { DashboardCharts } from "@/components/dashboard-charts";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardBody,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireSession } from "@/lib/auth";
import {
  getDashboard,
  getDashboardCharts,
  listGlobalSettings,
  listRecentItems,
  listStockAlerts,
} from "@/lib/procedures";
import { formatDate, formatMoney } from "@/lib/utils";

const statTones = {
  sky: "bg-sky-50 text-sky-600 ring-sky-200/70 dark:bg-sky-900/30 dark:text-sky-400 dark:ring-sky-700/50",
  violet: "bg-violet-50 text-violet-600 ring-violet-200/70 dark:bg-violet-900/30 dark:text-violet-400 dark:ring-violet-700/50",
  emerald: "bg-emerald-50 text-emerald-600 ring-emerald-200/70 dark:bg-emerald-900/30 dark:text-emerald-400 dark:ring-emerald-700/50",
  teal: "bg-teal-50 text-teal-600 ring-teal-200/70 dark:bg-teal-900/30 dark:text-teal-400 dark:ring-teal-700/50",
  amber: "bg-amber-50 text-amber-600 ring-amber-200/70 dark:bg-amber-900/30 dark:text-amber-400 dark:ring-amber-700/50",
  rose: "bg-rose-50 text-rose-600 ring-rose-200/70 dark:bg-rose-900/30 dark:text-rose-400 dark:ring-rose-700/50",
} as const;

const quickActions = [
  { href: "/invoices", label: "New invoice", icon: FileText },
  { href: "/items", label: "Add item", icon: Plus },
  { href: "/payments", label: "Record payment", icon: Wallet },
];

export default async function DashboardPage() {
  const session = await requireSession();

  const [summary, recentItems, charts, globalRows] = await Promise.all([
    getDashboard(session.shopId),
    listRecentItems(session.shopId, 5),
    getDashboardCharts(session.shopId, 6),
    listGlobalSettings(session.shopId),
  ]);

  const globalSettings = new Map(globalRows.map((row) => [row.param_name, row.param_value ?? ""]));
  const expiryDays = Number(globalSettings.get("ExpiryAlertBefore") ?? 30);
  const lowThreshold = Number(globalSettings.get("LowStockAlert") ?? 0);
  const stockAlerts = await listStockAlerts(
    session.shopId,
    Number.isFinite(expiryDays) ? expiryDays : 30,
    Number.isFinite(lowThreshold) ? lowThreshold : 0
  );
  const expired = stockAlerts.filter((alert) => alert.kind === "EXPIRED");
  const nearExpiry = stockAlerts.filter((alert) => alert.kind === "NEAR_EXPIRY");
  const lowStock = stockAlerts.filter((alert) => alert.kind === "LOW_STOCK");
  const topAlerts = [...expired, ...nearExpiry, ...lowStock].slice(0, 6);

  const stats = [
    { label: "Items", value: summary?.item_count ?? 0, icon: Package, tone: statTones.sky, href: "/items" },
    { label: "Groups", value: summary?.group_count ?? 0, icon: FolderTree, tone: statTones.violet, href: "/groups" },
    { label: "Accounts", value: summary?.account_count ?? 0, icon: Users, tone: statTones.emerald, href: "/accounts" },
    { label: "Invoices", value: summary?.invoice_count ?? 0, icon: FileText, tone: statTones.teal, href: "/invoices" },
    { label: "Bills", value: summary?.bill_count ?? 0, icon: Receipt, tone: statTones.amber, href: "/bills" },
    { label: "Payments", value: summary?.payment_count ?? 0, icon: Banknote, tone: statTones.rose, href: "/payments" },
  ];

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-3xl bg-slate-950 p-6 text-white shadow-lift sm:p-8">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-20 -top-24 h-80 w-80 rounded-full bg-emerald-500/25 blur-3xl" />
          <div className="absolute -right-10 top-10 h-72 w-72 rounded-full bg-teal-400/20 blur-3xl" />
          <div className="grid-pattern absolute inset-0 opacity-60" />
        </div>

        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-200 backdrop-blur">
              <Sparkles size={12} />
              {summary?.greeting ?? "Welcome back"}
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              {summary?.shop_name ?? "Your shop"}
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              A live snapshot of your catalogue, sales and cash position.
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition-all hover:bg-white/15 active:translate-y-px"
                  >
                    <Icon size={15} />
                    {action.label}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur lg:w-auto">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Expenses recorded
            </p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">
              {formatMoney(summary?.expense_total)}
            </p>
            <Link
              href="/expenses"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 transition-colors hover:text-emerald-200"
            >
              Review expenses <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card
              key={stat.label}
              className="group p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                    {stat.label}
                  </p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-white">
                    {stat.value}
                  </p>
                </div>
                <span
                  className={`grid h-11 w-11 place-items-center rounded-2xl ring-1 ring-inset ${stat.tone}`}
                >
                  <Icon size={19} />
                </span>
              </div>
              <Link
                href={stat.href}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition-colors group-hover:text-emerald-700 dark:text-slate-400 dark:group-hover:text-emerald-400"
              >
                View {stat.label.toLowerCase()} <ArrowUpRight size={13} />
              </Link>

            </Card>
          );
        })}
      </div>

      {stockAlerts.length > 0 ? (
        <Card className="overflow-hidden border-amber-200/70 dark:border-amber-800/40">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Stock needs attention</CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">
                {expired.length} expired batch{expired.length === 1 ? "" : "es"} · {nearExpiry.length} expiring soon ·{" "}
                {lowStock.length} low on stock
              </p>
            </div>
            <Link
              href="/stock"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 transition-colors hover:text-emerald-800"
            >
              Review stock <ArrowRight size={13} />
            </Link>
          </CardHeader>

          <CardBody className="p-0">
            <ul className="divide-y divide-slate-100/80 dark:divide-slate-700/50">
              {topAlerts.map((alert, index) => {
                const detail =
                  alert.kind === "EXPIRED"
                    ? `Expired ${formatDate(alert.exp_date)}`
                    : alert.kind === "NEAR_EXPIRY"
                      ? `Expires ${formatDate(alert.exp_date)} (${alert.days_left}d)`
                      : `In stock ${Number(alert.qty)} · reorder at ${Number(alert.threshold)}`;
                return (
                  <li key={`${alert.kind}-${alert.item_id}-${alert.batch ?? index}`} className="flex items-center gap-3 px-5 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {alert.item_name}
                        {alert.batch ? <span className="font-normal text-slate-500 dark:text-slate-400"> · {alert.batch}</span> : null}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{detail}</span>
                    </span>
                    <Badge tone={alert.kind === "EXPIRED" ? "rose" : alert.kind === "NEAR_EXPIRY" ? "amber" : "slate"}>
                      {alert.kind === "EXPIRED" ? "Expired" : alert.kind === "NEAR_EXPIRY" ? "Expiring" : "Low stock"}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      ) : null}

      <DashboardCharts data={charts} />

      <Card className="overflow-hidden">
        <CardHeader className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>Recently updated</CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              Latest catalogue activity
            </p>
          </div>
          <Link
            href="/items"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 transition-colors hover:text-emerald-800"
          >
            View all <ArrowRight size={13} />
          </Link>
        </CardHeader>
        <CardBody className="p-0">
          {recentItems.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-700 dark:text-slate-500">
                <Package size={22} />
              </span>
              <p className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">
                Your catalogue is empty
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Items and groups are ready — add your first item.
              </p>
              <Link
                href="/items"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800"
              >
                <Plus size={16} />
                Add an item
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100/80 dark:divide-slate-700/50">
              {recentItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    {item.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {item.name}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.group_name ?? "Ungrouped"} · {formatDate(item.updated_at)}
                    </p>
                  </div>
                  <Badge tone="slate">{item.pack ?? "—"}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
