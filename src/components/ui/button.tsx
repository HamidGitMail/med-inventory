import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "outline";

const base =
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:pointer-events-none disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary:
    "bg-emerald-600 px-4 py-2 text-white shadow-sm hover:bg-emerald-700",
  secondary:
    "bg-slate-900 px-4 py-2 text-white shadow-sm hover:bg-slate-800",
  danger: "bg-rose-600 px-4 py-2 text-white shadow-sm hover:bg-rose-700",
  ghost: "px-3 py-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  outline:
    "border border-slate-300 bg-white px-4 py-2 text-slate-700 shadow-sm hover:bg-slate-50",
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
