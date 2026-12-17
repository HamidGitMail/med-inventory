"use client";

import { useMemo, useState } from "react";

import { Input } from "@/components/ui/form-controls";

type ItemOption = { id: string; name: string };

const DEFAULT_LIMIT = 100;
const ROW_HEIGHT_PX = 36; // ~10 rows visible

export function AllowedItemsPicker({
  items,
  defaultSelected,
}: {
  items: ItemOption[];
  defaultSelected: string[];
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(defaultSelected));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, query]);

  const visible = useMemo(() => {
    // Always surface selected matches so they can be unchecked, then fill to the limit.
    const selectedMatches: ItemOption[] = [];
    const rest: ItemOption[] = [];
    for (const item of filtered) {
      if (selected.has(item.name)) selectedMatches.push(item);
      else rest.push(item);
    }
    const combined = [...selectedMatches, ...rest];
    return combined.slice(0, Math.max(DEFAULT_LIMIT, selectedMatches.length));
  }, [filtered, selected]);

  const visibleNames = new Set(visible.map((item) => item.name));
  // Keep selections that are filtered out of the rendered list so they still submit.
  const hiddenSelected = Array.from(selected).filter((name) => !visibleNames.has(name));

  function toggle(name: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(name);
      else next.delete(name);
      return next;
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search items..."
          aria-label="Search items"
          className="sm:max-w-xs"
        />
        <p className="text-xs text-[var(--text-muted)]">
          {selected.size} selected
          {" · "}
          showing {visible.length} of {filtered.length}
          {filtered.length > visible.length ? ` (first ${visible.length})` : ""}
        </p>
      </div>

      {/* Preserve checked items that are outside the current visible window. */}
      {hiddenSelected.map((name) => (
        <input key={name} type="hidden" name="items" value={name} />
      ))}

      <div
        className="overflow-y-auto rounded-lg border border-[var(--border)]"
        style={{ maxHeight: ROW_HEIGHT_PX * 10 }}
      >
        {visible.length === 0 ? (
          <p className="p-3 text-sm text-[var(--text-muted)]">
            {items.length === 0 ? "No items yet." : "No items match your search."}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {visible.map((item) => {
              const checked = selected.has(item.name);
              return (
                <li key={item.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm text-[var(--text)] hover:bg-[var(--surface-alt)]">
                    <input
                      type="checkbox"
                      name="items"
                      value={item.name}
                      checked={checked}
                      onChange={(e) => toggle(item.name, e.target.checked)}
                      className="size-4 rounded border-[var(--border)] text-[var(--color-teal)] focus:ring-[var(--color-teal)]"
                    />
                    <span className="truncate">{item.name}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {filtered.length > visible.length ? (
        <p className="text-xs text-[var(--text-muted)]">
          Showing the first {visible.length} items. Use search to find more.
        </p>
      ) : null}
    </div>
  );
}
