import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Calendar,
  Camera,
  Check,
  CreditCard,
  FileText,
  IndianRupee,
  Layers,
  Pill,
  Receipt,
  Shield,
  ShoppingCart,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import type { Metadata } from "next";

import { PublicNav } from "@/components/public-nav";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Features" };
export const instant = false;

const heroFeatures = [
  { icon: ShoppingCart, title: "GST Invoicing", desc: "Create GST-ready sale invoices with auto tax, discounts, batch selection and running balances. Print or share via WhatsApp." },
  { icon: Receipt, title: "Purchase Bills", desc: "Record distributor bills with batch-wise stock intake, free-qty handling and automatic ledger posting." },
  { icon: Boxes, title: "Inventory & Stock", desc: "Real-time stock with batch tracking, expiry alerts, low-stock warnings, barcode scanning and dead-stock reports." },
  { icon: Pill, title: "Medicine Catalog", desc: "2.49 lakh medicines pre-loaded with salt, pack size, HSN and GST rate. Search and add in seconds." },
  { icon: Users, title: "Accounts & Ledgers", desc: "Customer and distributor accounts with opening balances, retainers, credit limits, statements and payment history." },
  { icon: CreditCard, title: "Credit Notes", desc: "Customer and distributor credit notes with automatic stock adjustment, balance updates and return tracking." },
  { icon: Wallet, title: "Payments & Receipts", desc: "Record payments received and made — cash, UPI, bank, cheque. Link to invoices and bills automatically." },
  { icon: BarChart3, title: "Reports", desc: "Overview, item sales, stock valuation, GST/HSN, GSTR-1, ageing, day book, profit & loss, dead stock and top-margin reports." },
  { icon: Calendar, title: "Day Close", desc: "Lock the day's books with one click. Cash counted vs system balance, notes and full audit trail." },
];

const advancedFeatures = [
  { icon: Layers, title: "Multi-Shop", desc: "Run multiple shops from one login. Per-shop data isolation, role-based access, and shop-level settings." },
  { icon: Shield, title: "Roles & Permissions", desc: "Create custom roles with module-level read/write/delete access. Control who sees what across your team." },
  { icon: Camera, title: "Barcode Scanning", desc: "Scan barcodes with your phone or laptop camera to find items instantly. Works in the browser — no app needed." },
  { icon: TrendingUp, title: "Expiry & Reorder Alerts", desc: "Get alerts before stock expires. Track near-expiry value at risk and returnable batches from your dashboard." },
  { icon: FileText, title: "Data Import & Export", desc: "Import items and stock from Excel. Export invoices, reports and GSTR-1 data to Excel, PDF or Tally format." },
  { icon: Smartphone, title: "Any Device, Anywhere", desc: "Full web app — desktop, tablet, phone. Install as a PWA for offline-capable, native-like experience." },
];

function MockDashboard() {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-card text-[11px]">
      <div className="flex items-center justify-between mb-3">
        <span className="font-semibold text-[var(--text)]">Dashboard</span>
        <span className="text-[var(--text-faint)]">Today</span>
      </div>
      <div className="grid grid-cols-3 gap-2 mb-3">
        {[
          { label: "Items", value: "1,247", color: "bg-[var(--color-teal)]" },
          { label: "Invoices", value: "89", color: "bg-[var(--color-navy)]" },
          { label: "Payments", value: "₹45,200", color: "bg-[var(--color-coral)]" },
        ].map((s) => (
          <div key={s.label} className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-2.5">
            <div className={`h-1 w-6 rounded-full ${s.color} mb-2`} />
            <div className="text-[13px] font-semibold text-[var(--text)]">{s.value}</div>
            <div className="text-[var(--text-muted)]">{s.label}</div>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <div className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] p-2.5">
          <div className="font-semibold text-[var(--text)] mb-1.5">Sales trend</div>
          <div className="flex items-end gap-1 h-10">
            {[40, 55, 35, 65, 50, 75, 60].map((h, i) => (
              <div key={i} className="flex-1 rounded-t bg-[var(--color-teal)]/20" style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>
        <div className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] p-2.5">
          <div className="font-semibold text-[var(--text)] mb-1.5">Stock alerts</div>
          <div className="space-y-1">
            <div className="flex justify-between"><span className="text-[var(--color-danger)]">3 Expired</span></div>
            <div className="flex justify-between"><span className="text-[var(--color-amber)]">7 Near expiry</span></div>
            <div className="flex justify-between"><span className="text-[var(--color-teal)]">5 Low stock</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MockInvoice() {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-card text-[11px]">
      <div className="flex items-center justify-between mb-3">
        <span className="font-semibold text-[var(--text)]">Invoice #INV-0089</span>
        <span className="rounded-full bg-[var(--color-success)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-success)]">Paid</span>
      </div>
      <div className="mb-2 text-[var(--text-muted)]">Ramesh Medical Store</div>
      <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] overflow-hidden">
        <div className="grid grid-cols-4 gap-2 bg-[var(--card-head)] px-3 py-1.5 font-semibold text-[var(--text-muted)]">
          <span>Item</span><span>Qty</span><span>Rate</span><span>Amount</span>
        </div>
        {[
          { name: "Paracetamol 500mg", qty: 30, rate: 2.5, amt: 75 },
          { name: "Amoxicillin 250mg", qty: 10, rate: 8.2, amt: 82 },
          { name: "Cetirizine 10mg", qty: 20, rate: 3.0, amt: 60 },
        ].map((r) => (
          <div key={r.name} className="grid grid-cols-4 gap-2 px-3 py-1.5 border-t border-[var(--border)] text-[var(--text)]">
            <span className="truncate">{r.name}</span><span>{r.qty}</span><span>₹{r.rate}</span><span>₹{r.amt}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-between mt-2 pt-2 border-t border-[var(--border)] font-semibold text-[var(--text)]">
        <span>Total (incl. GST)</span><span>₹228.42</span>
      </div>
    </div>
  );
}

function MockReports() {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-card text-[11px]">
      <div className="flex items-center justify-between mb-3">
        <span className="font-semibold text-[var(--text)]">Reports</span>
        <span className="text-[var(--text-faint)]">This month</span>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-3">
        {[
          { label: "Total Sales", value: "₹2,45,000" },
          { label: "Total Purchases", value: "₹1,80,000" },
          { label: "Net Profit", value: "₹52,400" },
          { label: "Outstanding", value: "₹18,700" },
        ].map((s) => (
          <div key={s.label} className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-2.5">
            <div className="text-[var(--text-muted)]">{s.label}</div>
            <div className="text-[13px] font-semibold text-[var(--text)] mt-0.5">{s.value}</div>
          </div>
        ))}
      </div>
      <div className="flex gap-1 text-[10px] font-medium">
        {["Overview", "Item sales", "Stock valuation", "GSTR-1", "P&L"].map((t, i) => (
          <span key={t} className={`rounded-full px-2 py-0.5 ${i === 0 ? "bg-[var(--color-teal)] text-white" : "bg-[var(--surface-alt)] text-[var(--text-muted)]"}`}>{t}</span>
        ))}
      </div>
    </div>
  );
}

function MockStock() {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-card text-[11px]">
      <div className="flex items-center justify-between mb-3">
        <span className="font-semibold text-[var(--text)]">Stock & Expiry</span>
        <span className="rounded-full bg-[var(--color-amber)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-amber)]">7 alerts</span>
      </div>
      <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] overflow-hidden">
        <div className="grid grid-cols-4 gap-2 bg-[var(--card-head)] px-3 py-1.5 font-semibold text-[var(--text-muted)]">
          <span>Item</span><span>Batch</span><span>Stock</span><span>Expiry</span>
        </div>
        {[
          { name: "Azithromycin", batch: "B-4421", qty: 120, exp: "Mar 2027", status: "ok" },
          { name: "Metformin 500mg", batch: "M-882", qty: 45, exp: "Feb 2027", status: "warn" },
          { name: "Omeprazole 20mg", batch: "O-113", qty: 8, exp: "Jan 2027", status: "danger" },
        ].map((r) => (
          <div key={r.batch} className="grid grid-cols-4 gap-2 px-3 py-1.5 border-t border-[var(--border)] text-[var(--text)]">
            <span className="truncate">{r.name}</span>
            <span className="text-[var(--text-muted)]">{r.batch}</span>
            <span>{r.qty}</span>
            <span className={r.status === "danger" ? "text-[var(--color-danger)] font-semibold" : r.status === "warn" ? "text-[var(--color-amber)]" : ""}>{r.exp}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3 text-[10px] text-[var(--text-muted)]">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--color-danger)]" /> Expired</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--color-amber)]" /> Near expiry</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--color-success)]" /> OK</span>
      </div>
    </div>
  );
}

export default async function FeaturesPage() {
  const session = await getSession();

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <PublicNav session={session} activePath="/features" />

      {/* Hero */}
      <section className="relative overflow-hidden px-6 pb-16 pt-24 md:pt-28">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-32 -top-32 h-[400px] w-[400px] rounded-full bg-[var(--color-teal)]/12 blur-[120px]" />
          <div className="absolute -right-24 top-1/3 h-64 w-64 rounded-full bg-teal-400/8 blur-[100px]" />
        </div>
        <div className="relative mx-auto max-w-4xl text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl md:text-5xl">
            Everything your pharmacy needs,
            <span className="text-gradient"> in one app</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
            From billing to stock management, GST reports to day-close — MedStock replaces your desktop software, registers and spreadsheets.
          </p>
        </div>
      </section>

      {/* Dashboard previews */}
      <section className="border-t border-[var(--border)] bg-[var(--surface)] px-6 py-16">
        <div className="mx-auto max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
              See it in action
            </h2>
            <p className="mt-2 text-[var(--text-muted)]">A glimpse of what your daily workflow looks like in MedStock.</p>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">Dashboard at a glance</h3>
              <MockDashboard />
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">GST-ready invoicing</h3>
              <MockInvoice />
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">Reports & analytics</h3>
              <MockReports />
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">Stock & expiry tracking</h3>
              <MockStock />
            </div>
          </div>
        </div>
      </section>

      {/* Core features */}
      <section className="px-6 py-20">
        <div className="mx-auto max-w-6xl">
          <div className="text-center mb-14">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
              Core features
            </h2>
            <p className="mt-2 text-[var(--text-muted)]">The day-to-day tools that run your shop.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {heroFeatures.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="group rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 transition hover:border-[var(--color-teal)]/30 hover:shadow-lift">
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

      {/* Advanced features */}
      <section className="border-t border-[var(--border)] bg-[var(--surface)] px-6 py-20">
        <div className="mx-auto max-w-6xl">
          <div className="text-center mb-14">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
              Advanced capabilities
            </h2>
            <p className="mt-2 text-[var(--text-muted)]">Power features for growing businesses.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {advancedFeatures.map((f) => {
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

      {/* CTA */}
      <section className="px-6 py-20">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="font-heading text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
            Ready to try it?
          </h2>
          <p className="mt-3 text-[var(--text-muted)]">
            Start a 14-day free trial. No credit card required. All features unlocked.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link href="/subscribe?plan=trial" className="inline-flex items-center gap-2 rounded-full bg-[var(--color-teal)] px-7 py-3 text-sm font-semibold text-white shadow-glow transition hover:opacity-90">
              Start free trial <ArrowRight size={16} />
            </Link>
            <Link href="/#pricing" className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-7 py-3 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]">
              View pricing <IndianRupee size={14} />
            </Link>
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
            <Link href="/why-medstock" className="hover:text-[var(--text)]">Why MedStock</Link>
            <Link href="/#pricing" className="hover:text-[var(--text)]">Pricing</Link>
            <Link href="/login" className="hover:text-[var(--text)]">Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
