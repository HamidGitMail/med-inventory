"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, X } from "lucide-react";

import { buttonClasses } from "@/components/ui/button";

const MAX_EDGE = 1600;

/** Live camera modal: take a photo and hand it back as a JPEG File. Mount only when open. */
export function CameraCapture({
  onClose,
  onCapture,
}: {
  onClose: () => void;
  onCapture: (file: File) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [error, setError] = useState(() =>
    typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function"
      ? ""
      : "Camera access is not available here. Open the app over HTTPS or localhost, or upload a photo instead.",
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof navigator.mediaDevices?.getUserMedia !== "function") return;
    let cancelled = false;
    let active: MediaStream | null = null;

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        active = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.play().catch(() => undefined);
        }
        setError("");
        setReady(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : "";
        setError(
          name === "NotAllowedError" || name === "PermissionDeniedError"
            ? "Camera permission was denied. Allow camera access in your browser settings, or upload a photo instead."
            : "Could not open the camera. Check that a camera is connected, or upload a photo instead.",
        );
      });

    return () => {
      cancelled = true;
      active?.getTracks().forEach((track) => track.stop());
    };
  }, [facingMode]);

  function snap() {
    const video = videoRef.current;
    if (!ready || !video || !video.videoWidth) return;
    const scale = Math.min(1, MAX_EDGE / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" }));
        onClose();
      },
      "image/jpeg",
      0.85,
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Take a photo"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl bg-[var(--surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
            <Camera size={16} /> Take a photo
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="relative bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="mx-auto max-h-[60vh] w-full object-contain"
          />
          {!ready && !error ? (
            <p className="absolute inset-0 flex items-center justify-center text-sm text-white/80">
              Starting camera…
            </p>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="m-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-center gap-3 p-4">
          <button
            type="button"
            className={buttonClasses("secondary", "px-3 py-2 text-xs")}
            onClick={() => {
              setReady(false);
              setFacingMode((mode) => (mode === "environment" ? "user" : "environment"));
            }}
            disabled={Boolean(error)}
            title="Switch camera"
          >
            <RefreshCw size={14} /> Switch
          </button>
          <button
            type="button"
            onClick={snap}
            disabled={!ready}
            aria-label="Capture photo"
            className="flex h-12 w-12 items-center justify-center rounded-full border-4 border-white bg-[var(--color-teal)] text-white shadow-lg disabled:opacity-50"
          >
            <Camera size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
