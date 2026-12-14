"use client";

import { useState, useRef, useEffect } from "react";
import { Download } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Dropdown offering CSV and Excel export links for a given view.
 * Pass extra query params (from, to, etc.) via `params`.
 */
export function ExportMenu({
  view,
  params,
  className,
}: {
  view: string;
  params?: Record<string, string>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function close(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const qs = new URLSearchParams({ view, ...params });
  const csvHref = `/api/export/data?${qs}`;
  const xlsxHref = `/api/export/data?${qs}&format=xlsx`;

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-alt)]"
      >
        <Download size={14} />
        Export
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-40 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-lift">
          <a
            href={csvHref}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--row-hover)]"
          >
            Export as CSV
          </a>
          <a
            href={xlsxHref}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--row-hover)]"
          >
            Export as Excel
          </a>
        </div>
      )}
    </div>
  );
}
