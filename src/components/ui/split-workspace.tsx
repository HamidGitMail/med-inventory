"use client";

import { Children, useState } from"react";
import { useSearchParams } from"next/navigation";
import { Columns2, Maximize2, Table2 } from"lucide-react";

import { cn } from"@/lib/utils";

type Mode ="split" |"list" |"form";

const options = [
 { key:"split" as const, label:"Split", icon: Columns2, title:"Show table and editor together" },
 { key:"list" as const, label:"Table", icon: Table2, title:"Expand the table to the full width" },
 { key:"form" as const, label:"Editor", icon: Maximize2, title:"Expand the editor to the full width" },
];

/**
 * Two-panel workspace with a layout switcher. Both panels stay mounted
 * (hidden with CSS) so switching views never loses unsaved form input.
 * Pass exactly two children: the table panel first, the editor second.
 * `toolbar` (search, filters) sits left of the switcher and `actions`
 * (the primary button) sits right of it.
 */
export function SplitWorkspace({
 children,
 toolbar,
 actions,
 gridClassName ="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]",
}: {
 children: React.ReactNode;
 toolbar?: React.ReactNode;
 actions?: React.ReactNode;
 gridClassName?: string;
}) {
 const [mode, setMode] = useState<Mode>("split");
 const edit = useSearchParams().get("edit");
 const [lastEdit, setLastEdit] = useState(edit);
 const [list, form] = Children.toArray(children);

 // Adjust state during render when the edit target changes, so opening an
 // editor always restores the split view without an effect round-trip.
 if (edit !== lastEdit) {
 setLastEdit(edit);
 if (edit) setMode("split");
 }

 return (
 <div>
 <div className="mb-5 flex flex-wrap items-center gap-2">
 {toolbar ? (
 <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
 {toolbar}
 </div>
 ) : null}
 <div className="ml-auto flex flex-wrap items-center gap-2">
 <div className="flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--surface-alt)]/80 p-1">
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
"inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all",
 active
 ?"bg-[var(--color-teal)] text-white shadow-[0_2px_8px_rgba(26,122,110,.25)]"
 :"text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]"
 )}
 >
 <Icon size={14} />
 {option.label}
 </button>
 );
 })}
 </div>
 {actions}
 </div>
 </div>

 <div className={cn(mode ==="split" && gridClassName)}>
 <div data-panel="list" className={cn(mode ==="form" &&"hidden")}>
 {list}
 </div>
 <div
 data-panel="form"
 className={cn(
 mode ==="list" &&"hidden",
 mode ==="form" &&"mx-auto w-[98%]",
 mode ==="split" &&"self-start sticky top-20 max-h-[calc(100vh-120px)] overflow-y-auto"
 )}
 >
 {form}
 </div>
 </div>
 </div>
 );
}
