import { NextResponse } from "next/server";

import { accountDisplayName } from "@/lib/accounts";
import { getSession } from "@/lib/auth";
import {
  ALLOWED_IMAGE_TYPES,
  asBarcode,
  BillImageError,
  extractBillFromImages,
  MAX_BILL_IMAGE_BYTES,
  MAX_BILL_IMAGES,
  stripBarcodeFromName,
  type BillImageInput,
  type BillImageResult,
} from "@/lib/bill-image-extract";
import { ACCESS, canAccess, MODULE } from "@/lib/modules";
import {
  getShop,
  getUserGlobalStatus,
  getUserStatus,
  listAccountItems,
  listAccounts,
  listItems,
} from "@/lib/procedures";

const normalize = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Token-overlap score between two normalized names (0..1). */
function similarity(target: string, candidate: string): number {
  if (!target || !candidate) return 0;
  if (target === candidate) return 1;
  const targetTokens = new Set(target.split(" ").filter((t) => t.length > 1));
  const candidateTokens = new Set(candidate.split(" ").filter((t) => t.length > 1));
  if (targetTokens.size === 0 || candidateTokens.size === 0) return 0;
  let shared = 0;
  for (const token of targetTokens) {
    if (candidateTokens.has(token)) shared += 1;
    else if (token.length >= 4 && [...candidateTokens].some((c) => c.startsWith(token))) shared += 0.75;
  }
  return shared / Math.max(targetTokens.size, candidateTokens.size);
}

function bestMatch<T>(
  query: string,
  candidates: { value: T; name: string }[],
  threshold: number,
): T | null {
  const target = normalize(query);
  if (!target) return null;
  let best: T | null = null;
  let bestScore = 0;
  for (const candidate of candidates) {
    const score = similarity(target, normalize(candidate.name));
    if (score > bestScore) {
      bestScore = score;
      best = candidate.value;
    }
  }
  return bestScore >= threshold ? best : null;
}

/** POST: read 1–2 bill/medicine images and return pre-filled header + line drafts. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }
  const status = session.isSuperAdmin
    ? await getUserGlobalStatus(session.userId)
    : await getUserStatus(session.shopId, session.userId);
  if (!status || !status.is_active) {
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }
  const roleId = "role_id" in status ? String(status.role_id) : "";
  if (!status.is_super_admin && !await canAccess(roleId, MODULE.BILLS, ACCESS.WRITE)) {
    return NextResponse.json({ error: "You do not have access to create bills." }, { status: 403 });
  }
  if (!session.shopId || !await getShop(session.shopId)) {
    return NextResponse.json({ error: "Open a shop before importing bill images." }, { status: 400 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Could not read the uploaded files." }, { status: 400 });
  }

  const files = form.getAll("images").filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (files.length === 0) {
    return NextResponse.json({ error: `Upload between 1 and ${MAX_BILL_IMAGES} images.` }, { status: 400 });
  }
  if (files.length > MAX_BILL_IMAGES) {
    return NextResponse.json({ error: `Maximum ${MAX_BILL_IMAGES} images per bill.` }, { status: 400 });
  }

  const images: BillImageInput[] = [];
  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return NextResponse.json({ error: "Only JPG, PNG, WebP and GIF images are supported." }, { status: 400 });
    }
    if (file.size > MAX_BILL_IMAGE_BYTES) {
      return NextResponse.json({ error: "Each image must be under 8 MB." }, { status: 400 });
    }
    images.push({ mimeType: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
  }

  let extracted: Awaited<ReturnType<typeof extractBillFromImages>>;
  try {
    extracted = await extractBillFromImages(images);
  } catch (error) {
    if (error instanceof BillImageError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Image processing failed. Please try again." }, { status: 500 });
  }

  const [accounts, catalog] = await Promise.all([
    listAccounts(session.shopId, "distributor", ""),
    listItems(session.shopId, ""),
  ]);

  const accountCandidates = accounts.map((a) => ({
    value: a,
    name: accountDisplayName({
      salutation: a.salutation,
      firstName: a.first_name,
      middleName: a.middle_name,
      lastName: a.last_name,
      parent: a.parent,
    }),
  }));
  const matchedAccount = bestMatch(extracted.bill.distributor, accountCandidates, 0.7);
  const allowedItems = matchedAccount
    ? new Set((await listAccountItems(session.shopId, matchedAccount.id)).map((r) => r.item_name))
    : null;

  const itemCandidates = catalog
    .filter((item) => !allowedItems?.size || allowedItems.has(item.name))
    .map((item) => ({
      value: item,
      name: item.name,
      barcode: (item.barcode ?? "").replace(/\D/g, ""),
    }));
  const itemsByBarcode = new Map<string, (typeof itemCandidates)[number]["value"]>();
  for (const candidate of itemCandidates) {
    if (candidate.barcode && !itemsByBarcode.has(candidate.barcode)) {
      itemsByBarcode.set(candidate.barcode, candidate.value);
    }
  }

  const warnings: string[] = [];
  if (extracted.bill.distributor && !matchedAccount) {
    warnings.push(
      `Distributor "${extracted.bill.distributor}" was not found — choose or add it before saving.`,
    );
  }
  if (extracted.bill.lines.length === 0) {
    warnings.push("No medicine rows were detected. Check the photos or enter lines manually.");
  }

  let unmatched = 0;
  let unmatchedBarcodes = 0;
  const lines = extracted.bill.lines.map((line) => {
    const barcode = line.barcode || asBarcode(line.itemName);
    const cleanName = stripBarcodeFromName(line.itemName);
    // Exact barcode match first, then fuzzy name match against the shop catalog.
    const match = (barcode ? itemsByBarcode.get(barcode) : undefined)
      ?? bestMatch(cleanName, itemCandidates, 0.75);
    if (!match) {
      unmatched += 1;
      if (barcode && !cleanName) unmatchedBarcodes += 1;
    }
    return {
      ...line,
      itemName: match ? match.name : cleanName,
      barcode,
      pack: line.pack || match?.pack || "",
      qty: line.qty || "1",
      discount: "0", // bill line discount is derived from MRP and rate
    };
  });

  if (unmatched > 0) {
    warnings.push(
      unmatchedBarcodes > 0
        ? `${unmatched} line${unmatched === 1 ? "" : "s"} could not be matched by item name or barcode (${unmatchedBarcodes} barcode-only) — select the item manually before saving.`
        : `${unmatched} item name${unmatched === 1 ? "" : "s"} did not match your item catalog — review them before saving.`,
    );
  }
  const missingBatch = lines.filter((line) => !line.batch).length;
  if (missingBatch > 0) {
    warnings.push(`Batch is missing on ${missingBatch} line${missingBatch === 1 ? "" : "s"} (required for regular bills).`);
  }
  const missingQty = extracted.bill.lines.filter((line) => !line.qty).length;
  if (missingQty > 0) {
    warnings.push(`Quantity was not readable on ${missingQty} line${missingQty === 1 ? "" : "s"} and defaulted to 1.`);
  }

  const result: BillImageResult = {
    billNumber: extracted.bill.billNumber,
    billDate: extracted.bill.billDate,
    distributor: extracted.bill.distributor,
    client: extracted.bill.client,
    accountId: matchedAccount?.id ?? "",
    lines,
    warnings,
    provider: extracted.provider,
  };
  return NextResponse.json(result);
}
