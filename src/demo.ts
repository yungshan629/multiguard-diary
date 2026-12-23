// Synthetic data for the public demo. The cat, clinics and every number here are invented.
import { analyseLogs, addDays, type Log } from "./state.ts";
import { cleanLab } from "./labs.ts";

function rng(seed: number) {
  const u = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
}

export function demoState(today: string) {
  const g = rng(11), logs: Log[] = [], N = 120, TURN = 64;
  const notes: Record<number, [string, string[]]> = {
    20: ["Slept most of the day, first cold morning.", ["cold"]], 47: ["Builders next door.", ["visitor"]],
    78: ["Left some of the wet food.", []], 92: ["Eating slower than usual.", []], 104: ["Chews on one side only?", []], 117: ["Finished the wet food, left the dry.", []],
  };
  for (let i = 0; i < N; i++) {
    const date = addDays(today, i - N + 1), t = Math.max(0, i - TURN);
    const weight = i % 9 === 5 ? null : Math.round((4.62 - 0.0042 * t + g() * 0.045) * 100) / 100;
    const wet = Math.max(0, Math.round(120 + g() * 11 - t * 0.35)), dry = Math.max(0, Math.round(34 + g() * 4 - t * 0.16));
    const [note, tags] = notes[i] ?? ["", []];
    logs.push({ date, weight_kg: weight, kcal: Math.round(wet * 0.95 + dry * 3.8), note, tags,
      meals: [{ food_id: 1, name: "Wet food", g: wet, kcal100: 95 }, { food_id: 2, name: "Dry food", g: dry, kcal100: 380 }] });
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
  const settings = { cat_name: "Mochi", ref_weight: "4.62" };
  return {
    demo: true, today, settings, logs, foods: [], ai: false,
    photos: [{ id: "demo", date: addDays(today, -3), url: "/demo-cat.svg", error: null, observation: { cat_visible: true, image_quality: "good", posture: "loaf", description: "Tabby cat resting on a blue cushion with paws tucked under. Eyes half open.", note_tags: ["eating_less"] } }],
    reports: [rep(12, "Harbour Vets (invented)", si(188, 12.1, 1.52, 4.0, 41)), rep(118, "Harbour Vets (invented)", si(171, 11.0, 1.44, 4.3, 38)), rep(260, "Clinic A (invented)", old(1.8, 29, 4.3, 4.4, 36)), rep(410, "Clinic A (invented)", old(1.7, 28, 4.1, 4.5, 40))],
    analysis: analyseLogs(logs, settings),
  };
}
