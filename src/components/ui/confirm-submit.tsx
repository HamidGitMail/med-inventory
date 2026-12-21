"use client";

import { useRef } from "react";
import { AlertTriangle } from "lucide-react";

export function ConfirmSubmit({
  message,
  children,
  className,
  title = "Confirm delete",
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  tone = "danger",
  ariaLabel,
}: {
  message: string;
  children: React.ReactNode;
  className?: string;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  ariaLabel?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const iconClass =
    tone === "danger"
      ? "bg-rose-50 text-rose-600 ring-rose-200/70"
      : "bg-[var(--surface-alt)] text-[var(--color-teal)] ring-[var(--border)]";
  const confirmClass =
    tone === "danger"
      ? "bg-rose-600 hover:bg-rose-700"
      : "bg-[var(--color-teal)] hover:bg-[var(--color-teal-light)]";

  return (
    <>
      <button type="button" aria-label={ariaLabel} className={className} onClick={() => dialogRef.current?.showModal()}>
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
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius)] ring-1 ring-inset ${iconClass}`}>
              <AlertTriangle size={20} />
            </div>
            <div>
              <h3 className="text-base font-semibold tracking-tight text-[var(--text)]">
                {title}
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
              {cancelLabel}
            </button>
            <button
              type="submit"
              className={`rounded-[var(--radius-sm)] px-4 py-2 text-sm font-semibold text-white shadow-card transition-colors active:translate-y-px ${confirmClass}`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
