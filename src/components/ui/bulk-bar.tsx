"use client";

import { useState, useCallback, type ReactNode } from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

export function useBulkSelect<T extends string>(ids: T[]) {
  const [selected, setSelected] = useState<Set<T>>(new Set());

  const toggle = useCallback((id: T) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAll = useCallback(() => {
    setSelected((prev) => (prev.size === ids.length ? new Set() : new Set(ids)));
  }, [ids]);

  const clear = useCallback(() => setSelected(new Set()), []);

  return { selected, toggle, toggleAll, clear, allSelected: selected.size === ids.length && ids.length > 0 };
}

export function BulkBar({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <div className={cn(
      "sticky bottom-4 z-30 mx-auto flex w-fit items-center gap-3 rounded-2xl border bg-white px-5 py-3 shadow-lift",
      "dark:border-slate-700 dark:bg-slate-800"
    )}>
      <span className="text-sm font-semibold text-slate-900 dark:text-white">
        {count} selected
      </span>
      {children}
      <button
        type="button"
        onClick={onClear}
        className="ml-1 grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700"
        aria-label="Clear selection"
      >
        <X size={14} />
      </button>
    </div>
  );
}
