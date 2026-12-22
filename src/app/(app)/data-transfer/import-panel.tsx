"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle, AlertTriangle, Upload, XCircle, FileSpreadsheet, X, Download, RotateCcw } from "lucide-react";

import { cn } from "@/lib/utils";

type JobStatus = "QUEUED" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED";

type ImportJob = {
  id: string;
  entity: string;
  status: JobStatus;
  totalRows: number;
  processedRows: number;
  successRows: number;
  failedRows: number;
  errors: string | null;
  message: string | null;
  fileName: string | null;
  createdAt: string;
};

function getEntities(itemLabel: string) {
  return [
    {
      key: "items",
      title: itemLabel + "s",
      description: `Import ${itemLabel.toLowerCase()}s with optional stock quantities. Existing ${itemLabel.toLowerCase()}s (matched by name) are updated.`,
    },
    {
      key: "accounts",
      title: "Accounts",
      description: "Import customers and distributors. Existing accounts (matched by code) are updated.",
    },
  ] as const;
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function StatusIcon({ status }: { status: JobStatus }) {
  switch (status) {
    case "COMPLETED":
      return <CheckCircle size={20} className="text-emerald-600" />;
    case "PARTIAL":
      return <AlertTriangle size={20} className="text-amber-600" />;
    case "FAILED":
      return <XCircle size={20} className="text-rose-600" />;
    default:
      return <RotateCcw size={20} className="animate-spin text-[var(--color-teal)]" />;
  }
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-alt)]">
      <div
        className="h-full rounded-full bg-[var(--color-teal)] transition-all duration-300"
        style={{ width: `${Math.min(100, value)}%` }}
      />
    </div>
  );
}

export function ImportPanel({ itemLabel = "Item" }: { itemLabel?: string }) {
  const ENTITIES = getEntities(itemLabel);
  const [entity, setEntity] = useState<string>("items");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [job, setJob] = useState<ImportJob | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const jobDone = job && (job.status === "COMPLETED" || job.status === "PARTIAL" || job.status === "FAILED");
  const percent = job
    ? jobDone
      ? 100
      : job.totalRows
        ? Math.round((job.processedRows / job.totalRows) * 100)
        : 0
    : 0;

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const startPolling = useCallback(
    (jobId: string) => {
      stopPolling();
      pollRef.current = setInterval(async () => {
        try {
          const res = await fetch(`/api/import/${jobId}`);
          if (!res.ok) return;
          const data: ImportJob = await res.json();
          setJob(data);
          if (data.status === "COMPLETED" || data.status === "PARTIAL" || data.status === "FAILED") {
            stopPolling();
          }
        } catch {
          // ignore transient fetch errors
        }
      }, 2000);
    },
    [stopPolling]
  );

  useEffect(() => () => stopPolling(), [stopPolling]);

  function handleFile(f: File) {
    setFileError(null);
    if (!/\.(xlsx|csv)$/i.test(f.name)) {
      setFileError("Only .xlsx and .csv files are accepted.");
      return;
    }
    if (f.size > 25 * 1024 * 1024) {
      setFileError("File exceeds 25 MB. Split it into smaller files.");
      return;
    }
    setFile(f);
  }

  async function startImport() {
    if (!file || uploading) return;
    setUploading(true);
    setFileError(null);

    const form = new FormData();
    form.set("entity", entity);
    form.set("file", file);

    try {
      const res = await fetch("/api/import", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setFileError(data.error ?? "Upload failed.");
        setUploading(false);
        return;
      }
      setFile(null);
      setUploading(false);
      setJob({ id: data.id, entity, status: "RUNNING", totalRows: 0, processedRows: 0, successRows: 0, failedRows: 0, errors: null, message: "Starting...", fileName: file.name, createdAt: new Date().toISOString() });
      startPolling(data.id);
    } catch {
      setFileError("Could not reach the server.");
      setUploading(false);
    }
  }

  function reset() {
    stopPolling();
    setJob(null);
    setFile(null);
    setFileError(null);
  }

  const selectedEntity = ENTITIES.find((e) => e.key === entity)!;

  return (
    <div className="space-y-6">
      {/* Entity selection */}
      <div className="flex gap-2" data-guide="import-entity-picker">
        {ENTITIES.map((e) => (
          <button
            key={e.key}
            type="button"
            disabled={!!job && !jobDone}
            onClick={() => { setEntity(e.key); setFile(null); setFileError(null); if (jobDone) reset(); }}
            className={cn(
              "rounded-md px-4 py-2 text-sm font-semibold transition-colors",
              entity === e.key
                ? "bg-[var(--color-teal)] text-white"
                : "bg-[var(--surface-alt)] text-[var(--text)] hover:bg-[var(--surface)]"
            )}
          >
            {e.title}
          </button>
        ))}
      </div>

      <p className="text-sm text-[var(--text-muted)]">{selectedEntity.description}</p>

      {/* Template download */}
      <a
        href={`/api/import/template?entity=${entity}`}
        className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-alt)]"
       data-guide="import-template-download">
        <Download size={14} />
        Download Excel template
      </a>

      {job ? (
        /* Progress display */
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <StatusIcon status={job.status} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[var(--text)]">
                {job.status === "COMPLETED" && "Import completed"}
                {job.status === "PARTIAL" && "Import completed with errors"}
                {job.status === "FAILED" && "Import failed"}
                {job.status === "RUNNING" && "Importing..."}
                {job.status === "QUEUED" && "Waiting to start..."}
              </p>
              <p className="mt-0.5 text-sm text-[var(--text-muted)]">{job.message}</p>
            </div>
          </div>

          <ProgressBar value={percent} />

          <div className="flex gap-6 text-sm">
            <span className="text-emerald-700"><strong>{job.successRows}</strong> imported</span>
            <span className={job.failedRows ? "text-rose-700" : "text-[var(--text-muted)]"}>
              <strong>{job.failedRows}</strong> failed
            </span>
            <span className="text-[var(--text-muted)]">
              <strong>{job.processedRows}</strong> / {job.totalRows} rows
            </span>
          </div>

          {jobDone && job.errors && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-rose-700">
                View errors ({job.failedRows})
              </summary>
              <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs text-[var(--text-muted)]">
                {(JSON.parse(job.errors) as string[]).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </details>
          )}

          {jobDone && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--color-teal)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-teal)]/90"
            >
              Import another file
            </button>
          )}
        </div>
      ) : (
        /* Upload area */
        <>
          <label
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-[var(--radius)] border-2 border-dashed p-8 text-center transition-colors",
              dragOver
                ? "border-[var(--color-teal)] bg-[var(--color-teal)]/5"
                : file
                  ? "border-[var(--border)] bg-[var(--surface-alt)]"
                  : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--color-teal)]"
            )}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
           data-guide="import-upload-dropzone">
            <input
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
            />
            {file ? (
              <>
                <FileSpreadsheet size={28} className="text-[var(--color-teal)]" />
                <span className="font-semibold text-[var(--text)]">{file.name}</span>
                <span className="text-xs text-[var(--text-muted)]">{formatSize(file.size)} &middot; click to choose another</span>
              </>
            ) : (
              <>
                <Upload size={28} className="text-[var(--text-muted)]" />
                <span className="font-medium text-[var(--text)]">Drop the filled template here</span>
                <span className="text-xs text-[var(--text-muted)]">or click to browse &middot; .xlsx or .csv up to 25 MB</span>
              </>
            )}
          </label>

          {fileError && (
            <p className="flex items-center gap-2 text-sm font-medium text-rose-700" role="alert">
              <XCircle size={16} /> {fileError}
            </p>
          )}

          <div className="flex items-center gap-3">
            {file && (
              <button
                type="button"
                onClick={() => { setFile(null); setFileError(null); }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <X size={14} /> Remove file
              </button>
            )}
            <button
              type="button"
              disabled={!file || uploading}
              onClick={startImport}
              className={cn(
                "inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold text-white transition-colors",
                file && !uploading
                  ? "bg-[var(--color-teal)] hover:bg-[var(--color-teal)]/90"
                  : "cursor-not-allowed bg-[var(--text-muted)]/30"
              )}
             data-guide="import-start">
              {uploading ? <RotateCcw size={16} className="animate-spin" /> : <Upload size={16} />}
              {uploading ? "Uploading..." : "Start import"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function ImportHistory({ initialJobs }: { initialJobs: ImportJob[] }) {
  if (initialJobs.length === 0) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-[var(--text)]">Recent imports</h3>
      <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs font-medium text-[var(--text-muted)]">
              <th className="px-4 py-2.5 font-semibold">Date</th>
              <th className="px-3 py-2.5 font-semibold">Type</th>
              <th className="px-3 py-2.5 font-semibold">File</th>
              <th className="px-3 py-2.5 font-semibold">Status</th>
              <th className="px-3 py-2.5 font-semibold text-right">Imported</th>
              <th className="px-4 py-2.5 font-semibold text-right">Failed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {initialJobs.map((job) => (
              <tr key={job.id}>
                <td className="whitespace-nowrap px-4 py-2.5 text-[var(--text)]">
                  {new Date(job.createdAt).toLocaleDateString()} {new Date(job.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </td>
                <td className="px-3 py-2.5 capitalize text-[var(--text)]">{job.entity}</td>
                <td className="max-w-[200px] truncate px-3 py-2.5 text-[var(--text-muted)]">{job.fileName ?? "—"}</td>
                <td className="px-3 py-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
                      job.status === "COMPLETED" && "bg-emerald-50 text-emerald-700",
                      job.status === "PARTIAL" && "bg-amber-50 text-amber-700",
                      job.status === "FAILED" && "bg-rose-50 text-rose-700",
                      (job.status === "RUNNING" || job.status === "QUEUED") && "bg-blue-50 text-blue-700"
                    )}
                  >
                    {job.status.toLowerCase()}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right font-medium text-emerald-700">{job.successRows}</td>
                <td className="px-4 py-2.5 text-right font-medium text-rose-700">{job.failedRows || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
