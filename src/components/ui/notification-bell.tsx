"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Bell, X } from "lucide-react";

import { cn } from "@/lib/utils";

export type Alert = {
  kind: "EXPIRED" | "NEAR_EXPIRY" | "LOW_STOCK";
  item_name: string;
  batch: string | null;
  detail: string;
};

export function NotificationBell({ alerts }: { alerts: Alert[] }) {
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

  const count = alerts.length;
  const tone = alerts.some((a) => a.kind === "EXPIRED")
    ? "bg-rose-500"
    : count > 0
      ? "bg-amber-500"
      : "";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`${count} notification${count === 1 ? "" : "s"}`}
        className={cn(
          "relative grid h-9 w-9 place-items-center rounded-xl transition-colors",
          "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
          "dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
        )}
      >
        <Bell size={16} />
        {count > 0 && (
          <span className={cn("absolute right-1 top-1 h-2 w-2 rounded-full", tone)} />
        )}
      </button>

      {open && (
        <div className={cn(
          "absolute right-0 top-full z-50 mt-2 w-80 rounded-2xl border bg-white shadow-lift",
          "dark:border-slate-700 dark:bg-slate-800"
        )}>
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</span>
            <button type="button" onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
              <X size={15} />
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto">
            {count === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">All clear — no alerts.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {alerts.slice(0, 20).map((a, i) => (
                  <li key={`${a.kind}-${a.item_name}-${a.batch ?? i}`} className="px-4 py-2.5">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {a.item_name}
                      {a.batch ? <span className="font-normal text-slate-500 dark:text-slate-400"> · {a.batch}</span> : null}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{a.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {count > 0 && (
            <div className="border-t border-slate-200 px-4 py-2.5 dark:border-slate-700">
              <Link
                href="/stock"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
              >
                View all in Stock →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
