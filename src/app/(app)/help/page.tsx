"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronRight,
  HelpCircle,
  Search,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { MermaidDiagram } from "@/components/help/mermaid-diagram";
import { businessFlowDiagram } from "@/help/business-flow";
import { glossary } from "@/help/glossary";
import { allScreenSlugs } from "@/help";

const screenList = [
  { href: "/dashboard", label: "Dashboard", desc: "Live snapshot of catalogue, sales and cash position" },
  { href: "/items", label: "Items", desc: "Product catalogue with default prices and taxes" },
  { href: "/groups", label: "Groups", desc: "Organise items, customers and distributors" },
  { href: "/accounts", label: "Accounts", desc: "Customers, distributors, balances and statements" },
  { href: "/invoices", label: "Invoices", desc: "Sales invoices with line items and payment tracking" },
  { href: "/credit-notes", label: "Credit Notes", desc: "Customer returns and adjustments" },
  { href: "/bills", label: "Bills", desc: "Purchase bills from distributors" },
  { href: "/distributor-credit-notes", label: "Dist. Credit Notes", desc: "Distributor returns and adjustments" },
  { href: "/stock", label: "Stock", desc: "On-hand stock, movements and reconciliation" },
  { href: "/payments", label: "Payments", desc: "Customer receipts and distributor payments" },
  { href: "/retainers", label: "Retainers", desc: "Customer advance balances" },
  { href: "/credits", label: "Credits", desc: "Distributor credit balances" },
  { href: "/expenses", label: "Expenses", desc: "Expense codes and daily logs" },
  { href: "/day-close", label: "Day Close", desc: "Cash count and daily closure" },
  { href: "/reports", label: "Reports", desc: "Sales, purchases, stock, tax and profitability" },
  { href: "/labels", label: "Labels", desc: "Custom UI label overrides" },
  { href: "/data-transfer", label: "Data Transfer", desc: "Import and export shop data" },
  { href: "/users", label: "Users", desc: "User accounts and shop assignments" },
  { href: "/roles", label: "Roles", desc: "Permission roles and module access" },
  { href: "/settings", label: "Settings", desc: "Shop profile, global settings, backup and audit" },
  { href: "/admin", label: "Shops", desc: "Super admin shop management" },
  { href: "/account", label: "My Account", desc: "Profile and password change" },
  { href: "/search", label: "Search", desc: "Find anything across the shop" },
];

export default function HelpCenterPage() {
  const [query, setQuery] = useState("");
  const lowerQuery = query.toLowerCase();

  const filteredScreens = useMemo(
    () =>
      query.length < 2
        ? screenList
        : screenList.filter(
            (s) =>
              s.label.toLowerCase().includes(lowerQuery) ||
              s.desc.toLowerCase().includes(lowerQuery)
          ),
    [query, lowerQuery]
  );

  const filteredGlossary = useMemo(
    () =>
      query.length < 2
        ? glossary
        : glossary.filter(
            (g) =>
              g.term.toLowerCase().includes(lowerQuery) ||
              g.definition.toLowerCase().includes(lowerQuery)
          ),
    [query, lowerQuery]
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
            Help Center
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Everything about HissaabBook — screens, workflows and terms.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="search"
            placeholder="Search help…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 py-2 text-[13px] text-[var(--text)] placeholder:text-[var(--text-faint)] focus:border-[var(--color-teal)] focus:outline-none focus:ring-1 focus:ring-[var(--color-teal)]"
          />
        </div>
      </div>

      <section>
        <h2 className="mb-4 text-lg font-semibold text-[var(--text)]">
          Full Business Flow
        </h2>
        <p className="mb-4 text-sm text-[var(--text-muted)]">
          How the whole shop cycle works — from master data through sales, purchases, payments and reports.
          Click any box to jump to that screen&apos;s help.
        </p>
        <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <MermaidDiagram
            chart={businessFlowDiagram}
            className="[&_svg]:max-w-full"
            onNodeClick={(nodeId) => {
              const el = document.getElementById(nodeId.toLowerCase().replace(/_/g, "-"));
              if (el) el.scrollIntoView({ behavior: "smooth" });
            }}
          />
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-semibold text-[var(--text)]">
          All Screens
          {query.length >= 2 && (
            <span className="ml-2 text-sm font-normal text-[var(--text-muted)]">
              {filteredScreens.length} of {screenList.length}
            </span>
          )}
        </h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filteredScreens.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              id={s.href.slice(1)}
              className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 transition-all hover:border-[var(--color-teal)] hover:-translate-y-px"
            >
              <BookOpen size={16} className="shrink-0 text-[var(--color-teal)]" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[var(--text)]">{s.label}</p>
                <p className="truncate text-[11.5px] text-[var(--text-muted)]">{s.desc}</p>
              </div>
              <ChevronRight size={14} className="shrink-0 text-[var(--text-faint)]" />
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-semibold text-[var(--text)]">
          Glossary
          {query.length >= 2 && (
            <span className="ml-2 text-sm font-normal text-[var(--text-muted)]">
              {filteredGlossary.length} of {glossary.length}
            </span>
          )}
        </h2>
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
          {filteredGlossary.map((g) => (
            <div key={g.term} className="px-5 py-3">
              <dt className="text-[13px] font-semibold text-[var(--text)]">{g.term}</dt>
              <dd className="mt-0.5 text-[12.5px] leading-relaxed text-[var(--text)]/80">{g.definition}</dd>
            </div>
          ))}
          {filteredGlossary.length === 0 && (
            <div className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">
              <HelpCircle size={24} className="mx-auto mb-2 text-[var(--text-faint)]" />
              No glossary entries match &quot;{query}&quot;.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
