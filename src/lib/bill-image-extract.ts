import "server-only";

import { z } from "zod";

import type {
  BillImageInput,
  ExtractedBill,
  ExtractedBillLine,
} from "@/lib/bill-image-types";
import {
  asPack,
  asText,
  callVision,
  MAX_IMAGES,
  MAX_IMAGE_BYTES,
  VisionError,
} from "@/lib/vision-provider";

export type { BillImageInput, ExtractedBill, ExtractedBillLine, BillImageResult } from "@/lib/bill-image-types";

export const MAX_BILL_IMAGES = MAX_IMAGES;
export const MAX_BILL_IMAGE_BYTES = MAX_IMAGE_BYTES;
export { ALLOWED_IMAGE_TYPES } from "@/lib/vision-provider";
export { VisionError as BillImageError } from "@/lib/vision-provider";

const PROMPT = `You extract purchase bill / pharmacy invoice data from photos and return structured JSON.

Return ONLY a JSON object with this exact shape (no markdown, no explanation):
{
  "billNumber": string | null,
  "billDate": string | null,
  "distributor": string | null,
  "client": string | null,
  "lines": [
    {
      "itemName": string,
      "barcode": string | null,
      "pack": string | null,
      "batch": string | null,
      "expDate": string | null,
      "qty": number | string | null,
      "mrp": number | string | null,
      "rate": number | string | null,
      "discount": number | string | null,
      "vat": number | string | null
    }
  ]
}

Rules:
- Up to two images are supplied. They may be pages/photos of the same distributor bill, or a bill photo plus a medicine strip/box photo. Combine all medicine details into ONE list of line items; do not duplicate a medicine that appears in both a bill row and a product photo.
- Read only what is visible. Never guess or invent numbers, batch codes, dates or names. Use null for anything not clearly readable.
- Only extract fields that have a matching column header on the bill. Do not infer values for columns that are not printed.
- "rate" = purchase price per unit/pack actually charged (after discount). "mrp" = printed maximum retail price. "qty" = billed quantity.
- If the bill has a "Free"/"Scheme" column, add "free": number to each line. If it has an "HSN" column, add "hsnCode": string. Omit these keys entirely when the bill does not have those columns.
- "discount" and "vat" are percentages when shown as %. Do not include currency symbols or commas in numbers.
- "pack" must be like "10*10" or "1*10" when clearly printed; otherwise null.
- "batch" is the batch/lot code (e.g. "AB1234"), uppercase. "expDate" is expiry date. If a full date is printed use YYYY-MM-DD. If only month/year is shown (e.g. "03/26", "Mar 2026") return MM/YY or MM/YYYY — do NOT use null for month/year expiry dates.
- "barcode" is the printed product barcode (8–14 digits) when clearly visible. Put barcode digits ONLY in "barcode", never in "itemName". "itemName" must be the readable medicine/product name — if only a barcode is visible, set "itemName" to null and put the digits in "barcode".
- "distributor" is the seller / distributor printed on the bill header. "client" is the buyer name only if the document is addressed to a named pharmacy/shop.
- Ignore subtotals, grand totals, tax summary rows, payment lines and page numbers. Only list actual medicine/product rows.
- JSON only, with double-quoted keys and no trailing commas.`;

const rawResponseSchema = z.object({
  billNumber: z.union([z.string(), z.number()]).nullish(),
  billDate: z.union([z.string(), z.number()]).nullish(),
  distributor: z.union([z.string(), z.number()]).nullish(),
  client: z.union([z.string(), z.number()]).nullish(),
  lines: z.array(z.record(z.string(), z.unknown())).max(200).default([]),
});

function asNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? Math.max(value, 0) : null;
  if (typeof value !== "string") return null;
  const match = /-?\d[\d,]*(?:\.\d+)?/.exec(value.replace(/[₹$€]/g, ""));
  if (!match) return null;
  const parsed = Number(match[0].replace(/,/g, ""));
  return Number.isFinite(parsed) ? Math.max(parsed, 0) : null;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function validDate(year: number, month: number, day: number): string {
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return "";
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Normalizes common Indian and ISO date formats to YYYY-MM-DD. */
function asDate(value: unknown): string {
  const raw = asText(value, 60);
  if (!raw) return "";

  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(raw);
  if (m) return validDate(Number(m[1]), Number(m[2]), Number(m[3]));

  // Indian bills predominantly use DD/MM/YYYY.
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(raw);
  if (m) {
    let year = Number(m[3]);
    if (year < 100) year += year > 70 ? 1900 : 2000;
    return validDate(year, Number(m[2]), Number(m[1]));
  }

  m = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{2,4})\b/.exec(raw);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) {
    let year = Number(m[3]);
    if (year < 100) year += year > 70 ? 1900 : 2000;
    return validDate(year, MONTHS[m[2].slice(0, 3).toLowerCase()], Number(m[1]));
  }

  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{2,4})\b/.exec(raw);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) {
    let year = Number(m[3]);
    if (year < 100) year += year > 70 ? 1900 : 2000;
    return validDate(year, MONTHS[m[1].slice(0, 3).toLowerCase()], Number(m[2]));
  }

  // MM/YY or MM/YYYY (month-year only) → last day of that month
  m = /^(\d{1,2})[-/.](\d{2,4})$/.exec(raw);
  if (m) {
    const month = Number(m[1]);
    let year = Number(m[2]);
    if (year < 100) year += year > 70 ? 1900 : 2000;
    if (month >= 1 && month <= 12) {
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      return validDate(year, month, lastDay);
    }
  }

  // "Mar 2026" or "March 26" (month-name year only) → last day of that month
  m = /^([A-Za-z]{3,9})\.?\s+(\d{2,4})$/.exec(raw);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) {
    const month = MONTHS[m[1].slice(0, 3).toLowerCase()];
    let year = Number(m[2]);
    if (year < 100) year += year > 70 ? 1900 : 2000;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return validDate(year, month, lastDay);
  }

  return "";
}

function asBatch(value: unknown): string {
  return asText(value, 60).toUpperCase().replace(/[^A-Z0-9\-/_]/g, "");
}

const SPACED_BARCODE = /\b\d(?:[\s-]?\d){7,13}\b/g;
// A grouped barcode contains at least one long digit run, unlike "500 650 1000".
const isBarcodeText = (value: string) => /\d{5,}/.test(value);

/** Returns the first 8–14 digit barcode from a value (spaces/hyphens allowed). */
export function asBarcode(value: unknown): string {
  const raw = asText(value, 40).trim();
  const whole = /^\d(?:[\s-]?\d){7,13}$/.exec(raw);
  if (whole) return whole[0].replace(/\D/g, "");
  const inline = raw.match(SPACED_BARCODE)?.find(isBarcodeText);
  return inline ? inline.replace(/\D/g, "") : "";
}

/** Removes an inline barcode that was mistakenly included in a product name. */
export function stripBarcodeFromName(value: string): string {
  return value
    .replace(/\b\d{8,14}\b/g, " ")
    .replace(SPACED_BARCODE, (match) => (isBarcodeText(match) ? " " : match))
    .replace(/[\s\-|,;:/]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function asPercent(value: unknown): string {
  const n = asNumber(value);
  return n === null ? "0" : String(Math.round(Math.min(n, 100) * 100) / 100);
}

function asQuantity(value: unknown): string {
  const n = asNumber(value);
  return n === null ? "" : String(Math.round(n * 1000) / 1000);
}

function asMoney(value: unknown): string {
  const n = asNumber(value);
  return n === null ? "" : String(Math.round(n * 100) / 100);
}

function normalizeLines(rawLines: Record<string, unknown>[]): ExtractedBillLine[] {
  const seen = new Set<string>();
  const lines: ExtractedBillLine[] = [];

  for (const raw of rawLines) {
    const rawName = asText(raw.itemName ?? raw.name ?? raw.product ?? raw.medicine, 200);
    const line: ExtractedBillLine = {
      itemName: stripBarcodeFromName(rawName),
      barcode: asBarcode(raw.barcode) || asBarcode(rawName),
      pack: asPack(raw.pack),
      qty: asQuantity(raw.qty ?? raw.quantity),
      batch: asBatch(raw.batch ?? raw.batchNo ?? raw.batchNumber),
      mrp: asMoney(raw.mrp),
      expDate: asDate(raw.expDate ?? raw.expiry ?? raw.exp),
      rate: asMoney(raw.rate ?? raw.price ?? raw.purchaseRate),
      discount: asPercent(raw.discount),
      vat: asPercent(raw.vat ?? raw.gst ?? raw.tax),
      free: asQuantity(raw.free ?? raw.freeQty),
      hsnCode: asText(raw.hsnCode ?? raw.hsn, 20).replace(/[^A-Za-z0-9]/g, ""),
    };
    if (!line.itemName && !line.barcode) continue;
    const key = [
      line.itemName.toLowerCase().replace(/\s+/g, " "),
      line.barcode,
      line.batch,
      line.qty,
      line.rate,
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(line);
  }
  return lines.slice(0, 100);
}

/** Sends 1–2 validated images to the configured vision provider and normalizes the result. */
export async function extractBillFromImages(images: BillImageInput[]): Promise<{
  bill: ExtractedBill;
  provider: string;
}> {
  const { raw, provider } = await callVision(images, PROMPT);
  const parsed = rawResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new VisionError("The image reader returned an unexpected format. Try again.", 502);
  }
  const data = parsed.data;
  return {
    bill: {
      billNumber: asText(data.billNumber, 60),
      billDate: asDate(data.billDate),
      distributor: asText(data.distributor, 200),
      client: asText(data.client, 200),
      lines: normalizeLines(data.lines),
    },
    provider,
  };
}
