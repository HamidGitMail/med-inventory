import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  IndianRupee,
  Laptop,
  Lock,
  Minus,
  Phone,
  Zap,
} from "lucide-react";
import type { Metadata } from "next";

import { PublicNav } from "@/components/public-nav";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Why MedStock" };
export const instant = false;

const problems = [
  {
    icon: AlertTriangle,
    problem: "Expiry losses eat your margins",
    stat: "₹0 lost to expired stock",
    solution: "Batch-wise expiry tracking with alerts before stock expires. Dashboard shows value at risk. Near-expiry returnable report helps you send stock back to distributors in time.",
  },
  {
    icon: Clock,
    problem: "Billing is slow at rush hour",
    stat: "Bill in under 15 seconds",
    solution: "Barcode scanning, medicine catalog search by name or salt, auto-filled GST and batch. Quick invoice mode for repeat customers. Print or share on WhatsApp.",
  },
  {
    icon: Laptop,
    problem: "Desktop software ties you to one PC",
    stat: "Access from any device",
    solution: "Full web app — works on your desktop, tablet and phone. Install as a PWA for native feel. Your data stays in sync across devices, available 24/7.",
  },
  {
    icon: IndianRupee,
    problem: "GST filing takes hours every month",
    stat: "GSTR-1 export in one click",
    solution: "Automatic HSN and GST calculation on every invoice. GSTR-1 B2B, B2C and HSN summary reports export-ready. No more manual matching at month-end.",
  },
];

const comparison = [
  { area: "Billing speed", old: "Handwritten or slow desktop", medstock: "Barcode scan + medicine search, under 15 seconds" },
  { area: "Expiry tracking", old: "Spotted too late, stock wasted", medstock: "Batch-wise alerts before stock expires" },
  { area: "Stock management", old: "Guesswork or manual counts", medstock: "Real-time stock with low-stock and dead-stock alerts" },
  { area: "GST filing", old: "Hours of matching invoices", medstock: "Auto-generated GSTR-1, HSN and B2B/B2C reports" },
  { area: "Reports", old: "Separate tools, manual calculation", medstock: "10+ built-in reports: P&L, day book, ageing, item sales" },
  { area: "Access", old: "Stuck at one shop computer", medstock: "Any device — desktop, tablet, phone" },
  { area: "Multi-shop", old: "Separate software per shop", medstock: "All shops from one login with data isolation" },
  { area: "Credit notes", old: "Manual tracking on paper", medstock: "Customer and distributor credit notes with stock adjustment" },
  { area: "Medicine catalog", old: "Type everything manually", medstock: "2.49 lakh medicines pre-loaded with salt, pack and GST" },
  { area: "Data safety", old: "Local hard drive, no backup", medstock: "Cloud database with automatic backups" },
];

const faqs = [
  {
    q: "What is MedStock?",
    a: "MedStock is a web-based pharmacy billing and accounting software. It handles invoices, bills, stock, credit notes, payments, day-close and GST reports — all from your browser.",
  },
  {
    q: "Is MedStock GST compliant?",
    a: "Yes. Every invoice and bill auto-calculates GST based on HSN code. You can export GSTR-1 (B2B, B2C, HSN summary) reports directly for filing.",
  },
  {
    q: "Can I track medicine batches and expiry dates?",
    a: "Yes. Stock is tracked batch-wise with expiry dates. The dashboard shows value at risk for expiring stock, and the returnable report lists batches you can send back to distributors.",
  },
  {
    q: "Does it work on my phone?",
    a: "Yes. MedStock is a full web app that works on any device — desktop, tablet or phone. You can install it as a PWA for a native app-like experience.",
  },
  {
    q: "How many medicines are pre-loaded?",
    a: "The catalog includes 2.49 lakh (249,000+) medicines with name, salt composition, pack size, HSN code and GST rate. You can search by name or salt and add items in seconds.",
  },
  {
    q: "Can I run multiple shops?",
    a: "Yes. Multi-shop support lets you manage all your shops from one login. Each shop has isolated data with its own items, accounts and settings. Role-based access controls who sees what.",
  },
  {
    q: "Can I import my existing data?",
    a: "Yes. You can import items and stock from Excel files. The import tool maps columns automatically and shows a preview before committing.",
  },
  {
    q: "What reports are available?",
    a: "Overview, item sales, stock valuation, GST/HSN summary, GSTR-1 (B2B and B2C), account ageing, day book, profit & loss, dead stock, and top items by margin. All reports support date range filtering and Excel export.",
  },
  {
    q: "Is there a free trial?",
    a: "Yes. Start with a 14-day free trial — all features unlocked, no credit card required. A ₹1 charge verifies your payment method.",
  },
  {
    q: "How much does it cost?",
    a: "Plans start at ₹500/month for a single shop. Yearly plans save you money. Multi-shop plans are available for chains. See the pricing page for details.",
  },
  {
    q: "What if I need help?",
    a: "The in-app help center has step-by-step guides with diagrams for every feature. The Walk Me guide shows you around each screen. Email support is included in all plans.",
  },
  {
    q: "Is my data safe?",
    a: "Your data is stored in a PostgreSQL cloud database with automatic backups. Each shop's data is fully isolated. All connections are encrypted.",
  },
];

export default async function WhyMedstockPage() {
  const session = await getSession();

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <PublicNav session={session} activePath="/why-medstock" />

      {/* Hero */}
      <section className="relative overflow-hidden px-6 pb-16 pt-24 md:pt-28">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-32 -top-32 h-[400px] w-[400px] rounded-full bg-[var(--color-teal)]/12 blur-[120px]" />
        </div>
        <div className="relative mx-auto max-w-4xl text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl md:text-5xl">
            Why pharmacy owners
            <span className="text-gradient"> switch to MedStock</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
            Desktop software was fine — until you needed it on your phone, at your second shop, or at GST filing time. MedStock solves the problems that made you search for something better.
          </p>
        </div>
      </section>

      {/* Problem/Solution cards */}
      <section className="border-t border-[var(--border)] bg-[var(--surface)] px-6 py-20">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-center font-heading text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl mb-14">
            Real problems, solved
          </h2>
          <div className="grid gap-6 md:grid-cols-2">
            {problems.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.problem} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] p-6">
                  <div className="flex items-start gap-3 mb-4">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[var(--color-teal)]/10 text-[var(--color-teal)]">
                      <Icon size={20} />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{p.problem}</p>
                      <p className="mt-1 text-xl font-semibold text-[var(--color-teal)]">{p.stat}</p>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--text-muted)]">{p.solution}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Comparison table */}
      <section className="px-6 py-20">
        <div className="mx-auto max-w-4xl">
          <div className="text-center mb-14">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
              MedStock vs the old way
            </h2>
            <p className="mt-2 text-[var(--text-muted)]">Side-by-side: what changes when you switch.</p>
          </div>
          <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)]">
            <div className="grid grid-cols-[1fr_1fr_1fr] bg-[var(--card-head)]">
              <div className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Area</div>
              <div className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Manual / Desktop</div>
              <div className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-teal)]">MedStock</div>
            </div>
            {comparison.map((row, i) => (
              <div key={row.area} className={`grid grid-cols-[1fr_1fr_1fr] ${i % 2 === 0 ? "bg-[var(--surface)]" : "bg-[var(--background)]"}`}>
                <div className="px-4 py-3 text-sm font-medium text-[var(--text)]">{row.area}</div>
                <div className="flex items-start gap-2 px-4 py-3 text-sm text-[var(--text-muted)]">
                  <Minus size={14} className="mt-0.5 shrink-0 text-[var(--text-faint)]" />
                  {row.old}
                </div>
                <div className="flex items-start gap-2 px-4 py-3 text-sm text-[var(--text)]">
                  <Check size={14} className="mt-0.5 shrink-0 text-[var(--color-success)]" />
                  {row.medstock}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust signals */}
      <section className="border-t border-[var(--border)] bg-[var(--surface)] px-6 py-16">
        <div className="mx-auto max-w-4xl">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            {[
              { icon: Cloud, label: "True cloud", desc: "Access from anywhere" },
              { icon: Lock, label: "Data isolation", desc: "Per-shop security" },
              { icon: Zap, label: "Fast billing", desc: "Under 15 seconds" },
              { icon: Phone, label: "Any device", desc: "Phone, tablet, PC" },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <div key={t.label} className="text-center">
                  <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-[var(--color-teal)]/10 text-[var(--color-teal)]">
                    <Icon size={22} />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-[var(--text)]">{t.label}</p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">{t.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 px-6 py-20">
        <div className="mx-auto max-w-3xl">
          <div className="text-center mb-14">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
              Frequently asked questions
            </h2>
            <p className="mt-2 text-[var(--text-muted)]">Everything you might be wondering.</p>
          </div>
          <div className="divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)]">
            {faqs.map((faq) => (
              <details key={faq.q} className="group">
                <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface)] [&::-webkit-details-marker]:hidden list-none">
                  {faq.q}
                  <ChevronDown size={16} className="shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-180" />
                </summary>
                <div className="px-5 pb-4 text-sm leading-relaxed text-[var(--text-muted)]">
                  {faq.a}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-6 py-16">
        <div className="mx-auto max-w-4xl">
          <div className="relative overflow-hidden rounded-[var(--radius)] bg-gradient-to-br from-[var(--color-teal)] to-emerald-600 px-8 py-14 text-center text-white shadow-glow sm:px-14">
            <div className="relative">
              <h2 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
                Your more efficient pharmacy starts today
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
                14-day free trial. No credit card required. All features unlocked. Free data import.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Link href="/subscribe?plan=trial" className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-semibold text-[var(--color-teal)] transition hover:bg-white/90">
                  Start free trial <ArrowRight size={16} />
                </Link>
                <Link href="/features" className="inline-flex items-center gap-2 rounded-full border border-white/30 px-7 py-3 text-sm font-semibold text-white transition hover:bg-white/10">
                  See all features
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface)] px-6 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-gradient-to-br from-emerald-400 to-teal-600 text-white"><Boxes size={14} /></span>
            <span className="text-sm font-semibold text-[var(--text)]">MedStock</span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/" className="hover:text-[var(--text)]">Home</Link>
            <Link href="/features" className="hover:text-[var(--text)]">Features</Link>
            <Link href="/#pricing" className="hover:text-[var(--text)]">Pricing</Link>
            <Link href="/login" className="hover:text-[var(--text)]">Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
