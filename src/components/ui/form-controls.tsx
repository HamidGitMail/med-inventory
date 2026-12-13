import { cn } from"@/lib/utils";

const control =
"block w-full rounded-[var(--radius-sm,8px)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[13px] text-[var(--text)] outline-none transition duration-150 placeholder:text-[var(--text-faint)] focus:border-[var(--color-teal)] focus:bg-[var(--surface-raised)] focus:ring-2 focus:ring-[var(--color-teal)]/20 disabled:cursor-not-allowed disabled:opacity-60";

export function Input({
 className,
 ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
 return <input className={cn(control, className)} {...props} />;
}

export function Textarea({
 className,
 ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
 return <textarea className={cn(control,"min-h-24", className)} {...props} />;
}

export function Select({
 className,
 ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
 return <select className={cn(control,"pr-9", className)} {...props} />;
}

export function Label({
 className,
 ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
 return (
 <label
 className={cn(
"mb-1.5 block text-[11px] font-semibold uppercase tracking-[.06em] text-[var(--text-muted)]",
 className
 )}
 {...props}
 />
 );
}

export function FieldError({ messages }: { messages?: string[] }) {
 if (!messages?.length) return null;
 return <p className="mt-1 text-xs font-medium text-[var(--color-danger)]">{messages[0]}</p>;
}

export function Field({
 label,
 htmlFor,
 error,
 children,
}: {
 label: string;
 htmlFor: string;
 error?: string[];
 children: React.ReactNode;
}) {
 return (
 <div>
 <Label htmlFor={htmlFor}>{label}</Label>
 {children}
 <FieldError messages={error} />
 </div>
 );
}
