import { redirect } from "next/navigation";
import { BarChart3, Boxes, ShieldCheck, Wallet } from "lucide-react";

import { getSession } from "@/lib/auth";

import { LoginForm } from "./login-form";

export const instant = false;

const features = [
  { icon: Boxes, label: "Items, groups & stock" },
  { icon: Wallet, label: "Invoices, bills & payments" },
  { icon: BarChart3, label: "Reports & reconciliation" },
  { icon: ShieldCheck, label: "Per-shop data isolation" },
];

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between bg-slate-900 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500 text-white">
            <Boxes size={20} />
          </span>
          <span className="text-lg font-semibold">HissaabBook</span>
        </div>

        <div className="max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">
            Your shop&apos;s books, now in the browser.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            The desktop app rebuilt on Next.js and Postgres — same workflows,
            multi-shop ready, accessible from any device.
          </p>
          <ul className="mt-8 space-y-3">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <li
                  key={feature.label}
                  className="flex items-center gap-3 text-sm text-slate-200"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10">
                    <Icon size={15} />
                  </span>
                  {feature.label}
                </li>
              );
            })}
          </ul>
        </div>

        <p className="text-xs text-slate-400">
          Ported from HissaabBook Desktop · Access → PostgreSQL
        </p>
      </div>

      <div className="flex items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-600 text-white">
              <Boxes size={22} />
            </span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Sign in
          </h2>
          <p className="mt-1 mb-6 text-sm text-slate-500">
            Use your shop login to continue.
          </p>

          <LoginForm />

          <p className="mt-6 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-500">
            Demo seed account: <strong>admin</strong> / <strong>admin123</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
