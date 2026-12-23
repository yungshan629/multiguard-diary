// Blood-test normalisation. Clinics report in different units (Taiwan: mg/dL, NZ: SI),
// so every result is converted before it is compared or plotted.
interface Analyte { si: string; factors: Record<string, number>; plausible: [number, number]; aliases: string[] }
const conc = (mgdl: number): Record<string, number> => ({ "mmol/l": 1, "mg/dl": mgdl });
const same = { "mmol/l": 1, "meq/l": 1 };
const gl = { "g/l": 1, "g/dl": 10 };
const ul = { "u/l": 1, "iu/l": 1 };
const cells = { "10^9/l": 1, "x10^9/l": 1, "10^3/ul": 1, "x10^3/ul": 1, "k/ul": 1 };

// `plausible` only catches misreads such as a lost decimal point. It is not a reference range.
export const ANALYTES: Record<string, Analyte> = {
  CREA: { si: "µmol/L", factors: { "umol/l": 1, "mg/dl": 88.42 }, plausible: [15, 2500], aliases: ["creatinine", "cre", "creat", "cr"] },
  BUN: { si: "mmol/L", factors: conc(0.357), plausible: [1, 120], aliases: ["urea", "blood urea nitrogen", "urea nitrogen"] },
  SDMA: { si: "µg/dL", factors: { "ug/dl": 1 }, plausible: [1, 150], aliases: [] },
  PHOS: { si: "mmol/L", factors: conc(0.3229), plausible: [0.2, 8], aliases: ["phosphate", "phosphorus", "p", "ip"] },
  K: { si: "mmol/L", factors: same, plausible: [1.5, 10], aliases: ["potassium"] },
  NA: { si: "mmol/L", factors: same, plausible: [100, 200], aliases: ["sodium"] },
  CA: { si: "mmol/L", factors: conc(0.2495), plausible: [0.8, 5], aliases: ["calcium", "total calcium"] },
  ALB: { si: "g/L", factors: gl, plausible: [8, 70], aliases: ["albumin"] },
  GLOB: { si: "g/L", factors: gl, plausible: [10, 120], aliases: ["globulin"] },
  TP: { si: "g/L", factors: gl, plausible: [25, 150], aliases: ["total protein"] },
  ALT: { si: "U/L", factors: ul, plausible: [2, 8000], aliases: ["gpt", "sgpt"] },
  ALP: { si: "U/L", factors: ul, plausible: [2, 5000], aliases: ["alkp", "alkaline phosphatase"] },
  AST: { si: "U/L", factors: ul, plausible: [2, 8000], aliases: ["got", "sgot"] },
  GGT: { si: "U/L", factors: ul, plausible: [0, 500], aliases: [] },
  AMY: { si: "U/L", factors: ul, plausible: [50, 9000], aliases: ["amyl", "amylase"] },
  TBIL: { si: "µmol/L", factors: { "umol/l": 1, "mg/dl": 17.1 }, plausible: [0, 700], aliases: ["total bilirubin", "bilirubin"] },
  GLU: { si: "mmol/L", factors: conc(0.0555), plausible: [1, 50], aliases: ["glucose"] },
  CHOL: { si: "mmol/L", factors: conc(0.02586), plausible: [0.5, 25], aliases: ["cholesterol"] },
  T4: { si: "nmol/L", factors: { "nmol/l": 1, "ug/dl": 12.87 }, plausible: [2, 400], aliases: ["tt4", "total t4", "thyroxine"] },
  HCT: { si: "L/L", factors: { "l/l": 1, "%": 0.01 }, plausible: [0.05, 0.75], aliases: ["haematocrit", "hematocrit", "pcv"] },
  HGB: { si: "g/L", factors: gl, plausible: [15, 250], aliases: ["haemoglobin", "hemoglobin", "hb"] },
  RBC: { si: "10¹²/L", factors: { "10^12/l": 1, "x10^12/l": 1, "10^6/ul": 1, "x10^6/ul": 1, "m/ul": 1 }, plausible: [0.5, 18], aliases: ["red blood cells"] },
  WBC: { si: "10⁹/L", factors: cells, plausible: [0.1, 200], aliases: ["white blood cells"] },
  RETIC: { si: "10⁹/L", factors: cells, plausible: [0, 1500], aliases: ["absolute retic", "abs retic", "absolute reticulocytes", "reticulocytes absolute", "reticulocyte count"] },
  PLT: { si: "10⁹/L", factors: cells, plausible: [1, 2000], aliases: ["platelets"] },
};
export const CODES = [...Object.keys(ANALYTES), "OTHER"];

export const normUnit = (u: string) => u.trim().toLowerCase()
  .replace(/[µμ]/g, "u").replace(/\s+/g, "").replace(/×/g, "x").replace(/\*/g, "x")
  .replace(/⁹/g, "^9").replace(/³/g, "^3").replace(/⁶/g, "^6").replace(/¹²/g, "^12").replace(/^mcg/, "ug")
  // Superscripts are often lost or written another way: x109/L, x1012/L, 10e9/L.
  .replace(/^(x?)10(?:e|\^|x)?(12|9|6|3)(?=\/)/, "$110^$2");

export function toCode(code: string, name: string): string {
  if (ANALYTES[code]) return code;
  const n = name.trim().toLowerCase();
  for (const [c, a] of Object.entries(ANALYTES)) if (c.toLowerCase() === n || a.aliases.includes(n)) return c;
  return "OTHER";
}

export interface LabInput { code: string; name: string; qualifier: string; value: number; unit: string; ref_low: number | null; ref_high: number | null; flag?: string }
export interface LabRow extends LabInput { value_si: number | null; unit_si: string | null; ref_low_si: number | null; ref_high_si: number | null; warnings: string[] }

const round = (x: number) => Number(x.toPrecision(5));
const num = (x: unknown): number | null => {
  if (x === null || x === undefined || x === "") return null;
  const v = typeof x === "number" ? x : Number(x);
  return Number.isFinite(v) ? v : null;
};
const str = (x: unknown, max: number) => (typeof x === "string" ? x : "").trim().slice(0, max);

/** Cleans one result. Returns null when there is no usable number. */
export function cleanLab(raw: Record<string, unknown>): LabRow | null {
  const value = num(raw.value), name = str(raw.name, 60);
  if (value === null || value < 0 || !name) return null;
  const unit = str(raw.unit, 20), found = toCode(str(raw.code, 10).toUpperCase(), name);
  const code = found === "RETIC" && normUnit(unit) === "%" ? "OTHER" : found; // a percentage is a different measure
  const ref_low = num(raw.ref_low), ref_high = num(raw.ref_high);
  const q = str(raw.qualifier, 1), flag = str(raw.flag, 10).toLowerCase();
  const a = ANALYTES[code], f = a?.factors[normUnit(unit)];
  const si = (v: number | null) => (v === null || f === undefined ? null : round(v * f));
  const warnings: string[] = [];
  if (a && f === undefined) warnings.push("unit");
  const v = si(value);
  if (a && v !== null && (v < a.plausible[0] || v > a.plausible[1])) warnings.push("implausible");
  if (ref_low !== null && ref_high !== null && ref_low > ref_high) warnings.push("range");
  // The printed H/L flag is an independent check on the number and range that were read.
  const seen = ref_high !== null && value > ref_high ? "high" : ref_low !== null && value < ref_low ? "low" : "normal";
  if ((flag === "high" || flag === "low") && (ref_low !== null || ref_high !== null) && flag !== seen) warnings.push("flag");
  return { code, name, qualifier: q === "<" || q === ">" ? q : "", value, unit, ref_low, ref_high, flag,
    value_si: v, unit_si: f === undefined ? null : a.si, ref_low_si: si(ref_low), ref_high_si: si(ref_high), warnings };
}

const sameKey = (r: LabRow) => (r.code === "OTHER" ? r.name.toLowerCase().replace(/\s+/g, "") : r.code);
/**
 * Decides which results a person has to look at. Everything else may be saved without a check.
 * `again` is a second, separate reading of the same file: numbers that look normal but were misread
 * cannot be caught by range checks, only by two readings that disagree.
 * `previous` holds the latest saved SI value per analyte.
 */
export function doubts(rows: LabRow[], again: LabRow[], previous: Record<string, number>) {
  const left = [...again];
  const perRow = rows.map((r) => {
    const w = [...r.warnings], i = left.findIndex((x) => sameKey(x) === sameKey(r)), x = i < 0 ? null : left.splice(i, 1)[0];
    if (!x || x.value !== r.value || x.qualifier !== r.qualifier || normUnit(x.unit) !== normUnit(r.unit) || x.ref_low !== r.ref_low || x.ref_high !== r.ref_high) w.push("disagree");
    if ((r.ref_high !== null && r.value > r.ref_high) || (r.ref_low !== null && r.value < r.ref_low)) w.push("outside");
    const p = previous[r.code];
    if (p && r.value_si !== null && (r.value_si >= 2 * p || r.value_si <= p / 2)) w.push("jump");
    return w;
  });
  return { perRow, missed: left.map((x) => x.name) };
}
