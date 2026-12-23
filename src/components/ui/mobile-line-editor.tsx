"use client";

import { Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** Hydration-safe mobile detection — returns false on server and first client render. */
export function useIsMobile(breakpoint = 768) {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width:${breakpoint}px)`);
    setMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [breakpoint]);
  return mobile;
}

/** Card wrapper for a single line item on mobile. */
export function MobileLineCard({
  index,
  amount,
  onRemove,
  issues,
  children,
}: {
  index: number;
  amount?: string;
  onRemove: () => void;
  issues?: string[];
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]"
        >
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          Line {index + 1}
        </button>
        <div className="flex items-center gap-2">
          {amount && (
            <span className="text-sm font-bold tabular-nums text-[var(--text)]">
              {amount}
            </span>
          )}
          <button
            type="button"
            onClick={onRemove}
            className="grid h-8 w-8 place-items-center rounded-lg text-[var(--text-muted)] active:bg-rose-50 active:text-rose-600"
            aria-label={`Remove line ${index + 1}`}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
      {expanded && (
        <div className="space-y-2.5 border-t border-[var(--border)] px-3 pb-3 pt-2.5">
          {children}
          {issues && issues.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {issues.map((issue) => (
                <span
                  key={issue}
                  className="rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700"
                >
                  {issue}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Two-column row inside a MobileLineCard. */
export function MobileRow({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-2.5">{children}</div>;
}

/** Labeled field for mobile layout. Full-width when alone, half when in MobileRow. */
export function MobileField({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Read-only value inside a MobileField. */
export function MobileValue({ children }: { children: React.ReactNode }) {
  return (
    <span className="block truncate text-xs text-[var(--text)]">
      {children}
    </span>
  );
}

/** Add-line button for mobile. */
export function MobileAddLine({
  onClick,
  label = "Add line",
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[var(--border)]",
        "px-4 py-3 text-sm font-semibold text-[var(--text-muted)] active:bg-[var(--surface)]",
      )}
    >
      <Plus size={16} />
      {label}
    </button>
  );
}
