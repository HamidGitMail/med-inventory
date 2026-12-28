"use client";

const SILENCE_TIMEOUT = 10_000;

const STOP_PHRASES = /\b(process\s+(invoice|bill|it|this|details|order)|done|submit|that'?s\s*(all|it)|बस|प्रोसेस)\b/i;

export type VoiceController = { stop: () => void };

export type VoiceCallbacks = {
  onPartial?: (text: string) => void;
  onStatusChange?: (status: "connecting" | "listening" | "processing") => void;
  controller?: (ctrl: VoiceController) => void;
};

/** Continuous recognition with 10s silence timeout, stop-phrase detection, and manual stop. */
export async function recognizeVoice(cbs?: VoiceCallbacks): Promise<string> {
  cbs?.onStatusChange?.("connecting");

  const res = await fetch("/api/speech-token");
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "Could not start voice recognition.");
  }
  const { token, region } = (await res.json()) as { token: string; region: string };

  const sdk = await import("microsoft-cognitiveservices-speech-sdk");
  const speechConfig = sdk.SpeechConfig.fromAuthorizationToken(token, region);
  const autoDetect = sdk.AutoDetectSourceLanguageConfig.fromLanguages(["en-IN", "hi-IN"]);
  const audioConfig = sdk.AudioConfig.fromDefaultMicrophoneInput();
  const recognizer = sdk.SpeechRecognizer.FromConfig(speechConfig, autoDetect, audioConfig);

  return new Promise<string>((resolve, reject) => {
    const finalParts: string[] = [];
    let currentPartial = "";
    let silenceTimer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    function finish() {
      if (settled) return;
      settled = true;
      if (silenceTimer) clearTimeout(silenceTimer);
      cbs?.onStatusChange?.("processing");
      try { recognizer.stopContinuousRecognitionAsync(); } catch {}
      let text = finalParts.join(" ").trim();
      // Strip the stop phrase from the end so it doesn't pollute parsed data
      text = text.replace(STOP_PHRASES, "").trim();
      try { recognizer.close(); } catch {}
      if (text) resolve(text);
      else reject(new Error("Didn't catch that. Try again."));
    }

    // Expose a manual stop handle to callers
    cbs?.controller?.({ stop: finish });

    function resetSilenceTimer() {
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(finish, SILENCE_TIMEOUT);
    }

    function broadcastPartial() {
      const full = [...finalParts, currentPartial].join(" ").trim();
      if (full) cbs?.onPartial?.(full);
    }

    recognizer.recognizing = (_s: unknown, e: { result?: { text?: string } }) => {
      currentPartial = e.result?.text ?? "";
      broadcastPartial();
      resetSilenceTimer();
    };

    recognizer.recognized = (_s: unknown, e: { result?: { reason?: number; text?: string } }) => {
      const text = (e.result?.text ?? "").trim();
      if (e.result?.reason === sdk.ResultReason.RecognizedSpeech && text) {
        finalParts.push(text);
        currentPartial = "";
        broadcastPartial();
        // Check if the user said a stop phrase
        if (STOP_PHRASES.test(text)) {
          finish();
          return;
        }
      }
      resetSilenceTimer();
    };

    recognizer.canceled = (_s: unknown, e: { errorDetails?: string }) => {
      if (settled) return;
      settled = true;
      if (silenceTimer) clearTimeout(silenceTimer);
      try { recognizer.close(); } catch {}
      const text = finalParts.join(" ").trim();
      if (text) resolve(text);
      else reject(new Error(e.errorDetails || "Voice recognition cancelled."));
    };

    recognizer.sessionStopped = () => {
      if (settled) return;
      settled = true;
      if (silenceTimer) clearTimeout(silenceTimer);
      try { recognizer.close(); } catch {}
      const text = finalParts.join(" ").trim();
      if (text) resolve(text);
      else reject(new Error("Didn't catch that. Try again."));
    };

    recognizer.startContinuousRecognitionAsync(
      () => {
        cbs?.onStatusChange?.("listening");
        resetSilenceTimer();
      },
      (err: string) => {
        try { recognizer.close(); } catch {}
        reject(new Error(err || "Microphone error."));
      },
    );
  });
}

export async function recognizeVoiceOnce(): Promise<string> {
  return recognizeVoice();
}
