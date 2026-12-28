import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Camera,
  Check,
  CreditCard,
  Pill,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

import { PublicNav } from "@/components/public-nav";
import { getSession } from "@/lib/auth";
import { REMEMBER_COOKIE } from "@/lib/session-token";

import { LoginForm } from "./login-form";

export const instant = false;

const highlights = [
  { icon: Pill, text: "2.49 lakh medicines pre-loaded" },
  { icon: Wallet, text: "GST invoices & purchase bills" },
  { icon: BarChart3, text: "10+ reports with one-click export" },
  { icon: CreditCard, text: "Credit notes & payment tracking" },
  { icon: Users, text: "Multi-shop with role-based access" },
  { icon: Camera, text: "Barcode scanning from any device" },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const session = await getSession();
  if (session && !reason) redirect("/dashboard");
  const rememberedLogin = (await cookies()).get(REMEMBER_COOKIE)?.value ?? "";

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <PublicNav session={null} activePath="/login" />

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
              India&apos;s pharmacy billing solution
            </span>
            <h1 className="mt-6 font-heading text-3xl font-semibold leading-[1.12] tracking-tight text-white xl:text-4xl">
              Welcome back to
              <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent"> MedStock</span>
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              Sign in to manage your shop — invoices, stock, reports and payments, all from your browser.
            </p>

            <div className="mt-10 grid gap-2.5">
              {highlights.map((h) => {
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

            <div className="mt-10 flex items-center gap-6 text-xs text-slate-500">
              <span className="flex items-center gap-1.5"><ShieldCheck size={13} className="text-emerald-500" /> Secure login</span>
              <span className="flex items-center gap-1.5"><Shield size={13} className="text-emerald-500" /> Per-shop isolation</span>
            </div>
          </div>
        </div>

        {/* Right login panel */}
        <div className="relative flex items-center justify-center px-5 pt-20 pb-10 sm:px-8 lg:pt-24">
          <div className="w-full max-w-[420px] animate-fade-up">
            {/* Mobile branding */}
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span className="brand-mark grid h-11 w-11 place-items-center rounded-[var(--radius)]">
                <Boxes size={22} />
              </span>
              <span className="text-lg font-semibold tracking-tight text-[var(--text)]">
                MedStock
              </span>
            </div>

            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-card sm:p-8" data-guide="login-help">
              <div className="mb-6">
                <h2 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
                  Sign in
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Enter your shop credentials to continue.
                </p>
              </div>

              {reason === "inactive" ? (
                <p className="mb-5 rounded-[var(--radius-sm)] border border-amber-200/70 bg-amber-50/80 px-3 py-2 text-sm font-medium text-amber-800">
                  This account has been disabled. Ask the shop owner to turn it back on.
                </p>
              ) : null}

              <LoginForm defaultLoginName={rememberedLogin} />

              <div className="mt-6 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--text-muted)]">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--surface-alt)] text-[10px] font-semibold text-[var(--text-muted)] ring-1 ring-inset ring-[var(--border)]">
                  i
                </span>
                Demo: <strong className="text-[var(--text)]">admin</strong> / <strong className="text-[var(--text)]">admin123</strong>
              </div>
            </div>

            <div className="mt-6 text-center">
              <p className="text-sm text-[var(--text-muted)]">
                Don&apos;t have an account?{" "}
                <Link href="/subscribe?plan=trial" className="font-semibold text-[var(--color-teal)] hover:underline">
                  Start free trial <ArrowRight size={12} className="inline align-[-1px]" />
                </Link>
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--text-faint)]">
              <span className="flex items-center gap-1"><Check size={12} className="text-[var(--color-success)]" /> No credit card needed</span>
              <span className="flex items-center gap-1"><Check size={12} className="text-[var(--color-success)]" /> All features unlocked</span>
              <span className="flex items-center gap-1"><Check size={12} className="text-[var(--color-success)]" /> 14-day free trial</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
