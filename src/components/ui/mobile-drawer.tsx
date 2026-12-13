"use client";

import { useEffect, useRef, useState } from"react";
import { Menu, X } from"lucide-react";

import { cn } from"@/lib/utils";

export function MobileDrawer({ children }: { children: React.ReactNode }) {
 const [open, setOpen] = useState(false);
 const dialogRef = useRef<HTMLDialogElement>(null);

 useEffect(() => {
 if (open) dialogRef.current?.showModal();
 else dialogRef.current?.close();
 }, [open]);

 // Close on navigation
 useEffect(() => {
 if (!open) return;
 const observer = new MutationObserver(() => setOpen(false));
 observer.observe(document.body, { childList: true, subtree: true });
 return () => observer.disconnect();
 }, [open]);

 return (
 <>
 <button
 type="button"
 onClick={() => setOpen(true)}
 aria-label="Open menu"
 className={cn(
"grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] transition-colors",
"text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]",
 )}
 >
 <Menu size={18} />
 </button>
 <dialog
 ref={dialogRef}
 onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
 className="m-0 ml-auto h-dvh max-h-dvh w-72 rounded-none border-l border-[var(--border)] bg-[var(--surface)] p-0 shadow-lift backdrop:bg-[var(--background)]/50 backdrop:backdrop-blur-sm"
 >
 <div className="flex h-full flex-col">
 <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
 <span className="text-sm font-semibold text-[var(--text)]">Menu</span>
 <button type="button" onClick={() => setOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text)]">
 <X size={18} />
 </button>
 </div>
 <div className="flex-1 overflow-y-auto px-3 py-4" onClick={() => setOpen(false)}>
 {children}
 </div>
 </div>
 </dialog>
 </>
 );
}
