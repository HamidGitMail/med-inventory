import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Camera,
  Check,
  CreditCard,
  IndianRupee,
  Pill,
  Shield,
  Sparkles,
  Users,
  Wallet,
  Zap,
} from "lucide-react";

import { PublicNav } from "@/components/public-nav";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SubscribeForm } from "./subscribe-form";

export const instant = false;

const perks = [
  { icon: Pill, text: "2.49 lakh medicines pre-loaded" },
  { icon: Wallet, text: "GST invoices & purchase bills" },
  { icon: BarChart3, text: "10+ reports with one-click export" },
  { icon: CreditCard, text: "Credit notes & payment tracking" },
  { icon: Users, text: "Multi-shop with role-based access" },
  { icon: Camera, text: "Barcode scanning from any device" },
];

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

  let feats: string[] = [];
  try { feats = JSON.parse(plan.features || "[]"); } catch {}

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <PublicNav session={session} />

      <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
        {/* Left branding panel */}
        <div className="relative hidden overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-[#0d2924] p-10 pt-24 text-white lg:flex lg:flex-col">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-teal-500/20 blur-[100px]" />
            <div className="absolute -right-16 top-1/3 h-80 w-80 rounded-full bg-teal-400/15 blur-[100px]" />
            <div className="absolute -bottom-32 left-1/4 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]" />
            <div className="grid-pattern absolute inset-0 opacity-50" />
          </div>

          <div className="relative flex flex-1 flex-col justify-center max-w-lg mx-auto">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-400 backdrop-blur">
              <Sparkles size={12} />
              {isTrial ? "Start your free trial" : "Subscribe to MedStock"}
            </span>
            <h1 className="mt-6 font-heading text-3xl font-semibold leading-[1.12] tracking-tight text-white xl:text-4xl">
              {isTrial ? (
                <>
                  Try everything free
                  <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent"> for 14 days</span>
                </>
              ) : (
                <>
                  Unlock your shop&apos;s
                  <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent"> full potential</span>
                </>
              )}
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              {isTrial
                ? "A ₹1 charge verifies your payment method. All features are unlocked during your trial — no limits."
                : "Get access to all MedStock features. Manage invoices, stock, accounts and reports from any device."}
            </p>

            {/* Plan summary card */}
            <div className="mt-8 rounded-[var(--radius)] border border-white/10 bg-white/[0.04] p-5 backdrop-blur">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-white">{plan.name}</span>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-semibold text-emerald-400">
                    {isTrial ? "₹1" : `₹${(plan.amount / 100).toLocaleString("en-IN")}`}
                  </span>
                  <span className="text-xs text-slate-500">{isTrial ? "one-time" : plan.periodDays <= 31 ? "/month" : "/year"}</span>
                </div>
              </div>
              {feats.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {feats.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-[13px] text-slate-300">
                      <Check size={14} className="shrink-0 text-emerald-400" /> {f}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-8 grid gap-2.5">
              {perks.slice(0, 4).map((h) => {
                const Icon = h.icon;
                return (
                  <div key={h.text} className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-white/8 bg-white/[0.03] px-4 py-2.5 backdrop-blur">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/8 text-emerald-400">
                      <Icon size={15} />
                    </span>
                    <span className="text-[13px] text-slate-300">{h.text}</span>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 flex items-center gap-6 text-xs text-slate-500">
              <span className="flex items-center gap-1.5"><Shield size={13} className="text-emerald-500" /> Secure payment via Razorpay</span>
              <span className="flex items-center gap-1.5"><Zap size={13} className="text-emerald-500" /> Instant activation</span>
            </div>
          </div>
        </div>

        {/* Right form panel */}
        <div className="relative flex items-center justify-center px-5 pt-20 pb-10 sm:px-8 lg:pt-24">
          <div className="w-full max-w-[420px] animate-fade-up">
            {/* Mobile branding */}
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <span className="brand-mark grid h-11 w-11 place-items-center rounded-[var(--radius)]">
                <Boxes size={22} />
              </span>
              <div>
                <span className="text-lg font-semibold tracking-tight text-[var(--text)]">MedStock</span>
                <p className="text-xs text-[var(--text-muted)]">{plan.name}</p>
              </div>
            </div>

            {expired ? (
              <div className="mb-4 rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                Your subscription has expired. Renew to continue using MedStock.
              </div>
            ) : null}

            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-card sm:p-8">
              <div className="mb-6">
                <h2 className="text-xl font-semibold tracking-tight text-[var(--text)]">
                  {isTrial ? "Start your free trial" : `Subscribe — ${plan.name}`}
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  {isTrial
                    ? `A ₹1 charge verifies your payment method. ${plan.periodDays} days free after that.`
                    : isYearly
                    ? `₹${(plan.amount / 100).toLocaleString("en-IN")}/year with auto-renewal.`
                    : `₹${(plan.amount / 100).toLocaleString("en-IN")} billed every ${plan.periodDays} days.`}
                </p>

                {/* Mobile plan features */}
                {feats.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2 lg:hidden">
                    {feats.map((f) => (
                      <span key={f} className="inline-flex items-center gap-1 rounded-full bg-[var(--color-teal)]/8 px-2.5 py-1 text-[11px] font-medium text-[var(--color-teal)]">
                        <Check size={10} /> {f}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <SubscribeForm
                planKey={planKey}
                planName={plan.name}
                amount={plan.amount}
                isLoggedIn={!!session}
              />
            </div>

            <div className="mt-6 text-center">
              <p className="text-sm text-[var(--text-muted)]">
                Already have an account?{" "}
                <Link href="/login" className="font-semibold text-[var(--color-teal)] hover:underline">
                  Sign in <ArrowRight size={12} className="inline align-[-1px]" />
                </Link>
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--text-faint)]">
              <span className="flex items-center gap-1"><Check size={12} className="text-[var(--color-success)]" /> All features unlocked</span>
              <span className="flex items-center gap-1"><Check size={12} className="text-[var(--color-success)]" /> Cancel anytime</span>
              <span className="flex items-center gap-1"><IndianRupee size={11} className="text-[var(--color-success)]" /> Secure Razorpay payment</span>
            </div>

            {/* Other plans link */}
            <div className="mt-6 text-center">
              <Link href="/#pricing" className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]">
                View all plans &rarr;
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
