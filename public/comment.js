// Plain-language notes on a blood test, from fixed rules rather than a language model:
// the same numbers always give the same note, and every sentence can be reviewed here.
// General background, not a diagnosis. Reference ranges are the ones printed on the report.
// Checked against: Merck Veterinary Manual (clinical biochemistry), Washington State University
// (understanding lab tests), University of Guelph AHL (interpretation guide), dvm360 (hemogram).

const dirOf = (x) => (x.ref_high != null && x.value > x.ref_high ? 1 : x.ref_low != null && x.value < x.ref_low ? -1 : 0);
/** Far outside the range, not just over the line. Our own cut-off, used only to put items in order. */
const far = (x, up = 1.25, down = 0.8) => (dirOf(x) > 0 ? x.value >= x.ref_high * up : dirOf(x) < 0 && x.value <= x.ref_low * down);
const show = (x) => `${x.name} ${x.qualifier ?? ""}${x.value}${x.unit ? " " + x.unit : ""}`;
const full = (x) => `${show(x)} (ref ${x.ref_low ?? ""}-${x.ref_high ?? ""})`;

/** reports: confirmed ones, newest first. Files with the same date are read together. */
export function comment(reports, { weightFalling = false } = {}) {
  const date = reports[0]?.report_date; if (!date) return null;
  const same = reports.filter((r) => r.report_date === date), now = {}, others = [], before = {}, beforeClinic = {};
  for (const r of same) for (const x of r.results) x.code === "OTHER" ? others.push(x) : (now[x.code] ??= x);
  for (const r of reports) if (r.report_date < date) for (const x of r.results) if (x.code !== "OTHER" && !(x.code in before)) { before[x.code] = x; beforeClinic[x.code] = r.clinic; }
  const items = [], used = new Set(), up = (c) => now[c] && dirOf(now[c]) > 0, down = (c) => now[c] && dirOf(now[c]) < 0;
  const pick = (codes, f) => codes.filter(f).map((c) => (used.add(c), now[c]));
  const add = (xs, level, zh, en, q) => xs.length && items.push({ level, values: xs, zh, en, q: `${xs.map(full).join(", ")}. ${q}` });

  // red cells
  let xs = pick(["RBC", "HGB", "HCT"], up);
  const concentrated = ["TP", "ALB"].some(up);
  add(xs, xs.some((x) => far(x)) ? "soon" : "ask",
    `紅血球相關數值偏高。最常見的原因是脫水讓血液變濃，抽血時緊張也可能造成；較少見的是身體真的製造太多紅血球。${concentrated ? "蛋白也偏高，更像是脫水。" : ""}通常會在補足水分後複驗。`,
    `Red-cell values are high. The usual reason is dehydration concentrating the blood; stress during sampling can do it too. Less often the body really is making too many.${concentrated ? " Protein is high as well, which fits dehydration." : ""} It is normally rechecked once the cat is well hydrated.`,
    "Could this be dehydration, and should it be rechecked?");
  xs = pick(["RBC", "HGB", "HCT"], down);
  add(xs, xs.some((x) => far(x, 1.25, 0.9)) ? "soon" : "ask",
    `紅血球相關數值偏低，也就是貧血。可能是失血、紅血球被破壞，或慢性病（包括腎病）讓骨髓造得不夠。${up("RETIC") ? "網狀紅血球偏高，表示骨髓正在努力補充。" : ""}牙齦蒼白、喘或沒力氣時要立刻看獸醫。`,
    `Red-cell values are low, which is anaemia. Causes include blood loss, red cells being destroyed, or long-term illness such as kidney disease slowing production.${up("RETIC") ? " Reticulocytes are high, so the bone marrow is responding." : ""} Pale gums, fast breathing or weakness need a vet straight away.`,
    "What is causing the anaemia, and is it regenerative?");
  if (down("RETIC") || up("RETIC")) { const r = pick(["RETIC"], () => true); if (!["RBC", "HGB", "HCT"].some(down)) add(r, "note", "網狀紅血球是新生的紅血球。沒有貧血時，單獨偏高或偏低通常意義不大。", "Reticulocytes are newly made red cells. Without anaemia, a high or low count alone usually means little.", "Does this matter without anaemia?"); }

  // kidneys
  if (up("CREA") || up("SDMA")) {
    xs = pick(["CREA", "SDMA", "BUN", "PHOS"], up);
    add(xs, xs.some((x) => far(x, 1.5)) ? "soon" : "ask",
      `腎臟相關數值偏高，可能是腎功能下降，但脫水也會讓它們上升，所以通常會搭配尿液檢查和血壓一起看。${now.PHOS && up("PHOS") ? "磷偏高時，獸醫可能會談到飲食或降磷藥。" : ""}`,
      `Kidney-related values are high. This can mean reduced kidney function, but dehydration raises them too, so they are usually read together with a urine test and blood pressure.${up("PHOS") ? " With high phosphate, the vet may discuss diet or a phosphate binder." : ""}`,
      "Has kidney function changed? Would a urine test and blood pressure check help?");
  } else {
    add(pick(["BUN"], up), "ask", "只有 BUN 偏高，creatinine 沒有。脫水、高蛋白飲食、剛吃飽或腸胃出血都可能，不一定是腎臟變差。", "BUN is high while creatinine is not. Dehydration, a high-protein diet, a recent meal or bleeding in the gut can do this; it does not have to be the kidneys.", "Only BUN is high. Could this be hydration or diet rather than the kidneys?");
    add(pick(["PHOS"], up), "ask", "磷偏高。腎臟排不出去時常見，要和其他腎臟數值一起看。", "Phosphate is high. This is common when the kidneys clear it less well, so it is read with the other kidney values.", "Does the phosphate need treatment?");
  }

  add(pick(["PHOS"], down), "ask", "磷偏低。可能是尿多流失、腸道吸收變少，或磷暫時移到細胞裡，要和其他數值一起看。", "Phosphate is low. It may be lost with extra urine, absorbed less in the gut, or shifted into cells, so it is read with the other results.", "What explains the low phosphate?");

  // potassium
  add(pick(["K"], down), now.K && far(now.K, 1.1, 0.86) ? "soon" : "ask", "鉀偏低。慢性腎病、嘔吐、拉肚子或吃得少都會造成，太低時貓會沒力氣、頭抬不起來。", "Potassium is low. Kidney disease, vomiting, diarrhoea or poor appetite can cause it. When very low, cats become weak and may not hold their head up.", "Does my cat need a potassium supplement?");
  add(pick(["K"], up), "soon", "鉀偏高。可能是腎臟或尿道排不出去，太高會影響心臟；有時只是檢體放太久。如果貓一直蹲砂盆卻尿不出來，請立刻去急診。", "Potassium is high. The kidneys or urethra may not be clearing it, and high levels affect the heart; sometimes it is only an old sample. A cat straining without passing urine needs emergency care now.", "Is the high potassium real, or a sample problem?");

  // liver
  xs = pick(["ALT", "ALP", "AST", "GGT"], up);
  add(xs, xs.some((x) => far(x, 3)) ? "soon" : "ask", "肝臟相關酵素偏高。可能是肝或膽道受影響，甲狀腺亢進和一些藥物也會；輕微上升常常不是肝臟本身的病。", "Liver-related enzymes are high. The liver or bile ducts may be affected; an overactive thyroid and some medicines do this too. A mild rise is often not a primary liver problem.", "Should this be rechecked, and could thyroid disease or medication explain it?");
  add(pick(["TBIL"], up), "soon", "膽紅素偏高。可能是肝膽問題、紅血球被破壞，或貓一段時間沒好好吃。耳朵、牙齦或眼白發黃時要當天看獸醫。", "Bilirubin is high. Possible reasons are liver or bile problems, red cells being destroyed, or a period of not eating. Yellow ears, gums or eyes need a vet the same day.", "What is raising the bilirubin?");

  // glucose, thyroid
  add(pick(["GLU"], up), now.GLU && far(now.GLU, 2) ? "soon" : "ask", "血糖偏高。貓抽血時緊張就會升高，類固醇也會；如果常常口渴、尿多又變瘦，就要排除糖尿病。", "Glucose is high. Stress during sampling is enough in cats, and steroids raise it too. With thirst, more urine and weight loss, diabetes needs ruling out.", "Is this stress, or should fructosamine be checked for diabetes?");
  add(pick(["GLU"], down), "soon", "血糖偏低。有時是檢體放太久，但真的偏低會讓貓虛弱、抽搐，請儘快問獸醫。", "Glucose is low. It can be an old sample, but a true low causes weakness or seizures, so ask the vet promptly.", "Is the low glucose real?");
  add(pick(["T4"], up), "ask", "甲狀腺素偏高，老貓常見的甲狀腺亢進會這樣，常伴隨吃很多卻變瘦。", "Thyroid hormone is high, as in the overactive thyroid common in older cats, often with weight loss despite a good appetite.", "Does this confirm hyperthyroidism?");
  add(pick(["T4"], down), "note", "甲狀腺素偏低。貓很少真的甲狀腺低下，多半是其他疾病或藥物造成。", "Thyroid hormone is low. A truly underactive thyroid is rare in cats; other illness or medicines are the usual reason.", "Is the low T4 due to another illness?");

  // proteins
  add(pick(["TP", "GLOB"], up), "ask", "蛋白偏高，常見於脫水或慢性發炎（例如口腔發炎）。", "Protein is high, commonly from dehydration or long-term inflammation such as mouth disease.", "Is this dehydration or inflammation?");
  add(pick(["ALB"], up), "note", "白蛋白偏高，幾乎都是脫水造成。", "Albumin is high, which is almost always dehydration.", "Is my cat dehydrated?");
  add(pick(["ALB", "TP", "GLOB"], down), "ask", "蛋白偏低。可能從腎臟或腸道流失、肝臟製造不足，或吃得不夠。", "Protein is low. It may be lost through the kidneys or gut, made less by the liver, or reflect poor intake.", "Is protein being lost, for example in the urine?");

  // white cells, platelets
  add(pick(["WBC"], up), now.WBC && far(now.WBC, 1.5) ? "soon" : "ask", "白血球偏高。發炎、感染、緊張或類固醇都會造成。", "White cells are high. Inflammation, infection, stress or steroids can all do this.", "Is there an infection or inflammation to look for?");
  add(pick(["WBC"], down), now.WBC && far(now.WBC) ? "soon" : "ask", "白血球偏低。可能是病毒、嚴重感染或骨髓問題，發燒或沒精神時不要等。", "White cells are low. Viral disease, severe infection or a bone-marrow problem are possible. Do not wait if the cat is feverish or dull.", "Should the low white count be repeated?");
  add(pick(["PLT"], down), "ask", "血小板偏低。貓的血小板很容易結成團，讓機器少算，所以常需要看抹片確認。皮膚瘀點或流血不止則要立刻看獸醫。", "Platelets are low. Cat platelets clump easily and machines undercount them, so a blood smear is often needed. Bruising or bleeding needs a vet straight away.", "Were the platelets clumped? Was a smear checked?");
  add(pick(["AMY"], up), "note", "澱粉酶偏高。它在貓身上不太專一，腎臟排得慢也會上升，單獨看意義不大。", "Amylase is high. It is not specific in cats and also rises when the kidneys clear it slowly, so alone it means little.", "Does the amylase matter here?");
  add(pick(["CA"], up), "ask", "鈣偏高，需要確認。脫水、腎病、副甲狀腺問題或腫瘤都有可能，通常會加驗離子鈣。", "Calcium is high and should be confirmed. Dehydration, kidney disease, parathyroid problems and tumours are possible; ionised calcium is usually checked.", "Should ionised calcium be measured?");

  const rest = [...Object.keys(now).filter((c) => !used.has(c) && dirOf(now[c])).map((c) => now[c]), ...others.filter((x) => dirOf(x))];
  add(rest, "ask", "也超出參考範圍，這裡沒有固定說明，請問獸醫。", "Also outside the range. There is no standard note for these, so ask the vet.", "What do these mean for my cat?");

  // still inside the range, but moving the wrong way
  const RISE = ["CREA", "BUN", "SDMA", "PHOS", "ALT", "ALP", "T4", "CA"], FALL = ["K", "HCT", "HGB", "ALB"], moved = [];
  for (const [codes, sign, limit] of [[RISE, 1, 0.25], [FALL, -1, 0.15]]) for (const c of codes) {
    const a = now[c], b = before[c]; if (!a || !b || dirOf(a) || !a.value_si || !b.value_si) continue;
    const ch = (a.value_si - b.value_si) / b.value_si; if (ch * sign >= limit) moved.push({ x: a, pct: Math.round(ch * 100), clinic: beforeClinic[c] !== same[0].clinic });
  }
  if (moved.length) { const m = moved.map((q) => `${q.x.name} ${q.pct > 0 ? "+" : "−"}${Math.abs(q.pct)}%`), lab = moved.some((q) => q.clinic);
    items.push({ level: "note", values: moved.map((q) => q.x), zh: `還在範圍內，但和前一次相比變化較大：${m.join("、")}。下次可以特別留意。${lab ? "兩次是不同診所驗的，部分差異可能來自儀器。" : ""}`, en: `Still in range, but moved noticeably since the last test: ${m.join(", ")}. Worth watching next time.${lab ? " The two tests came from different clinics, so part of this may be the machine." : ""}`, q: `Changed since the last test: ${m.join(", ")}. Is this a real trend?` }); }

  const rank = { soon: 0, ask: 1, note: 2 }; items.sort((a, b) => rank[a.level] - rank[b.level]);
  const all = [...Object.values(now), ...others], ranged = all.filter((x) => x.ref_low != null || x.ref_high != null);
  return { date, items, ...againstVet(same, items, all), total: ranged.length, outside: ranged.filter((x) => dirOf(x)).length, weight: weightFalling && items.length > 0 };
}

/**
 * Compares our notes with what the vet said. The vet's view leads; we only point out
 * results the vet did not mention, and statements that do not fit the numbers on file.
 */
function againstVet(same, items, all) {
  const printed = same.filter((r) => r.vet_info?.has_interpretation), told = same.filter((r) => r.vet_note), infos = [...printed.map((r) => r.vet_info), ...told.map((r) => r.vet_note_info).filter(Boolean)];
  // A note that could not be compared yet means we do not know what was covered.
  const known = infos.length > 0 && told.every((r) => r.vet_note_info), mentions = infos.flatMap((i) => i.mentions);
  const about = (x) => mentions.filter((m) => (x.code !== "OTHER" ? m.code === x.code : m.code === "OTHER" && m.name.toLowerCase() === x.name.toLowerCase()));
  // "No other abnormalities" covers the report it is printed on; said by the owner's vet, it covers the whole visit.
  const ruledOut = (x) => told.some((r) => r.vet_note_info?.nothing_else) || printed.some((r) => r.vet_info.nothing_else && r.results.includes(x));
  for (const i of items) i.vet = !known ? null : i.values.some((x) => about(x).length) ? "mentioned" : i.values.every(ruledOut) ? "ruled_out" : i.level === "note" ? "minor" : "missed";
  const conflicts = !known ? [] : all.flatMap((x) => { const says = [...new Set(about(x).map((m) => m.says).filter((v) => v !== "unclear"))], is = ["low", "normal", "high"][dirOf(x) + 1]; return says.length && (x.ref_low != null || x.ref_high != null) && !says.includes(is) ? [{ x, says: says[0], is }] : []; });
  return { vet: { printed, told, known, conflicts, missed: items.filter((i) => i.vet === "missed"), follow_ups: infos.flatMap((i) => i.follow_ups) } };
}
