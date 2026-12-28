import Link from "next/link";
import { CreditCard, IndianRupee, Package, Plus, ArrowLeft } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollableTable } from "@/components/ui/scrollable-table";
import { Flash } from "@/components/ui/flash";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/utils";

import { PlanForm } from "./plan-form";
import { SubscriptionForm } from "./subscription-form";
import { SubscriptionActions } from "./subscription-actions";

export const instant = false;

function statusTone(s: string) {
  if (s === "ACTIVE") return "emerald" as const;
  if (s === "EXPIRED") return "amber" as const;
  return "slate" as const;
}

function paymentBadge(sub: { razorpayPaymentId: string | null; amount: number }) {
  if (sub.amount === 0) return <Badge tone="slate">Free</Badge>;
  if (sub.razorpayPaymentId) return <Badge tone="emerald">Paid</Badge>;
  return <Badge tone="rose">Unpaid</Badge>;
}

export default async function SubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ flash?: string; editPlan?: string }>;
}) {
  await requireSuperAdmin();
  const { flash, editPlan } = await searchParams;

  const [plans, subscriptions, users] = await Promise.all([
    prisma.plan.findMany({ orderBy: { amount: "asc" } }),
    prisma.subscription.findMany({
      include: { user: true, plan: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({ orderBy: { loginName: "asc" }, select: { id: true, loginName: true, displayName: true } }),
  ]);

  const editingPlan = editPlan ? plans.find((p) => p.id === editPlan) : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/admin" className="inline-flex items-center gap-1 text-sm text-[var(--text-muted)] hover:text-[var(--text)]">
          <ArrowLeft size={14} /> Admin
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Subscriptions</h1>
      </div>

      <Flash message={flash} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          {/* Plans */}
          <ScrollableTable
            total={plans.length}
            header={<CardHeader><CardTitle className="flex items-center gap-2"><Package size={16} /> Plans</CardTitle></CardHeader>}
            className="overflow-hidden"
            head={
              <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
                <th className="px-5 py-3 font-semibold">Plan</th>
                <th className="px-3 py-3 font-semibold">Price</th>
                <th className="px-3 py-3 font-semibold">Days</th>
                <th className="px-3 py-3 font-semibold">Shops</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-3 py-3 font-semibold">Subs</th>
                <th className="px-5 py-3 text-right font-semibold">Action</th>
              </tr>
            }
          >
            {plans.map((p) => {
              const subCount = subscriptions.filter((s) => s.planId === p.id).length;
              return (
                <tr key={p.id}>
                  <td className="px-5 py-3">
                    <p className="font-medium text-[var(--text)]">{p.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{p.slug}</p>
                  </td>
                  <td className="px-3 py-3 text-[var(--text)]">₹{(p.amount / 100).toLocaleString("en-IN")}</td>
                  <td className="px-3 py-3 text-[var(--text)]">{p.periodDays}d</td>
                  <td className="px-3 py-3 text-[var(--text)]">{p.maxShops === -1 ? "∞" : p.maxShops}</td>
                  <td className="px-3 py-3"><Badge tone={p.isActive ? "emerald" : "slate"}>{p.isActive ? "Active" : "Inactive"}</Badge></td>
                  <td className="px-3 py-3 text-[var(--text)]">{subCount}</td>
                  <td className="px-5 py-3 text-right">
                    <Link href={`/admin/subscriptions?editPlan=${p.id}`} className="text-xs font-semibold text-[var(--color-teal)] hover:underline">Edit</Link>
                  </td>
                </tr>
              );
            })}
          </ScrollableTable>

          {/* Subscriptions */}
          <ScrollableTable
            total={subscriptions.length}
            header={<CardHeader><CardTitle className="flex items-center gap-2"><CreditCard size={16} /> All subscriptions</CardTitle></CardHeader>}
            className="overflow-hidden"
            head={
              <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
                <th className="px-5 py-3 font-semibold">User</th>
                <th className="px-3 py-3 font-semibold">Plan</th>
                <th className="px-3 py-3 font-semibold">Amount</th>
                <th className="px-3 py-3 font-semibold">Payment</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-3 py-3 font-semibold">Expires</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            }
          >
            {subscriptions.map((sub) => {
              const expired = sub.expiresAt < new Date();
              return (
                <tr key={sub.id}>
                  <td className="px-5 py-3">
                    <p className="font-medium text-[var(--text)]">{sub.user?.displayName || sub.user?.loginName || "—"}</p>
                    <p className="text-xs text-[var(--text-muted)]">{sub.plan?.maxShops === -1 ? "∞ shops" : `${sub.plan?.maxShops ?? "?"} shop${(sub.plan?.maxShops ?? 0) > 1 ? "s" : ""}`}</p>
                  </td>
                  <td className="px-3 py-3 text-[var(--text)]">{sub.planName}</td>
                  <td className="px-3 py-3 text-[var(--text)]">₹{(sub.amount / 100).toLocaleString("en-IN")}</td>
                  <td className="px-3 py-3">{paymentBadge(sub)}</td>
                  <td className="px-3 py-3">
                    <Badge tone={expired ? "rose" : statusTone(sub.status)}>
                      {expired && sub.status === "ACTIVE" ? "Expired" : sub.status}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 text-[var(--text)]">
                    <span className={expired ? "text-rose-600 font-medium" : ""}>{formatDate(sub.expiresAt)}</span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <SubscriptionActions id={sub.id} status={sub.status} />
                  </td>
                </tr>
              );
            })}
          </ScrollableTable>
        </div>

        {/* Sidebar forms */}
        <div className="space-y-6 self-start sticky top-20 max-h-[calc(100vh-120px)] overflow-y-auto">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package size={16} /> {editingPlan ? `Edit ${editingPlan.name}` : "New plan"}
              </CardTitle>
              {editingPlan ? (
                <Link href="/admin/subscriptions" className="text-xs font-semibold text-[var(--color-teal)] hover:underline">Cancel</Link>
              ) : null}
            </CardHeader>
            <CardBody>
              <PlanForm key={editingPlan?.id ?? "new"} plan={editingPlan} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Plus size={16} /> New subscription</CardTitle>
            </CardHeader>
            <CardBody>
              <SubscriptionForm users={users} plans={plans.filter((p) => p.isActive)} />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
