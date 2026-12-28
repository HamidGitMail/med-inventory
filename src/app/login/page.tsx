import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowRight, BarChart3, Boxes, ShieldCheck, Sparkles, Wallet } from "lucide-react";

import { MobileDrawer } from "@/components/ui/mobile-drawer";
import { getSession } from "@/lib/auth";
import { REMEMBER_COOKIE } from "@/lib/session-token";

import { LoginForm } from "./login-form";

export const instant = false;

const features = [
  { icon: Boxes, label: "Items, groups & stock" },
  { icon: Wallet, label: "Invoices, bills & payments" },
  { icon: BarChart3, label: "Reports & reconciliation" },
  { icon: ShieldCheck, label: "Per-shop data isolation" },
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
    <>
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
            <span className="text-sm font-semibold text-[var(--text)]">Login</span>
            <Link href="/subscribe?plan=trial" className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-teal)] px-4 py-1.5 text-sm font-semibold text-white shadow-glow transition hover:opacity-90">
              Start free <ArrowRight size={14} />
            </Link>
          </div>
          <div className="md:hidden">
            <MobileDrawer>
              <div className="flex flex-col gap-1">
                <Link href="/" className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">Home</Link>
                <a href="/#features" className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">Features</a>
                <a href="/#pricing" className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">Subscribe</a>
                <span className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-teal)]">Login</span>
                <div className="mt-3 border-t border-[var(--border)] pt-3">
                  <Link href="/subscribe?plan=trial" className="block rounded-full bg-[var(--color-teal)] px-5 py-2.5 text-center text-sm font-semibold text-white shadow-glow">
                    Start free trial
                  </Link>
                </div>
              </div>
            </MobileDrawer>
          </div>
        </div>
      </nav>

      <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
        {/* Left branding panel */}
        <div className="relative hidden overflow-hidden bg-slate-900 p-12 pt-20 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-teal-500/25 blur-3xl" />
            <div className="absolute -right-16 top-1/3 h-80 w-80 rounded-full bg-teal-400/20 blur-3xl" />
            <div className="absolute -bottom-24 left-1/3 h-80 w-80 rounded-full bg-cyan-500/15 blur-3xl" />
            <div className="grid-pattern absolute inset-0 opacity-70" />
          </div>

          <div className="relative flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-[var(--radius)] bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-glow">
              <Boxes size={20} />
            </span>
            <span className="text-lg font-semibold tracking-tight text-white">MedStock</span>
          </div>

          <div className="relative max-w-lg">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-400 backdrop-blur">
              <Sparkles size={12} />
              Built for modern shops
            </span>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight text-white">
              Your shop&apos;s books,
              <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent"> now in the browser.</span>
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              The desktop app rebuilt on Next.js and Postgres — same workflows,
              multi-shop ready, accessible from any device.
            </p>
            <ul className="mt-8 grid gap-2.5 sm:grid-cols-2">
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <li
                    key={feature.label}
                    className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-slate-300 backdrop-blur transition-colors hover:bg-white/10"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-emerald-400">
                      <Icon size={15} />
                    </span>
                    {feature.label}
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="relative text-xs text-slate-500">
            Ported from MedStock Desktop &middot; Access &rarr; PostgreSQL
          </p>
        </div>

        {/* Right login panel */}
        <div className="relative flex items-center justify-center px-4 pt-16 pb-10 sm:px-8">
          <div className="w-full max-w-md animate-fade-up">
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
                  Welcome back
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Sign in with your shop login to continue.
                </p>
              </div>

              {reason === "inactive" ? (
                <p className="mb-5 rounded-[var(--radius-sm)] border border-amber-200/70 bg-amber-50/80 px-3 py-2 text-sm font-medium text-amber-800">
                  This account has been disabled. Ask the shop owner to turn it back on.
                </p>
              ) : null}

              <LoginForm defaultLoginName={rememberedLogin} />

              <div className="mt-6 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-muted)]">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--surface)] text-[10px] font-semibold text-[var(--text-muted)] ring-1 ring-inset ring-[var(--border)]">
                  i
                </span>
                Demo seed account: <strong className="text-[var(--text)]">admin</strong> /{" "}
                <strong className="text-[var(--text)]">admin123</strong>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm">
              <Link href="/" className="font-medium text-[var(--color-teal)] hover:underline">Home</Link>
              <Link href="/subscribe" className="font-medium text-[var(--color-teal)] hover:underline">Plans &amp; Pricing</Link>
            </div>
            <p className="mt-3 text-center text-xs text-[var(--text-muted)]">
              Secured with per-shop data isolation
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
