import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BarChart3, Boxes, ShieldCheck, Sparkles, Wallet } from "lucide-react";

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
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-emerald-500/25 blur-3xl" />
          <div className="absolute -right-16 top-1/3 h-80 w-80 rounded-full bg-teal-400/20 blur-3xl" />
          <div className="absolute -bottom-24 left-1/3 h-80 w-80 rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="grid-pattern absolute inset-0 opacity-70" />
        </div>

        <div className="relative flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-glow">
            <Boxes size={20} />
          </span>
          <span className="text-lg font-semibold tracking-tight">HissaabBook</span>
        </div>

        <div className="relative max-w-lg">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-200 backdrop-blur">
            <Sparkles size={12} />
            Built for modern shops
          </span>
          <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight">
            Your shop&apos;s books,
            <span className="text-gradient"> now in the browser.</span>
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            The desktop app rebuilt on Next.js and Postgres — same workflows,
            multi-shop ready, accessible from any device.
          </p>
          <ul className="mt-8 grid gap-2.5 sm:grid-cols-2">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <li
                  key={feature.label}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-slate-200 backdrop-blur transition-colors hover:bg-white/10"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-emerald-300">
                    <Icon size={15} />
                  </span>
                  {feature.label}
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative text-xs text-slate-400">
          Ported from HissaabBook Desktop · Access → PostgreSQL
        </p>
      </div>

      <div className="relative flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="brand-mark grid h-11 w-11 place-items-center rounded-2xl">
              <Boxes size={22} />
            </span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              HissaabBook
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200/70 bg-white p-6 shadow-card sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Welcome back
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Sign in with your shop login to continue.
              </p>
            </div>

            {reason === "inactive" ? (
              <p className="mb-5 rounded-xl border border-amber-200/70 bg-amber-50/80 px-3 py-2 text-sm font-medium text-amber-800">
                This account has been disabled. Ask the shop owner to turn it back on.
              </p>
            ) : null}

            <LoginForm defaultLoginName={rememberedLogin} />

            <div className="mt-6 flex items-center gap-2 rounded-xl border border-slate-200/70 bg-slate-50/80 px-3 py-2 text-xs text-slate-500">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[10px] font-semibold text-slate-500 ring-1 ring-inset ring-slate-200/70">
                i
              </span>
              Demo seed account: <strong className="text-slate-700">admin</strong> /{" "}
              <strong className="text-slate-700">admin123</strong>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            Secured with per-shop data isolation
          </p>
        </div>
      </div>
    </div>
  );
}
