"use client";

import { useCallback, useRef, useState } from "react";
import { CheckCircle, Loader2, Mic, MicOff, Sparkles } from "lucide-react";

import { buttonClasses } from "@/components/ui/button";
import { recognizeVoice, type VoiceController } from "@/lib/voice-recognition";

const DEFAULT_EXAMPLES = [
  "\"customer name Sharma Medical patient name Rahim item name paracetamol qty 10 rate 50 discount 5\"",
  "\"customer name Sharma Medical item name Dolo 650 qty 5 rate 30 and item name Crocin qty 2 rate 15\"",
  "\"ग्राहक Sharma Medical मरीज Rahim दवाई paracetamol मात्रा 10 रेट 50 छूट 5\"",
];

/** In-form dictation control: speaks once, parses the utterance and applies it to the open form. */
export function VoiceFormFill<T>({
  parse,
  onApply,
  title = "Fill from voice",
  description = "Say each field name and its value — customer name, patient name, item name, qty, rate, discount — in English or Hindi. Misspelled or phonetic names are matched; every field stays editable before saving.",
  label = "Speak details",
  examples = DEFAULT_EXAMPLES,
  guide,
}: {
  parse: (text: string) => T;
  onApply: (parsed: T) => string;
  title?: string;
  description?: string;
  label?: string;
  examples?: string[];
  guide?: string;
}) {
  const [status, setStatus] = useState<"idle" | "connecting" | "listening" | "processing">("idle");
  const [transcript, setTranscript] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const countdownRef = useRef<ReturnType<typeof setInterval>>(undefined);
  const [countdown, setCountdown] = useState(0);
  const lastSpeechRef = useRef(0);
  const voiceCtrlRef = useRef<VoiceController | null>(null);

  const startCountdown = useCallback(() => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    lastSpeechRef.current = Date.now();
    countdownRef.current = setInterval(() => {
      const left = Math.max(0, 10 - Math.floor((Date.now() - lastSpeechRef.current) / 1000));
      setCountdown(left);
      if (left === 0 && countdownRef.current) clearInterval(countdownRef.current);
    }, 500);
  }, []);

  async function listen() {
    if (status !== "idle") return;
    setStatus("connecting");
    setTranscript("");
    setFeedback("");
    setError("");
    setCountdown(10);
    try {
      const text = await recognizeVoice({
        onPartial: (t) => {
          setTranscript(t);
          lastSpeechRef.current = Date.now();
        },
        onStatusChange: (s) => {
          setStatus(s);
          if (s === "listening") startCountdown();
        },
        controller: (ctrl) => { voiceCtrlRef.current = ctrl; },
      });
      if (countdownRef.current) clearInterval(countdownRef.current);
      setTranscript(text);
      const parsed = parse(text);
      const message = onApply(parsed);
      setFeedback(message || "Done — review the filled fields before saving.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Voice recognition failed.";
      setError(
        message.includes("Azure Speech not configured")
          ? "Voice recognition is not configured. Add AZURE_SPEECH_KEY (and AZURE_SPEECH_REGION) to .env, then restart."
          : message,
      );
    } finally {
      if (countdownRef.current) clearInterval(countdownRef.current);
      setStatus("idle");
    }
  }

  return (
    <div
      className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5"
      data-guide={guide}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="rounded-lg bg-[var(--color-teal)]/10 p-2 text-[var(--color-teal)]">
            <Mic size={17} />
          </span>
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{description}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {status === "listening" && (
            <button
              type="button"
              className={buttonClasses("primary", "px-3 py-1.5 text-xs")}
              onClick={() => voiceCtrlRef.current?.stop()}
            >
              <CheckCircle size={14} />
              Process now
            </button>
          )}
          <button
            type="button"
            className={buttonClasses(status === "listening" ? "danger" : "primary", "px-3 py-1.5 text-xs")}
            disabled={status === "connecting" || status === "processing"}
            onClick={listen}
          >
            {status === "connecting" || status === "processing" ? (
              <Loader2 size={14} className="animate-spin" />
            ) : status === "listening" ? (
              <MicOff size={14} />
            ) : (
              <Sparkles size={14} />
            )}
            {status === "connecting" ? "Connecting…" : status === "listening" ? `Listening… (${countdown}s)` : status === "processing" ? "Processing…" : label}
          </button>
        </div>
      </div>

      {transcript ? (
        <p className="mt-2.5 text-xs text-[var(--text-muted)]">
          Heard: <span className="font-medium text-[var(--text)]">&ldquo;{transcript}&rdquo;</span>
        </p>
      ) : null}
      {feedback ? (
        <p role="status" className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {feedback}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : null}
      {status === "listening" && transcript ? (
        <p className="mt-1.5 text-[11px] text-[var(--text-faint)]">Say &ldquo;process invoice&rdquo; or click Process now to stop &amp; fill.</p>
      ) : null}
      {!transcript && !feedback && !error ? (
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
          {examples.map((example) => <span key={example}>{example}</span>)}
        </div>
      ) : null}
    </div>
  );
}
