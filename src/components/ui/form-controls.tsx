import { cn } from "@/lib/utils";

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
  return <textarea className={cn(control, "min-h-24", className)} {...props} />;
}

export function Select({
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(control, "pr-9", className)} {...props} />;
}

export function Label({
  className,
  children,
  required,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }) {
  return (
    <label
      className={cn(
        "mb-1.5 block text-[11px] font-semibold uppercase tracking-[.06em] text-[var(--text-muted)]",
        className
      )}
      {...props}
    >
      {children}
      {required ? <span className="ml-0.5 text-rose-600" aria-hidden="true">*</span> : null}
    </label>
  );
}

export function RequiredFieldsNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs text-[var(--text-muted)]", className)}>
      <span className="font-medium text-rose-600">*</span> are required
    </p>
  );
}

export function FieldError({ message }: { message?: string | string[] }) {
  const text = Array.isArray(message) ? message[0] : message;
  if (!text) return null;
  return <p className="mt-1 text-xs font-medium text-[var(--color-danger)]">{text}</p>;
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
  ...props
}: {
  label: string;
  htmlFor: string;
  error?: string | string[];
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  const text = Array.isArray(error) ? error[0] : error;
  return (
    <div {...props}>
      <Label htmlFor={htmlFor} required={required}>
        {label}
      </Label>
      {children}
      {text ? (
        <p className="mt-1 text-xs font-medium text-[var(--color-danger)]">{text}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-[var(--text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}
