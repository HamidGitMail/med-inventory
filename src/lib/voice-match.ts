/** Pronunciation-tolerant matching for dictated field labels, customer names and item names. */

export function normalizeVoiceText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, " ")
    .trim();
}

/** Consonant skeleton that folds common English/Indian transliteration spellings. */
export function voiceSkeleton(value: string): string {
  const cleaned = normalizeVoiceText(value).replace(/\s+/g, "");
  if (!cleaned) return "";
  const folded = cleaned
    .replace(/ph/g, "f")
    .replace(/ck|kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/bh/g, "b")
    .replace(/sh/g, "s")
    .replace(/ch/g, "c")
    .replace(/z/g, "s")
    .replace(/v/g, "w")
    .replace(/y/g, "i");
  const first = folded[0];
  return (first + folded.slice(1).replace(/[aeiou]/g, "")).replace(/(.)\1+/g, "$1");
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        prev[j] + 1,
        next[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = next;
  }
  return prev[b.length];
}

function pairScore(a: string, b: string): number {
  const na = normalizeVoiceText(a);
  const nb = normalizeVoiceText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const sa = voiceSkeleton(a);
  const sb = voiceSkeleton(b);
  if (sa && sb && sa === sb) return 0.97;
  const raw = 1 - editDistance(na, nb) / Math.max(na.length, nb.length);
  const skeleton = sa && sb ? 1 - editDistance(sa, sb) / Math.max(sa.length, sb.length) : 0;
  return Math.max(raw, skeleton * 0.95);
}

/** Token-aware similarity (0..1) that tolerates misheard spellings without swallowing extra words. */
export function voiceSimilarity(a: string, b: string): number {
  const na = normalizeVoiceText(a);
  const nb = normalizeVoiceText(b);
  const sa = voiceSkeleton(a);
  const sb = voiceSkeleton(b);
  const direct = pairScore(a, b) * Math.pow(Math.min(na.length, nb.length) / Math.max(na.length, nb.length), 2);
  const skeletonRaw = sa && sb ? 1 - editDistance(sa, sb) / Math.max(sa.length, sb.length) : 0;
  const skeleton = skeletonRaw * Math.pow(sa && sb ? Math.min(sa.length, sb.length) / Math.max(sa.length, sb.length) : 0, 2) * 0.95;
  const ta = na.split(" ").filter(Boolean);
  const tb = nb.split(" ").filter(Boolean);
  let shared = 0;
  for (const token of ta) {
    if (tb.some((other) => pairScore(token, other) >= 0.78)) shared += 1;
  }
  const tokenScore = ta.length && tb.length ? shared / Math.max(ta.length, tb.length) : 0;
  return Math.max(direct, skeleton, tokenScore);
}

/** Finds the closest candidate by pronunciation, returning null when nothing reaches threshold. */
export function bestVoiceMatch<T>(
  query: string,
  candidates: { value: T; text: string }[],
  threshold = 0.72,
): { value: T; score: number } | null {
  const clean = normalizeVoiceText(query);
  if (clean.length < 3) return null;
  let best: { value: T; score: number } | null = null;
  for (const candidate of candidates) {
    const score = voiceSimilarity(clean, candidate.text);
    if (!best || score > best.score) best = { value: candidate.value, score };
  }
  return best && best.score >= threshold ? best : null;
}
