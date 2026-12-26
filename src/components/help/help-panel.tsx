"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useHelp } from "./help-context";
import { MermaidDiagram } from "./mermaid-diagram";
import { loadScreenHelp } from "@/help";
import type { ScreenHelp, FieldRef, StatusInfo, ErrorInfo, RelatedScreen } from "@/help/types";

function Section({
  title,
  icon,
  children,
  defaultOpen = false,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[var(--border)] last:border-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2.5 px-5 py-3 text-left text-[13px] font-semibold text-[var(--text)] hover:bg-[var(--row-hover)]"
      >
        {icon}
        <span className="flex-1">{title}</span>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      </button>
      {open && <div className="px-5 pb-4">{children}</div>}
    </div>
  );
}

function FieldTable({ fields }: { fields: FieldRef[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-[var(--text-muted)]">
            <th className="pb-1.5 pr-3 font-medium">Field</th>
            <th className="pb-1.5 pr-3 font-medium">Meaning</th>
            <th className="pb-1.5 pr-3 font-medium">Req</th>
            <th className="pb-1.5 pr-3 font-medium">Rules</th>
            <th className="pb-1.5 font-medium">Example</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((f) => (
            <tr key={f.field} className="border-b border-[var(--border)] last:border-0">
              <td className="py-1.5 pr-3 font-medium text-[var(--text)]">{f.field}</td>
              <td className="py-1.5 pr-3 text-[var(--text)]/80">{f.meaning}</td>
              <td className="py-1.5 pr-3">{f.required ? "Yes" : "No"}</td>
              <td className="py-1.5 pr-3 text-[var(--text)]/80">{f.rules}</td>
              <td className="py-1.5 text-[var(--text-muted)]">{f.example}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusTable({ statuses }: { statuses: StatusInfo[] }) {
  return (
    <div className="space-y-2">
      {statuses.map((s) => (
        <div key={s.status} className="rounded-lg bg-[var(--surface-alt)] px-3 py-2">
          <p className="text-[12px] font-semibold text-[var(--text)]">{s.status}</p>
          <p className="text-[11.5px] text-[var(--text)]/80">{s.meaning}</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Changes when: {s.transitions}</p>
        </div>
      ))}
    </div>
  );
}

function ErrorList({ errors }: { errors: ErrorInfo[] }) {
  return (
    <div className="space-y-2">
      {errors.map((e) => (
        <div key={e.error} className="rounded-lg border border-[var(--color-coral)]/20 bg-[var(--color-coral)]/5 px-3 py-2">
          <p className="text-[12px] font-semibold text-[var(--color-coral)]">{e.error}</p>
          <p className="text-[11.5px] text-[var(--text)]/80">{e.meaning}</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Fix: {e.fix}</p>
        </div>
      ))}
    </div>
  );
}

function RelatedLinks({ screens, onNavigate }: { screens: RelatedScreen[]; onNavigate: () => void }) {
  return (
    <div className="space-y-1.5">
      {screens.map((s) => (
        <Link
          key={s.href}
          href={s.href}
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] hover:bg-[var(--row-hover)]"
        >
          <ExternalLink size={12} className="shrink-0 text-[var(--color-teal)]" />
          <span>
            <span className="font-medium text-[var(--text)]">{s.label}</span>
            <span className="ml-1.5 text-[var(--text-muted)]">— {s.why}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

export function HelpPanel() {
  const { open, close } = useHelp();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [help, setHelp] = useState<ScreenHelp | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    loadScreenHelp(pathname).then((data) => {
      setHelp(data);
      setLoading(false);
    });
  }, [open, pathname]);


  return (
    <dialog
      ref={dialogRef}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="m-0 ml-auto h-dvh max-h-dvh w-[min(100vw,480px)] rounded-none border-l border-[var(--border)] bg-[var(--surface)] p-0 shadow-lift backdrop:bg-[var(--background)]/40 backdrop:backdrop-blur-sm"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--card-head)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--color-teal)]/10 text-[var(--color-teal)]">
              <BookOpen size={16} />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-[var(--text)]">
                {help?.title ?? "Help"}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">Screen reference</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Link
              href="/help"
              onClick={close}
              className="rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--color-teal)] hover:bg-[var(--color-teal)]/10"
            >
              Help Center
            </Link>
            <button
              type="button"
              onClick={close}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading && (
            <div className="flex items-center justify-center py-12">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--color-teal)]" />
            </div>
          )}

          {!loading && !help && (
            <div className="px-5 py-8 text-center text-[13px] text-[var(--text-muted)]">
              <HelpCircle size={28} className="mx-auto mb-2 text-[var(--text-faint)]" />
              <p>No help content for this screen yet.</p>
              <Link
                href="/help"
                onClick={close}
                className="mt-2 inline-block text-[var(--color-teal)] hover:underline"
              >
                Open Help Center
              </Link>
            </div>
          )}

          {!loading && help && (
            <>
              <div className="border-b border-[var(--border)] px-5 py-4">
                <p className="text-[13px] leading-relaxed text-[var(--text)]">{help.purpose}</p>
                <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">
                  <span className="font-medium">Access:</span> {help.permissions}
                </p>
              </div>

              {help.fields.length > 0 && (
                <Section
                  title="Field reference"
                  icon={<BookOpen size={14} className="text-[var(--color-teal)]" />}
                  defaultOpen
                >
                  <FieldTable fields={help.fields} />
                </Section>
              )}

              {help.howItWorks.length > 0 && (
                <Section
                  title="How it works"
                  icon={<BookOpen size={14} className="text-[var(--color-teal)]" />}
                >
                  <ol className="list-decimal space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-[var(--text)]">
                    {help.howItWorks.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </Section>
              )}

              {help.businessRules && (
                <Section
                  title="Business rules & calculations"
                  icon={<BookOpen size={14} className="text-[var(--color-teal)]" />}
                >
                  <div className="whitespace-pre-line text-[12.5px] leading-relaxed text-[var(--text)]">
                    {help.businessRules}
                  </div>
                </Section>
              )}

              {help.workflow && (
                <Section
                  title="Workflow"
                  icon={<BookOpen size={14} className="text-[var(--color-teal)]" />}
                >
                  <MermaidDiagram
                    chart={help.workflow}
                    className="overflow-x-auto rounded-lg border border-[var(--border)] bg-white p-3 [&_svg]:mx-auto [&_svg]:max-w-full"
                  />
                </Section>
              )}

              {help.statuses && help.statuses.length > 0 && (
                <Section
                  title="Statuses"
                  icon={<BookOpen size={14} className="text-[var(--color-teal)]" />}
                >
                  <StatusTable statuses={help.statuses} />
                </Section>
              )}

              {help.commonErrors && help.commonErrors.length > 0 && (
                <Section
                  title="Common errors"
                  icon={<BookOpen size={14} className="text-[var(--color-teal)]" />}
                >
                  <ErrorList errors={help.commonErrors} />
                </Section>
              )}

              {help.relatedScreens.length > 0 && (
                <Section
                  title="Related screens"
                  icon={<ExternalLink size={14} className="text-[var(--color-teal)]" />}
                >
                  <RelatedLinks screens={help.relatedScreens} onNavigate={close} />
                </Section>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
