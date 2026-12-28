import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Camera,
  Check,
  CreditCard,
  FileText,
  IndianRupee,
  Layers,
  Pill,
  Shield,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
  Zap,
} from "lucide-react";

import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const instant = false;

const features = [
  { icon: ShoppingCart, title: "Invoices & Bills", desc: "Create GST-ready invoices and purchase bills with auto-calculated taxes, discounts and running balances." },
  { icon: Boxes, title: "Items & Stock", desc: "Full inventory with batch tracking, expiry alerts, low-stock warnings and barcode scanning." },
  { icon: Pill, title: "Medicine Catalog", desc: "249,000+ medicines pre-loaded. Pick from catalog — name, salt, pack auto-filled." },
  { icon: Users, title: "Accounts & Ledgers", desc: "Customer and distributor accounts with statements, retainers, credits and payment history." },
  { icon: CreditCard, title: "Credit Notes", desc: "Issue customer and distributor credit notes with automatic stock and balance adjustments." },
  { icon: BarChart3, title: "Reports & Day-Close", desc: "Sales, purchases, profit, outstanding — daily close locks the books with one click." },
  { icon: Layers, title: "Multi-Shop", desc: "Run multiple shops from one login. Per-shop data isolation, role-based access control." },
  { icon: Camera, title: "Barcode Scanning", desc: "Scan barcodes with your phone or laptop camera. Works offline in the browser." },
  { icon: Smartphone, title: "Any Device", desc: "Full web app — works on desktop, tablet and phone. Install as a PWA for native feel." },
];

const fallbackPlans = [
  { name: "Free Trial", slug: "trial", amount: 100, periodDays: 14, maxShops: 1, description: "Try everything before you pay", features: '["All features unlocked","1 shop","Email support"]' },
  { name: "Single Shop", slug: "yearly", amount: 500000, periodDays: 365, maxShops: 1, description: "1 shop — ₹5,000/year", features: '["All features","1 shop","Barcode scanning","Priority support"]' },
  { name: "Up to 10 Shops", slug: "10-shops", amount: 1500000, periodDays: 365, maxShops: 10, description: "Up to 10 shops — ₹15,000/year", features: '["Everything in Single Shop","Up to 10 shops","Multi-shop dashboard","Phone support"]' },
  { name: "Up to 100 Shops", slug: "100-shops", amount: 3000000, periodDays: 365, maxShops: 100, description: "Up to 100 shops — ₹30,000/year", features: '["Everything in 10 Shops","Up to 100 shops","Dedicated support"]' },
  { name: "Unlimited Shops", slug: "unlimited", amount: 5000000, periodDays: 365, maxShops: -1, description: "Unlimited shops — ₹50,000/year", features: '["Everything included","Unlimited shops","Premium support","Custom integrations"]' },
];

export default async function LandingPage() {
  const session = await getSession();
  let dbPlans: typeof fallbackPlans = [];
  try { dbPlans = await prisma.plan.findMany({ where: { isActive: true }, orderBy: { amount: "asc" } }); } catch {}
  const plans = (dbPlans.length ? dbPlans : fallbackPlans).map((p) => {
    const isTrial = p.amount <= 100;
    let feats: string[] = [];
    try { feats = JSON.parse(p.features || "[]"); } catch {}
    return {
      name: p.name,
      price: isTrial ? "₹1" : `₹${(p.amount / 100).toLocaleString("en-IN")}`,
      period: isTrial ? `${p.periodDays} days` : "/year",
      desc: p.description || "",
      features: feats,
      cta: isTrial ? "Start free trial" : "Subscribe",
      href: `/subscribe?plan=${p.slug}`,
      popular: p.slug === "yearly",
    };
  });

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Nav */}
      <nav className="fixed top-0 left-0 right-0 z-40 border-b border-[var(--border)] bg-[var(--background)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-glow">
              <Boxes size={18} />
            </span>
            <span className="text-lg font-semibold tracking-tight text-[var(--text)]">MedStock</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#features" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">Features</a>
            <a href="#pricing" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">Pricing</a>
            {session ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-teal)] px-5 py-2 text-sm font-semibold text-white shadow-glow transition hover:opacity-90"
              >
                Dashboard <ArrowRight size={14} />
              </Link>
            ) : (
              <>
                <Link href="/login" className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]">
                  Sign in
                </Link>
                <Link
                  href="/subscribe?plan=trial"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-teal)] px-5 py-2 text-sm font-semibold text-white shadow-glow transition hover:opacity-90"
                >
                  Start free <ArrowRight size={14} />
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden px-6 pb-20 pt-24 md:pt-32">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-32 -top-32 h-[500px] w-[500px] rounded-full bg-[var(--color-teal)]/15 blur-[120px]" />
          <div className="absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-teal-400/10 blur-[100px]" />
        </div>
        <div className="relative mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--color-teal)]">
            <Sparkles size={12} /> Built for Indian pharmacies & retail shops
          </span>
          <h1 className="mt-6 font-heading text-4xl font-semibold leading-tight tracking-tight text-[var(--text)] md:text-6xl md:leading-[1.08]">
            Your shop&apos;s complete
            <span className="text-gradient"> accounting system,</span>
            <br className="hidden md:block" /> now in the browser.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-[var(--text-muted)]">
            Invoices, bills, stock, credit notes, day-close — everything you do on the desktop, now accessible from any device. Pre-loaded with 2.49 lakh medicines.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/subscribe?plan=trial"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--color-teal)] px-7 py-3 text-sm font-semibold text-white shadow-glow transition hover:opacity-90"
            >
              Start 14-day free trial <ArrowRight size={16} />
            </Link>
            <a
              href="#pricing"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-7 py-3 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]"
            >
              View pricing <IndianRupee size={14} />
            </a>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5"><Check size={14} className="text-[var(--color-success)]" /> No credit card required</span>
            <span className="flex items-center gap-1.5"><Check size={14} className="text-[var(--color-success)]" /> 2.49 lakh medicines pre-loaded</span>
            <span className="flex items-center gap-1.5"><Check size={14} className="text-[var(--color-success)]" /> Works on phone, tablet & PC</span>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 border-t border-[var(--border)] bg-[var(--surface)] px-6 py-20">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <h2 className="font-heading text-3xl font-semibold tracking-tight text-[var(--text)]">
              Everything your shop needs
            </h2>
            <p className="mt-3 text-[var(--text-muted)]">
              One app replaces your desktop software, registers and spreadsheets.
            </p>
          </div>
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] p-6 transition hover:shadow-lift">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-teal)]/10 text-[var(--color-teal)]">
                    <Icon size={20} />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-[var(--text)]">{f.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 px-6 py-20">
        <div className="mx-auto max-w-5xl">
          <div className="text-center">
            <h2 className="font-heading text-3xl font-semibold tracking-tight text-[var(--text)]">
              Simple, transparent pricing
            </h2>
            <p className="mt-3 text-[var(--text-muted)]">
              Start free. Upgrade when you&apos;re ready.
            </p>
          </div>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {plans.map((plan) => (
              <div
                key={plan.name}
                className={`relative rounded-[var(--radius)] border p-7 transition ${
                  plan.popular
                    ? "border-[var(--color-teal)] bg-[var(--surface)] shadow-glow"
                    : "border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                {plan.popular ? (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[var(--color-teal)] px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">
                    Most popular
                  </span>
                ) : null}
                <h3 className="text-sm font-semibold text-[var(--text)]">{plan.name}</h3>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-3xl font-semibold tracking-tight text-[var(--text)]">{plan.price}</span>
                  <span className="text-sm text-[var(--text-muted)]">{plan.period}</span>
                </div>
                <p className="mt-2 text-sm text-[var(--text-muted)]">{plan.desc}</p>
                <ul className="mt-6 space-y-2.5">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-[var(--text)]">
                      <Check size={15} className="mt-0.5 shrink-0 text-[var(--color-success)]" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href={plan.href}
                  className={`mt-8 block w-full rounded-full py-2.5 text-center text-sm font-semibold transition ${
                    plan.popular
                      ? "bg-[var(--color-teal)] text-white shadow-glow hover:opacity-90"
                      : "border border-[var(--border)] bg-[var(--background)] text-[var(--text)] hover:bg-[var(--surface-alt)]"
                  }`}
                >
                  {plan.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="border-t border-[var(--border)] bg-[var(--surface)] px-6 py-16">
        <div className="mx-auto max-w-4xl text-center">
          <div className="flex flex-wrap items-center justify-center gap-8 text-sm text-[var(--text-muted)]">
            <span className="flex items-center gap-2"><Shield size={16} className="text-[var(--color-teal)]" /> Per-shop data isolation</span>
            <span className="flex items-center gap-2"><Zap size={16} className="text-[var(--color-teal)]" /> Built on Next.js & PostgreSQL</span>
            <span className="flex items-center gap-2"><FileText size={16} className="text-[var(--color-teal)]" /> GST-compliant invoicing</span>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] px-6 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-gradient-to-br from-emerald-400 to-teal-600 text-white">
              <Boxes size={14} />
            </span>
            <span className="text-sm font-semibold text-[var(--text)]">MedStock</span>
          </div>
          <div className="flex items-center gap-6 text-xs text-[var(--text-muted)]">
            <Link href="/login" className="hover:text-[var(--text)]">Sign in</Link>
            <a href="#pricing" className="hover:text-[var(--text)]">Pricing</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
