export function Flash({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
    >
      <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-600 text-xs text-white">
        ✓
      </span>
      {message}
    </div>
  );
}
