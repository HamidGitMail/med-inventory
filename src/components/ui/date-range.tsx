import Link from"next/link";

const dateValue = (value: string | null | undefined) =>
 value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value :"";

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
 const clearHref = `${action}${Object.keys(hidden).length ?"?" + new URLSearchParams(hidden).toString() :""}`;
 return (
 <form
 method="get"
 action={action}
 className="flex flex-wrap items-center gap-2 text-xs text-[var(--text)] sm:flex-nowrap"
 >
 {Object.entries(hidden)
 .filter(([, value]) => value)
 .map(([name, value]) => (
 <input key={name} type="hidden" name={name} value={value} />
 ))}
 <label className="flex items-center gap-2">
 <span className="whitespace-nowrap text-[var(--text-muted)]">From</span>
 <input
 type="date"
 name="from"
 defaultValue={dateValue(from)}
 className="h-10 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none transition focus:border-[var(--color-teal)] focus:ring-2 focus:ring-[var(--color-teal)]"
 />
 </label>
 <label className="flex items-center gap-2">
 <span className="whitespace-nowrap text-[var(--text-muted)]">To</span>
 <input
 type="date"
 name="to"
 defaultValue={dateValue(to)}
 className="h-10 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none transition focus:border-[var(--color-teal)] focus:ring-2 focus:ring-[var(--color-teal)]"
 />
 </label>
 <button
 type="submit"
 className="inline-flex h-10 items-center rounded-[var(--radius-sm)] bg-[var(--color-teal)] px-3 text-xs font-semibold text-white shadow-card transition hover:bg-[var(--color-teal-light)] active:translate-y-px"
 >
 Apply
 </button>
 {active ? (
 <Link
 href={clearHref}
 className="inline-flex h-10 items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text)] transition hover:text-[var(--text)]"
 >
 Clear dates
 </Link>
 ) : null}
 </form>
 );
}
