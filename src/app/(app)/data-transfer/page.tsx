import { Download, FileSpreadsheet, Upload } from "lucide-react";

import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAccess } from "@/lib/auth";
import { ACCESS, MODULE } from "@/lib/modules";
import { prisma } from "@/lib/db";
import { getLabelMap } from "@/lib/procedures";

import { ImportHistory, ImportPanel } from "./import-panel";

export const instant = false;

function exportViews(itemLabel: string) {
  return [
    { view: "items", label: itemLabel + "s", description: `All ${itemLabel.toLowerCase()}s in the catalogue` },
    { view: "accounts", label: "Accounts", description: "Customers and distributors with balances" },
    { view: "stock", label: "Stock", description: `On-hand stock batches` },
    { view: "sales", label: "Sales (Invoices)", description: "All invoices" },
    { view: "purchases", label: "Purchases (Bills)", description: "All bills" },
  ];
}

function ExportCard({ view, label, description }: { view: string; label: string; description: string }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-5 py-4">
      <div className="min-w-0">
        <p className="font-semibold text-[var(--text)]">{label}</p>
        <p className="text-xs text-[var(--text-muted)]">{description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <a
          href={`/api/export/data?view=${view}`}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-alt)]"
        >
          CSV
        </a>
        <a
          href={`/api/export/data?view=${view}&format=xlsx`}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-alt)]"
        >
          <FileSpreadsheet size={13} />
          Excel
        </a>
      </div>
    </div>
  );
}

export default async function DataTransferPage() {
  const session = await requireAccess(MODULE.DATA_TRANSFER, ACCESS.WRITE);
  const cl = await getLabelMap(session.shopId);
  const views = exportViews(cl.ITEM);

  const recentJobs = await prisma.importJob.findMany({
    where: { shopId: session.shopId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  const jobsForClient = recentJobs.map((j) => ({
    id: j.id,
    entity: j.entity,
    status: j.status as "QUEUED" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED",
    totalRows: j.totalRows,
    processedRows: j.processedRows,
    successRows: j.successRows,
    failedRows: j.failedRows,
    errors: j.errors,
    message: j.message,
    fileName: j.fileName,
    createdAt: j.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Data Transfer</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Export your data as CSV or Excel, and import items and accounts from spreadsheets.
        </p>
      </div>

      {/* Export section */}
      <section className="space-y-4" data-guide="data-transfer-export">
        <div className="flex items-center gap-2">
          <Download size={18} className="text-[var(--text-muted)]" />
          <h2 className="text-lg font-semibold text-[var(--text)]">Export</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {views.map((v) => (
            <ExportCard key={v.view} {...v} />
          ))}
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Reports with date ranges can be exported from the{" "}
          <a href="/reports" className="font-semibold text-[var(--color-teal)]">Reports</a> page.
        </p>
      </section>

      {/* Import section */}
      <section className="space-y-4" data-guide="data-transfer-import">
        <div className="flex items-center gap-2">
          <Upload size={18} className="text-[var(--text-muted)]" />
          <h2 className="text-lg font-semibold text-[var(--text)]">Import</h2>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Import from spreadsheet</CardTitle>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Download the Excel template, fill it in, then upload. Imports run in the background.
            </p>
          </CardHeader>
          <CardBody>
            <ImportPanel itemLabel={cl.ITEM} />
          </CardBody>
        </Card>
      </section>

      {/* Import history */}
      <section>
        <ImportHistory initialJobs={jobsForClient} />
      </section>
    </div>
  );
}
