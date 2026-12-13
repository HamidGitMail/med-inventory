import { Check } from "lucide-react";

export function Flash({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="mb-5 flex items-center gap-2.5 rounded-2xl border border-emerald-200/70 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 shadow-card dark:border-emerald-700/50 dark:bg-emerald-900/30 dark:text-emerald-300"
    >
      <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-600 text-white">
        <Check size={12} strokeWidth={3} />
      </span>
      {message}
    </div>
  );
}
