"use server";

import { callVision } from "@/lib/vision-provider";
import type { BillImageInput } from "@/lib/bill-image-types";

const PROMPT = `You are a barcode reader. Look at this image and find any barcode or QR code.
Return JSON: { "code": "<the decoded barcode/QR value>", "format": "<barcode format like EAN-13, Code-128, QR, etc>" }
If no barcode is found, return: { "code": "", "format": "" }
Return ONLY the JSON, nothing else.`;

export async function scanBarcodeFromImage(base64: string, mimeType: string): Promise<{ code: string; format: string }> {
  const bytes = Buffer.from(base64, "base64");
  const images: BillImageInput[] = [{ bytes: new Uint8Array(bytes), mimeType }];
  const { raw } = await callVision(images, PROMPT);
  const result = raw as { code?: string; format?: string };
  return { code: String(result?.code ?? "").trim(), format: String(result?.format ?? "").trim() };
}
