"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function BarcodeScannerButton({
  onScan,
  className,
}: {
  onScan: (code: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] p-2 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)] transition-colors",
          className,
        )}
        title="Scan barcode"
      >
        <Camera size={16} />
      </button>
      {open ? (
        <ScannerDialog
          onScan={(code) => {
            setOpen(false);
            onScan(code);
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function ScannerDialog({
  onScan,
  onClose,
}: {
  onScan: (code: string) => void;
  onClose: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scannerRef = useRef<any>(null);
  const [error, setError] = useState<string | null>(null);

  const cleanup = useCallback(() => {
    if (scannerRef.current) {
      scannerRef.current
        .stop()
        .catch(() => {})
        .finally(() => {
          scannerRef.current = null;
        });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function start() {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (cancelled || !containerRef.current) return;

      const id = "hb-barcode-scanner";
      containerRef.current.id = id;
      const scanner = new Html5Qrcode(id);
      scannerRef.current = scanner;

      try {
        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: { width: 250, height: 150 },
            aspectRatio: 1.5,
          },
          (decodedText) => {
            if (!cancelled) {
              cleanup();
              onScan(decodedText);
            }
          },
          () => {},
        );
      } catch (err: any) {
        if (!cancelled) {
          setError(
            err?.message?.includes("Permission")
              ? "Camera permission denied. Please allow camera access."
              : "Could not start camera. Make sure no other app is using it.",
          );
        }
      }
    }

    start();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [cleanup, onScan]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="relative mx-4 w-full max-w-md overflow-hidden rounded-lg bg-[var(--background)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <span className="text-sm font-semibold text-[var(--text)]">Scan Barcode</span>
          <button
            type="button"
            onClick={() => {
              cleanup();
              onClose();
            }}
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-4">
          {error ? (
            <p className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
          ) : (
            <div ref={containerRef} className="overflow-hidden rounded-md" />
          )}
          <p className="mt-3 text-center text-xs text-[var(--text-muted)]">
            Point your camera at a barcode
          </p>
        </div>
      </div>
    </div>
  );
}
