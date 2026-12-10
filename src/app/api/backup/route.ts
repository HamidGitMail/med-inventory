import { requireCapability } from "@/lib/auth";
import { backupShop } from "@/lib/procedures";

export async function GET() {
  const session = await requireCapability("manage");
  const data = await backupShop(session.shopId);
  if (!data) return new Response("Nothing to back up", { status: 404 });

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="hissaabbook-backup-${stamp}.json"`,
      "cache-control": "no-store",
    },
  });
}
