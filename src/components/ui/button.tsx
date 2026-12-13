import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "outline";

const base =
  "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold tracking-tight transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px [&_svg]:shrink-0";

const variants: Record<Variant, string> = {
  primary: "bg-emerald-700 px-4 py-2.5 text-white shadow-sm hover:bg-emerald-800",
  secondary: "bg-slate-900 px-4 py-2.5 text-white shadow-sm hover:bg-slate-800",
  danger: "bg-rose-600 px-4 py-2.5 text-white shadow-sm hover:bg-rose-700",
  ghost: "px-3 py-2 text-slate-600 hover:bg-slate-900/5 hover:text-slate-900",
  outline:
    "border border-slate-200 bg-white px-4 py-2.5 text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-500 dark:hover:bg-slate-700",
};

export function buttonClasses(variant: Variant = "primary", className?: string) {
  return cn(base, variants[variant], className);
}

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={buttonClasses(variant, className)} {...props} />;
}
