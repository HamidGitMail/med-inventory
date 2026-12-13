"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command, X } from "lucide-react";

import { cn } from "@/lib/utils";

const shortcuts = [
  { key: "k", label: "Search", href: "/search" },
  { key: "d", label: "Dashboard", href: "/dashboard" },
  { key: "i", label: "Items", href: "/items" },
  { key: "a", label: "Accounts", href: "/accounts" },
  { key: "n", label: "New invoice", href: "/invoices" },
  { key: "b", label: "Bills", href: "/bills" },
  { key: "p", label: "Payments", href: "/payments" },
  { key: "r", label: "Reports", href: "/reports" },
] as const;

export function KeyboardShortcuts() {
  const router = useRouter();
  const [showHelp, setShowHelp] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (!e.ctrlKey && !e.metaKey) return;

      if (e.key === "/") {
        e.preventDefault();
        setShowHelp(true);
        return;
      }

      const match = shortcuts.find((s) => s.key === e.key);
      if (match) {
        e.preventDefault();
        router.push(match.href);
      }
    }
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [router]);

  useEffect(() => {
    if (showHelp) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [showHelp]);

  return (
    <dialog
      ref={dialogRef}
      onClick={(e) => { if (e.target === e.currentTarget) setShowHelp(false); }}
      className="m-auto w-[min(92vw,400px)] rounded-3xl border border-white/60 bg-white/95 p-0 shadow-lift backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm dark:border-slate-700 dark:bg-slate-800/95"
    >
      <div className="p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">Keyboard shortcuts</h3>
          <button type="button" onClick={() => setShowHelp(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
            <X size={18} />
          </button>
        </div>
        <div className="mt-4 space-y-1">
          {shortcuts.map((s) => (
            <div key={s.key} className="flex items-center justify-between rounded-lg px-2 py-1.5">
              <span className="text-sm text-slate-700 dark:text-slate-300">{s.label}</span>
              <kbd className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600">
                <Command size={11} /> {s.key.toUpperCase()}
              </kbd>
            </div>
          ))}
          <div className="flex items-center justify-between rounded-lg px-2 py-1.5">
            <span className="text-sm text-slate-700 dark:text-slate-300">This help</span>
            <kbd className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600">
              <Command size={11} /> /
            </kbd>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function ShortcutHint() {
  return (
    <span className={cn(
      "ml-auto hidden items-center gap-0.5 rounded-md bg-slate-100/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 md:inline-flex",
      "dark:bg-slate-700/80 dark:text-slate-500"
    )}>
      <Command size={10} /> /
    </span>
  );
}
