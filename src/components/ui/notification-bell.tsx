"use client";

import { useState, useRef, useEffect } from"react";
import Link from"next/link";
import { Bell, X } from"lucide-react";

import { cn } from"@/lib/utils";

export type Alert = {
 kind:"EXPIRED" |"NEAR_EXPIRY" |"LOW_STOCK";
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
 const tone = alerts.some((a) => a.kind ==="EXPIRED")
 ?"bg-rose-500"
 : count > 0
 ?"bg-amber-500"
 :"";

 return (
 <div ref={ref} className="relative">
 <button
 type="button"
 onClick={() => setOpen((v) => !v)}
 aria-label={`${count} notification${count === 1 ?"" :"s"}`}
 className={cn(
"relative grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] transition-colors",
"text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]",
"dark:text-[var(--text-muted)]
 )}
 >
 <Bell size={16} />
 {count > 0 && (
 <span className={cn("absolute right-1 top-1 h-2 w-2 rounded-full", tone)} />
 )}
 </button>

 {open && (
 <div className={cn(
"absolute right-0 top-full z-50 mt-2 w-80 rounded-[var(--radius)] border bg-white shadow-lift",
"dark:border-[var(--border)]
 )}>
 <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3
 <span className="text-sm font-semibold text-[var(--text)]">Notifications</span>
 <button type="button" onClick={() => setOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text)]
 <X size={15} />
 </button>
 </div>
 <div className="max-h-72 overflow-y-auto">
 {count === 0 ? (
 <p className="px-4 py-6 text-center text-sm text-[var(--text-muted)] clear — no alerts.</p>
 ) : (
 <ul className="divide-y divide-[var(--border)]
 {alerts.slice(0, 20).map((a, i) => (
 <li key={`${a.kind}-${a.item_name}-${a.batch ?? i}`} className="px-4 py-2.5">
 <p className="text-sm font-medium text-[var(--text)]">
 {a.item_name}
 {a.batch ? <span className="font-normal text-[var(--text-muted)] · {a.batch}</span> : null}
 </p>
 <p className="text-xs text-[var(--text-muted)]
 </li>
 ))}
 </ul>
 )}
 </div>
 {count > 0 && (
 <div className="border-t border-[var(--border)] px-4 py-2.5
 <Link
 href="/stock"
 onClick={() => setOpen(false)}
 className="text-xs font-semibold text-[var(--color-teal)] hover:text-[var(--color-teal)] dark:text-[var(--color-teal)]"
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
