import { clsx, type ClassValue } from"clsx";
import { twMerge } from"tailwind-merge";

export function cn(...inputs: ClassValue[]) {
 return twMerge(clsx(inputs));
}

let activeCurrency ="Rs";

/** Set from the shop's Currency setting; used by every money display. */
export function setCurrency(symbol: string) {
 activeCurrency = symbol.trim() ||"Rs";
}

export function formatMoney(value: unknown, currency = activeCurrency) {
 const n = Number(value ?? 0);
 return `${currency} ${n.toLocaleString("en-IN", {
 minimumFractionDigits: 2,
 maximumFractionDigits: 2,
 })}`;
}

export function formatDate(value: Date | string | null | undefined) {
 if (!value) return"—";
 const date = typeof value ==="string" ? new Date(value) : value;
 if (Number.isNaN(date.getTime())) return"—";
 return date.toLocaleString("en-GB", {
 day:"2-digit",
 month:"short",
 year:"numeric",
 hour:"2-digit",
 minute:"2-digit",
 hour12: true,
 });
}

/** Convert an empty form string to null so optional columns stay clean. */
export function optionalText(value: unknown): string | null {
 if (typeof value !=="string") return null;
 const trimmed = value.trim();
 return trimmed.length > 0 ? trimmed : null;
}
