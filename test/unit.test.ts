import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyse } from "../src/detector.ts";
import { cleanLab, normUnit } from "../src/labs.ts";
import { analyseLogs } from "../src/state.ts";
import { demoState } from "../src/demo.ts";
import T from "../public/i18n.js";

for (const c of JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8")))
  test(`detector matches Python: ${c.name}`, () => {
    const got: any = analyse(c.values, c.floors);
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
  assert.equal(normUnit("× 10⁹ / L"), "x10^9/l");
});
test("misread values are flagged, not silently accepted", () => {
  assert.deepEqual(lab({ code: "K", name: "K", value: 41, unit: "mmol/L" })!.warnings, ["implausible"]);
  assert.deepEqual(lab({ code: "BUN", name: "BUN", value: 9, unit: "mmol/L", ref_low: 5, ref_high: 12, flag: "high" })!.warnings, ["flag"]);
  assert.deepEqual(lab({ code: "CREA", name: "Crea", value: 150, unit: "furlongs" })!.warnings, ["unit"]);
  assert.equal(lab({ code: "K", name: "K", value: "4,1", unit: "mmol/L" }), null);
  assert.equal(lab({ code: "K", name: "K", value: null, unit: "mmol/L" }), null);
});
test("zero intake counts, missing intake does not", () => {
  const l = (i: number, kcal: number | null) => ({ date: `2026-01-${String(i + 1).padStart(2, "0")}`, weight_kg: null, kcal, meals: [], note: "", tags: [] });
  const a = analyseLogs([...Array.from({ length: 15 }, (_, i) => l(i, 220 + (i % 3) * 5)), l(15, null), l(16, 0)], {});
  assert.equal(a.kcal.n, 16); assert.equal(a.kcal.status, "soft_check"); assert.equal(a.weight.status, "collecting");
});
test("demo shows a real detection and works on any date", () => {
  for (const d of ["2026-12-23", "2027-03-01"]) { const s = demoState(d); assert.equal(s.analysis.weight.status, "trend_down"); assert.ok(s.analysis.weight.onset_date! < d); assert.ok(s.reports.every((r) => r.results.every((x) => !x.warnings.length))); }
});
test("both languages have the same strings", () => assert.deepEqual(Object.keys(T.en).sort(), Object.keys(T.zh).sort()));
