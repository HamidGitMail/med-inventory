"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Sparkles, X } from "lucide-react";

import { buttonClasses } from "@/components/ui/button";
import { CameraCapture } from "@/components/ui/camera-capture";
import {
  IMAGE_PICKER_ALLOWED,
  IMAGE_PICKER_MAX,
  IMAGE_PICKER_MAX_BYTES,
  imageExtension,
  normalizeImage,
} from "@/lib/client-image";

type SelectedImage = { file: File; preview: string };

/** Upload photos, send them to an extraction endpoint and hand the result to the caller. */
export function ImageExtractPicker<T extends { warnings: string[] }>({
  endpoint,
  title,
  description,
  actionLabel,
  busyLabel,
  onApply,
  summary,
  disabled = false,
  guide,
}: {
  endpoint: string;
  title: string;
  description: string;
  actionLabel: string;
  busyLabel: string;
  onApply: (result: T) => void;
  summary: (result: T) => string;
  disabled?: boolean;
  guide?: string;
}) {
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [applied, setApplied] = useState<T | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef<SelectedImage[]>([]);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    return () => imagesRef.current.forEach((item) => URL.revokeObjectURL(item.preview));
  }, []);

  function addFiles(files: FileList | File[]) {
    setError("");
    setNotice("");
    let skippedType = false;
    let skippedSize = false;
    let skippedCount = false;
    const accepted: SelectedImage[] = [];

    for (const file of Array.from(files)) {
      if (!IMAGE_PICKER_ALLOWED.has(file.type)) {
        skippedType = true;
        continue;
      }
      if (file.size > IMAGE_PICKER_MAX_BYTES) {
        skippedSize = true;
        continue;
      }
      if (images.length + accepted.length >= IMAGE_PICKER_MAX) {
        skippedCount = true;
        break;
      }
      accepted.push({ file, preview: URL.createObjectURL(file) });
    }

    if (skippedCount) setNotice(`Maximum ${IMAGE_PICKER_MAX} images — extra files were ignored.`);
    else if (skippedSize) setNotice("Images must be under 8 MB.");
    else if (skippedType) setNotice("Only JPG, PNG, WebP and GIF images are supported.");
    if (accepted.length > 0) {
      setImages((current) => [...current, ...accepted].slice(0, IMAGE_PICKER_MAX));
      setApplied(null);
    }
  }

  function removeImage(index: number) {
    setImages((current) => {
      const removed = current[index];
      if (removed) URL.revokeObjectURL(removed.preview);
      return current.filter((_, i) => i !== index);
    });
    setError("");
    setNotice("");
  }

  async function extract() {
    if (images.length === 0 || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setApplied(null);
    try {
      const normalized = await Promise.all(images.map((item) => normalizeImage(item.file)));
      const fd = new FormData();
      normalized.forEach((blob, index) => {
        const original = images[index].file;
        fd.append("images", blob, original.name.replace(/\.[^.]+$/, "") + "." + imageExtension(blob));
      });
      const response = await fetch(endpoint, { method: "POST", body: fd });
      const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
      if (!response.ok || !data) {
        setError((data && "error" in data && data.error) || "Could not read these images. Please try again.");
        return;
      }
      const result = data as T;
      onApply(result);
      setApplied(result);
      // Clear images after extraction so user can upload more to append
      images.forEach((item) => URL.revokeObjectURL(item.preview));
      setImages([]);
    } catch {
      setError("Could not reach the image service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-3.5"
      data-guide={guide}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="rounded-lg bg-[var(--color-teal)]/10 p-2 text-[var(--color-teal)]">
            <ImagePlus size={17} />
          </span>
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{description}</p>
          </div>
        </div>
        <span className="shrink-0 text-xs font-medium text-[var(--text-muted)]">
          {images.length}/{IMAGE_PICKER_MAX}
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        className="hidden"
        disabled={disabled || busy}
        onChange={(e) => {
          if (e.currentTarget.files) addFiles(e.currentTarget.files);
          e.currentTarget.value = "";
        }}
      />

      {images.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {images.map((item, index) => (
            <div key={item.preview} className="relative h-20 w-24 overflow-hidden rounded-lg border border-[var(--border)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.preview} alt={`Image ${index + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => removeImage(index)}
                aria-label={`Remove image ${index + 1}`}
                className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white hover:bg-black/80"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div
        className="mt-3 flex flex-wrap items-center gap-2"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!disabled && !busy && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
        }}
      >
        <button
          type="button"
          className={buttonClasses("secondary", "px-3 py-1.5 text-xs")}
          disabled={disabled || busy || images.length >= IMAGE_PICKER_MAX}
          onClick={() => setCameraOpen(true)}
        >
          <Camera size={14} /> Take photo
        </button>
        <button
          type="button"
          className={buttonClasses("secondary", "px-3 py-1.5 text-xs")}
          disabled={disabled || busy || images.length >= IMAGE_PICKER_MAX}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus size={14} /> Choose images
        </button>
        <button
          type="button"
          className={buttonClasses("primary", "px-3 py-1.5 text-xs")}
          disabled={disabled || busy || images.length === 0}
          onClick={extract}
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          {busy ? busyLabel : actionLabel}
        </button>
        <span className="text-[11px] text-[var(--text-muted)]">or drag photos here · JPG / PNG / WebP</span>
      </div>

      {notice ? <p className="mt-2 text-xs font-medium text-amber-700">{notice}</p> : null}
      {error ? (
        <p role="alert" className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : null}
      {applied ? (
        <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <p className="font-semibold">{summary(applied)}</p>
          {applied.warnings.length > 0 ? (
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {applied.warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}

      {cameraOpen ? (
        <CameraCapture
          onClose={() => setCameraOpen(false)}
          onCapture={(file) => addFiles([file])}
        />
      ) : null}
    </div>
  );
}
