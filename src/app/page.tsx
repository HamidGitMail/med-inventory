import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Camera,
  Check,
  CircleDot,
  Clock,
  CreditCard,
  FileText,
  IndianRupee,
  Layers,
  MousePointerClick,
  Pill,
  Rocket,
  Shield,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";

import { MobileDrawer } from "@/components/ui/mobile-drawer";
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

const steps = [
  { icon: MousePointerClick, title: "Sign up in 30 seconds", desc: "Enter your name, phone and shop details. No credit card needed for the free trial." },
  { icon: Rocket, title: "Set up your shop", desc: "Add items from the medicine catalog, import existing stock, and create your first invoice." },
  { icon: BarChart3, title: "Run your business", desc: "Track sales, manage accounts, close your day — all from your browser on any device." },
];

const stats = [
  { value: "2.49L+", label: "Medicines pre-loaded" },
  { value: "100%", label: "GST compliant" },
  { value: "< 2 min", label: "Setup time" },
  { value: "24/7", label: "Access from any device" },
];

const fallbackPlans = [
  { name: "Free Trial", slug: "trial", amount: 100, periodDays: 14, maxShops: 1, description: "Try everything before you pay", features: '["All features unlocked","1 shop","Email support"]' },
  { name: "Monthly", slug: "monthly", amount: 50000, periodDays: 30, maxShops: 1, description: "1 shop — ₹500/month", features: '["All features","1 shop","Barcode scanning","Email support"]' },
  { name: "Single Shop", slug: "yearly", amount: 500000, periodDays: 365, maxShops: 1, description: "1 shop — ₹5,000/year", features: '["All features","1 shop","Barcode scanning","Priority support"]' },
  { name: "Up to 10 Shops", slug: "10-shops", amount: 1500000, periodDays: 365, maxShops: 10, description: "Up to 10 shops — ₹15,000/year", features: '["Everything in Single Shop","Up to 10 shops","Multi-shop dashboard","Phone support"]' },
  { name: "Up to 100 Shops", slug: "100-shops", amount: 3000000, periodDays: 365, maxShops: 100, description: "Up to 100 shops — ₹30,000/year", features: '["Everything in 10 Shops","Up to 100 shops","Dedicated support"]' },
  { name: "Unlimited Shops", slug: "unlimited", amount: 5000000, periodDays: 365, maxShops: -1, description: "Unlimited shops — ₹50,000/year", features: '["Everything included","Unlimited shops","Premium support","Custom integrations"]' },
];

const navLinks = [
  { href: "#", label: "Home" },
  { href: "#features", label: "Features" },
  { href: "#pricing", label: "Subscribe" },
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
      period: isTrial ? `${p.periodDays} days` : p.periodDays <= 31 ? "/month" : "/year",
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
      <nav className="fixed top-0 left-0 right-0 z-40 border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <a href="#" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-glow">
              <Boxes size={18} />
            </span>
            <span className="text-lg font-semibold tracking-tight text-[var(--text)]">MedStock</span>
          </a>

          {/* Desktop nav */}
          <div className="hidden items-center gap-6 md:flex">
            {navLinks.map((l) => (
              <a key={l.label} href={l.href} className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                {l.label}
              </a>
            ))}
            {session ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-teal)] px-5 py-2 text-sm font-semibold text-white shadow-glow transition hover:opacity-90"
              >
                Dashboard <ArrowRight size={14} />
              </Link>
            ) : (
              <>
                <Link href="/login" className="text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                  Login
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

          {/* Mobile nav */}
          <div className="md:hidden">
            <MobileDrawer>
              <div className="flex flex-col gap-1">
                {navLinks.map((l) => (
                  <a key={l.label} href={l.href} className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">
                    {l.label}
                  </a>
                ))}
                <Link href="/login" className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-alt)]">
                  Login
                </Link>
                <div className="mt-3 border-t border-[var(--border)] pt-3">
                  {session ? (
                    <Link href="/dashboard" className="block rounded-full bg-[var(--color-teal)] px-5 py-2.5 text-center text-sm font-semibold text-white shadow-glow">
                      Dashboard
                    </Link>
                  ) : (
                    <Link href="/subscribe?plan=trial" className="block rounded-full bg-[var(--color-teal)] px-5 py-2.5 text-center text-sm font-semibold text-white shadow-glow">
                      Start free trial
                    </Link>
                  )}
                </div>
              </div>
            </MobileDrawer>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden px-6 pb-24 pt-28 md:pb-32 md:pt-36">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-32 -top-32 h-[500px] w-[500px] rounded-full bg-[var(--color-teal)]/15 blur-[120px]" />
          <div className="absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-teal-400/10 blur-[100px]" />
          <div className="absolute bottom-0 left-1/2 h-64 w-[600px] -translate-x-1/2 rounded-full bg-emerald-400/8 blur-[100px]" />
        </div>
        <div className="relative mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--color-teal)]">
            <Sparkles size={12} /> Built for Indian pharmacies & retail shops
          </span>
          <h1 className="mt-8 font-heading text-4xl font-semibold leading-tight tracking-tight text-[var(--text)] sm:text-5xl md:text-6xl md:leading-[1.08]">
            Your shop&apos;s complete
            <span className="text-gradient"> accounting system,</span>
            <br className="hidden md:block" /> now in the browser.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
            Invoices, bills, stock, credit notes, day-close — everything you do on the desktop, now accessible from any device. Pre-loaded with 2.49 lakh medicines.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/subscribe?plan=trial"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--color-teal)] px-7 py-3.5 text-sm font-semibold text-white shadow-glow transition hover:opacity-90"
            >
              Start 14-day free trial <ArrowRight size={16} />
            </Link>
            <a
              href="#pricing"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-7 py-3.5 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]"
            >
              View pricing <IndianRupee size={14} />
            </a>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5"><Check size={14} className="text-[var(--color-success)]" /> No credit card required</span>
            <span className="flex items-center gap-1.5"><Check size={14} className="text-[var(--color-success)]" /> 2.49 lakh medicines pre-loaded</span>
            <span className="flex items-center gap-1.5"><Check size={14} className="text-[var(--color-success)]" /> Works on phone, tablet & PC</span>
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <section className="border-y border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto grid max-w-5xl grid-cols-2 divide-x divide-[var(--border)] sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="px-6 py-8 text-center">
              <div className="text-2xl font-semibold tracking-tight text-[var(--color-teal)] sm:text-3xl">{s.value}</div>
              <div className="mt-1 text-xs font-medium text-[var(--text-muted)] sm:text-sm">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 px-6 py-20">
        <div className="mx-auto max-w-4xl">
          <div className="text-center">
            <h2 className="font-heading text-3xl font-semibold tracking-tight text-[var(--text)]">
              Up and running in minutes
            </h2>
            <p className="mt-3 text-[var(--text-muted)]">
              Three steps from sign-up to your first invoice.
            </p>
          </div>
          <div className="mt-14 grid gap-8 sm:grid-cols-3">
            {steps.map((s, i) => {
              const Icon = s.icon;
              return (
                <div key={s.title} className="relative text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-teal)]/10 text-[var(--color-teal)]">
                    <Icon size={24} />
                  </div>
                  <span className="mt-3 inline-block rounded-full bg-[var(--surface-alt)] px-3 py-0.5 text-xs font-semibold text-[var(--text-muted)]">
                    Step {i + 1}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-[var(--text)]">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{s.desc}</p>
                </div>
              );
            })}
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
                <div key={f.title} className="group rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] p-6 transition hover:border-[var(--color-teal)]/30 hover:shadow-lift">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-teal)]/10 text-[var(--color-teal)] transition group-hover:bg-[var(--color-teal)] group-hover:text-white">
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
            <span className="flex items-center gap-2"><Clock size={16} className="text-[var(--color-teal)]" /> Automatic backups</span>
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="px-6 py-20">
        <div className="mx-auto max-w-4xl">
          <div className="relative overflow-hidden rounded-[var(--radius)] bg-gradient-to-br from-[var(--color-teal)] to-emerald-600 px-8 py-14 text-center text-white shadow-glow sm:px-14">
            <div className="pointer-events-none absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGNpcmNsZSBjeD0iMjAiIGN5PSIyMCIgcj0iMSIgZmlsbD0icmdiYSgyNTUsMjU1LDI1NSwwLjA4KSIvPjwvc3ZnPg==')] opacity-60" />
            <div className="relative">
              <h2 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
                Ready to modernise your shop?
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
                Join shops across India who switched from desktop software to MedStock. Start with a free trial — no payment details required.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/subscribe?plan=trial"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-semibold text-[var(--color-teal)] transition hover:bg-white/90"
                >
                  Start 14-day free trial <ArrowRight size={16} />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 px-7 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  Sign in to your account
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface)] px-6 py-12">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] bg-gradient-to-br from-emerald-400 to-teal-600 text-white">
                  <Boxes size={15} />
                </span>
                <span className="text-sm font-semibold text-[var(--text)]">MedStock</span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
                Complete shop accounting for Indian pharmacies and retail stores.
              </p>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">Product</h4>
              <ul className="mt-3 space-y-2 text-sm text-[var(--text-muted)]">
                <li><a href="#features" className="hover:text-[var(--text)]">Features</a></li>
                <li><a href="#pricing" className="hover:text-[var(--text)]">Pricing</a></li>
                <li><a href="#how-it-works" className="hover:text-[var(--text)]">How it works</a></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">Account</h4>
              <ul className="mt-3 space-y-2 text-sm text-[var(--text-muted)]">
                <li><Link href="/login" className="hover:text-[var(--text)]">Login</Link></li>
                <li><Link href="/subscribe?plan=trial" className="hover:text-[var(--text)]">Start free trial</Link></li>
                <li><Link href="/subscribe" className="hover:text-[var(--text)]">Subscribe</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">Built with</h4>
              <ul className="mt-3 space-y-2 text-sm text-[var(--text-muted)]">
                <li className="flex items-center gap-1.5"><CircleDot size={12} /> Next.js</li>
                <li className="flex items-center gap-1.5"><CircleDot size={12} /> PostgreSQL</li>
                <li className="flex items-center gap-1.5"><CircleDot size={12} /> Razorpay</li>
              </ul>
            </div>
          </div>
          <div className="mt-10 border-t border-[var(--border)] pt-6 text-center text-xs text-[var(--text-faint)]">
            &copy; {new Date().getFullYear()} MedStock. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
