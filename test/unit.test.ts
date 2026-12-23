import { readFace } from "../src/gemini.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { photoSigns, taps, weight, type Comparison, type Verdict, faceLevel, faceScore, markFaces } from "../src/detector.ts";
import { cleanLab, doubts, normUnit } from "../src/labs.ts";
import { analyseLogs } from "../src/state.ts";
import { demoState } from "../src/demo.ts";
import T from "../public/i18n.js";
// @ts-ignore plain JavaScript module
import { comment } from "../public/comment.js";

for (const c of JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8")))
  test(`detector matches Python: ${c.kind} ${c.name}`, () => {
    const got: any = c.kind === "weight" ? weight(c.values, c.scale) : taps(c.values);
    for (const [k, v] of Object.entries<any>(c.expected)) {
      if (Array.isArray(v)) v.forEach((x, i) => assert.ok(Math.abs(x - got[k][i]) < 1e-9));
      else if (typeof v === "number") assert.ok(Math.abs(v - got[k]) < 1e-9, `${k}: ${v} vs ${got[k]}`);
      else assert.equal(got[k], v, k);
    }
  });

const lab = (o: object) => cleanLab({ code: "", name: "", qualifier: "", unit: "", ref_low: null, ref_high: null, ...o });
test("mg/dL and SI results become comparable", () => {
  assert.equal(lab({ name: "Creatinine", value: 2.0, unit: "mg/dL" })!.value_si, 176.84);
  assert.equal(lab({ name: "CRE", value: 177, unit: "μmol/L" })!.value_si, 177);
  const bun = lab({ name: "BUN", value: 28, unit: "mg/dl", ref_low: 16, ref_high: 36 })!;
  assert.equal(bun.value_si, 9.996); assert.equal(bun.ref_high_si, 12.852);
  assert.equal(lab({ name: "PCV", value: 35, unit: "%" })!.value_si, 0.35);
  for (const u of ["× 10⁹ / L", "x109/L", "x10^9/L", "x10e9/L"]) assert.equal(normUnit(u), "x10^9/l");
  assert.equal(normUnit("x1012/L"), "x10^12/l"); assert.equal(normUnit("10*3/uL"), "10^3/ul");
  assert.equal(lab({ name: "RBC", value: 9.1, unit: "x1012/L" })!.value_si, 9.1); assert.equal(lab({ name: "WBC", value: 7.2, unit: "x109/L" })!.value_si, 7.2);
});
test("misread values are flagged, not silently accepted", () => {
  assert.deepEqual(lab({ code: "K", name: "K", value: 41, unit: "mmol/L" })!.warnings, ["implausible"]);
  assert.deepEqual(lab({ code: "BUN", name: "BUN", value: 9, unit: "mmol/L", ref_low: 5, ref_high: 12, flag: "high" })!.warnings, ["flag"]);
  assert.deepEqual(lab({ code: "CREA", name: "Crea", value: 150, unit: "furlongs" })!.warnings, ["unit"]);
  assert.equal(lab({ code: "K", name: "K", value: "4,1", unit: "mmol/L" }), null);
  assert.equal(lab({ code: "K", name: "K", value: null, unit: "mmol/L" }), null);
});
test("days without a record are skipped, not read as normal", () => {
  const l = (i: number, appetite: number | null) => ({ date: `2026-01-${String(i + 1).padStart(2, "0")}`, weight_kg: null, appetite, activity: null, note: "", tags: [] });
  const a = analyseLogs([1, null, 1, null, null, 1, 0].map((v, i) => l(i, v)), {});
  assert.equal(a.appetite.n, 4); assert.equal(a.appetite.status, "trend_down"); assert.equal(a.weight.status, "collecting"); assert.equal(a.activity.status, "collecting");
});
test("a photo sign needs repeated evidence from comparable photos", () => {
  const c = (thinner: Verdict, comparable = true): Comparison => ({ ref_id: "r", ref_date: "2026-01-01", comparable, evidence: "", signs: { thinner, rougher_coat: "same", narrower_eyes: "unknown", more_hunched: "before" } });
  const thin = (x: Comparison[]) => photoSigns(x)[0];
  assert.equal(thin([c("now")]).flagged, false);
  assert.equal(thin([c("now"), c("now"), c("now", false)]).flagged, false);
  assert.deepEqual(thin([c("same"), c("now"), c("same"), c("now"), c("now")]), { sign: "thinner", hits: 3, of: 5, flagged: true });
  assert.equal(thin([c("now"), c("now"), c("now"), ...Array(5).fill(c("same"))]).flagged, false);
});
test("demo shows a real detection and works on any date", () => {
  for (const d of ["2026-12-23", "2027-03-01"]) { const s = demoState(d); assert.equal(s.analysis.weight.status, "trend_down"); assert.ok(s.analysis.weight.onset_date! < d); assert.equal(s.photo_signs[0].flagged, true); assert.ok(s.reports.every((r) => r.results.every((x) => !x.warnings.length))); }
});
test("both languages have the same strings", () => assert.deepEqual(Object.keys(T.en).sort(), Object.keys(T.zh).sort()));
test("only results in doubt need a person", () => {
  const r = (name: string, value: number, unit: string, lo: number | null = null, hi: number | null = null) => lab({ name, value, unit, ref_low: lo, ref_high: hi })!;
  const a = [r("CREA", 158, "umol/L", 71, 212), r("BUN", 13.9, "mmol/L", 5.7, 12.9), r("K", 4.1, "mmol/L", 3.5, 5.8)];
  assert.deepEqual(doubts(a, a, { CREA: 150 }), { perRow: [[], ["outside"], []], missed: [] });
  const b = [r("Creatinine", 153, "μmol/L", 71, 212), a[1], r("ALT", 30, "U/L")];
  assert.deepEqual(doubts(a, b, { K: 1.9 }), { perRow: [["disagree"], ["outside"], ["disagree", "jump"]], missed: ["ALT"] });
});
const rep = (report_date: string, rows: [string, number, string, number | null, number | null][], clinic = "A") => ({ report_date, clinic, results: rows.map(([name, value, unit, lo, hi]) => lab({ name, value, unit, ref_low: lo, ref_high: hi })) });
test("blood-test notes group related values and rank them", () => {
  const c = comment([rep("2026-12-08", [["RBC", 11.4, "x1012/L", 5, 10], ["Haemoglobin", 184, "g/L", 80, 150], ["Haematocrit", 0.62, "L/L", 0.24, 0.45], ["WBC", 7.2, "x109/L", 5.5, 19.5]]), rep("2026-12-08", [["Potassium", 3.4, "mmol/L", 3.5, 5.8]])]);
  assert.equal(c.outside, 4); assert.equal(c.total, 5);
  assert.deepEqual(c.items.map((i: any) => [i.level, i.values.length]), [["soon", 3], ["ask", 1]]);
  assert.match(c.items[0].zh, /脫水/); assert.match(c.items[0].q, /0\.62 L\/L \(ref 0\.24-0\.45\)/);
});
test("notes: normal results, lone BUN, in-range drift across clinics", () => {
  const base: any = ["Creatinine", 150, "umol/L", 71, 212];
  assert.deepEqual(comment([rep("2026-07-22", [base])]).items, []);
  assert.match(comment([rep("2026-07-22", [base, ["BUN", 14, "mmol/L", 5.7, 12.9]])]).items[0].en, /creatinine is not/);
  const d = comment([rep("2026-07-22", [["Creatinine", 200, "umol/L", 71, 212]]), rep("2026-02-02", [["Creatinine", 1.7, "mg/dL", 0.8, 2.4]], "B")]);
  assert.equal(d.outside, 0); assert.equal(d.items[0].level, "note"); assert.match(d.items[0].en, /\+33%.*different clinics/);
  assert.equal(comment([]), null);
});
test("a reticulocyte percentage is not mixed with the absolute count", () => {
  assert.equal(lab({ name: "Absolute Retic", value: 11.4, unit: "x109/L" })!.code, "RETIC"); assert.equal(lab({ code: "RETIC", name: "Retic", value: 0.4, unit: "%" })!.code, "OTHER");
});
test("the vet's comments lead; only gaps and contradictions are raised", () => {
  const info = (mentions: [string, string][], nothing_else = false) => ({ has_interpretation: true, author: "", original: "x", en: "x", zh: "x", mentions: mentions.map(([code, says]) => ({ code, name: code, says })), nothing_else, follow_ups: [], remarks: "", remarks_zh: "" });
  // Shape of a real pathology report: one file for blood cells, one for chemistry.
  const cells = rep("2026-12-08", [["RBC", 11.4, "x1012/L", 5, 10], ["Haematocrit", 0.62, "L/L", 0.24, 0.45], ["Absolute Retic", 11.4, "x109/L", 19, 107]]), chem = rep("2026-12-08", [["Creatinine", 183, "umol/L", 70, 159], ["Phosphate", 1.17, "mmol/L", 1.3, 2.8], ["Potassium", 3.3, "mmol/L", 3.5, 5]]);
  const run = (a: object, b: object) => comment([{ ...cells, ...a }, { ...chem, ...b }]).vet, missed = (v: any) => v.missed.flatMap((i: any) => i.values.map((x: any) => x.code));
  assert.equal(run({}, {}).known, false);
  const cellsSaid = { vet_info: info([["HCT", "high"]], true) };
  assert.deepEqual(missed(run(cellsSaid, { vet_info: info([["CREA", "high"], ["PHOS", "low"]]) })), ["K"]);
  assert.deepEqual(missed(run(cellsSaid, {})), ["CREA", "PHOS", "K"]); // "nothing else" on one file does not cover the other
  assert.deepEqual(missed(run(cellsSaid, { vet_note: "all fine", vet_note_info: info([], true) })), []);
  assert.equal(run(cellsSaid, { vet_note: "not compared yet", vet_note_info: null }).known, false);
  const wrong = run(cellsSaid, { vet_info: info([["CREA", "normal"], ["PHOS", "low"], ["K", "low"]]) });
  assert.deepEqual(missed(wrong), []); assert.deepEqual(wrong.conflicts.map((c: any) => [c.x.code, c.says, c.is]), [["CREA", "normal", "high"]]);
});
test("face scores: hidden parts, the published cut-off, and the three levels", () => {
  const f = (...v: (number | null)[]) => faceScore(Object.fromEntries(["ears", "eyes", "muzzle", "whiskers", "head"].map((k, i) => [k, v[i]])))!;
  assert.deepEqual([f(1, 1, 1, 1, 0).sum, f(1, 1, 1, 1, 0).max, f(1, 1, 1, 1, 0).high, f(1, 1, 1, 0, 0).high], [4, 10, true, false]);
  assert.deepEqual([f(1, 1, 1, null, null).max, f(1, 1, 1, null, null).high, f(1, 1, 1, null, 0).high], [6, true, false]); // 3/6 yes, 3/8 = 0.375 no
  assert.equal(f(2, 2, null, null, null), null); assert.equal(faceScore({ ears: 3, eyes: "1", muzzle: 1, whiskers: 1, head: 9 }), null);
  const calm = f(0, 0, 0, 0, 0), two = f(1, 1, 0, 0, 0), three = f(1, 1, 1, 0, 0);
  assert.deepEqual([faceLevel(f(1, 1, 1, 1, 0), []), faceLevel(three, []), faceLevel(two, []), faceLevel(three, [], true)], ["high", "low", "low", "low"]);
  assert.equal(faceLevel(two, Array(5).fill(calm)), "watch"); assert.equal(faceLevel(two, Array(5).fill(two)), "low");
  const [fixed, body] = markFaces([{ kind: "face", observation: { face: calm }, owner_face: f(2, 2, 1, 0, 0) }, { kind: "cat", observation: {}, owner_face: null }]);
  assert.deepEqual([fixed.face!.sum, fixed.level, body.face], [5, "high", null]); // a correction replaces the model's score
});
test("another AI is used first when set up, and Gemini takes over when it fails", async () => {
  const real = globalThis.fetch, calls: { url: string; body: any }[] = [], seen = { face_visible: true, image_quality: "good", doing: "awake", ears: "1", eyes: "0", muzzle: "0", whiskers: "0", head: "0", description: "x" };
  let broken = false;
  globalThis.fetch = (async (url: any, init: any) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    if (String(url).includes("/chat/completions")) return broken ? new Response("busy", { status: 503 }) : Response.json({ choices: [{ message: { content: JSON.stringify(seen) } }] });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ...seen, ears: "2" }) }] } }] });
  }) as typeof fetch;
  try {
    const photo = { mime: "image/jpeg", bytes: new Uint8Array([255, 216]).buffer }, env = { GEMINI_API_KEY: "g", GEMINI_MODEL: "m1", OTHER_AI_KEY: "k", OTHER_AI_MODEL: "x/y" } as any;
    assert.equal((await readFace(env, photo, "zh")).face!.sum, 1);
    assert.equal(calls.length, 1); assert.equal(calls[0].body.model, "x/y"); assert.equal(calls[0].body.response_format.json_schema.schema.additionalProperties, false);
    broken = true; assert.equal((await readFace(env, photo, "zh")).face!.sum, 2); assert.equal(calls.length, 3);
    calls.length = 0; await readFace({ ...env, OTHER_AI_KEY: undefined }, photo, "zh"); assert.ok(calls.every((c) => !c.url.includes("/chat/")));
  } finally { globalThis.fetch = real; }
});
