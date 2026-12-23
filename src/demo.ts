// Synthetic data for the public demo. The cat, clinics and every number here are invented.
import { analyseLogs, addDays, type Log } from "./state.ts";
import { cleanLab } from "./labs.ts";
import { faceScore, markFaces, photoSigns, type Verdict } from "./detector.ts";

function rng(seed: number) {
  const u = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { unit: u, gauss: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()) };
}

export function demoState(today: string) {
  const { gauss: g, unit: u } = rng(11), logs: Log[] = [], N = 182, TURN = 84;
  const notes: Record<number, [string, string[]]> = {
    20: ["Slept most of the day, first cold morning.", ["cold"]], 75: ["Builders next door.", ["visitor"]],
    128: ["Left some of the wet food.", []], 149: ["Eating slower than usual.", []], 163: ["Chews on one side only?", []], 178: ["Finished the wet food, left the dry.", []],
  };
  for (let i = 0; i < N; i++) {
    const t = Math.max(0, i - TURN), [note, tags] = notes[i] ?? ["", []];
    const weigh = i % 7 === 6 && i !== 48 && i !== 118;      // about once a week, sometimes forgotten
    const tapped = u() < 0.6 || note !== "", less = u() < (i > 135 ? 0.5 : 0.1), quiet = u() < (i > 150 ? 0.35 : 0.08);
    if (!weigh && !tapped) continue;
    logs.push({ date: addDays(today, i - N + 1), note, tags,
      weight_kg: weigh ? Math.round((4.62 - 0.0034 * t + g() * 0.045) * 100) / 100 : null,
      appetite: tapped ? (less ? 1 : u() < 0.06 ? 3 : 2) : null, activity: tapped ? (quiet ? 1 : 2) : null });
  }
  type R = [string, string, number, string, number, number];
  const old = (cre: number, bun: number, phos: number, k: number, alt: number): R[] => [
    ["CREA", "Creatinine", cre, "mg/dL", 0.8, 2.4], ["BUN", "BUN", bun, "mg/dL", 16, 36], ["PHOS", "Phosphorus", phos, "mg/dL", 3.1, 7.5],
    ["K", "Potassium", k, "mEq/L", 3.5, 5.8], ["ALT", "ALT (GPT)", alt, "U/L", 12, 130]];
  const si = (cre: number, bun: number, phos: number, k: number, alt: number): R[] => [
    ["CREA", "Creatinine", cre, "µmol/L", 71, 212], ["BUN", "Urea", bun, "mmol/L", 5.7, 12.9], ["PHOS", "Phosphate", phos, "mmol/L", 1.0, 2.42],
    ["K", "Potassium", k, "mmol/L", 3.5, 5.8], ["ALT", "ALT", alt, "U/L", 12, 130]];
  const rep = (ago: number, clinic: string, rows: R[]) => ({
    id: `demo-${ago}`, status: "confirmed", report_date: addDays(today, -ago), clinic, has_file: false, error: null,
    results: rows.map(([code, name, value, unit, ref_low, ref_high]) => cleanLab({ code, name, value, unit, ref_low, ref_high })!),
  });
  // The invented vet covers the kidneys but not the potassium, so the demo shows what the comparison is for.
  const latest = { ...rep(12, "Harbour Vets (invented)", si(224, 13.8, 1.61, 3.4, 41)), vet_note: "", vet_note_info: null, vet_info: {
    has_interpretation: true, author: "Dr Example (invented)", original: "Mild azotaemia, which may be pre-renal (dehydration) or renal. Urine specific gravity is needed to tell these apart.",
    en: "Creatinine and urea are mildly raised. This may be from dehydration or from the kidneys. A urine concentration test is needed to tell which.", zh: "Creatinine 和尿素輕微偏高，可能是脫水，也可能是腎臟問題，需要驗尿比重才能分辨。",
    mentions: [{ code: "CREA", name: "Creatinine", says: "high" }, { code: "BUN", name: "Urea", says: "high" }], nothing_else: false, follow_ups: [{ en: "Urine specific gravity", zh: "尿比重" }], remarks: "", remarks_zh: "" } };
  const shot = (ago: number, thin: Verdict | null, description: string) => ({
    id: `p${ago}`, date: addDays(today, -ago), kind: "cat", url: thin === "now" ? "/demo-cat-now.svg" : "/demo-cat.svg", error: null,
    observation: { cat_visible: true, image_quality: "good", view: "side", posture: "loaf", description },
    comparison: thin && { ref_id: "p181", ref_date: addDays(today, -181), comparable: true, evidence: thin === "now" ? "The line from ribs to hips is less full in the new photo than in the reference photo." : "Body outline and coat look alike in both photos.",
      signs: { thinner: thin, rougher_coat: "same" as Verdict, narrower_eyes: "unknown" as Verdict, more_hunched: "same" as Verdict } },
  });
  const photos = [shot(2, "now", "Tabby cat on a blue cushion, paws tucked under."), shot(9, "now", "Tabby cat on a blue cushion, eyes half open."), shot(16, "same", "Tabby cat resting, seen from the side."),
    shot(24, "now", "Tabby cat on a blue cushion."), shot(60, "same", "Tabby cat on a blue cushion, looking to the left."), shot(181, null, "Tabby cat resting on a blue cushion with paws tucked under.")];
  const face = (ago: number, ai: number[], owner: number[] | null) => {
    const f = (v: number[]) => faceScore({ ears: v[0], eyes: v[1], muzzle: v[2], whiskers: v[3], head: v[4] });
    return { id: `f${ago}`, date: addDays(today, -ago), kind: "face", url: "/demo-face.svg", error: null, comparison: null, owner_face: owner && f(owner), observation: { face_visible: true, image_quality: "good", doing: "awake", face: f(ai), description: ai[1] ? "Eyes partly closed, ears slightly apart." : "Ears forward, eyes open." } };
  };
  const faces = [face(0, [0, 0, 0, 0, 0], null), face(1, [0, 0, 0, 0, 0], null), face(3, [1, 1, 0, 1, 0], [1, 1, 0, 0, 0]), face(4, [0, 1, 0, 0, 0], null), face(6, [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]), face(8, [0, 0, 0, 0, 0], null), face(11, [0, 1, 0, 0, 0], null)];
  const settings = { cat_name: "Mochi", ref_weight: "4.62" };
  const all = [...faces, ...photos].sort((a, b) => (a.date < b.date ? 1 : -1));
  return {
    demo: true, today, settings, logs, ai: false, wall: all.map((p) => ({ id: p.id, date: p.date, kind: p.kind, url: p.url, thumb: p.url, description: p.observation.description })),
    look: { pattern: "tabby", base: "#b19a7a", mark: "#5d4c38", light: "#e9dfcc", eye: "#bcc678", nose: "#a8635a", breed_en: "Domestic shorthair", breed_zh: "米克斯（短毛）", ears: "upright" },
    photos: markFaces([...faces, ...photos.map((p) => ({ ...p, owner_face: null }))].sort((a, b) => (a.date < b.date ? 1 : -1))), voice: [], photo_signs: photoSigns([...photos].reverse().flatMap((p) => (p.comparison ? [p.comparison] : []))),
    reports: [latest, rep(118, "Harbour Vets (invented)", si(171, 11.0, 1.44, 4.3, 38)), rep(260, "Clinic A (invented)", old(1.8, 29, 4.3, 4.4, 36)), rep(410, "Clinic A (invented)", old(1.7, 28, 4.1, 4.5, 40))],
    analysis: analyseLogs(logs, settings),
  };
}
