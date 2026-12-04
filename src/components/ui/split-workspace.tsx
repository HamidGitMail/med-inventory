"use client";

import { Children, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Columns2, Maximize2, Table2 } from "lucide-react";

import { cn } from "@/lib/utils";

type Mode = "split" | "list" | "form";

const options = [
  { key: "split" as const, label: "Split", icon: Columns2, title: "Show table and editor together" },
  { key: "list" as const, label: "Table", icon: Table2, title: "Expand the table to the full width" },
  { key: "form" as const, label: "Editor", icon: Maximize2, title: "Expand the editor to the full width" },
];

/**
 * Two-panel workspace with a small layout switcher. Both panels stay mounted
 * (hidden with CSS) so switching views never loses unsaved form input.
 * Pass exactly two children: the table panel first, the editor second.
 */
export function SplitWorkspace({
  children,
  gridClassName = "grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]",
}: {
  children: React.ReactNode;
  gridClassName?: string;
}) {
  const [mode, setMode] = useState<Mode>("split");
  const edit = useSearchParams().get("edit");
  const [list, form] = Children.toArray(children);

  useEffect(() => {
    if (edit) setMode("split");
  }, [edit]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-1">
        <span className="mr-1 text-xs font-medium text-slate-400">Layout</span>
        {options.map((option) => {
          const Icon = option.icon;
          const active = mode === option.key;
          return (
            <button
              key={option.key}
              type="button"
              title={option.title}
              aria-pressed={active}
              onClick={() => setMode(option.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                active
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              )}
            >
              <Icon size={14} />
              {option.label}
            </button>
          );
        })}
      </div>

      <div className={cn(mode === "split" && gridClassName)}>
        <div data-panel="list" className={cn(mode === "form" && "hidden")}>
          {list}
        </div>
        <div
          data-panel="form"
          className={cn(mode === "list" && "hidden", mode === "form" && "mx-auto w-full max-w-4xl")}
        >
          {form}
        </div>
      </div>
    </div>
  );
}
