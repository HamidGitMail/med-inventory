import { NextResponse } from "next/server";

import { requireAccess, requireSession } from "@/lib/auth";
import { ACCESS, MODULE } from "@/lib/modules";
import { recordsFromCsv } from "@/lib/csv";
import { prisma } from "@/lib/db";
import { parseExcelRecords } from "@/lib/excel";
import { importAccountRecords, importItemRecords } from "@/lib/import";

const MAX_BYTES = 25 * 1024 * 1024;

/** POST: start a background import job. Returns the job ID immediately. */
export async function POST(request: Request) {
  const session = await requireAccess(MODULE.DATA_TRANSFER, ACCESS.WRITE);
  const formData = await request.formData();
  const entity = String(formData.get("entity") ?? "");
  const file = formData.get("file");

  if (entity !== "items" && entity !== "accounts") {
    return NextResponse.json({ error: "Invalid entity" }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "File exceeds 25 MB limit" }, { status: 400 });
  }

  const isXlsx = file.name.endsWith(".xlsx");
  const isCsv = file.name.endsWith(".csv");
  if (!isXlsx && !isCsv) {
    return NextResponse.json({ error: "Only .xlsx and .csv files are accepted" }, { status: 400 });
  }

  let records: Record<string, string>[];
  try {
    if (isXlsx) {
      records = await parseExcelRecords(await file.arrayBuffer());
    } else {
      const text = await file.text();
      records = recordsFromCsv(text);
    }
  } catch {
    return NextResponse.json({ error: "Could not read the file" }, { status: 400 });
  }

  if (records.length === 0) {
    return NextResponse.json({ error: "The file has no data rows" }, { status: 400 });
  }

  const job = await prisma.importJob.create({
    data: {
      shopId: session.shopId,
      entity,
      status: "RUNNING",
      totalRows: records.length,
      fileName: file.name,
      message: `Importing ${records.length} ${entity}...`,
    },
  });

  // Fire-and-forget: process rows in the background
  processJob(job.id, session.shopId, entity, records).catch(() => {});

  return NextResponse.json({ id: job.id });
}

async function processJob(
  jobId: string,
  shopId: string,
  entity: string,
  records: Record<string, string>[]
) {
  let lastUpdate = 0;
  const updateProgress = async (processed: number, success: number, failed: number) => {
    const now = Date.now();
    // Throttle DB updates to once per second
    if (now - lastUpdate < 1000 && processed < records.length) return;
    lastUpdate = now;
    await prisma.importJob.update({
      where: { id: jobId },
      data: { processedRows: processed, successRows: success, failedRows: failed, status: "RUNNING" },
    });
  };

  try {
    const importer = entity === "items" ? importItemRecords : importAccountRecords;
    const result = await importer(shopId, records, updateProgress);

    const status = result.skipped.length === 0 ? "COMPLETED" : result.saved === 0 ? "FAILED" : "PARTIAL";
    const errors = result.skipped.length > 0 ? JSON.stringify(result.skipped.slice(0, 50)) : null;
    const message =
      status === "COMPLETED"
        ? `${result.saved} ${entity} imported successfully.`
        : `${result.saved} imported, ${result.skipped.length} skipped.`;

    await prisma.importJob.update({
      where: { id: jobId },
      data: {
        status,
        processedRows: records.length,
        successRows: result.saved,
        failedRows: result.skipped.length,
        errors,
        message,
      },
    });
  } catch (err) {
    await prisma.importJob.update({
      where: { id: jobId },
      data: {
        status: "FAILED",
        message: err instanceof Error ? err.message : "An unexpected error occurred.",
      },
    });
  }
}

/** GET: list recent import jobs for this shop. */
export async function GET() {
  const session = await requireSession();
  const jobs = await prisma.importJob.findMany({
    where: { shopId: session.shopId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return NextResponse.json(jobs);
}
