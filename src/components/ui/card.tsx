import { cn } from"@/lib/utils";

export function Card({
 className,
 ...props
}: React.HTMLAttributes<HTMLDivElement>) {
 return (
 <div
 className={cn(
"rounded-[var(--radius,14px)] border border-[var(--border)] bg-[var(--surface)] shadow-card transition-shadow hover:shadow-lift",
 className
 )}
 {...props}
 />
 );
}

export function CardHeader({
 className,
 ...props
}: React.HTMLAttributes<HTMLDivElement>) {
 return (
 <div
 className={cn("border-b border-[var(--border)] px-5 py-4", className)}
 {...props}
 />
 );
}

export function CardTitle({
 className,
 ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
 return (
 <h2
 className={cn(
"font-heading text-[15px] font-medium text-[var(--text)]",
 className
 )}
 {...props}
 />
 );
}

export function CardBody({
 className,
 ...props
}: React.HTMLAttributes<HTMLDivElement>) {
 return <div className={cn("p-5", className)} {...props} />;
}
