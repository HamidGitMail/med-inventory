import { ArrowRight, Boxes } from "lucide-react";
import Link from "next/link";

import { MobileDrawer } from "@/components/ui/mobile-drawer";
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
      {/* Top nav */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-glow">
              <Boxes size={16} />
            </span>
            <span className="text-base font-semibold tracking-tight text-[var(--text)]">MedStock</span>
          </Link>
          <div className="hidden items-center gap-5 md:flex">
            <Link href="/" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">Home</Link>
            <a href="/#features" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">Features</a>
            <a href="/#pricing" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">Subscribe</a>
            {session ? (
              <Link href="/dashboard" className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-teal)] px-4 py-1.5 text-sm font-semibold text-white shadow-glow transition hover:opacity-90">
                Dashboard <ArrowRight size={14} />
              </Link>
            ) : (
              <Link href="/login" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                Login
              </Link>
            )}
          </div>
          <div className="md:hidden">
            <MobileDrawer>
              <div className="flex flex-col gap-1">
                <Link href="/" className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">Home</Link>
                <a href="/#features" className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">Features</a>
                <a href="/#pricing" className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">Subscribe</a>
                <Link href="/login" className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">Login</Link>
              </div>
            </MobileDrawer>
          </div>
        </div>
      </nav>

      <div className="mx-auto max-w-md px-6 pt-20 pb-12">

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
