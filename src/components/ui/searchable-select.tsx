"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const control =
  "block w-full rounded-[var(--radius-sm,8px)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[13px] text-[var(--text)] outline-none transition duration-150 placeholder:text-[var(--text-faint)] focus:border-[var(--color-teal)] focus:bg-[var(--surface-raised)] focus:ring-2 focus:ring-[var(--color-teal)]/20 disabled:cursor-not-allowed disabled:opacity-60";

type Option = { value: string; label: string; detail?: string };

export function SearchableSelect({
  options,
  value,
  name,
  id,
  placeholder,
  className,
  onChange,
  disabled,
}: {
  options: Option[];
  value?: string;
  name?: string;
  id?: string;
  placeholder?: string;
  className?: string;
  onChange?: (e: { target: { name?: string; value: string } }) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => options.find((o) => o.value === value), [options, value]);

  const filtered = useMemo(() => {
    if (!search) return options;
    const q = search.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.detail?.toLowerCase().includes(q));
  }, [options, search]);

  const pick = useCallback(
    (val: string) => {
      onChange?.({ target: { name, value: val } });
      setSearch("");
      setOpen(false);
    },
    [name, onChange],
  );

  function handleBlur(e: React.FocusEvent) {
    if (wrapRef.current?.contains(e.relatedTarget as Node)) return;
    setOpen(false);
    setSearch("");
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") { setOpen(false); setSearch(""); inputRef.current?.blur(); }
    if (e.key === "Enter" && open && filtered.length === 1) { e.preventDefault(); pick(filtered[0].value); }
  }

  return (
    <div ref={wrapRef} className={cn("relative", className)} onBlur={handleBlur}>
      <input type="hidden" name={name} value={value ?? ""} />
      <input
        ref={inputRef}
        id={id}
        type="text"
        className={control}
        placeholder={placeholder}
        value={open ? search : selected?.label ?? ""}
        disabled={disabled}
        onFocus={() => { setOpen(true); setSearch(""); }}
        onClick={() => setOpen(true)}
        onChange={(e) => { setSearch(e.target.value); if (!open) setOpen(true); }}
        onKeyDown={handleKeyDown}
        autoComplete="off"
      />
      {open && (
        <ul className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-[var(--radius-sm,8px)] border border-[var(--border)] bg-[var(--surface-raised,#fff)] shadow-lg">
          {filtered.length === 0 ? (
            <li className="px-3.5 py-2.5 text-[13px] text-[var(--text-muted)]">No matches</li>
          ) : (
            filtered.map((o) => (
              <li
                key={o.value}
                className={cn(
                  "cursor-pointer px-3.5 py-2 text-[13px] hover:bg-[var(--row-hover)]",
                  o.value === value && "bg-[var(--color-teal)]/10 font-medium text-[var(--color-teal)]",
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o.value)}
              >
                {o.label}
                {o.detail ? <span className="ml-2 text-[11px] text-[var(--text-muted)]">{o.detail}</span> : null}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
