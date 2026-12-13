import { Check } from"lucide-react";

export function Flash({ message }: { message?: string }) {
 if (!message) return null;
 return (
 <div
 role="status"
 className="mb-5 flex items-center gap-2.5 rounded-[var(--radius)] border border-[#B5DABB] bg-[#E6F6EF] px-4 py-3 text-[13px] font-medium text-[#1F6B35] shadow-card"
 >
 <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--color-success)] text-white">
 <Check size={12} strokeWidth={3} />
 </span>
 {message}
 </div>
 );
}
