import "server-only";

import { z } from "zod";

import {
  asBarcode,
  stripBarcodeFromName,
} from "@/lib/bill-image-extract";
import {
  asPack,
  asText,
  callVision,
  VisionError,
} from "@/lib/vision-provider";

export type ExtractedItem = {
  name: string;
  pack: string;
  manufacturer: string;
  barcode: string;
  description: string;
};

export type ItemImageResult = ExtractedItem & {
  warnings: string[];
  provider: string;
};

const PROMPT = `You extract product details from photos of a medicine strip, box or product label and return structured JSON.

Return ONLY a JSON object with this exact shape (no markdown, no explanation):
{
  "name": string | null,
  "pack": string | null,
  "manufacturer": string | null,
  "barcode": string | null,
  "description": string | null
}

Rules:
- Up to two images are supplied (for example front and back of the same pack, or two angles). Combine details into ONE product. Read only what is visible; never guess or invent names, numbers or codes. Use null when not clearly readable.
- "name" is the printed product name including strength and dosage form (e.g. "Paracetamol 500mg Tablet"), without the manufacturer name.
- "pack" is the pack size as "strips*units per strip", like "10*10" or "1*10", when clearly printed; otherwise null.
- "manufacturer" is the maker or marketer printed on the pack.
- "barcode" is the printed numeric barcode ONLY if clearly readable and 8–14 digits long; otherwise null. Omit currency symbols, MRP and batch numbers. Barcode digits belong ONLY in "barcode", never in "name".
- "description" is a brief note on composition/salt and dosage form if visible (e.g. "Contains Paracetamol 500mg; white tablet"), otherwise null.
- JSON only, with double-quoted keys and no trailing commas.`;

const rawResponseSchema = z.object({
  name: z.union([z.string(), z.number()]).nullish(),
  pack: z.union([z.string(), z.number()]).nullish(),
  manufacturer: z.union([z.string(), z.number()]).nullish(),
  barcode: z.union([z.string(), z.number()]).nullish(),
  description: z.union([z.string(), z.number()]).nullish(),
  salt: z.union([z.string(), z.number()]).nullish(),
  composition: z.union([z.string(), z.number()]).nullish(),
});

/** Reads up to 2 product photos and returns normalized item fields plus review warnings. */
export async function extractItemFromImages(
  images: Parameters<typeof callVision>[0],
): Promise<ItemImageResult> {
  const { raw, provider } = await callVision(images, PROMPT);
  const parsed = rawResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new VisionError("The image reader returned an unexpected format. Try again.", 502);
  }
  const data = parsed.data;
  const rawBarcode = asText(data.barcode, 30).replace(/[\s-]/g, "");
  const rawName = asText(data.name, 120);
  const warnings: string[] = [];

  const name = stripBarcodeFromName(rawName);
  const barcode = /^\d{8,14}$/.test(rawBarcode) ? rawBarcode : asBarcode(rawName);
  if (!name) warnings.push("Product name could not be read — enter it manually.");

  const pack = asPack(data.pack);
  if (!pack) warnings.push("Pack was not clearly readable; the default 1*1 is kept.");

  const manufacturer = asText(data.manufacturer, 120);
  const description = asText(data.description, 1000) || asText(data.salt ?? data.composition, 1000);
  if (rawBarcode && !barcode) {
    warnings.push("Barcode was not clearly readable and was left blank.");
  }

  return {
    name,
    pack,
    manufacturer,
    barcode,
    description,
    warnings,
    provider,
  };
}
