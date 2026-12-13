import { cn } from "@/lib/utils";

type Tone = "slate" | "emerald" | "amber" | "sky" | "rose" | "violet";

const tones: Record<Tone, string> = {
  slate: "bg-slate-100/80 text-slate-700 ring-slate-200/70 dark:bg-slate-700/80 dark:text-slate-300 dark:ring-slate-600/70",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200/70 dark:bg-emerald-900/30 dark:text-emerald-400 dark:ring-emerald-700/50",
  amber: "bg-amber-50 text-amber-700 ring-amber-200/70 dark:bg-amber-900/30 dark:text-amber-400 dark:ring-amber-700/50",
  sky: "bg-sky-50 text-sky-700 ring-sky-200/70 dark:bg-sky-900/30 dark:text-sky-400 dark:ring-sky-700/50",
  rose: "bg-rose-50 text-rose-700 ring-rose-200/70 dark:bg-rose-900/30 dark:text-rose-400 dark:ring-rose-700/50",
  violet: "bg-violet-50 text-violet-700 ring-violet-200/70 dark:bg-violet-900/30 dark:text-violet-400 dark:ring-violet-700/50",
};

const dots: Record<Tone, string> = {
  slate: "bg-slate-400",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  sky: "bg-sky-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
};

export function Badge({
  tone = "slate",
  dot = false,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: Tone;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ring-1 ring-inset",
        tones[tone],
        className
      )}
      {...props}
    >
      {dot ? (
        <span className={cn("h-1.5 w-1.5 rounded-full", dots[tone])} />
      ) : null}
      {children}
    </span>
  );
}

export const domainTone: Record<string, Tone> = {
  ITEM: "sky",
  CUSTOMER: "emerald",
  DISTRIBUTOR: "violet",
};
