// Port of analysis/detector.py. Change that file first, then run make_golden.py and `npm test`.
export const BASELINE_N = 3, SIGMA = { pet: 0.05, held: 0.1 }, K = 0.5, H = 5, Z_CLIP = 3, CAP = 2 * H;
export const P0 = 0.15, P1 = 0.45, UP = Math.log(P1 / P0), DOWN = Math.log((1 - P1) / (1 - P0)), H_TAP = 3.5, CAP_TAP = 2 * H_TAP;

export type Scale = keyof typeof SIGMA;
export interface Analysis {
  status: "collecting" | "stable" | "trend_down" | "trend_up"; n: number; need?: number;
  mean?: number; sigma?: number; cusum?: number[]; onset?: number | null; alert_at?: number | null;
}

export function weight(values: number[], scale: Scale = "pet"): Analysis {
  const n = values.length;
  if (n < BASELINE_N) return { status: "collecting", n, need: BASELINE_N };
  const mean = values.slice(0, BASELINE_N).reduce((a, b) => a + b, 0) / BASELINE_N, sigma = SIGMA[scale];
  let lo = 0, hi = 0, onset: number | null = null, at: number | null = null;
  const cusum = values.map((x, i) => {
    if (i >= BASELINE_N) {
      const z = Math.max(-Z_CLIP, Math.min(Z_CLIP, (x - mean) / sigma)), prev = lo;
      lo = Math.min(CAP, Math.max(0, lo - z - K));
      hi = Math.min(CAP, Math.max(0, hi + z - K));
      onset = lo === 0 ? null : prev === 0 ? i : onset;
      at = lo > H ? (at ?? i) : null;
    }
    return lo;
  });
  const down = lo > H;
  return { status: down ? "trend_down" : hi > H ? "trend_up" : "stable", n, mean, sigma, cusum, onset: down ? onset : null, alert_at: down ? at : null };
}

/** levels: 0 almost none, 1 less, 2 usual, 3 more. Days without a tap are left out. */
export function taps(levels: number[]): Analysis {
  let s = 0, onset: number | null = null, at: number | null = null;
  const cusum = levels.map((v, i) => {
    const prev = s;
    s = Math.min(CAP_TAP, Math.max(0, s + (v <= 1 ? UP : DOWN)));
    onset = s === 0 ? null : prev === 0 ? i : onset;
    at = s > H_TAP ? (at ?? i) : null;
    return s;
  });
  const down = s > H_TAP;
  return { status: down ? "trend_down" : levels.length < 5 ? "collecting" : "stable", n: levels.length, cusum, onset: down ? onset : null, alert_at: down ? at : null };
}

// --- photos: a change counts only when it keeps showing up -----------------------------
// One comparison is weak evidence (light, angle, fur). A sign is reported when it appears in
// at least 3 of the last 5 comparable photos. This rule is provisional: the model's real
// false-change rate has to be measured on pairs of photos from the same period.
export const SIGNS = ["thinner", "rougher_coat", "narrower_eyes", "more_hunched"] as const;
export type Sign = (typeof SIGNS)[number];
export type Verdict = "now" | "before" | "same" | "unknown";
export interface Comparison { ref_id: string; ref_date: string; comparable: boolean; signs: Record<Sign, Verdict>; evidence: string }
export const PHOTO_WINDOW = 5, PHOTO_HITS = 3;

/** comparisons: oldest first. */
export function photoSigns(comparisons: Comparison[]) {
  const ok = comparisons.filter((c) => c.comparable);
  return SIGNS.map((sign) => {
    const seen = ok.map((c) => c.signs[sign]).filter((v) => v !== "unknown").slice(-PHOTO_WINDOW), hits = seen.filter((v) => v === "now").length;
    return { sign, hits, of: seen.length, flagged: hits >= PHOTO_HITS };
  });
}

/**
 * Feline Grimace Scale: five parts of the face, 0-2 each, divided by the most the visible parts could reach.
 * Above 0.39 the scale's authors advise pain relief (Evangelista et al. 2019). Made for acute pain, scored by people.
 */
export const FACE_PARTS = ["ears", "eyes", "muzzle", "whiskers", "head"] as const;
export type FaceScore = { parts: Record<string, number | null>; sum: number; max: number; high: boolean };
export function faceScore(raw: unknown): FaceScore | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const parts = Object.fromEntries(FACE_PARTS.map((k) => [k, o[k] === 0 || o[k] === 1 || o[k] === 2 ? (o[k] as number) : null])), seen = Object.values(parts).filter((v) => v !== null) as number[];
  if (seen.length < 3) return null; // the original study dropped photos with more than two parts out of sight
  const sum = seen.reduce((a, b) => a + b, 0), max = seen.length * 2;
  return { parts, sum, max, high: sum / max > 0.39 };
}
/**
 * What to tell the owner. The model scores and the owner may correct it. General AI models, Gemini included, score
 * this scale too low (Sci Rep 2025), so its scores get an early "watch" level: from 0.3, or 0.2 above this cat's own usual.
 */
export type FaceLevel = "high" | "watch" | "low";
export function faceLevel(now: FaceScore, earlier: FaceScore[], corrected = false): FaceLevel {
  if (now.high) return "high";
  if (corrected) return "low"; // the owner has looked and decided
  const v = now.sum / now.max, past = earlier.slice(-14).map((f) => f.sum / f.max).sort((a, b) => a - b), usual = past.length >= 5 ? past[past.length >> 1] : null;
  return v >= 0.3 - 1e-9 || (usual !== null && v - usual >= 0.2 - 1e-9) ? "watch" : "low";
}
/** Adds the score in use (the owner's if corrected) and its level to face photos. Expects newest first. */
export function markFaces<P extends { kind: string; observation: any; owner_face: any }>(photos: P[]): (P & { face: FaceScore | null; level: FaceLevel | null })[] {
  const past: FaceScore[] = [];
  return [...photos].reverse().map((p) => {
    const face: FaceScore | null = p.kind === "face" ? p.owner_face ?? p.observation?.face ?? null : null, level = face && faceLevel(face, past, Boolean(p.owner_face));
    if (face) past.push(face);
    return { ...p, face, level };
  }).reverse();
}
