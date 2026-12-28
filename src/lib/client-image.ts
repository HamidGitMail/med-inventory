export const IMAGE_PICKER_MAX = 2;
export const IMAGE_PICKER_MAX_BYTES = 8 * 1024 * 1024;
export const IMAGE_PICKER_ALLOWED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

/** Downscales large phone photos so extraction stays fast and within free-tier token limits. */
export async function normalizeImage(file: File): Promise<Blob> {
  const MAX_EDGE = 1600;
  if (file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export function imageExtension(blob: Blob): string {
  const raw = blob.type === "image/gif" ? "gif" : blob.type.split("/")[1] || "jpg";
  return raw.replace("jpeg", "jpg");
}
