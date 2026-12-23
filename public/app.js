import T from "./i18n.js";
import { plot, s } from "./chart.js";

const isApp = location.pathname.startsWith("/app"), root = document.getElementById("root");
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
let lang = store.get("mg_lang") ?? (isApp ? "zh" : "en"), t = T[lang], S = null, tab = isApp ? "log" : "trends", range = 90, showRolling = !isApp, logDate = null, reviewing = null;

const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v != null && v !== false) k.startsWith("on") ? e.addEventListener(k.slice(2), v) : k in e && k !== "list" ? (e[k] = v) : e.setAttribute(k, v === true ? "" : v);
  e.append(...kids.flat(9).filter((x) => x != null && x !== false)); return e;
};
const fmtDate = (d, year) => new Intl.DateTimeFormat(lang === "zh" ? "zh-TW" : "en-NZ", { day: year ? undefined : "numeric", month: lang === "zh" && !year ? "numeric" : "short", year: year ? "numeric" : undefined, timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));
const fmtFull = (d, l = lang) => new Intl.DateTimeFormat(l === "zh" ? "zh-TW" : "en-NZ", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));
const err = (c) => t["e_" + c] ?? t.e_other;
let toastTimer; const toast = (m, ms = 3500) => { const e = document.getElementById("toast"); e.textContent = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => (e.textContent = ""), ms); };

async function api(method, path, body, type) {
  let r; try { r = await fetch("/api/" + path, { method, headers: body ? { "content-type": type ?? "application/json" } : {}, body: body && !type ? JSON.stringify(body) : body }); } catch { throw new Error("network"); }
  const j = await r.json().catch(() => ({ error: "other" }));
  if (r.status === 401 && path !== "login") { S = null; render(); }
  if (!r.ok) throw new Error(j.error); return j;
}
const load = async () => { S = await api("GET", isApp ? "state" : "demo"); logDate ??= S.today; };
/** Runs an action from a button: blocks double taps, reports failure, refreshes. */
const act = (fn, done = t.saved) => async (e) => {
  e.preventDefault(); const b = e.submitter ?? e.currentTarget; b.disabled = true;
  try { const m = await fn(b); await load(); render(); toast(m ?? done); } catch (x) { toast(err(x.message), 6000); b.disabled = false; }
};
const twice = (fn) => { let armed = false; const go = act(fn); return (e) => { if (armed) return go(e); armed = true; e.currentTarget.textContent = t.removeAsk; const b = e.currentTarget; setTimeout(() => { if (b.isConnected) { armed = false; b.textContent = t.remove; } }, 4000); }; };

/** Redrawing through a canvas shrinks the picture and drops its EXIF data, including GPS. */
async function shrink(file, max, q) {
  const img = await createImageBitmap(file).catch(() => { throw new Error("bad_file_type"); }), k = Math.min(1, max / Math.max(img.width, img.height));
  const c = h("canvas", { width: Math.round(img.width * k), height: Math.round(img.height * k) }); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, "image/jpeg", q));
}

/* ---------- today ---------- */
function logView() {
  const L = S.logs.find((l) => l.date === logDate) ?? { weight_kg: null, meals: [], note: "", tags: [] }, tags = new Set(L.tags);
  const foods = S.foods.filter((f) => f.active || L.meals.some((m) => m.food_id === f.id)), inputs = new Map(), sum = h("p", { className: "muted" });
  const old = (id) => L.meals.find((m) => m.food_id === id);
  const total = () => { let k = 0, any = false, unknown = false; for (const [f, i] of inputs) if (i.value !== "") { any = true; const c = old(f.id)?.kcal100 ?? f.kcal100; if (c == null && +i.value > 0) unknown = true; else k += (+i.value * (c ?? 0)) / 100; } sum.textContent = unknown ? t.kcalUnknown : any ? t.kcalNow(Math.round(k)) : ""; };
  const weight = h("input", { id: "w", type: "number", inputMode: "decimal", step: "0.01", min: "0.3", max: "20", value: L.weight_kg ?? "" }), note = h("textarea", { id: "n", maxLength: 1000, placeholder: t.noteHint, value: L.note }), photo = h("input", { id: "p", type: "file", accept: "image/*" });
  const form = h("form", { className: "panel", onsubmit: act(async (b) => {
    b.textContent = t.saving;
    await api("PUT", "logs/" + logDate, { weight_kg: weight.value, note: note.value, tags: [...tags], meals: [...inputs].filter(([, i]) => i.value !== "").map(([f, i]) => ({ food_id: f.id, g: +i.value })) });
    if (photo.files[0]) { b.textContent = t.reading; const r = await api("POST", `photos?date=${logDate}&lang=${lang}`, await shrink(photo.files[0], 1280, 0.82), "image/jpeg"); if (r.error) return t.photoFail + err(r.error); }
  }) },
    h("div", { className: "row" },
      h("div", {}, h("label", { htmlFor: "d" }, t.date), h("input", { id: "d", type: "date", value: logDate, max: S.today, required: true, onchange: (e) => { if (e.target.value) { logDate = e.target.value; render(); } } })),
      h("div", {}, h("label", { htmlFor: "w" }, t.weight), h("div", { className: "unit" }, weight, h("span", {}, "kg")))),
    h("div", {}, h("h3", {}, t.food), foods.length ? [h("p", { className: "muted" }, t.foodHelp), foods.map((f) => { const i = h("input", { id: "f" + f.id, type: "number", inputMode: "decimal", min: "0", max: "1000", step: "any", value: old(f.id)?.g ?? "", oninput: total }); inputs.set(f, i); return h("div", { className: "food" }, h("label", { htmlFor: "f" + f.id }, f.name), h("div", { className: "unit" }, i, h("span", {}, "g"))); }), sum]
      : [h("p", { className: "muted" }, t.noFoods), h("button", { type: "button", className: "btn alt", onclick: () => go("settings") }, t.addFoods)]),
    h("div", {}, h("label", { htmlFor: "n" }, t.note), note),
    h("div", {}, h("p", { className: "lab" }, t.happened), h("div", { className: "chips" }, ["cold", "food_change", "vet", "medication", "visitor", "away"].map((k) => h("button", { type: "button", "aria-pressed": String(tags.has(k)), onclick: (e) => { tags.has(k) ? tags.delete(k) : tags.add(k); e.currentTarget.setAttribute("aria-pressed", String(tags.has(k))); } }, t["t_" + k])))),
    h("div", {}, h("label", { htmlFor: "p" }, t.photo), photo),
    h("button", { className: "btn" }, logDate === S.today ? t.save : t.saveDay));
  total(); return [status("weight"), form];
}

/* ---------- trends ---------- */
const lower = (x) => (lang === "en" ? x.toLowerCase() : x);
const dec = (m, v) => (m === "weight" ? v.toFixed(2) : String(Math.round(v)));
function status(m, big) {
  const a = S.analysis[m], name = t["m_" + m]; if (!a.n && m === "kcal") return null;
  const title = { collecting: t.collecting(a.n, a.need), stable: t.v_stable(name), soft_check: t.v_soft(name), trend_down: a.onset_date && t.v_down(name, fmtFull(a.onset_date)), trend_up: t.v_up(name) }[a.status];
  const sub = { collecting: t.collectingHelp, stable: a.mean && t.s_stable(dec(m, a.mean - 2 * a.sigma), dec(m, a.mean + 2 * a.sigma), t[m === "weight" ? "kg" : "kcal"]), soft_check: t.s_soft, trend_down: a.alert_date && t.s_down(fmtFull(a.alert_date)), trend_up: t.s_up }[a.status];
  const icon = { soft_check: "?", trend_down: "▼", trend_up: "▲", stable: "✓", collecting: "…" }[a.status];
  return big ? [h("h2", { className: "verdict" }, title), h("div", { className: "state " + a.status }, h("b", { "aria-hidden": "true" }, icon), h("span", {}, sub))]
    : h("div", { className: "panel" }, h("div", { className: "state " + a.status }, h("b", { "aria-hidden": "true" }, icon), h("span", {}, h("b", {}, title), h("br"), sub)));
}
const key = (cls, text) => h("span", { className: "key" }, s("svg", { viewBox: "0 0 22 12", "aria-hidden": "true" }, cls === "band" ? s("rect", { class: cls, width: 22, height: 12 }) : s("line", { class: cls, x1: 1, x2: 21, y1: 6, y2: 6, "stroke-width": 2 })), text);
const refLine = () => {
  const r = +S.settings.ref_weight, w = S.logs.filter((l) => l.weight_kg != null).at(-1)?.weight_kg; if (!r || !w) return null;
  const p = ((w - r) / r) * 100, a = Math.abs(p).toFixed(1); return `${w.toFixed(2)} kg. ` + (a === "0.0" ? t.refSame(r) : p < 0 ? t.refLoss(a, r) : t.refGain(a, r));
};
function trend(m) {
  const a = S.analysis[m]; if (!a.n) return m === "weight" ? h("section", { className: "panel" }, status(m, true)) : null;
  const unit = t[m === "weight" ? "kg" : "kcal"], from = range ? new Date(Date.parse(S.today) - range * 864e5).toISOString().slice(0, 10) : "";
  let idx = a.dates.map((_, i) => i).filter((i) => a.dates[i] > from); if (!idx.length) idx = a.dates.map((_, i) => i).slice(-1);
  const ready = a.status !== "collecting", rolling = [];
  if (ready && showRolling) for (const i of idx) if (i >= 14) { const w = a.values.slice(i - 14, i), mu = w.reduce((x, y) => x + y) / 14, sd = Math.max(Math.sqrt(w.reduce((q, x) => q + (x - mu) ** 2, 0) / 13), m === "weight" ? 0.04 : 0.05 * mu); rolling.push({ d: a.dates[i], lo: mu - 2 * sd, hi: mu + 2 * sd }); }
  const tag = (d) => { const l = S.logs.find((q) => q.date === d); return [...(l?.tags ?? []).map((k) => t["t_" + k]), l?.note && l.note.slice(0, 48)].filter(Boolean).map((x) => "\n" + x).join(""); };
  const pts = idx.map((i) => ({ d: a.dates[i], v: a.values[i], tip: `${fmtFull(a.dates[i])}\n${dec(m, a.values[i])} ${unit}${tag(a.dates[i])}` }));
  const area = ready ? [pts[0], pts.at(-1)].map((p) => ({ d: p.d, lo: a.mean - 2 * a.sigma, hi: a.mean + 2 * a.sigma })) : [];
  return h("section", { className: "panel" }, status(m, true), m === "weight" && refLine() && h("p", {}, refLine()),
    h("div", {}, plot({ pts, area, rolling, H: 230, fmtDate, label: t["m_" + m] }), h("div", { className: "muted" }, h("figcaption", {}, key("l1", `${t.reading1} (${unit})`), ready && key("band", t.band), rolling.length > 1 && key("l2", t.rolling)))),
    ready && m === "weight" && h("div", {}, h("label", { className: "check" }, h("input", { type: "checkbox", checked: showRolling, onchange: (e) => { showRolling = e.target.checked; render(); } }), t.showRolling), showRolling && h("p", { className: "muted" }, t.rollingHelp)),
    ready && h("div", {}, h("h3", {}, t.cusum), plot({ pts: idx.map((i) => ({ d: a.dates[i], v: a.cusum[i], tip: `${fmtFull(a.dates[i])}\n${a.cusum[i].toFixed(1)} / 12` })), zero: true, threshold: 12, filled: true, H: 110, fmtDate, label: t.cusum }), h("div", { className: "muted" }, h("figcaption", {}, key("thr", t.threshold)))),
    h("details", {}, h("summary", {}, t.table), h("div", { className: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, [t.date, `${t["m_" + m]} (${unit})`, t.cusum].map((x) => h("th", {}, x)))), h("tbody", {}, [...idx].reverse().map((i) => h("tr", {}, [fmtFull(a.dates[i]), dec(m, a.values[i]), ready ? a.cusum[i].toFixed(1) : ""].map((x) => h("td", {}, x)))))))));
}
function photosView() {
  return h("section", { className: "panel" }, h("h2", {}, t.recentPhotos), S.photos.length ? S.photos.slice(0, 12).map((p) => { const o = p.observation; return h("div", { className: "photo" },
    h("a", { href: p.url, target: "_blank", rel: "noopener" }, h("img", { src: p.url, alt: o?.description || t.photo, loading: "lazy" })),
    h("div", {}, h("b", {}, fmtFull(p.date)), o ? [h("p", {}, [o.cat_visible && t["p_" + o.posture], o.image_quality !== "good" && t["q_" + o.image_quality]].filter(Boolean).join(lang === "zh" ? "，" : ". ")), h("p", { className: "muted" }, o.description), o.note_tags?.length > 0 && h("p", { className: "muted" }, `${t.fromNote}: `, o.note_tags.map((k) => t["n_" + k]).join(lang === "zh" ? "、" : ", "))] : p.error && h("p", { className: "muted" }, err(p.error)),
      !S.demo && h("button", { className: "btn danger", onclick: twice(() => api("DELETE", "photos/" + p.id)) }, t.remove))); }) : h("p", { className: "muted" }, t.noPhotos));
}
function vetText() {
  const E = T.en, out = [`${S.settings.cat_name || "Cat"}: home records to ${fmtFull(S.today, "en")}`], D = (d) => fmtFull(d, "en"), since = new Date(Date.parse(S.today) - 30 * 864e5).toISOString().slice(0, 10);
  const w = S.logs.filter((l) => l.weight_kg != null), last = w.at(-1), before = w.filter((l) => l.date <= since).at(-1), pc = (a, b) => `${a >= b ? "+" : "-"}${Math.abs(((a - b) / b) * 100).toFixed(1)}%`;
  if (last) { out.push(`\nWeight: ${last.weight_kg.toFixed(2)} kg on ${D(last.date)}.`); if (before) out.push(`On ${D(before.date)}: ${before.weight_kg.toFixed(2)} kg (change ${pc(last.weight_kg, before.weight_kg)}).`); if (+S.settings.ref_weight) out.push(`Reference weight: ${S.settings.ref_weight} kg (now ${pc(last.weight_kg, +S.settings.ref_weight)}).`); }
  const k = S.logs.filter((l) => l.kcal != null && l.date > since); if (k.length) out.push(`\nEnergy intake, last 30 days: average ${Math.round(k.reduce((a, l) => a + l.kcal, 0) / k.length)} kcal/day over ${k.length} recorded days.`);
  for (const m of ["weight", "kcal"]) { const a = S.analysis[m]; if (a.status === "trend_down") out.push(`${E["m_" + m]} has been below its usual level since about ${D(a.onset_date)}.`); }
  const ev = S.logs.filter((l) => l.date > since && (l.note || l.tags.length)).slice(-10); if (ev.length) out.push("\nOwner's notes, last 30 days:", ...ev.map((l) => `- ${D(l.date)}: ${[l.note, l.tags.map((x) => E["t_" + x].toLowerCase()).join(", ")].filter(Boolean).join(" / ")}`));
  const r = S.reports.filter((x) => x.status === "confirmed")[0]; if (r) out.push(`\nLatest blood test: ${D(r.report_date)}${r.clinic ? ", " + r.clinic : ""}`, ...r.results.map((x) => `- ${x.name}: ${x.qualifier}${x.value} ${x.unit}${x.ref_low != null || x.ref_high != null ? ` (ref ${x.ref_low ?? ""}-${x.ref_high ?? ""})` : ""}${oor(x) ? " outside range" : ""}`));
  return out.join("\n");
}
function trendsView() {
  const txt = vetText();
  return [h("div", { className: "chips gap" }, [[30, t.last30], [90, t.last90], [0, t.all]].map(([n, l]) => h("button", { "aria-pressed": String(range === n), onclick: () => { range = n; render(); } }, l))), trend("weight"), trend("kcal"), photosView(),
    h("section", { className: "panel" }, h("h2", {}, t.vetSummary), h("p", { className: "muted" }, t.vetHelp), h("pre", { lang: "en" }, txt), h("button", { className: "btn alt", onclick: async () => { try { await navigator.clipboard.writeText(txt); toast(t.copied); } catch { toast(t.e_other); } } }, t.copy))];
}

/* ---------- blood tests ---------- */
const oor = (r) => (r.ref_high != null && r.value > r.ref_high ? 1 : r.ref_low != null && r.value < r.ref_low ? -1 : 0);
const blank = () => ({ code: "OTHER", name: "", qualifier: "", value: "", unit: "", ref_low: null, ref_high: null, warnings: [] });
function review(rep) {
  const rows = rep.results.length ? rep.results.map((r) => ({ ...r })) : [blank()], date = h("input", { id: "rd", type: "date", required: true, max: S.today, value: rep.report_date ?? "" }), clinic = h("input", { id: "rc", value: rep.clinic ?? "", maxLength: 100 }), list = h("div");
  const field = (r, k, label, cls, numeric) => { const id = crypto.randomUUID(); return h("div", { className: cls }, h("label", { htmlFor: id }, label), h("input", { id, value: (k === "value" ? r.qualifier ?? "" : "") + (r[k] ?? ""), inputMode: numeric ? "decimal" : "text", autocomplete: "off", oninput: (e) => { r[k] = e.target.value; } })); };
  const paint = () => list.replaceChildren(...rows.map((r, i) => h("div", { className: "result" + (r.warnings?.length ? " warned" : "") }, field(r, "name", t.analyte, "wide"), field(r, "value", t.value, "", true), field(r, "unit", t.unit, ""), field(r, "ref_low", t.low, "", true), field(r, "ref_high", t.high, "", true),
    h("div", {}, h("button", { type: "button", className: "btn danger", onclick: () => { rows.splice(i, 1); paint(); } }, t.remove)), r.warnings?.map((w) => h("p", { className: "warning full" }, "⚠ ", t["w_" + w])))));
  paint();
  const parse = (r) => { const m = String(r.value).trim().match(/^([<>]?)\s*(.*)$/), typed = typeof r.value === "string"; return { ...r, code: rep.results.find((o) => o.name === r.name)?.code ?? "", flag: "", qualifier: typed ? m[1] : r.qualifier, value: m[2] }; };
  const src = `/api/files/report/${rep.id}`;
  return h("form", { className: "panel", onsubmit: act(async () => { await api("PUT", "reports/" + rep.id, { report_date: date.value, clinic: clinic.value, results: rows.filter((r) => r.name || r.value !== "").map(parse) }); reviewing = null; }) },
    h("h2", {}, rep.id === "new" ? t.manual : t.check), rep.error && h("div", { className: "state soft_check" }, h("span", {}, t.aiFail + err(rep.error) + " " + t.typeIn)), rep.id !== "new" && h("p", { className: "muted" }, t.checkHelp), rep.has_file && h("a", { href: src, target: "_blank", rel: "noopener" }, t.fullsize),
    h("div", { className: "row" }, h("div", {}, h("label", { htmlFor: "rd" }, t.reportDate), date), h("div", {}, h("label", { htmlFor: "rc" }, t.clinic), clinic)), list,
    h("div", { className: "actions" }, h("button", { type: "button", className: "btn alt", onclick: () => { rows.push(blank()); paint(); } }, t.addRow), h("button", { className: "btn" }, t.confirm), h("button", { type: "button", className: "link", onclick: () => { reviewing = null; render(); } }, t.later)));
}
function labsView() {
  if (reviewing) return review(reviewing === "new" ? { id: "new", results: [] } : S.reports.find((r) => r.id === reviewing));
  const done = S.reports.filter((r) => r.status === "confirmed"), by = {};
  for (const r of [...done].reverse()) for (const x of r.results) if (x.code !== "OTHER" && x.value_si != null) (by[x.code] ??= []).push({ ...x, d: r.report_date, clinic: r.clinic });
  const n = (v) => +v.toPrecision(3);
  const charts = Object.entries(by).map(([code, xs]) => {
    const last = xs.at(-1), prev = xs.at(-2), out = oor(last), ch = prev && ((last.value_si - prev.value_si) / prev.value_si) * 100;
    const area = xs.filter((x) => x.ref_low_si != null && x.ref_high_si != null).map((x) => ({ d: x.d, lo: x.ref_low_si, hi: x.ref_high_si }));
    return h("div", {}, h("h3", {}, code), h("p", {}, h("b", { className: out ? "oor" : "" }, `${last.qualifier}${n(last.value_si)} ${last.unit_si}`), prev && h("span", { className: "muted" }, "  " + t.vsPrev(`${ch >= 0 ? "+" : "−"}${Math.abs(ch).toFixed(0)}%`))), out !== 0 && h("p", { className: "oor" }, (out > 0 ? "▲ " : "▼ ") + t.outside),
      xs.length > 1 && plot({ pts: xs.map((x) => ({ d: x.d, v: x.value_si, out: oor(x) !== 0, tip: `${fmtFull(x.d)}\n${x.qualifier}${n(x.value_si)} ${x.unit_si}${x.unit !== x.unit_si ? `\n(${x.value} ${x.unit})` : ""}\n${x.clinic}` })), area, dots: true, H: 150, fmtDate, label: `${code} ${last.unit_si}` })); });
  const drafts = S.reports.filter((r) => r.status === "draft"), file = h("input", { id: "rf", type: "file", accept: "application/pdf,image/*" }), info = h("p", { className: "muted", role: "status" });
  const uploadBox = !S.demo && h("section", { className: "panel" }, h("h2", {}, t.uploadTitle), h("p", {}, S.ai ? t.uploadHelp : t.noAi), h("label", { htmlFor: "rf" }, t.upload), file, info, h("button", { className: "link", onclick: () => { reviewing = "new"; render(); } }, t.manual));
  file.addEventListener("change", async () => { const f = file.files[0]; if (!f) return; file.disabled = true; info.textContent = t.uploading;
    try { const pdf = f.type === "application/pdf", r = await api("POST", "reports", pdf ? f : await shrink(f, 2400, 0.9), pdf ? "application/pdf" : "image/jpeg"); await load(); if (r.duplicate) toast(t.dup); if (S.reports.find((x) => x.id === r.id)?.status === "draft") reviewing = r.id; render(); scrollTo(0, 0); }
    catch (x) { info.textContent = err(x.message); file.disabled = false; file.value = ""; } });
  return [uploadBox, drafts.length > 0 && h("section", { className: "panel" }, h("h2", {}, t.draft), drafts.map((r) => h("div", { className: "actions report" }, h("span", {}, r.report_date ? fmtFull(r.report_date) : r.clinic || t.original), h("button", { className: "btn", onclick: () => { reviewing = r.id; render(); } }, t.review), h("button", { className: "btn danger", onclick: twice(() => api("DELETE", "reports/" + r.id)) }, t.remove)))),
    charts.length > 0 && h("section", { className: "panel" }, h("h2", {}, t.labTrends), h("p", { className: "muted" }, t.labHelp), h("div", { className: "multiples" }, charts)),
    h("section", { className: "panel" }, h("h2", {}, t.reports), done.length ? done.map((r) => h("details", { className: "report" }, h("summary", {}, [fmtFull(r.report_date), r.clinic].filter(Boolean).join(lang === "zh" ? "，" : ", ")), h("div", { className: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, [t.analyte, t.value, `${t.low} / ${t.high}`].map((x) => h("th", {}, x)))), h("tbody", {}, r.results.map((x) => h("tr", {}, h("td", {}, x.name), h("td", { className: oor(x) ? "oor" : "" }, `${oor(x) > 0 ? "▲ " : oor(x) < 0 ? "▼ " : ""}${x.qualifier}${x.value} ${x.unit}`), h("td", {}, `${x.ref_low ?? ""} – ${x.ref_high ?? ""}`)))))),
      !S.demo && h("div", { className: "actions" }, r.has_file && h("a", { href: "/api/files/report/" + r.id, target: "_blank", rel: "noopener" }, t.original), h("button", { className: "link", onclick: () => { reviewing = r.id; render(); scrollTo(0, 0); } }, t.edit), h("button", { className: "btn danger", onclick: twice(() => api("DELETE", "reports/" + r.id)) }, t.remove)))) : h("p", { className: "muted" }, t.noReports))];
}

/* ---------- settings, method, sign in ---------- */
function settingsView() {
  const st = S.settings, f = (id, label, type, extra = {}) => h("div", {}, h("label", { htmlFor: id }, label), h("input", { id, type, value: st[id] ?? "", ...extra }));
  const food = (x) => { const n = h("input", { "aria-label": t.foods, value: x?.name ?? "", maxLength: 60 }), k = h("input", { "aria-label": t.kcal100, type: "number", min: "0", max: "900", step: "any", value: x?.kcal100 ?? "", placeholder: "kcal" }), send = (active) => act(() => api(x ? "PUT" : "POST", "foods" + (x ? "/" + x.id : ""), { name: n.value, kcal100: k.value, active }));
    return h("div", {}, h("div", { className: "food" }, n, k), h("div", { className: "actions" }, h("button", { className: "btn alt", onclick: send(x ? !!x.active : true) }, x ? t.update : t.add), x && h("button", { className: "link", onclick: send(!x.active) }, x.active ? t.hide : t.show))); };
  return [h("section", { className: "panel" }, h("h2", {}, t.foods), h("p", { className: "muted" }, t.kcal100), S.foods.map(food), food(null)),
    h("form", { className: "panel", onsubmit: act(() => api("PUT", "settings", Object.fromEntries(["cat_name", "ref_weight", "baseline_weight", "baseline_kcal"].map((k) => [k, document.getElementById(k).value])))) },
      h("div", { className: "row" }, f("cat_name", t.catName, "text"), f("ref_weight", `${t.refWeight} (kg)`, "number", { step: "0.01", min: "0.3", max: "20" })), h("p", { className: "muted" }, t.refHelp),
      h("div", { className: "row" }, f("baseline_weight", `${t.baseStart}: ${lower(t.m_weight)}`, "date"), f("baseline_kcal", `${t.baseStart}: ${lower(t.m_kcal)}`, "date")), h("p", { className: "muted" }, t.baseHelp), h("button", { className: "btn" }, t.saveSettings)),
    h("section", { className: "panel" }, h("p", {}, t.privacy), h("a", { href: "/api/export" }, t.exportData), h("p", { className: "muted" }, t.exportHelp))];
}
const methodView = () => [[t.m1, t.m1t], [t.m2, t.m2t, true], [t.m3, t.m3t], [t.m4, t.m4t]].map(([a, b, fig]) => h("section", { className: "panel" }, h("h2", {}, a), h("p", {}, b), fig && [h("img", { className: "plot", src: "/detection.png", alt: t.m2t }), h("p", { className: "muted" }, t.m2c)]));
function signin(e) {
  const p = h("input", { id: "pc", type: "password", autocomplete: "current-password", required: true });
  return h("form", { className: "signin", onsubmit: act(() => api("POST", "login", { passcode: p.value }), "") }, h("div", { className: "panel" }, h("h1", {}, "MultiGuard Diary"), h("p", { className: "muted" }, e ? err(e) : t.signinHelp), h("div", {}, h("label", { htmlFor: "pc" }, t.passcode), p), h("div", { className: "actions" }, h("button", { className: "btn" }, t.signin), h("a", { href: "/demo" }, t.openDemo))));
}
function go(x) { tab = x; reviewing = null; render(); scrollTo(0, 0); }
let bootError = null;
function render() {
  t = T[lang]; document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
  const flip = h("button", { className: "link", lang: lang === "zh" ? "en" : "zh-Hant", onclick: () => { lang = lang === "zh" ? "en" : "zh"; store.set("mg_lang", lang); render(); } }, t.other);
  if (!S) return root.replaceChildren(isApp ? signin(bootError) : h("div", { className: "signin" }, err(bootError)));
  const tabs = S.demo ? ["trends", "labs", "method"] : ["log", "trends", "labs", "settings"], view = { log: logView, trends: trendsView, labs: labsView, settings: settingsView, method: methodView }[tab]();
  root.replaceChildren(h("div", { className: "wrap" }, h("header", { className: "top" }, h("h1", {}, S.settings.cat_name || "MultiGuard Diary", S.settings.cat_name && h("span", {}, "  MultiGuard Diary")), flip, !S.demo && h("button", { className: "link", onclick: async () => { await api("POST", "logout").catch(() => {}); S = null; bootError = null; render(); } }, t.signout)),
    S.demo && h("p", { className: "banner" }, t.demoNote), h("main", {}, [view].flat(9).filter(Boolean))), h("nav", {}, tabs.map((x) => h("button", { "aria-current": x === tab ? "page" : null, onclick: () => go(x) }, t[x]))));
}
load().catch((e) => { bootError = e.message === "signed_out" ? null : e.message; }).finally(render);
