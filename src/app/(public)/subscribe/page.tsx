import { Boxes } from "lucide-react";
import Link from "next/link";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SubscribeForm } from "./subscribe-form";

export const instant = false;

export default async function SubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; expired?: string }>;
}) {
  const { plan: rawPlan, expired } = await searchParams;
  const session = await getSession();

  const plans = await prisma.plan.findMany({ where: { isActive: true }, orderBy: { amount: "asc" } });
  const plan = plans.find((p) => p.slug === rawPlan) || plans[0];
  if (!plan) {
    return <div className="min-h-screen grid place-items-center text-[var(--text-muted)]">No plans available.</div>;
  }

  const planKey = plan.slug;
  const isTrial = plan.amount <= 100;
  const isYearly = planKey === "yearly";

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="mx-auto max-w-md px-6 py-12">
        <Link href="/" className="mb-10 flex items-center justify-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-glow">
            <Boxes size={18} />
          </span>
          <span className="text-lg font-semibold tracking-tight text-[var(--text)]">MedStock</span>
        </Link>

        {expired ? (
          <div className="mb-4 rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            Your subscription has expired. Renew to continue using MedStock.
          </div>
        ) : null}

        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-card sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text)]">
            {isTrial
              ? "Free Trial — ₹1 verification"
              : `${plan.name} — ₹${(plan.amount / 100).toLocaleString("en-IN")}`}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {isTrial
              ? `A ₹1 charge verifies your payment method. ${plan.periodDays} days free after that.`
              : isYearly
              ? `₹${(plan.amount / 100).toLocaleString("en-IN")}/year with auto-renewal. Secure payment via Razorpay.`
              : `Billed every ${plan.periodDays} days. Secure payment via Razorpay.`}
          </p>

          <div className="mt-6">
            <SubscribeForm
              planKey={planKey}
              planName={plan.name}
              amount={plan.amount}
              isLoggedIn={!!session}
            />
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-4 text-xs text-[var(--text-muted)]">
          <Link href="/" className="hover:text-[var(--text)]">Back to home</Link>
          <Link href="/login" className="hover:text-[var(--text)]">Already have an account?</Link>
        </div>
      </div>
    </div>
  );
}
