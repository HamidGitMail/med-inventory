"use client";

import { useRef } from "react";
import { AlertTriangle } from "lucide-react";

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
        className="m-auto w-[min(92vw,420px)] rounded-3xl border border-white/60 bg-white/95 p-0 text-left shadow-lift backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm"
      >
        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500/10 to-rose-500/5 text-rose-600 ring-1 ring-inset ring-rose-200/70">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h3 className="text-base font-semibold tracking-tight text-slate-900">
                Confirm delete
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {message}
              </p>
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-b from-rose-500 to-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(225,29,72,0.7)] transition-colors hover:from-rose-400 hover:to-rose-600 active:translate-y-px"
            >
              Delete
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
