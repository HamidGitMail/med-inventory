import "server-only";

import type { BillImageInput } from "@/lib/bill-image-types";

/** Maximum number of images accepted for a single extraction. */
export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export class VisionError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = "VisionError";
  }
}

type Provider = "gemini" | "groq" | "openai-compatible";

function resolveProvider(): {
  name: Provider;
  apiKey: string;
  model: string;
  baseUrl?: string;
} {
  const selected = (process.env.BILL_IMAGE_PROVIDER ?? "").trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const groqKey = process.env.GROQ_API_KEY?.trim() ?? "";
  const customKey = process.env.VISION_API_KEY?.trim() ?? "";
  const customUrl = process.env.VISION_BASE_URL?.trim() ?? "";

  if (selected === "gemini" || (!selected && geminiKey)) {
    if (!geminiKey) {
      throw new VisionError(
        "Image extraction needs GEMINI_API_KEY in .env. Get a free key at aistudio.google.com/api-keys.",
        503,
      );
    }
    return {
      name: "gemini",
      apiKey: geminiKey,
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    };
  }
  if (selected === "groq" || (!selected && groqKey)) {
    if (!groqKey) {
      throw new VisionError(
        "Image extraction needs GROQ_API_KEY in .env. Get a free key at console.groq.com/keys.",
        503,
      );
    }
    return {
      name: "groq",
      apiKey: groqKey,
      model: process.env.GROQ_MODEL?.trim() || "qwen/qwen3.8-27b",
    };
  }
  if (selected === "openai-compatible" || (!selected && customKey && customUrl)) {
    if (!customKey || !customUrl) {
      throw new VisionError(
        "Image extraction needs VISION_API_KEY and VISION_BASE_URL in .env.",
        503,
      );
    }
    return {
      name: "openai-compatible",
      apiKey: customKey,
      model: process.env.VISION_MODEL?.trim() || "qwen/qwen3.8-27b",
      baseUrl: customUrl.replace(/\/+$/, ""),
    };
  }
  if (selected) {
    throw new VisionError(
      `Unknown BILL_IMAGE_PROVIDER "${selected}". Use gemini, groq, or openai-compatible.`,
      503,
    );
  }
  throw new VisionError(
    "Image extraction is not configured. Add GEMINI_API_KEY (free at aistudio.google.com/api-keys) or GROQ_API_KEY (free at console.groq.com/keys) to .env.",
    503,
  );
}

export function validateImages(images: BillImageInput[], max = MAX_IMAGES) {
  if (images.length === 0 || images.length > max) {
    throw new VisionError(`Upload between 1 and ${max} images.`);
  }
  for (const image of images) {
    if (!ALLOWED_IMAGE_TYPES.has(image.mimeType)) {
      throw new VisionError("Only JPG, PNG, WebP and GIF images are supported.");
    }
    if (image.bytes.length === 0 || image.bytes.length > MAX_IMAGE_BYTES) {
      throw new VisionError("Each image must be under 8 MB.");
    }
  }
}

export function asText(value: unknown, max = 200): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

export function asPack(value: unknown): string {
  const raw = asText(value, 40).replace(/[^0-9x*×]/gi, " ").trim();
  const m = /(\d{1,4})\s*[x*×]\s*(\d{1,4})/i.exec(raw);
  return m ? `${Number(m[1])}*${Number(m[2])}` : "1*1";
}

function parseModelJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  const json = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  try {
    return JSON.parse(json);
  } catch {
    throw new VisionError("The image reader returned an unreadable response. Try again with clearer photos.", 502);
  }
}

async function friendlyHttpError(response: Response, provider: Provider): Promise<VisionError> {
  let detail = "";
  try {
    const body = (await response.json()) as { error?: { message?: string }; message?: string };
    detail = body.error?.message ?? body.message ?? "";
  } catch {
    // Non-JSON error body; fall back to the generic message.
  }
  if (response.status === 401 || response.status === 403) {
    return new VisionError("The vision API key was rejected. Check the key in .env.", 502);
  }
  if (response.status === 429) {
    return new VisionError(
      provider === "groq"
        ? "The free vision API rate limit was reached. Wait a minute and try again."
        : "The vision API rate limit was reached. Wait a moment and try again.",
      429,
    );
  }
  if (response.status === 400 || response.status === 404) {
    return new VisionError(
      `Vision API rejected the request${detail ? `: ${detail.slice(0, 220)}` : ". Check the configured model in .env."}`,
      502,
    );
  }
  return new VisionError("The vision service could not read the images. Please try again.", 502);
}

async function callGemini(
  provider: { apiKey: string; model: string },
  prompt: string,
  images: BillImageInput[],
): Promise<unknown> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(provider.model)}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": provider.apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            ...images.map((image) => ({
              inline_data: {
                mime_type: image.mimeType,
                data: Buffer.from(image.bytes).toString("base64"),
              },
            })),
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        maxOutputTokens: 8192,
      },
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) throw await friendlyHttpError(response, "gemini");
  const body = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    error?: { message?: string };
  };
  if (body.error?.message) {
    throw new VisionError(`Vision API error: ${body.error.message}`, 502);
  }
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) throw new VisionError("No text could be read from these images.", 502);
  return parseModelJson(text);
}

async function callOpenAiCompatible(
  provider: { apiKey: string; model: string; baseUrl?: string },
  prompt: string,
  images: BillImageInput[],
  name: "groq" | "openai-compatible",
): Promise<unknown> {
  const url = name === "groq"
    ? "https://api.groq.com/openai/v1/chat/completions"
    : `${provider.baseUrl}/chat/completions`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            ...images.map((image) => ({
              type: "image_url",
              image_url: {
                url: `data:${image.mimeType};base64,${Buffer.from(image.bytes).toString("base64")}`,
              },
            })),
          ],
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0,
      max_completion_tokens: 4096,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) throw await friendlyHttpError(response, name);
  const body = (await response.json()) as {
    choices?: { message?: { content?: string | null } }[];
    error?: { message?: string };
  };
  if (body.error?.message) {
    throw new VisionError(`Vision API error: ${body.error.message}`, 502);
  }
  const text = body.choices?.[0]?.message?.content ?? "";
  if (!text) throw new VisionError("No text could be read from these images.", 502);
  return parseModelJson(text);
}

/** Sends 1–2 validated images and a prompt to the configured free/low-cost vision provider. */
export async function callVision(
  images: BillImageInput[],
  prompt: string,
): Promise<{ raw: unknown; provider: string }> {
  validateImages(images);
  const config = resolveProvider();
  let raw: unknown;
  try {
    raw = config.name === "gemini"
      ? await callGemini(config, prompt, images)
      : await callOpenAiCompatible(config, prompt, images, config.name);
  } catch (error) {
    if (error instanceof VisionError) throw error;
    throw new VisionError("Could not reach the vision service. Check your connection and try again.", 502);
  }
  return { raw, provider: config.model };
}
