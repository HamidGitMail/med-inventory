import { requireSession } from "@/lib/auth";
import { getShopLogo } from "@/lib/procedures";

export async function GET() {
  const session = await requireSession();
  const bytes = await getShopLogo(session.shopId);
  if (!bytes) return new Response("No logo", { status: 404 });

  const type = bytes[0] === 0x89 ? "image/png" : "image/jpeg";
  return new Response(new Uint8Array(bytes), {
    headers: { "content-type": type, "cache-control": "private, max-age=300" },
  });
}
