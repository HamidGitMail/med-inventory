"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, MicOff, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { intentDescription, intentToPath, parseVoiceCommand, type VoiceFormData } from "@/lib/voice-commands";

type Status = "idle" | "connecting" | "listening" | "processing" | "error" | "success";

function handleResult(
  text: string,
  setTranscript: (t: string) => void,
  setFeedback: (f: string) => void,
  setStatus: (s: Status) => void,
  stop: () => void,
  router: ReturnType<typeof useRouter>,
  setShow: (v: boolean) => void,
  timeoutRef: React.RefObject<ReturnType<typeof setTimeout> | undefined>,
) {
  setTranscript(text);
  setStatus("processing");
  const intent = parseVoiceCommand(text);
  setFeedback(intentDescription(intent));
  const detail: VoiceFormData | undefined = (intent.action === "create_invoice" || intent.action === "create_bill") ? intent.detail : undefined;
  if (detail && (detail.account || detail.client || detail.items.length > 0)) {
    try { sessionStorage.setItem("voice_form_data", JSON.stringify(detail)); } catch {}
  }
  const path = intentToPath(intent);
  if (path) {
    setStatus("success");
    stop();
    setTimeout(() => {
      router.push(path);
      setTimeout(() => setShow(false), 1200);
    }, 600);
  } else {
    setStatus("error");
    timeoutRef.current = setTimeout(() => { setShow(false); setStatus("idle"); }, 3500);
  }
}

export function VoiceAssistant() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [transcript, setTranscript] = useState("");
  const [feedback, setFeedback] = useState("");
  const [show, setShow] = useState(false);
  const recognizerRef = useRef<unknown>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stop = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    const r = recognizerRef.current as { close?: () => void } | null;
    if (r) {
      try { r.close?.(); } catch {}
      recognizerRef.current = null;
    }
    setStatus((prev) => prev === "success" ? prev : "idle");
  }, []);

  useEffect(() => () => stop(), [stop]);

  const startListening = useCallback(async () => {
    stop();
    setTranscript("");
    setFeedback("");
    setShow(true);
    setStatus("connecting");

    try {
      const res = await fetch("/api/speech-token");
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setFeedback(data.error ?? "Could not get speech token");
        setStatus("error");
        return;
      }
      const { token, region } = await res.json();

      const sdk = await import("microsoft-cognitiveservices-speech-sdk");
      const speechConfig = sdk.SpeechConfig.fromAuthorizationToken(token, region);

      const autoDetect = sdk.AutoDetectSourceLanguageConfig.fromLanguages(["en-IN", "hi-IN"]);
      const audioConfig = sdk.AudioConfig.fromDefaultMicrophoneInput();
      const recognizer = sdk.SpeechRecognizer.FromConfig(speechConfig, autoDetect, audioConfig);
      recognizerRef.current = recognizer;

      recognizer.recognizing = (_s: unknown, e: { result?: { text?: string } }) => {
        if (e.result?.text) setTranscript(e.result.text);
      };

      recognizer.recognizeOnceAsync(
        (result: { reason?: number; text?: string }) => {
          const text = result.text ?? "";
          if (result.reason === sdk.ResultReason.RecognizedSpeech && text) {
            handleResult(text, setTranscript, setFeedback, setStatus, stop, router, setShow, timeoutRef);
          } else {
            setFeedback("Didn't catch that. Try again.");
            setStatus("error");
            timeoutRef.current = setTimeout(() => { setShow(false); setStatus("idle"); }, 3000);
          }
          try { recognizer.close(); } catch {}
          recognizerRef.current = null;
        },
        (err: string) => {
          setFeedback(err);
          setStatus("error");
          try { recognizer.close(); } catch {}
          recognizerRef.current = null;
        }
      );

      setStatus("listening");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Microphone error");
      setStatus("error");
    }
  }, [stop, router]);

  const statusColor: Record<Status, string> = {
    idle: "bg-[var(--color-teal)]",
    connecting: "bg-amber-500",
    listening: "bg-red-500 animate-pulse",
    processing: "bg-blue-500",
    success: "bg-green-600",
    error: "bg-red-700",
  };

  const statusLabel: Record<Status, string> = {
    idle: "Ready",
    connecting: "Connecting...",
    listening: "Listening...",
    processing: "Processing...",
    success: "Done",
    error: "Error",
  };

  return (
    <>
      <button
        onClick={status === "listening" ? stop : startListening}
        className={cn(
          "fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg transition-all hover:scale-105 active:scale-95",
          statusColor[status]
        )}
        title={status === "listening" ? "Stop listening" : "Voice command (English / Hindi)"}
      >
        {status === "listening" ? <MicOff size={24} /> : <Mic size={24} />}
      </button>

      {show && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center pb-28 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className={cn("inline-block h-3 w-3 rounded-full", statusColor[status])} />
                <span className="text-sm font-medium text-[var(--text-muted)]">{statusLabel[status]}</span>
                <span className="rounded bg-[var(--border)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-faint)]">EN · HI</span>
              </div>
              <button onClick={() => { stop(); setShow(false); }} className="text-[var(--text-faint)] hover:text-[var(--text)]"><X size={18} /></button>
            </div>

            {transcript && <p className="text-base text-[var(--text)] mb-2">&ldquo;{transcript}&rdquo;</p>}
            {feedback && <p className={cn("text-sm", status === "error" ? "text-red-500" : "text-[var(--color-teal)]")}>{feedback}</p>}

            {status === "listening" && !transcript && (
              <div className="space-y-1.5 text-sm text-[var(--text-muted)]">
                <p className="font-medium text-[var(--text)]">Try saying:</p>
                <div className="grid grid-cols-2 gap-1 text-xs">
                  <span>&ldquo;Search stock paracetamol&rdquo;</span>
                  <span>&ldquo;paracetamol खोजो&rdquo;</span>
                  <span>&ldquo;Create invoice&rdquo;</span>
                  <span>&ldquo;नया invoice बनाओ&rdquo;</span>
                  <span>&ldquo;Open dashboard&rdquo;</span>
                  <span>&ldquo;dashboard दिखाओ&rdquo;</span>
                  <span>&ldquo;New bill&rdquo;</span>
                  <span>&ldquo;नया बिल बनाओ&rdquo;</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
