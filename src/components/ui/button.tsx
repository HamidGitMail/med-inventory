import { cn } from"@/lib/utils";

type Variant ="primary" |"secondary" |"danger" |"ghost" |"outline";

const base =
"inline-flex items-center justify-center gap-2 rounded-[var(--radius-sm,8px)] text-[13px] font-semibold tracking-tight transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-teal-light)]/40 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px [&_svg]:shrink-0";

const variants: Record<Variant, string> = {
 primary:
"bg-[var(--color-teal)] px-4 py-2.5 text-white shadow-[0_4px_14px_rgba(26,122,110,.28)] hover:bg-[var(--color-teal-light)] hover:-translate-y-px hover:shadow-[0_6px_18px_rgba(26,122,110,.38)]",
 secondary:
"bg-[var(--surface)] px-4 py-2.5 text-[var(--text)] border border-[var(--border)] hover:border-[var(--color-teal)] hover:text-[var(--color-teal)] hover:-translate-y-px",
 danger:
"bg-[var(--color-danger)] px-4 py-2.5 text-white shadow-card hover:brightness-110",
 ghost:
"px-3 py-2 text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)]",
 outline:
"border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-[var(--text)] hover:bg-[var(--row-hover)] hover:border-[var(--color-teal)]",
};

export function buttonClasses(variant: Variant ="primary", className?: string) {
 return cn(base, variants[variant], className);
}

export function Button({
 variant ="primary",
 className,
 ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
 return <button className={buttonClasses(variant, className)} {...props} />;
}
