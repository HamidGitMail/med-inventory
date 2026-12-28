"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronRight,
  HelpCircle,
  Mic,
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
  { href: "/data-transfer", label: "Data Transfer", desc: "Import and export shop data" },
  { href: "/users", label: "Users", desc: "User accounts and shop assignments" },
  { href: "/roles", label: "Roles", desc: "Permission roles and module access" },
  { href: "/settings", label: "Settings", desc: "Shop profile, global settings, backup and audit" },
  { href: "/admin", label: "Shops", desc: "Super admin shop management" },
  { href: "/account", label: "My Account", desc: "Profile and password change" },
  { href: "/search", label: "Search", desc: "Find anything across the shop" },
  { href: "/help#voice-commands", label: "Voice Commands", desc: "Speak in English or Hindi to search, create invoices and navigate" },
];

const voiceCommands = [
  { action: "Search stock", en: ["Search stock paracetamol", "Find medicine crocin"], hi: ["paracetamol खोजो", "दवाई खोजो crocin", "सर्च करो paracetamol"] },
  { action: "New invoice", en: ["Create invoice", "New invoice", "Make invoice"], hi: ["नया invoice बनाओ", "इनवॉइस बनाओ", "invoice create करो"] },
  { action: "Invoice with details", en: ["Create invoice for Sharma Medical patient Rahul, paracetamol 10 at 50 and crocin 5 at 30", "New invoice for Sharma, paracetamol 10 at 50 discount 5"], hi: ["invoice बनाओ Sharma ke liye, मरीज़ राहुल, paracetamol 10 at 50 छूट 5"] },
  { action: "Voice fields", en: ["Customer: \"for Sharma Medical\"", "Patient: \"patient Rahul\"", "Item + qty: \"paracetamol 10\"", "Item + qty + rate: \"paracetamol 10 at 50\"", "Item + qty + rate + discount: \"paracetamol 10 at 50 discount 5\"", "Multiple: \"...and crocin 5 at 30\""], hi: ["ग्राहक: \"Sharma ke liye\"", "मरीज़: \"patient राहुल\""] },
  { action: "Invoice header by voice", en: ["\"date 28/12/2026 invoice number 102, paracetamol 10 at 50\"", "\"quick invoice for Sharma, crocin 5 at 30 memo urgent\""], hi: ["\"शर्मा मेडिकल के लिए paracetamol 10 at 50\""] },
  { action: "New bill", en: ["Create bill", "New bill", "Add bill"], hi: ["नया बिल बनाओ", "bill बनाओ", "bill create करो"] },
  { action: "Bill with details", en: ["Create bill for ABC Pharma, paracetamol 100 at 25 and crocin 50 at 15", "New bill for ABC, paracetamol 100 at 25 discount 3"], hi: ["bill बनाओ ABC Pharma ke liye, paracetamol 100 at 25"] },
  { action: "New credit note", en: ["Create credit note", "New credit note"], hi: ["क्रेडिट नोट बनाओ", "credit note बनाओ"] },
  { action: "Dist. credit note", en: ["Create distributor credit note"], hi: ["डिस्ट्रीब्यूटर क्रेडिट नोट बनाओ"] },
  { action: "New payment", en: ["Create payment", "Record payment", "New receipt"], hi: ["पेमेंट करो", "भुगतान करो", "रसीद बनाओ"] },
  { action: "Open dashboard", en: ["Open dashboard", "Show dashboard", "Go to dashboard"], hi: ["dashboard दिखाओ", "डैशबोर्ड खोलो"] },
  { action: "Open stock", en: ["Open stock", "Show inventory"], hi: ["स्टॉक दिखाओ", "stock खोलो"] },
  { action: "Open reports", en: ["Open reports", "Show reports"], hi: ["रिपोर्ट दिखाओ", "report खोलो"] },
  { action: "Open accounts", en: ["Open accounts", "Show customers"], hi: ["अकाउंट दिखाओ", "ग्राहक दिखाओ"] },
  { action: "Open items", en: ["Open items", "Show medicines"], hi: ["आइटम दिखाओ", "दवाइयां दिखाओ"] },
  { action: "Open settings", en: ["Open settings", "Show settings"], hi: ["सेटिंग खोलो", "settings open करो"] },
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
            Everything about MedStock — screens, workflows and terms.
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
        <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-white p-4">
          <MermaidDiagram
            chart={businessFlowDiagram}
            className="min-w-[720px] [&_svg]:mx-auto [&_svg]:max-w-full"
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

      <section id="voice-commands">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-[var(--text)]">
          <Mic size={20} className="text-[var(--color-teal)]" />
          Voice Commands
        </h2>
        <p className="mb-4 text-sm text-[var(--text-muted)]">
          Click the floating microphone button (bottom-right) for navigation and quick commands, or use <strong>Speak details</strong> in the Fill from voice panel inside the Create invoice form to dictate invoice details and line items directly. English and Hindi are auto-detected.
        </p>
        <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                <th className="px-5 py-2.5">Action</th>
                <th className="px-5 py-2.5">English</th>
                <th className="px-5 py-2.5">Hindi / Hinglish</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {voiceCommands.map((cmd) => (
                <tr key={cmd.action} className="hover:bg-[var(--row-hover)]">
                  <td className="px-5 py-2.5 font-medium text-[var(--text)]">{cmd.action}</td>
                  <td className="px-5 py-2.5 text-[var(--text)]">{cmd.en.map((e, i) => <span key={i} className="mr-2 inline-block rounded bg-[var(--border)] px-1.5 py-0.5 text-[12px]">{e}</span>)}</td>
                  <td className="px-5 py-2.5 text-[var(--text)]">{cmd.hi.map((h, i) => <span key={i} className="mr-2 inline-block rounded bg-[var(--border)] px-1.5 py-0.5 text-[12px]">{h}</span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
