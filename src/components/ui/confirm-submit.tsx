"use client";

import { useRef } from"react";
import { AlertTriangle } from"lucide-react";

export function ConfirmSubmit({
 message,
 children,
 className,
}: {
 message: string;
 children: React.ReactNode;
 className?: string;
}) {
 const dialogRef = useRef<HTMLDialogElement>(null);

 return (
 <>
 <button type="button" className={className} onClick={() => dialogRef.current?.showModal()}>
 {children}
 </button>
 <dialog
 ref={dialogRef}
 onClick={(event) => {
 if (event.target === event.currentTarget) event.currentTarget.close();
 }}
 className="m-auto w-[min(92vw,420px)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-0 text-left shadow-lift backdrop:bg-[var(--background)]/50 backdrop:backdrop-blur-sm"
 >
 <div className="p-6">
 <div className="flex items-start gap-4">
 <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius)] bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200/70">
 <AlertTriangle size={20} />
 </div>
 <div>
 <h3 className="text-base font-semibold tracking-tight text-[var(--text)]">
 Confirm delete
 </h3>
 <p className="mt-1 text-sm leading-relaxed text-[var(--text)]">
 {message}
 </p>
 </div>
 </div>
 <div className="mt-6 flex justify-end gap-2">
 <button
 type="button"
 onClick={() => dialogRef.current?.close()}
 className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface)]"
 >
 Cancel
 </button>
 <button
 type="submit"
 className="rounded-[var(--radius-sm)] bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-card transition-colors hover:bg-rose-700 active:translate-y-px"
 >
 Delete
 </button>
 </div>
 </div>
 </dialog>
 </>
 );
}
