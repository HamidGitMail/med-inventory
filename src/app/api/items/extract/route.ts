import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { extractItemFromImages, type ItemImageResult } from "@/lib/item-image-extract";
import { ACCESS, canAccess, MODULE } from "@/lib/modules";
import {
  getShop,
  getUserGlobalStatus,
  getUserStatus,
} from "@/lib/procedures";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  VisionError,
} from "@/lib/vision-provider";
import type { BillImageInput } from "@/lib/bill-image-types";

/** POST: read 1–2 photos of a medicine pack and return item form fields. */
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
  if (!status.is_super_admin && !await canAccess(roleId, MODULE.ITEMS, ACCESS.WRITE)) {
    return NextResponse.json({ error: "You do not have access to create items." }, { status: 403 });
  }
  if (!session.shopId || !await getShop(session.shopId)) {
    return NextResponse.json({ error: "Open a shop before importing item images." }, { status: 400 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Could not read the uploaded files." }, { status: 400 });
  }

  const files = form.getAll("images").filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (files.length === 0 || files.length > MAX_IMAGES) {
    return NextResponse.json({ error: `Upload between 1 and ${MAX_IMAGES} images.` }, { status: 400 });
  }

  const images: BillImageInput[] = [];
  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return NextResponse.json({ error: "Only JPG, PNG, WebP and GIF images are supported." }, { status: 400 });
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "Each image must be under 8 MB." }, { status: 400 });
    }
    images.push({ mimeType: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
  }

  try {
    const result: ItemImageResult = await extractItemFromImages(images);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof VisionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Image processing failed. Please try again." }, { status: 500 });
  }
}
