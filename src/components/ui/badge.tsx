import { cn } from"@/lib/utils";

type Tone ="slate" |"emerald" |"amber" |"sky" |"rose" |"violet";

const tones: Record<Tone, string> = {
 slate:"bg-[var(--surface-alt)] text-[var(--text-muted)] ring-[var(--border)]",
 emerald:"bg-[#CDEBD3] text-[#1F6B35] ring-[#B5DABB]",
 amber:"bg-[#FDF3E1] text-[#8B5500] ring-[#F5DEB3]",
 sky:"bg-[#DBEAFE] text-[#1E40AF] ring-[#C0D4F5]",
 rose:"bg-[#FCECEC] text-[#B5452F] ring-[#F3D1D1]",
 violet:"bg-[#EDE9F6] text-[#5C3D99] ring-[#D6CCE8]",
};

const dots: Record<Tone, string> = {
 slate:"bg-[var(--text-faint)]",
 emerald:"bg-[var(--color-success)]",
 amber:"bg-[var(--color-amber)]",
 sky:"bg-sky-500",
 rose:"bg-[var(--color-coral)]",
 violet:"bg-[var(--color-violet)]",
};

export function Badge({
 tone ="slate",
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
"inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wide ring-1 ring-inset",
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
 ITEM:"sky",
 CUSTOMER:"emerald",
 DISTRIBUTOR:"violet",
};
