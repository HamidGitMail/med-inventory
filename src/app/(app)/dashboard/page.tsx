import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Check,
  FileText,
  FolderTree,
  Package,
  Plus,
  Receipt,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardBody,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireSession } from "@/lib/auth";
import { getDashboard, listRecentItems } from "@/lib/procedures";
import { formatDate, formatMoney } from "@/lib/utils";

const roadmap = [
  { label: "Items & groups", done: true },
  { label: "Accounts (customers & distributors)", done: true },
  { label: "Sales invoices & quick invoices", done: true },
  { label: "Purchase bills & quick bills", done: true },
  { label: "Payments & bill payments", done: true },
  { label: "Expenses", done: true },
  { label: "Reports", done: true },
  { label: "Settings & users", done: true },
  { label: "Receive items & stock reconciliation", done: true },
];

const statTones = {
  sky: "bg-sky-50 text-sky-600 ring-sky-200/70",
  violet: "bg-violet-50 text-violet-600 ring-violet-200/70",
  emerald: "bg-emerald-50 text-emerald-600 ring-emerald-200/70",
  teal: "bg-teal-50 text-teal-600 ring-teal-200/70",
  amber: "bg-amber-50 text-amber-600 ring-amber-200/70",
  rose: "bg-rose-50 text-rose-600 ring-rose-200/70",
} as const;

const quickActions = [
  { href: "/invoices", label: "New invoice", icon: FileText },
  { href: "/items", label: "Add item", icon: Plus },
  { href: "/payments", label: "Record payment", icon: Wallet },
];

export default async function DashboardPage() {
  const session = await requireSession();

  const [summary, recentItems] = await Promise.all([
    getDashboard(session.shopId),
    listRecentItems(session.shopId, 5),
  ]);

  const stats = [
    { label: "Items", value: summary?.item_count ?? 0, icon: Package, tone: statTones.sky, href: "/items" },
    { label: "Groups", value: summary?.group_count ?? 0, icon: FolderTree, tone: statTones.violet, href: "/groups" },
    { label: "Accounts", value: summary?.account_count ?? 0, icon: Users, tone: statTones.emerald, href: "/accounts" },
    { label: "Invoices", value: summary?.invoice_count ?? 0, icon: FileText, tone: statTones.teal, href: "/invoices" },
    { label: "Bills", value: summary?.bill_count ?? 0, icon: Receipt, tone: statTones.amber, href: "/bills" },
    { label: "Payments", value: summary?.payment_count ?? 0, icon: Banknote, tone: statTones.rose, href: "/payments" },
  ];

  const doneSteps = roadmap.filter((step) => step.done).length;
  const progress = Math.round((doneSteps / roadmap.length) * 100);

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
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    {stat.label}
                  </p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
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
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition-colors group-hover:text-emerald-700"
              >
                View {stat.label.toLowerCase()} <ArrowUpRight size={13} />
              </Link>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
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
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                  <Package size={22} />
                </span>
                <p className="mt-4 text-sm font-semibold text-slate-700">
                  Your catalogue is empty
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Items and groups are ready — add your first item.
                </p>
                <Link
                  href="/items"
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(5,150,105,0.75)] transition hover:from-emerald-400"
                >
                  <Plus size={16} />
                  Add an item
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100/80">
                {recentItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/60"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-white/60">
                      {item.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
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

        <Card>
          <CardHeader className="flex items-center justify-between gap-3">
            <CardTitle>Migration progress</CardTitle>
            <Badge tone="emerald" dot>
              Core complete
            </Badge>
          </CardHeader>
          <CardBody>
            <div className="mb-5">
              <div className="flex items-end justify-between">
                <p className="text-xs font-medium text-slate-500">
                  Core workflows
                </p>
                <p className="text-sm font-semibold tabular-nums text-slate-900">
                  {doneSteps}/{roadmap.length}
                </p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <ul className="space-y-2.5">
              {roadmap.map((step) => (
                <li key={step.label} className="flex items-center gap-3">
                  <span
                    className={
                      step.done
                        ? "grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white"
                        : "grid h-5 w-5 shrink-0 place-items-center rounded-full border border-slate-300 text-[10px] text-slate-400"
                    }
                  >
                    {step.done ? <Check size={11} strokeWidth={3} /> : "•"}
                  </span>
                  <span
                    className={
                      step.done ? "text-sm text-slate-500" : "text-sm text-slate-700"
                    }
                  >
                    {step.label}
                  </span>
                  <Badge
                    tone={step.done ? "emerald" : "slate"}
                    className="ml-auto"
                  >
                    {step.done ? "Done" : "Next"}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
