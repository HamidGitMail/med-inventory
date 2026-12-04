import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  FileText,
  FolderTree,
  Package,
  Receipt,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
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

export default async function DashboardPage() {
  const session = await requireSession();

  const [summary, recentItems] = await Promise.all([
    getDashboard(session.shopId),
    listRecentItems(session.shopId, 5),
  ]);

  const stats = [
    { label: "Items", value: summary?.item_count ?? 0, icon: Package },
    { label: "Groups", value: summary?.group_count ?? 0, icon: FolderTree },
    { label: "Accounts", value: summary?.account_count ?? 0, icon: Users },
    { label: "Invoices", value: summary?.invoice_count ?? 0, icon: FileText },
    { label: "Bills", value: summary?.bill_count ?? 0, icon: Receipt },
    { label: "Payments", value: summary?.payment_count ?? 0, icon: Banknote },
  ];

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6">
        <p className="text-sm text-slate-500">
          {summary?.greeting ?? "Welcome back"}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {summary?.shop_name ?? "Your shop"}
        </h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label}>
              <CardBody className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    {stat.label}
                  </p>
                  <p className="mt-1 text-3xl font-semibold text-slate-900">
                    {stat.value}
                  </p>
                </div>
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Icon size={20} />
                </span>
              </CardBody>
            </Card>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Recently updated items</CardTitle>
            <Link
              href="/items"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
            >
              View all <ArrowRight size={13} />
            </Link>
          </CardHeader>
          <CardBody className="p-0">
            {recentItems.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  Your catalogue is empty.
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Items and groups are ready — add your first item.
                </p>
                <Link
                  href="/items"
                  className={`${buttonClasses("primary")} mt-4`}
                >
                  <Package size={16} />
                  Add an item
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500">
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
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Migration progress</CardTitle>
            <Badge tone="emerald">Core complete</Badge>
          </CardHeader>
          <CardBody className="space-y-3">
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              Expense total recorded: <span className="font-semibold">{formatMoney(summary?.expense_total)}</span>
            </div>
            {roadmap.map((step) => (
              <div key={step.label} className="flex items-center gap-3">
                <span
                  className={
                    step.done
                      ? "grid h-5 w-5 place-items-center rounded-full bg-emerald-600 text-[10px] text-white"
                      : "grid h-5 w-5 place-items-center rounded-full border border-slate-300 text-[10px] text-slate-400"
                  }
                >
                  {step.done ? "✓" : "•"}
                </span>
                <span
                  className={
                    step.done ? "text-sm text-slate-500 line-through" : "text-sm text-slate-600"
                  }
                >
                  {step.label}
                </span>
                <Badge tone={step.done ? "emerald" : "slate"} className="ml-auto">
                  {step.done ? "Done" : "Next"}
                </Badge>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

