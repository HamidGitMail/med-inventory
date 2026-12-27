import { clsx, type ClassValue } from"clsx";
import { twMerge } from"tailwind-merge";

export function cn(...inputs: ClassValue[]) {
 return twMerge(clsx(inputs));
}

let activeCurrency ="Rs";
let activeTimezone: string | undefined;

/** Set from the shop's Currency setting; used by every money display. */
export function setCurrency(symbol: string) {
 activeCurrency = symbol.trim() ||"Rs";
}

/** Set from the browser's tz cookie so server-rendered dates use the user's timezone. */
export function setTimezone(tz: string | undefined) {
 activeTimezone = tz || undefined;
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
 return date.toLocaleString(undefined, {
 day:"2-digit",
 month:"short",
 year:"numeric",
 ...(activeTimezone ? { timeZone: activeTimezone } : {}),
 });
}

export function formatDateTime(value: Date | string | null | undefined) {
 if (!value) return"—";
 const date = typeof value ==="string" ? new Date(value) : value;
 if (Number.isNaN(date.getTime())) return"—";
 return date.toLocaleString(undefined, {
 day:"2-digit",
 month:"short",
 year:"numeric",
 hour:"2-digit",
 minute:"2-digit",
 hour12: true,
 ...(activeTimezone ? { timeZone: activeTimezone } : {}),
 });
}

/** Date → YYYY-MM-DD in the user's local timezone (for `<input type="date">`). */
export function dateInput(value?: Date | string | null): string {
 if (!value) return"";
 const d = typeof value ==="string" ? new Date(value) : value;
 if (Number.isNaN(d.getTime())) return"";
 if (activeTimezone) {
 return new Intl.DateTimeFormat("en-CA", { timeZone: activeTimezone }).format(d);
 }
 return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

/** Convert an empty form string to null so optional columns stay clean. */
export function optionalText(value: unknown): string | null {
 if (typeof value !=="string") return null;
 const trimmed = value.trim();
 return trimmed.length > 0 ? trimmed : null;
}
