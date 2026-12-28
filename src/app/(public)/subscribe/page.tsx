import { redirect } from "next/navigation";
import { Boxes } from "lucide-react";
import Link from "next/link";

import { getSession } from "@/lib/auth";
import { SubscribeForm } from "./subscribe-form";

export const instant = false;

const planInfo = {
  trial: { name: "Free Trial", amount: 100, period: "14 days", days: 14 },
  monthly: { name: "Monthly", amount: 50000, period: "1 month", days: 30 },
  yearly: { name: "Yearly", amount: 500000, period: "1 year", days: 365 },
} as const;

type PlanKey = keyof typeof planInfo;

export default async function SubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; expired?: string }>;
}) {
  const { plan: rawPlan, expired } = await searchParams;
  const planKey = (rawPlan && rawPlan in planInfo ? rawPlan : "trial") as PlanKey;
  const plan = planInfo[planKey];
  const session = await getSession();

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
            {planKey === "trial"
              ? "Free Trial — ₹1 verification"
              : `${plan.name} — ₹${(plan.amount / 100).toLocaleString("en-IN")}`}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {planKey === "trial"
              ? "A ₹1 charge verifies your payment method. 14 days free after that."
              : planKey === "yearly"
              ? `₹5,000/year with auto-renewal. Secure payment via Razorpay.`
              : `Billed ${plan.period}. Secure payment via Razorpay.`}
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
