import Link from "next/link";

const dateValue = (value: string | null | undefined) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";

export function validDateParam(value: string | undefined) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/**
 * Inclusive from/to date filter rendered as a plain GET form, so it works
 * without client state and keeps the page's other filters in the URL.
 * Mirrors the legacy Filter screen date options.
 */
export function DateRangeFilter({
  action,
  from,
  to,
  hidden = {},
  active,
}: {
  action: string;
  from: string | null;
  to: string | null;
  hidden?: Record<string, string>;
  active?: boolean;
}) {
  const clearHref = `${action}${Object.keys(hidden).length ? "?" + new URLSearchParams(hidden).toString() : ""}`;
  return (
    <form
      method="get"
      action={action}
      className="flex flex-wrap items-end gap-2 text-xs text-slate-600"
    >
      {Object.entries(hidden)
        .filter(([, value]) => value)
        .map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
      <label className="flex flex-col gap-1">
        From
        <input
          type="date"
          name="from"
          defaultValue={dateValue(from)}
          className="rounded-lg border border-slate-200 bg-white/80 px-2 py-1.5 text-sm outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/15"
        />
      </label>
      <label className="flex flex-col gap-1">
        To
        <input
          type="date"
          name="to"
          defaultValue={dateValue(to)}
          className="rounded-lg border border-slate-200 bg-white/80 px-2 py-1.5 text-sm outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/15"
        />
      </label>
      <button
        type="submit"
        className="rounded-lg bg-gradient-to-b from-slate-800 to-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:from-slate-700 hover:to-slate-900 active:translate-y-px"
      >
        Apply
      </button>
      {active ? (
        <Link
          href={clearHref}
          className="rounded-lg border border-slate-200 bg-white/70 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:text-slate-900"
        >
          Clear dates
        </Link>
      ) : null}
    </form>
  );
}
