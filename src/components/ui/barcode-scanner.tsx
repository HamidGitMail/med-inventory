"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Loader2, X, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { scanBarcodeFromImage } from "@/app/(app)/scan-barcode-action";

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats: string[] }) => {
      detect: (source: ImageBitmapSource) => Promise<{ rawValue: string; format: string }[]>;
    };
  }
}

const BARCODE_FORMATS = ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "qr_code", "itf"];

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
          onScan={(code) => { setOpen(false); onScan(code); }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function ScannerDialog({ onScan, onClose }: { onScan: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"native" | "ai">("native");
  const [aiLoading, setAiLoading] = useState(false);
  const [hasNative, setHasNative] = useState(false);
  const aiIntervalRef = useRef<ReturnType<typeof setInterval>>(undefined);
  const aiBusyRef = useRef(false);

  const cleanup = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (aiIntervalRef.current) { clearInterval(aiIntervalRef.current); aiIntervalRef.current = undefined; }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        // Try native BarcodeDetector
        if (window.BarcodeDetector) {
          try {
            const detector = new window.BarcodeDetector({ formats: BARCODE_FORMATS });
            setHasNative(true);

            const scan = async () => {
              if (cancelled || !videoRef.current) return;
              try {
                const results = await detector.detect(videoRef.current);
                if (results.length > 0 && results[0].rawValue) {
                  cleanup();
                  onScan(results[0].rawValue);
                  return;
                }
              } catch {}
              rafRef.current = requestAnimationFrame(scan);
            };
            rafRef.current = requestAnimationFrame(scan);
            return;
          } catch {}
        }
        // No native support — show AI capture button
        setMode("ai");
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : "";
          setError(msg.includes("Permission") ? "Camera permission denied. Please allow camera access." : "Could not start camera. Make sure no other app is using it.");
        }
      }
    }

    start();
    return () => { cancelled = true; cleanup(); };
  }, [cleanup, onScan]);

  const captureAndScan = useCallback(async (auto = false) => {
    if (!videoRef.current || !canvasRef.current) return;
    if (aiBusyRef.current) return;
    aiBusyRef.current = true;
    setAiLoading(true);
    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(video, 0, 0);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      const base64 = dataUrl.split(",")[1];
      const result = await scanBarcodeFromImage(base64, "image/jpeg");
      if (result.code) {
        cleanup();
        onScan(result.code);
      } else if (!auto) {
        setError("No barcode found. Try again with clearer focus.");
        setTimeout(() => setError(null), 2500);
      }
    } catch {
      if (!auto) {
        setError("AI scan failed. Try again.");
        setTimeout(() => setError(null), 2500);
      }
    } finally {
      aiBusyRef.current = false;
      setAiLoading(false);
    }
  }, [cleanup, onScan]);

  // Auto-capture every 3s when in AI mode
  useEffect(() => {
    if (mode === "ai" && streamRef.current) {
      aiIntervalRef.current = setInterval(() => captureAndScan(true), 3000);
      return () => { if (aiIntervalRef.current) { clearInterval(aiIntervalRef.current); aiIntervalRef.current = undefined; } };
    }
  }, [mode, captureAndScan]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div className="relative mx-4 w-full max-w-md overflow-hidden rounded-lg bg-[var(--background)] shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[var(--text)]">Scan Barcode</span>
            {hasNative && (
              <div className="flex rounded border border-[var(--border)] text-[10px]">
                <button type="button" onClick={() => setMode("native")} className={cn("px-2 py-0.5 rounded-l", mode === "native" ? "bg-[var(--color-teal)] text-white" : "text-[var(--text-muted)]")}>Auto</button>
                <button type="button" onClick={() => setMode("ai")} className={cn("px-2 py-0.5 rounded-r", mode === "ai" ? "bg-[var(--color-teal)] text-white" : "text-[var(--text-muted)]")}>AI</button>
              </div>
            )}
          </div>
          <button type="button" onClick={() => { cleanup(); onClose(); }} className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]">
            <X size={18} />
          </button>
        </div>
        <div className="relative p-4">
          {error && !streamRef.current ? (
            <p className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
          ) : (
            <>
              <div className="relative overflow-hidden rounded-md bg-black">
                <video ref={videoRef} className="w-full" playsInline muted />
                {/* Scan guide overlay */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-24 w-64 rounded border-2 border-white/50" />
                </div>
              </div>
              <canvas ref={canvasRef} className="hidden" />
              {error && <p className="mt-2 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
            </>
          )}
          <div className="mt-3 flex items-center justify-between">
            <p className="text-xs text-[var(--text-muted)]">
              {mode === "native" ? "Auto-scanning... hold steady" : aiLoading ? "AI scanning..." : "Auto-scanning with AI... hold steady"}
            </p>
            {(mode === "ai" || !hasNative) && (
              <button
                type="button"
                onClick={() => captureAndScan(false)}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-teal)] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-teal-light)] disabled:opacity-50"
              >
                {aiLoading ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                {aiLoading ? "Scanning..." : "Scan now"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
