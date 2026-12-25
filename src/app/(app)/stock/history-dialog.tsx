"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export function HistoryDialog({ children, closeHref }: { children: ReactNode; closeHref: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showModal();
    const onSubmit = (e: Event) => {
      e.preventDefault();
      const params = new URLSearchParams(new FormData(e.target as HTMLFormElement) as any);
      router.replace(`/stock?${params.toString()}`);
    };
    el.addEventListener("submit", onSubmit);
    return () => el.removeEventListener("submit", onSubmit);
  }, [router]);
  return (
    <dialog
      ref={ref}
      onClick={(e) => { if (e.target === e.currentTarget) router.replace(closeHref); }}
      className="m-auto w-[min(95vw,800px)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-0 shadow-lift backdrop:bg-[var(--background)]/50 backdrop:backdrop-blur-sm"
    >
      {children}
    </dialog>
  );
}
