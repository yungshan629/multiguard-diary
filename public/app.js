import T from "./i18n.js";
import { plot, s, strip } from "./chart.js";
import { comment } from "./comment.js";
import { cheer, hideMascot, say, syncMascot } from "./mascot.js";
import { collage } from "./collage.js";

const isApp = location.pathname.startsWith("/app"), root = document.getElementById("root");
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
let lang = store.get("mg_lang") ?? (isApp ? "zh" : "en"), t = T[lang], S = null, tab = isApp ? "log" : "trends", range = isApp ? 90 : 0, showRolling = !isApp, logDate = null, reviewing = null, draft = null, busy = "", rec = null, labBusy = "", queue = [];
const dateHint = new Map();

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
  let r; try { r = await fetch("/api/" + path, { method, headers: body ? { "content-type": type ?? "application/json" } : {}, body: body && !type ? JSON.stringify(body) : body, keepalive: method === "PUT" && !type }); } catch { throw new Error("network"); }
  const j = await r.json().catch(() => ({ error: "other" }));
  if (r.status === 401 && path !== "login") { S = null; render(); }
  if (!r.ok) throw new Error(j.error); return j;
}
const load = async () => { S = await api("GET", isApp ? "state" : "demo"); logDate ??= S.today; };
/** Runs an action from a button: blocks double taps, reports failure, refreshes. */
const act = (fn, done = t.saved) => async (e) => {
  e.preventDefault(); const b = e.submitter ?? e.currentTarget; b.disabled = true;
  try { const m = await fn(b); await load(); render(); toast(typeof m === "string" ? m : done); } catch (x) { toast(err(x.message), 6000); b.disabled = false; }
};
const twice = (fn) => { let armed = false; const go = act(fn); return (e) => { if (armed) return go(e); armed = true; e.currentTarget.textContent = t.removeAsk; const b = e.currentTarget; setTimeout(() => { if (b.isConnected) { armed = false; b.textContent = t.remove; } }, 4000); }; };

/** Redrawing through a canvas shrinks the picture and drops its EXIF data, including GPS. */
async function shrink(file, max, q) {
  const img = await createImageBitmap(file).catch(() => { throw new Error("bad_file_type"); }), k = Math.min(1, max / Math.max(img.width, img.height));
  const c = h("canvas", { width: Math.round(img.width * k), height: Math.round(img.height * k) }); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, "image/jpeg", q));
}

/** Stores a photo and its small copy. */
async function storePhoto(file, kind, date) {
  const r = await api("POST", `photos?date=${date}&kind=${kind}`, await shrink(file, 2048, 0.85), "image/jpeg");
  await shrink(file, 400, 0.75).then((s) => api("PUT", "thumbs/" + r.id, s, "image/jpeg")).catch(() => {}); // the wall falls back to the large one
  album = null; week = null; return r;
}
/** The day a picture was taken: from its EXIF data if it has any, otherwise the file's date. */
async function takenOn(file) {
  try {
    const v = new DataView(await file.slice(0, 131072).arrayBuffer()), text = (o, n) => String.fromCharCode(...new Uint8Array(v.buffer, o, n));
    for (let i = 2; v.getUint8(i) === 0xff; i += 2 + v.getUint16(i + 2)) {
      if (v.getUint8(i + 1) !== 0xe1 || text(i + 4, 4) !== "Exif") continue;
      const base = i + 10, le = v.getUint16(base) === 0x4949, find = (ifd, tag) => { for (let k = 0, n = v.getUint16(ifd, le); k < n; k++) if (v.getUint16(ifd + 2 + k * 12, le) === tag) return base + v.getUint32(ifd + 10 + k * 12, le); throw 0; };
      const d = text(find(find(base + v.getUint32(base + 4, le), 0x8769), 0x9003), 10).replaceAll(":", "-");
      if (/^(19|20)\d\d-[01]\d-[0-3]\d$/.test(d) && d <= S.today) return d;
    }
  } catch { /* no usable EXIF */ }
  const d = new Date(file.lastModified), iso = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  return iso <= S.today ? iso : S.today;
}

/* ---------- photo wall ---------- */
let album = null, albumBusy = ""; // { photos, total } once loaded
async function loadAlbum() {
  try {
    if (S.demo) { const photos = S.photos.map((p) => ({ ...p, thumb: p.url, description: p.observation?.description })); album = { photos, total: photos.length }; }
    else { const more = await api("GET", "album?offset=" + (album?.photos.length ?? 0)); album = { photos: [...(album?.photos ?? []), ...more.photos], total: more.total }; }
  } catch (x) { album ??= { photos: [], total: 0 }; toast(err(x.message), 6000); }
  if (tab === "album") keepPlace();
}
async function addToAlbum(files) {
  const bad = []; let n = 0;
  for (const f of files) { albumBusy = t.albumAdding(++n, files.length); tab === "album" ? keepPlace() : toast(albumBusy, 60000); try { await storePhoto(f, "album", await takenOn(f)); } catch (x) { bad.push(`${f.name}: ${err(x.message)}`); if (x.message === "signed_out") return; } }
  albumBusy = ""; album = null; try { await load(); } catch { return; } if (tab === "album" || tab === "log") keepPlace(); if (bad.length < files.length) cheer(); toast(bad.length ? bad.join("\n") : t.albumAdded(files.length), bad.length ? 12000 : 4000);
}
function openPhoto(i, list = album.photos) {
  const d = h("dialog", { className: "viewer", "aria-label": t.photo, onclose: () => d.remove(), onclick: (e) => e.target === d && d.close(), onkeydown: (e) => { if (e.key === "ArrowLeft") show(i - 1); if (e.key === "ArrowRight") show(i + 1); } });
  const show = (to) => {
    const p = list[to]; if (!p) return; i = to; const armed = h("button", { type: "button", className: "btn danger" }, t.remove);
    armed.onclick = async () => { if (!armed.dataset.on) { armed.dataset.on = 1; armed.textContent = t.removeAsk; return; } armed.disabled = true; try { await api("DELETE", "photos/" + p.id); await load(); album = null; week = null; d.close(); render(); } catch (x) { armed.disabled = false; toast(err(x.message), 6000); } };
    d.replaceChildren(h("img", { src: p.url, alt: p.description || t.photo }), h("p", {}, h("b", {}, fmtFull(p.date))), ...(p.description ? [h("p", { className: "muted" }, p.description)] : []),
      h("div", { className: "actions" }, h("button", { type: "button", className: "btn alt", disabled: i === 0, onclick: () => show(i - 1) }, t.newer), h("button", { type: "button", className: "btn alt", disabled: i === list.length - 1, onclick: () => show(i + 1) }, t.older), h("button", { type: "button", className: "link", onclick: () => d.close() }, t.close), !S.demo && armed));
  };
  document.body.append(d); show(i); d.showModal();
}
function albumView() {
  if (!album) loadAlbum();
  const months = new Map(); album?.photos.forEach((p, i) => { const m = p.date.slice(0, 7); months.set(m, [...(months.get(m) ?? []), [p, i]]); });
  const month = (m) => new Intl.DateTimeFormat(lang === "zh" ? "zh-TW" : "en-NZ", { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(m + "-01T00:00:00Z"));
  return [weekView(), !S.demo && h("section", { className: "panel" }, h("label", { htmlFor: "af" }, t.albumAdd), h("p", { className: "muted" }, t.albumHelp), albumBusy ? h("p", { className: "busy", role: "status" }, albumBusy) : h("input", { id: "af", type: "file", accept: "image/*", multiple: true, onchange: (e) => e.target.files.length && addToAlbum([...e.target.files].slice(0, 50)) })),
    h("section", { className: "panel" }, h("h2", { className: "verdict" }, album ? t.albumCount(album.total) : t.albumLoading), album && !album.total && h("p", {}, t.albumEmpty),
      [...months].map(([m, ps]) => h("div", {}, h("h3", {}, month(m)), h("div", { className: "wall" }, ps.map(([p, i]) => h("button", { type: "button", "aria-label": `${fmtFull(p.date)} ${p.description ?? ""}`, onclick: () => openPhoto(i) }, h("img", { src: p.thumb, alt: "", loading: "lazy" })))))),
      album && album.photos.length < album.total && h("button", { className: "btn alt", onclick: (e) => { e.currentTarget.disabled = true; loadAlbum(); } }, t.albumMore))];
}

/* ---------- strip of recent photos under the title ---------- */
let film = null, stripKey = "", stripPos = 0, stripHold = 0;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** Kept between redraws, so it does not jump back to the start each time something is saved. */
function photoStrip() {
  if (!S.wall?.length && S.demo) return null;
  const k = lang + JSON.stringify(S.wall.map((p) => p.id)); if (film && k === stripKey) return film; stripKey = k;
  const tile = (p, i, copy) => h("button", { type: "button", className: "shot", tabIndex: copy ? -1 : 0, "aria-hidden": copy ? "true" : null, "aria-label": `${t.photo} ${fmtFull(p.date)}`, onclick: () => openPhoto(i, S.wall) }, h("img", { src: p.thumb, alt: "" }));
  const add = !S.demo && h("label", { className: "shot add" }, icon("M12 5v14M5 12h14"), S.wall.length ? "" : t.stripEmpty, h("input", { type: "file", accept: "image/*", multiple: true, "aria-label": t.albumAdd, onchange: (e) => e.target.files.length && addToAlbum([...e.target.files].slice(0, 50)) }));
  const hold = () => (stripHold = Date.now() + 5000);
  film = h("section", { className: "strip", "aria-label": t.stripLabel, onpointerdown: hold, onpointermove: hold, onwheel: hold, onfocusin: hold, ontouchmove: hold }, h("div", { className: "reel" }, add, S.wall.map((p, i) => tile(p, i))));
  stripPos = 0; return film;
}
/** Drifts slowly, and stops while someone is touching it. A second copy of the photos makes the loop seamless. */
setInterval(() => {
  if (!film?.isConnected || document.hidden || calm.matches) return; const reel = film.firstChild, twin = film.children[1];
  if (!twin) { if (reel.offsetWidth > film.clientWidth + 40) { const c = reel.cloneNode(true); c.querySelectorAll(".add").forEach((x) => x.replaceWith(h("span", { className: "shot gapless" }))); c.setAttribute("aria-hidden", "true"); c.querySelectorAll("button").forEach((b, i) => { b.tabIndex = -1; b.onclick = () => openPhoto(i, S.wall); }); film.append(c); } return; }
  if (Date.now() < stripHold) return void (stripPos = film.scrollLeft);
  stripPos += 0.5; if (stripPos >= reel.offsetWidth) stripPos -= reel.offsetWidth; film.scrollLeft = stripPos;
}, 33);

/* ---------- the week in one picture ---------- */
let week = null; // { start, photos, url, blob }
const plusDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const weekStart = (d) => plusDays(d, -((new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7)); // Monday
const weekDates = (s) => `${fmtDate(s)} – ${fmtDate(plusDays(s, 6))}`, inWeek = (s) => (x) => x.date >= s && x.date <= plusDays(s, 6);
/** Plain counts of what was written down. Days without an entry are left out, never counted as bad. */
function weekFacts(s) {
  const L = S.logs.filter(inWeek(s)), faces = S.photos.filter((p) => p.kind === "face" && p.face && inWeek(s)(p)), out = [];
  for (const m of ["appetite", "activity"]) { const v = L.map((l) => l[m]).filter((x) => x !== null); if (v.length) out.push(t.wk_tap(t["m_" + m], v.length, v.filter((x) => x < 2).length)); }
  const w = L.filter((l) => l.weight_kg != null), before = S.logs.filter((l) => l.weight_kg != null && l.date < s).at(-1);
  if (w.length) out.push(t.wk_weight(w.at(-1).weight_kg.toFixed(2), before && (w.at(-1).weight_kg - before.weight_kg).toFixed(2)));
  if (faces.length) { const top = faces.reduce((a, b) => (b.face.sum / b.face.max > a.face.sum / a.face.max ? b : a)); out.push(t.wk_face(faces.length, inTen(top.face))); }
  const tags = {}; for (const l of L) for (const k of l.tags) tags[k] = (tags[k] ?? 0) + 1; const list = Object.entries(tags).map(([k, n]) => `${t["t_" + k]} ${t.wk_times(n)}`); if (list.length) out.push(list.join(lang === "zh" ? "、" : ", "));
  return { days: L.length, lines: out };
}
async function openWeek(start) {
  if (week?.url) URL.revokeObjectURL(week.url); const w = (week = { start, lang, photos: null });
  try {
    w.photos = S.demo ? S.wall.filter(inWeek(start)).reverse() : (await api("GET", "week?start=" + start)).photos;
    w.blob = await collage({ photos: w.photos, title: t.wk_title(S.settings.cat_name || t.wk_cat), dates: weekDates(start), foot: [t.wk_foot(w.photos.length, weekFacts(start).days), "MultiGuard Diary"], look: S.look, label: fmtDate });
    w.url = w.blob && URL.createObjectURL(w.blob);
  } catch (x) { w.photos ??= []; toast(err(x.message), 6000); }
  if (week === w && tab === "album") keepPlace();
}
async function shareWeek() {
  const file = new File([week.blob], `${S.settings.cat_name || "cat"}-${week.start}.jpg`, { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ files: [file] }); cheer(); } catch { /* closed without sharing */ } return; }
  h("a", { href: week.url, download: file.name }).click(); cheer();
}
function weekView() {
  const now = weekStart(S.today); if (!week || week.lang !== lang) openWeek(week?.start ?? now);
  const s = week.start, f = weekFacts(s), turn = (n) => h("button", { type: "button", className: "btn alt", disabled: n > 0 && s >= now, onclick: () => { openWeek(plusDays(s, n)); keepPlace(); } }, n < 0 ? t.wk_prev : t.wk_next);
  return h("section", { className: "panel week" }, h("h2", { className: "verdict" }, s === now ? t.wk_now : t.wk_of(weekDates(s))), s === now && h("p", { className: "muted" }, t.wk_running(weekDates(s))),
    week.url ? h("img", { className: "collage", src: week.url, alt: t.wk_alt(week.photos.length) }) : h("p", {}, week.photos ? t.wk_none : t.wk_making),
    f.lines.length > 0 && h("ul", {}, f.lines.map((x) => h("li", {}, x))),
    h("div", { className: "actions" }, week.url && h("button", { type: "button", className: "btn", onclick: shareWeek }, t.wk_save), turn(-1), turn(1)));
}
/** Shown on the first visit after a week has ended, until it is opened or closed. */
function weekCard() {
  const s = plusDays(weekStart(S.today), -7), pics = S.wall.filter(inWeek(s)); if (!pics.length || store.get("mg_week") === s) return null;
  const done = () => store.set("mg_week", s);
  return h("section", { className: "panel weekcard" }, h("div", { className: "peek", "aria-hidden": "true" }, pics.slice(0, 3).map((p) => h("img", { src: p.thumb, alt: "" }))), h("div", {}, h("h2", {}, t.wk_ready), h("p", { className: "muted" }, weekDates(s)), h("div", { className: "actions" }, h("button", { type: "button", className: "btn", onclick: () => { done(); openWeek(s); go("album"); } }, t.wk_open), h("button", { type: "button", className: "link", onclick: () => { done(); keepPlace(); } }, t.wk_later))));
}

/* ---------- the cartoon cat ---------- */
let greeted = false, lookTried = false;
const pick1 = (n) => document.querySelectorAll(".capture input")[n]?.click();
/** The one thing still missing today, or null. It never asks twice in a row by itself. */
function nextThing() {
  if (S.demo) return null; const L = S.logs.find((l) => l.date === S.today);
  if (!S.photos.some((p) => p.kind === "face" && p.date === S.today)) return { text: t.cat_face, run: () => pick1(0) };
  if (L?.appetite == null) return { text: t.cat_eat, run: () => document.querySelector(".pick")?.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "center" }) };
  if (logDate === S.today && weightDue()) return { text: t.cat_weigh, run: () => document.getElementById("w")?.focus() };
  return null;
}
/** On a day when the real cat is unwell the cartoon stays quiet instead of celebrating. */
const unwell = () => { const L = S.logs.find((l) => l.date === S.today); return L?.appetite === 0 || L?.activity === 0 || L?.tags?.includes("vomiting") || S.photos.some((p) => p.date === S.today && p.level === "high"); };
const party = () => { if (S && !unwell()) cheer(); };
function tapCat(fromBubble) {
  const n = nextThing(), onToday = tab === "log" && logDate === S.today;
  if (n && fromBubble === true && !S.demo) { if (!onToday) { logDate = S.today; go("log"); } return n.run(); }
  if (n) return say(n.text); if (S.demo) { cheer(); return say(t.cat_demo); }
  party(); say(unwell() ? t.cat_quiet : t.cat_done);
}
function wakeCat() {
  if (!S || store.get("mg_cat") === "off") return hideMascot(); const hour = new Date().getHours();
  syncMascot({ show: true, look: S.look, label: t.cat_label(S.settings.cat_name || t.wk_cat), asleep: hour >= 23 || hour < 6, listening: !!rec, tap: tapCat });
  if (!greeted) { greeted = true; setTimeout(() => { if (!S || rec) return; const n = nextThing(); say(S.demo ? t.cat_demo : n ? n.text : unwell() ? t.cat_quiet : t.cat_done, 5000); }, 1200); }
}
/** Colours the cartoon in from the photos, once. */
async function getLook() {
  if (!S?.ai || S.demo || S.look || lookTried || !S.photos.some((p) => p.observation?.face_visible && p.observation.image_quality === "good")) return;
  lookTried = true; try { await api("POST", "look"); await load(); redrawSoon(); cheer(); say(t.cat_new); } catch { /* tried again on the next visit, or from the settings */ }
}

/* ---------- face ---------- */
const PARTS = ["ears", "eyes", "muzzle", "whiskers", "head"], FACE_ICON = "M5 11V4l5 3h4l5-3v7c0 5-3 9-7 9s-7-4-7-9M9 12v1M15 12v1M11 16h2";
let faceDraft = null; // { id, parts } while the owner is correcting a score
const inTen = (f) => `${f.sum}/${f.max}`, keepPlace = () => { const y = scrollY; render(); scrollTo(0, y); };
/** Starts from the model's answers, so a correction is usually one tap. */
function faceForm(p) {
  if (faceDraft?.id !== p.id) return null;
  const n = PARTS.filter((k) => faceDraft.parts[k] !== undefined).length, seen = PARTS.filter((k) => faceDraft.parts[k] != null).length;
  return h("form", { className: "faceform", onsubmit: act(async (b) => { b.textContent = t.saving; await api("PUT", "photos/" + p.id, { parts: faceDraft.parts }); faceDraft = null; }) }, h("p", { className: "muted" }, t.faceHow, " ", h("a", { href: "https://www.felinegrimacescale.com", target: "_blank", rel: "noopener" }, t.faceManual)),
    PARTS.map((k) => h("div", {}, h("p", { className: "lab" }, t["fp_" + k]), h("div", { className: "pick" }, [0, 1, 2, null].map((v) => h("button", { type: "button", "aria-pressed": String(faceDraft.parts[k] === v), onclick: () => { faceDraft.parts[k] = v; keepPlace(); } }, v === null ? t.fp_hidden : t[`fp_${k}_${v}`]))))),
    n === 5 && seen < 3 && h("p", { className: "muted" }, t.faceFew), h("div", { className: "actions" }, h("button", { className: "btn", disabled: n < 5 || seen < 3 }, t.faceSave), h("button", { type: "button", className: "link", onclick: () => { faceDraft = null; keepPlace(); } }, t.cancel)));
}
function faceResult(p) {
  const o = p.observation, f = p.face, why = !o || f ? null : !o.face_visible ? t.faceTurn : ["sleeping", "grooming", "eating", "vocalising"].includes(o.doing) ? t["face_" + o.doing] : t.faceUnclear;
  const [cls, mark] = { high: ["trend_down", "!"], watch: ["soft_check", "?"], low: ["", "✓"] }[p.level] ?? [];
  return [f ? h("div", { className: "state " + cls }, h("b", { "aria-hidden": "true" }, mark), h("span", {}, t["faceLevel_" + p.level](inTen(f)))) : h("p", {}, why ?? t.faceNoAi),
    p.owner_face ? h("p", { className: "muted" }, o?.face ? t.faceWas(inTen(o.face)) : t.faceMine) : f && o?.description && h("p", { className: "muted" }, o.description),
    !S.demo && faceDraft?.id !== p.id && !why && h("button", { type: "button", className: "link", onclick: () => { faceDraft = { id: p.id, parts: { ...(f?.parts ?? {}) } }; keepPlace(); } }, f ? t.faceFix : t.faceScoreIt), faceForm(p)];
}
function faceView() {
  const all = S.photos.filter((p) => p.kind === "face"), last = all.find((p) => p.face), v = (f) => (f.sum / f.max) * 10, read = all.filter((p) => p.observation?.face), fixed = read.filter((p) => p.owner_face);
  // One point a day: the highest score, so a sore moment is not hidden by a later calm one.
  const day = new Map(); for (const p of all.filter((q) => q.face && q.date > cut()).reverse()) if (!day.has(p.date) || v(p.face) > v(day.get(p.date).face)) day.set(p.date, p);
  const pts = [...day.values()].map((p) => ({ d: p.date, v: v(p.face), out: p.level === "high", tip: `${fmtFull(p.date)}\n${inTen(p.face)}${p.owner_face ? `\n${t.faceMine}` : ""}` }));
  return h("section", { className: "panel" }, h("h2", { className: "verdict" }, t.faceTitle), last ? photoRow(last) : h("p", {}, t.faceNone),
    pts.length > 1 && h("div", {}, plot({ pts, zero: true, threshold: 4, dots: true, H: 150, fmtDate, label: t.faceTitle }), legend(key("l1", t.faceLine), key("thr", t.faceCut))),
    fixed.length > 0 && h("p", { className: "muted" }, t.faceFixed(fixed.length, read.length)), h("p", { className: "muted" }, t.faceLimit), all.some((p) => p !== last) && h("details", {}, h("summary", {}, t.facePhotos), all.filter((p) => p !== last).slice(0, 14).map(photoRow)));
}

/* ---------- today ---------- */
const icon = (d) => s("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, s("path", { d }));
const CAM = "M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7", MIC = "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5 11a7 7 0 0 0 14 0M12 18v3", STOP = "M7 7h10v10H7z";
const joinText = (a, b) => (a && b ? a + (lang === "zh" ? "\n" : "\n") + b : a || b);
const newDraft = () => { const L = S.logs.find((l) => l.date === logDate); return { date: logDate, appetite: L?.appetite ?? null, activity: L?.activity ?? null, note: L?.note ?? "", tags: new Set(L?.tags ?? []), weight: L?.weight_kg ?? "" }; };
/* The diary saves itself: a phone may close the page at any moment. Only changed fields are sent. */
let unsaved = null, saveTimer = 0; // { date, fields }
const saveState = (x) => { const el = document.getElementById("autosave"); if (el) el.textContent = x; };
function change(field, value, wait = 0) {
  if (unsaved && unsaved.date !== logDate) flush();
  unsaved = { date: logDate, fields: { ...unsaved?.fields, [field]: value } };
  saveState(t.saving); clearTimeout(saveTimer); saveTimer = setTimeout(flush, wait);
}
async function flush() {
  clearTimeout(saveTimer); if (!unsaved) return; const job = unsaved; unsaved = null;
  try { await api("PUT", "logs/" + job.date, job.fields); await load(); saveState(t.autosaved); }
  catch (x) {
    // Keep what was typed for the next try, unless the value itself was refused.
    if (["network", "server_error", "other", "signed_out"].includes(x.message)) unsaved = { date: job.date, fields: { ...job.fields, ...(unsaved?.date === job.date ? unsaved.fields : {}) } };
    saveState(t.notSaved); toast(err(x.message), 6000);
  }
}
/** Three days in a row to set the baseline, then once a week. */
function weightDue() {
  const w = S.analysis.weight, last = w.dates.at(-1); if (last === logDate) return null;
  if (w.n < 3) return t.weighFirst(w.n + 1); const gap = Math.round((Date.parse(logDate) - Date.parse(last)) / 864e5); return gap >= 7 ? t.weighWeekly(gap) : null;
}
async function sendPhoto(file, kind) {
  if (!file) return; busy = t.photoSaving; render();
  try { await storePhoto(file, kind, logDate); await load(); toast(t.photoSaved); setTimeout(party, 300); } catch (x) { toast(err(x.message), 6000); }
  busy = ""; render(); readPending();
}
/** Turns a stored recording into text, writes it into that day's diary, and only then deletes the recording. */
async function writeDown(v) {
  const heard = v.heard ?? (await api("POST", "voice/" + v.id)).heard; if (!heard) return false;
  const here = draft?.date === v.date, L = S.logs.find((l) => l.date === v.date), was = here ? draft : { note: L?.note ?? "", tags: new Set(L?.tags ?? []) };
  // The words may already be there if the page closed between the two steps.
  const note = was.note.includes(heard.transcript) ? was.note : joinText(was.note, heard.transcript), tags = new Set([...was.tags, ...heard.tags]), fields = { note, tags: [...tags] };
  for (const k of ["appetite", "activity"]) if (heard[k] !== null) fields[k] = heard[k];
  if (here) {
    Object.assign(draft, fields, { tags }); if (unsaved?.date === v.date) Object.assign(unsaved.fields, fields);
    const box = document.getElementById("n"); if (box) { const at = [box.selectionStart, box.selectionEnd]; box.value = note; if (document.activeElement === box) box.setSelectionRange(...at); }
  }
  await api("PUT", "logs/" + v.date, fields); await api("DELETE", "voice/" + v.id); toast(t.voiceWritten); party(); return true;
}
function voiceRow(v) {
  return h("div", { className: "voice" }, h("b", {}, t.voiceNote), reading.has(v.id) ? h("p", { className: "busy", role: "status" }, t.voiceReading) : [h("p", { className: "muted" }, v.error === "no_speech" ? t.heardNothing : t.voiceWaiting + (v.error ? err(v.error) : "")),
    h("audio", { controls: true, preload: "none", src: v.url }), h("div", { className: "actions" }, S.ai && h("button", { type: "button", className: "link", onclick: act(async (b) => { b.textContent = t.vetReading; return (await writeDown(v)) ? t.voiceWritten : t.voiceWaiting; }) }, t.reread), h("button", { type: "button", className: "btn danger", onclick: twice(() => api("DELETE", "voice/" + v.id)) }, t.remove))]);
}
/** Not read yet, or refused only because the AI was overloaded: worth one try per visit. */
const waiting = (x) => !x.error || ["ai_busy", "ai_unreachable", "ai_quota"].includes(x.error);
const reading = new Set(), tried = new Set();
/** Redraws after background work, but not under the fingers of someone who is typing. */
function redrawSoon() {
  const el = document.activeElement;
  if (el?.matches("textarea, input:not([type=file])")) el.addEventListener("blur", () => setTimeout(redrawSoon, 500), { once: true }); else keepPlace();
}
/** Reads every photo that has no result yet, including ones cut off when the page was closed. Each is tried once by itself. */
async function readPending() {
  if (!S?.ai || S.demo || reading.size) return;
  for (let v; (v = S?.voice.find((x) => (x.heard || waiting(x)) && !tried.has(x.id))); ) {
    tried.add(v.id); reading.add(v.id); redrawSoon();
    try { await writeDown(v); } catch (x) { if (x.message === "network") { tried.delete(v.id); reading.delete(v.id); return redrawSoon(); } }
    reading.delete(v.id); try { await load(); } catch { return; } redrawSoon();
  }
  for (let p; (p = S?.photos.find((x) => !x.observation && waiting(x) && !tried.has(x.id))); ) {
    tried.add(p.id); reading.add(p.id); redrawSoon();
    try { await api("POST", `photos/${p.id}?lang=${lang}`); } catch (x) { if (x.message === "network") { tried.delete(p.id); reading.delete(p.id); return redrawSoon(); } }
    reading.delete(p.id); album = null; try { await load(); } catch { return; } redrawSoon();
  }
  getLook();
}
/** Up to five everyday pictures at once. One is read by the AI; the rest only go to the album, to spare the daily quota for faces. */
async function sendLife(files) {
  const pick = files.slice(0, 5), bad = []; let kept = 0;
  for (const [i, f] of [...pick.entries()].reverse()) {
    busy = t.albumAdding(pick.length - i, pick.length); render();
    try { await storePhoto(f, i ? "album" : "cat", await takenOn(f)); kept++; } catch (x) { bad.push(`${f.name}: ${err(x.message)}`); if (x.message === "signed_out") return (busy = ""); }
  }
  busy = ""; try { await load(); } catch { return; } render(); readPending();
  toast([...bad, kept && t.lifeSaved(kept), files.length > 5 && t.lifeMax].filter(Boolean).join("\n"), bad.length || files.length > 5 ? 9000 : 4000);
}
/** Browsers record in different formats, so everything becomes 16 kHz mono WAV. */
async function toWav(blob) {
  const ctx = new AudioContext(), src = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(src.duration * 16000)), 16000), n = off.createBufferSource(); n.buffer = src; n.connect(off.destination); n.start();
  const pcm = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + pcm.length * 2)), put = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  put(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); put(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, "data"); v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true)); return new Blob([v.buffer], { type: "audio/wav" });
}
async function record() {
  if (rec) return rec.stop();
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast(t.micDenied, 6000); }
  const parts = [], r = new MediaRecorder(stream), limit = setTimeout(() => r.state === "recording" && r.stop(), 120000); rec = r;
  r.ondataavailable = (e) => parts.push(e.data);
  r.onstop = async () => {
    clearTimeout(limit); stream.getTracks().forEach((x) => x.stop()); rec = null; busy = t.voiceSaving; render();
    try { await api("POST", "voice?date=" + logDate, await toWav(new Blob(parts, { type: r.mimeType })), "audio/wav"); await load(); toast(t.voiceSaved); }
    catch (x) { toast(x.message === "bad_file_type" || !x.message ? t.micFail : err(x.message), 6000); }
    busy = ""; render(); readPending();
  };
  r.start(); render();
}
function choice(k, levels, cls) {
  return h("div", {}, h("p", { className: "lab" }, t["ask_" + k]), h("div", { className: "pick " + cls }, levels.map((v) => h("button", { type: "button", "aria-pressed": String(draft[k] === v), onclick: () => { draft[k] = draft[k] === v ? null : v; change(k, draft[k]); render(); } }, t[`${k}_${v}`]))));
}
function logView() {
  if (draft?.date !== logDate) draft = newDraft();
  const due = weightDue(), today = S.photos.filter((p) => p.date === logDate);
  const file = (kind, text, d, cls) => h("label", { className: cls }, icon(d), text, h("input", { type: "file", accept: "image/*", disabled: !!busy || !!rec, multiple: kind === "cat", onchange: (e) => (kind === "cat" ? e.target.files.length && sendLife([...e.target.files]) : sendPhoto(e.target.files[0], kind)) }));
  const weightBox = h("div", {}, h("label", { htmlFor: "w" }, t.weight), due && h("p", { className: "muted" }, due), h("div", { className: "unit" }, h("input", { id: "w", type: "number", inputMode: "decimal", step: "0.01", min: "0.3", max: "20", value: draft.weight, oninput: (e) => (draft.weight = e.target.value), onchange: () => change("weight_kg", draft.weight) }), h("span", {}, "kg")));
  return [ weekCard(),
    h("section", { className: "panel" },
      h("div", { className: "capture" }, file("face", t.shootFace, FACE_ICON, ""), h("button", { type: "button", className: rec ? "rec" : "", disabled: !!busy, onclick: record }, icon(rec ? STOP : MIC), rec ? t.stopRec : t.startRec), file("cat", t.shootCat, CAM, "quiet")),
      !today.some((p) => p.kind === "face") && h("p", { className: "muted" }, t.faceTip),
      rec && h("p", { className: "busy", role: "status" }, t.recording), busy && h("p", { className: "busy", role: "status" }, busy), !S.ai && h("p", { className: "muted" }, t.noAiToday),
      S.voice.filter((v) => v.date === logDate).map(voiceRow), today.map(photoRow)),
    h("form", { className: "panel", onsubmit: (e) => { e.preventDefault(); document.activeElement?.blur(); flush(); } },
      choice("appetite", [0, 1, 2, 3], ""), draft.appetite === 0 && h("div", { className: "state soft_check" }, h("b", { "aria-hidden": "true" }, "!"), h("span", {}, t.notEating)),
      choice("activity", [0, 1, 2, 3], ""),
      h("div", {}, h("label", { htmlFor: "n" }, t.note), h("textarea", { id: "n", maxLength: 4000, placeholder: t.noteHint, value: draft.note, oninput: (e) => { draft.note = e.target.value; change("note", draft.note, 1200); } })),
      h("div", {}, h("p", { className: "lab" }, t.happened), h("div", { className: "chips" }, TAGS.map((k) => h("button", { type: "button", "aria-pressed": String(draft.tags.has(k)), onclick: (e) => { draft.tags.has(k) ? draft.tags.delete(k) : draft.tags.add(k); e.currentTarget.setAttribute("aria-pressed", String(draft.tags.has(k))); change("tags", [...draft.tags], 400); } }, t["t_" + k])))),
      due || draft.weight !== "" ? weightBox : h("details", {}, h("summary", {}, t.addWeight), weightBox),
      h("p", { className: "muted", id: "autosave", role: "status" }, unsaved ? t.saving : t.autosaves),
      h("details", {}, h("summary", {}, t.otherDay), h("label", { htmlFor: "d" }, t.date), h("input", { id: "d", type: "date", value: logDate, max: S.today, onchange: (e) => { if (e.target.value) { logDate = e.target.value; render(); } } })))];
}
const TAGS = ["vomiting", "stool", "drinking", "cold", "food_change", "vet", "medication", "visitor", "away"];

/* ---------- trends ---------- */
const lower = (x) => (lang === "en" ? x.toLowerCase() : x), cut = () => (range ? new Date(Date.parse(S.today) - range * 864e5).toISOString().slice(0, 10) : "");
function status(m) {
  const a = S.analysis[m], name = t["m_" + m];
  const title = { collecting: m === "weight" ? t.collecting(a.n, a.need) : t.v_none(name), stable: t.v_stable(name), trend_down: a.onset_date && t["v_down_" + (m === "weight" ? "weight" : "tap")](name, fmtFull(a.onset_date)), trend_up: t.v_up(name) }[a.status];
  const sub = { collecting: m === "weight" ? t.collectingHelp : t.v_noneHelp, stable: m === "weight" ? t.s_stable((a.mean - 2 * a.sigma || 0).toFixed(2), (a.mean + 2 * a.sigma || 0).toFixed(2)) : t.s_stableTap(a.values.slice(-14).filter((v) => v <= 1).length, Math.min(14, a.n)), trend_down: a.alert_date && t.s_down(fmtFull(a.alert_date)), trend_up: t.s_up }[a.status];
  return [h("h2", { className: "verdict" }, title), h("div", { className: "state " + a.status }, h("b", { "aria-hidden": "true" }, { trend_down: "▼", trend_up: "▲", stable: "✓", collecting: "…" }[a.status]), h("span", {}, sub))];
}
const key = (cls, text) => h("span", { className: "key" }, s("svg", { viewBox: "0 0 22 12", "aria-hidden": "true" }, ["band", "less", "usual"].includes(cls) ? s("rect", { class: cls, width: cls === "band" ? 22 : 10, x: cls === "band" ? 0 : 6, height: 12, rx: 2 }) : s("line", { class: cls, x1: 1, x2: 21, y1: 6, y2: 6, "stroke-width": 2 })), text);
const legend = (...k) => h("div", { className: "muted" }, h("figcaption", {}, k));
const refLine = () => {
  const r = +S.settings.ref_weight, w = S.analysis.weight.values.at(-1) ?? S.logs.filter((l) => l.weight_kg != null).at(-1)?.weight_kg; if (!r || !w) return null;
  const p = ((w - r) / r) * 100, a = Math.abs(p).toFixed(1); return `${w.toFixed(2)} kg. ` + (a === "0.0" ? t.refSame(r) : p < 0 ? t.refLoss(a, r) : t.refGain(a, r));
};
const table = (heads, rows) => h("details", {}, h("summary", {}, t.table), h("div", { className: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, heads.map((x) => h("th", {}, x)))), h("tbody", {}, rows.map((r) => h("tr", {}, r.map((x) => h("td", {}, x))))))));
function weightView() {
  const a = S.analysis.weight; if (!a.n) return h("section", { className: "panel" }, status("weight"));
  let idx = a.dates.map((_, i) => i).filter((i) => a.dates[i] > cut()); if (!idx.length) idx = [a.n - 1];
  const ready = a.status !== "collecting", rolling = ready && showRolling ? idx.filter((i) => i >= 4).map((i) => { const mu = a.values.slice(i - 4, i).reduce((x, y) => x + y) / 4; return { d: a.dates[i], lo: mu - 2 * a.sigma, hi: mu + 2 * a.sigma }; }) : [];
  const pts = idx.map((i) => ({ d: a.dates[i], v: a.values[i], tip: `${fmtFull(a.dates[i])}\n${a.values[i].toFixed(2)} kg` })), area = ready ? [pts[0], pts.at(-1)].map((p) => ({ d: p.d, lo: a.mean - 2 * a.sigma, hi: a.mean + 2 * a.sigma })) : [];
  return h("section", { className: "panel" }, status("weight"), refLine() && h("p", {}, refLine()),
    h("div", {}, plot({ pts, area, rolling, dots: true, H: 230, fmtDate, label: t.m_weight }), legend(key("l1", `${t.reading1} (kg)`), ready && key("band", t.band), rolling.length > 1 && key("l2", t.rolling))),
    ready && a.n > 5 && h("div", {}, h("label", { className: "check" }, h("input", { type: "checkbox", checked: showRolling, onchange: (e) => { showRolling = e.target.checked; render(); } }), t.showRolling), showRolling && h("p", { className: "muted" }, t.rollingHelp)),
    ready && a.n > 3 && h("div", {}, h("h3", {}, t.cusum), plot({ pts: idx.map((i) => ({ d: a.dates[i], v: a.cusum[i], tip: `${fmtFull(a.dates[i])}\n${a.cusum[i].toFixed(1)} / 5` })), zero: true, threshold: 5, filled: true, H: 110, fmtDate, label: t.cusum }), legend(key("thr", t.threshold))),
    table([t.date, "kg", ...(ready ? [t.cusum] : [])], [...idx].reverse().map((i) => [fmtFull(a.dates[i]), a.values[i].toFixed(2), ...(ready ? [a.cusum[i].toFixed(1)] : [])])));
}
function tapView(m) {
  const a = S.analysis[m], span = Math.min(range || 180, 180), days = Array.from({ length: span }, (_, i) => new Date(Date.parse(S.today) - (span - 1 - i) * 864e5).toISOString().slice(0, 10));
  const items = a.dates.map((d, i) => { const l = S.logs.find((q) => q.date === d); return { d, v: a.values[i], tip: [fmtFull(d), t[`${m}_${a.values[i]}`], ...(l?.tags ?? []).map((k) => t["t_" + k]), l?.note?.slice(0, 48)].filter(Boolean).join("\n") }; });
  return h("section", { className: "panel" }, status(m), a.n > 0 && [h("div", {}, strip({ days, rows: [0, 1, 2, 3].map((v) => t[`${m}_${v}`]), items, fmtDate, label: t["m_" + m] }), legend(key("less", t.lessThan), key("usual", t.usualOrMore))), table([t.date, t["m_" + m]], [...items].reverse().filter((x) => x.d >= days[0]).map((x) => [fmtFull(x.d), t[`${m}_${x.v}`]]))]);
}
const readAgain = (p) => reading.has(p.id) ? h("p", { className: "busy", role: "status" }, t.aiReading) : !p.observation && S.ai && !S.demo && h("button", { type: "button", className: "link", onclick: act(async (b) => { b.textContent = t.vetReading; const r = await api("POST", `photos/${p.id}?lang=${lang}`); if (r.error) return err(r.error); }, t.rereadPhoto) }, t.reread);
const sep = () => (lang === "zh" ? "，" : ". ");
function photoRow(p) {
  if (p.kind === "face") return h("div", { className: "photo" + (faceDraft?.id === p.id ? " scoring" : "") }, h("a", { href: p.url, target: "_blank", rel: "noopener" }, h("img", { src: p.url, alt: t.facePhoto, loading: "lazy" })),
    h("div", {}, h("b", {}, `${fmtFull(p.date)}${sep()}${t.facePhoto}`), p.error && h("p", { className: "muted" }, err(p.error)), readAgain(p), !reading.has(p.id) && faceResult(p), !S.demo && h("button", { type: "button", className: "btn danger", onclick: twice(() => { album = null; return api("DELETE", "photos/" + p.id); }) }, t.remove)));
  const o = p.observation, c = p.comparison, changed = c?.comparable ? Object.entries(c.signs).filter(([, v]) => v === "now").map(([k]) => t["sign_" + k]) : [];
  return h("div", { className: "photo" }, h("a", { href: p.url, target: "_blank", rel: "noopener" }, h("img", { src: p.url, alt: o?.description || t.photo, loading: "lazy" })),
    h("div", {}, h("b", {}, `${fmtFull(p.date)}${sep()}${t.lifePhoto}`), o?.description && h("p", { className: "muted" }, o.description),
      // Everyday pictures are for keeping. Say something about change only when there is something to say.
      changed.length > 0 && h("p", {}, t.cmpDiff(fmtFull(c.ref_date), changed.join(lang === "zh" ? "、" : ", "))),
      changed.length > 0 && h("p", { className: "muted" }, c.evidence), p.error && h("p", { className: "muted" }, err(p.error)), readAgain(p),
      !S.demo && h("button", { type: "button", className: "btn danger", onclick: twice(() => { album = null; return api("DELETE", "photos/" + p.id); }) }, t.remove)));
}
function photosView() {
  const cats = S.photos.filter((p) => p.kind === "cat"), hit = S.photo_signs.filter((x) => x.flagged), n = Math.max(0, ...S.photo_signs.map((x) => x.of)), now = cats.find((p) => p.comparison?.comparable), ref = now && cats.find((p) => p.id === now.comparison.ref_id);
  return h("section", { className: "panel" }, h("h2", { className: "verdict" }, hit.length ? t.ph_change(hit.map((x) => t["sign_" + x.sign]).join(lang === "zh" ? "、" : ", ")) : n ? t.ph_same : t.ph_wait),
    h("div", { className: "state " + (hit.length ? "soft_check" : "") }, h("b", { "aria-hidden": "true" }, hit.length ? "?" : n ? "✓" : "…"), h("span", {}, hit.length ? hit.map((x) => t.ph_hits(t["sign_" + x.sign], x.hits, x.of)).join(" ") + " " + t.ph_care : n ? t.ph_sameHelp(n) : t.ph_waitHelp)),
    ref && h("div", { className: "pair" }, [[ref, t.refPhoto], [now, t.newPhoto]].map(([p, l]) => h("figure", {}, h("img", { src: p.url, alt: l, loading: "lazy" }), h("figcaption", {}, `${l}${lang === "zh" ? "：" : ": "}${fmtFull(p.date)}`)))),
    cats.length ? h("details", {}, h("summary", {}, t.allPhotos), S.photos.filter((p) => p.kind !== "face").slice(0, 30).map(photoRow)) : null);
}
function vetText() {
  const E = T.en, out = [`${S.settings.cat_name || "Cat"}: home records to ${fmtFull(S.today, "en")}`], D = (d) => fmtFull(d, "en"), since = new Date(Date.parse(S.today) - 30 * 864e5).toISOString().slice(0, 10);
  const w = S.logs.filter((l) => l.weight_kg != null), last = w.at(-1), before = w.filter((l) => l.date <= since).at(-1), pc = (a, b) => `${a >= b ? "+" : "-"}${Math.abs(((a - b) / b) * 100).toFixed(1)}%`;
  if (last) { out.push(`\nWeight: ${last.weight_kg.toFixed(2)} kg on ${D(last.date)}.`); if (before && before !== last) out.push(`On ${D(before.date)}: ${before.weight_kg.toFixed(2)} kg (change ${pc(last.weight_kg, before.weight_kg)}).`); if (+S.settings.ref_weight) out.push(`Reference weight: ${S.settings.ref_weight} kg (now ${pc(last.weight_kg, +S.settings.ref_weight)}).`); }
  if (S.analysis.weight.status === "trend_down") out.push(`Weight has been drifting down since about ${D(S.analysis.weight.onset_date)}.`);
  for (const m of ["appetite", "activity"]) { const r = S.logs.filter((l) => l[m] != null && l.date > since); if (r.length) out.push(`${m === "appetite" ? "\n" : ""}${E["m_" + m]}, last 30 days: less than usual on ${r.filter((l) => l[m] <= 1).length} of ${r.length} recorded days${m === "appetite" ? `, almost nothing on ${r.filter((l) => l[m] === 0).length}` : ""}.`); }
  const signs = S.photo_signs.filter((x) => x.flagged); if (signs.length) out.push(`\nPhotos (AI comparison with an earlier photo, not validated): ${signs.map((x) => `${E["sign_" + x.sign].toLowerCase()} in ${x.hits} of ${x.of}`).join("; ")}.`);
  const faces = S.photos.filter((p) => p.face && p.date > since), sore = faces.filter((p) => p.level !== "low"); if (faces.length) out.push(`\nFace photos, last 30 days (Feline Grimace Scale, scored by AI and not validated; above 0.39 suggests acute pain): ${sore.length} of ${faces.length} raised.`, ...sore.slice(0, 10).map((p) => `- ${D(p.date)}: ${inTen(p.face)} (${(p.face.sum / p.face.max).toFixed(2)})${p.owner_face ? ", corrected by me" : ""}`));
  const ev = S.logs.filter((l) => l.date > since && (l.note || l.tags.length)).slice(-10); if (ev.length) out.push("\nOwner's notes, last 30 days:", ...ev.map((l) => `- ${D(l.date)}: ${[l.note, l.tags.map((x) => E["t_" + x].toLowerCase()).join(", ")].filter(Boolean).join(" / ")}`));
  const r = S.reports.filter((x) => x.status === "confirmed")[0], day = r ? S.reports.filter((x) => x.status === "confirmed" && x.report_date === r.report_date) : []; if (r) out.push(`\nLatest blood test: ${D(r.report_date)}${r.clinic ? ", " + r.clinic : ""}`, ...day.flatMap((x) => x.results).map((x) => `- ${x.name}: ${x.qualifier}${x.value} ${x.unit}${x.ref_low != null || x.ref_high != null ? ` (ref ${x.ref_low ?? ""}-${x.ref_high ?? ""})` : ""}${oor(x) ? " outside range" : ""}`));
  const c = labNotes(), v = c?.vet;
  if (v) {
    for (const { vet_info: i } of v.printed) out.push(`\nPrinted interpretation${i.author ? ` (${i.author})` : ""}: ${i.original.replace(/\s+/g, " ")}`);
    for (const q of v.told) out.push(`\nWhat I was told: ${q.vet_note_info?.en || q.vet_note}`);
    // With the vet's view on file, ask only about what it left open.
    const ask = [...(v.known ? v.missed : c.items.filter((i) => i.level !== "note")).map((i) => i.q), ...v.conflicts.map((q) => `${q.x.name} is ${q.x.qualifier ?? ""}${q.x.value} ${q.x.unit} on the report, but I understood it was ${q.says}. Which is right?`), ...v.follow_ups.map((f) => `Suggested with this test: ${f.en}. Has this been done, or is it still needed?`)];
    if (ask.length) out.push("\nQuestions I would like to ask:", ...ask.map((x) => `- ${x}`));
  }
  return out.join("\n");
}
function trendsView() {
  const txt = vetText();
  return [h("div", { className: "chips gap" }, [[30, t.last30], [90, t.last90], [0, t.all]].map(([n, l]) => h("button", { "aria-pressed": String(range === n), onclick: () => { range = n; render(); } }, l))), weightView(), faceView(), photosView(), tapView("appetite"), tapView("activity"),
    h("section", { className: "panel" }, h("h2", {}, t.vetSummary), h("p", { className: "muted" }, t.vetHelp), h("pre", { lang: "en" }, txt), h("button", { className: "btn alt", onclick: async () => { try { await navigator.clipboard.writeText(txt); toast(t.copied); } catch { toast(t.e_other); } } }, t.copy))];
}

/* ---------- blood tests ---------- */
const oor = (r) => (r.ref_high != null && r.value > r.ref_high ? 1 : r.ref_low != null && r.value < r.ref_low ? -1 : 0);
const blank = () => ({ code: "OTHER", name: "", qualifier: "", value: "", unit: "", ref_low: null, ref_high: null, warnings: [] });
function review(rep) {
  const hint = dateHint.get(rep.id), rows = rep.results.length ? rep.results.map((r) => ({ ...r })) : [blank()], date = h("input", { id: "rd", type: "date", required: true, max: S.today, value: rep.report_date ?? hint ?? "" }), clinic = h("input", { id: "rc", value: rep.clinic ?? "", maxLength: 100 }), list = h("div");
  const field = (r, k, label, cls, numeric) => { const id = crypto.randomUUID(); return h("div", { className: cls }, h("label", { htmlFor: id }, label), h("input", { id, value: (k === "value" ? r.qualifier ?? "" : "") + (r[k] ?? ""), inputMode: numeric ? "decimal" : "text", autocomplete: "off", oninput: (e) => { r[k] = e.target.value; } })); };
  const some = rep.id !== "new" && rep.status === "draft" && !rep.error && !rep.unverified;
  const one = (r) => h("div", { className: "result" + (r.warnings?.length ? " warned" : "") }, field(r, "name", t.analyte, "wide"), field(r, "value", t.value, "", true), field(r, "unit", t.unit, ""), field(r, "ref_low", t.low, "", true), field(r, "ref_high", t.high, "", true),
    h("div", {}, h("button", { type: "button", className: "btn danger", onclick: () => { rows.splice(rows.indexOf(r), 1); paint(); } }, t.remove)), r.warnings?.map((w) => h("p", { className: "warning full" }, "⚠ ", t["w_" + w])));
  // Only results in doubt are laid out; the rest stay one tap away. Rows added by hand are always shown.
  const paint = () => { const ask = some ? rows.filter((r) => r.warnings?.length || r.added) : rows, rest = rows.filter((r) => !ask.includes(r)); list.replaceChildren(...ask.map(one), ...(rest.length ? [h("details", {}, h("summary", {}, t.restOk(rest.length)), rest.map(one))] : [])); };
  paint();
  const parse = (r) => { const m = String(r.value).trim().match(/^([<>]?)\s*(.*)$/), typed = typeof r.value === "string"; return { ...r, code: rep.results.find((o) => o.name === r.name)?.code ?? "", flag: "", qualifier: typed ? m[1] : r.qualifier, value: m[2] }; };
  const src = `/api/files/report/${rep.id}`;
  return h("form", { className: "panel", onsubmit: act(async () => { await api("PUT", "reports/" + rep.id, { report_date: date.value, clinic: clinic.value, results: rows.filter((r) => r.name || r.value !== "").map(parse) }); nextReview(); scrollTo(0, 0); }) },
    h("h2", {}, rep.id === "new" ? t.manual : t.check, queue.length > 0 && h("span", { className: "muted" }, "  " + t.moreAfter(queue.length))), rep.error && h("div", { className: "state soft_check" }, h("span", {}, t.aiFail + err(rep.error) + " " + t.typeIn)), rep.error && rep.has_file && S.ai && h("button", { type: "button", className: "btn", onclick: act(async (b) => { b.textContent = t.uploading; const r = await api("POST", "reports/" + rep.id); if (r.error) return err(r.error); if (r.auto_saved) { nextReview(); return t.autoSaved; } return t.rereadDone; }) }, t.reread), rep.id !== "new" && !rep.error && h("p", { className: "muted" }, some && rows.some((r) => r.warnings?.length) ? t.checkSome : some ? t.checkRest : t.checkHelp), rep.unverified && !rep.error && h("p", { className: "warning" }, "⚠ ", t.unverified), rep.missed?.length > 0 && h("p", { className: "warning" }, "⚠ ", t.missed(rep.missed.join(lang === "zh" ? "、" : ", "))), rep.id !== "new" && !rep.error && !rep.report_date && h("p", { className: "warning" }, "⚠ ", hint ? t.dateHint(fmtFull(hint)) : t.noDate), rep.has_file && h("a", { href: src, target: "_blank", rel: "noopener" }, t.fullsize),
    h("div", { className: "row" }, h("div", {}, h("label", { htmlFor: "rd" }, t.reportDate), date), h("div", {}, h("label", { htmlFor: "rc" }, t.clinic), clinic)), list,
    h("div", { className: "actions" }, h("button", { type: "button", className: "btn alt", onclick: () => { rows.push({ ...blank(), added: true }); paint(); } }, t.addRow), h("button", { className: "btn" }, t.confirm), h("button", { type: "button", className: "link", onclick: () => { nextReview(); render(); scrollTo(0, 0); } }, t.later)));
}
/** Files go one at a time: the free AI quota is small, and one failure must not lose the others. */
async function sendReports(files) {
  const ids = [], again = new Set(), n = { saved: 0, dup: 0 }, bad = [];
  for (const [i, f] of files.entries()) {
    labBusy = files.length > 1 ? t.uploadingN(i + 1, files.length) : t.uploading; if (tab === "labs" && !reviewing) render();
    try {
      const pdf = f.type === "application/pdf", r = await api("POST", "reports", pdf ? f : await shrink(f, 2400, 0.9), pdf ? "application/pdf" : "image/jpeg");
      ids.push(r.id); if (r.duplicate) { n.dup++; again.add(r.id); } else if (r.auto_saved) n.saved++;
    } catch (x) { bad.push(`${f.name}: ${err(x.message)}`); if (x.message === "signed_out") break; }
  }
  labBusy = ""; try { await load(); } catch { return; }
  const mine = S.reports.filter((r) => ids.includes(r.id)), datesOf = (rs) => [...new Set(rs.map((r) => r.report_date).filter(Boolean))], fresh = datesOf(mine.filter((r) => !again.has(r.id))), dates = fresh.length ? fresh : datesOf(mine);
  queue = mine.filter((r) => r.status === "draft").map((r) => r.id);
  // Later pages often carry no date. Suggest the one shared by the rest of the batch, but let a person agree to it.
  if (dates.length === 1) for (const r of mine) if (r.status === "draft" && !r.report_date) dateHint.set(r.id, dates[0]);
  const waiting = queue.length; if (tab === "labs" && !reviewing) { reviewing = queue.shift() ?? null; scrollTo(0, 0); }
  render(); toast(bad.length ? bad.join("\n") : files.length === 1 ? (n.dup ? t.dup : n.saved ? t.autoSaved : t.rereadDone) : t.batchDone(n.saved, waiting, n.dup), bad.length ? 12000 : 7000);
}
const nextReview = () => { reviewing = null; while (queue.length && !reviewing) { const id = queue.shift(); if (S.reports.some((r) => r.id === id && r.status === "draft")) reviewing = id; } };

/** Notes for one test date, compared only with earlier tests. Without a date: the latest test. */
const labNotes = (date) => { const all = S.reports.filter((r) => r.status === "confirmed"), latest = all[0]?.report_date; return comment(date ? all.filter((r) => r.report_date <= date) : all, { weightFalling: (!date || date === latest) && S.analysis.weight.status === "trend_down" }); };
let labDate = null; // the test date chosen on the page, or null for the latest
const names = (xs) => xs.map((x) => `${x.name} ${x.qualifier ?? ""}${x.value}${oor(x) > 0 ? " ▲" : oor(x) < 0 ? " ▼" : ""}`).join(lang === "zh" ? "、" : ", ");
let vetDraft = null; // { id, text } while the vet's explanation is being written
/** Records speech and hands the transcript to `use`. */
async function dictate(b, use) {
  if (rec) return rec.stop();
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast(t.micDenied, 6000); }
  const parts = [], r = new MediaRecorder(stream), limit = setTimeout(() => r.state === "recording" && r.stop(), 120000); rec = r; b.textContent = t.stopRec;
  r.ondataavailable = (e) => parts.push(e.data);
  r.onstop = async () => {
    clearTimeout(limit); stream.getTracks().forEach((x) => x.stop()); rec = null; b.disabled = true; b.textContent = t.listening;
    try { const v = await api("POST", "voice/vet", await toWav(new Blob(parts, { type: r.mimeType })), "audio/wav"); v.transcript ? use(v.transcript) : toast(t.heardNothing, 5000); } catch (x) { toast(err(x.message), 6000); }
    b.disabled = false; b.textContent = t.vetSpeak;
  };
  r.start();
}
function vetBox(rep, hasPrinted) {
  if (S.demo) return null;
  const open = vetDraft?.id === rep.id, begin = () => { vetDraft = { id: rep.id, text: rep.vet_note }; render(); document.getElementById("vn")?.focus(); };
  if (!open && rep.vet_note) return h("div", { className: "actions" }, h("button", { className: "link", onclick: begin }, t.vetEdit), !rep.vet_note_info && S.ai && h("button", { className: "link", onclick: act(async () => { const r = await api("PUT", "vet/" + rep.id, { note: rep.vet_note }); if (r.error) return err(r.error); }) }, t.vetCompare));
  if (!open && hasPrinted) return h("button", { className: "link", onclick: begin }, t.vetAdd);
  if (!open) vetDraft = { id: rep.id, text: "" };
  const box = h("textarea", { id: "vn", maxLength: 2000, placeholder: t.vetHint, value: vetDraft.text, oninput: (e) => (vetDraft.text = e.target.value) });
  return h("form", { className: "vetform", onsubmit: act(async (b) => { b.textContent = t.saving; const r = await api("PUT", "vet/" + rep.id, { note: box.value }); vetDraft = null; if (r.error) return t.vetSavedOnly + err(r.error); }) },
    h("label", { htmlFor: "vn" }, t.vetAsk), !hasPrinted && h("p", { className: "muted" }, t.vetAskHelp), box,
    h("div", { className: "actions" }, h("button", { className: "btn" }, t.vetSave), S.ai && h("button", { type: "button", className: "btn alt", onclick: (e) => dictate(e.currentTarget, (x) => { box.value = vetDraft.text = joinText(box.value, x); }) }, t.vetSpeak), hasPrinted && h("button", { type: "button", className: "link", onclick: () => { vetDraft = null; render(); } }, t.cancel)));
}
function notesView() {
  const dates = [...new Set(S.reports.filter((r) => r.status === "confirmed" && r.report_date).map((r) => r.report_date))]; if (!dates.includes(labDate)) labDate = null;
  const c = labNotes(labDate); if (!c || !c.total) return null;
  const choose = dates.length > 1 && h("div", { className: "labdate" }, h("label", { htmlFor: "ld" }, t.labDate), h("select", { id: "ld", onchange: (e) => { if (rec) return render(); labDate = e.target.value; vetDraft = null; render(); document.getElementById("ld")?.focus(); } }, dates.map((d, i) => h("option", { value: d, selected: d === c.date }, fmtFull(d) + (i ? "" : t.labLatest)))));
  const days = Math.round((Date.parse(S.today) - Date.parse(c.date)) / 864e5), v = c.vet, day = S.reports.filter((r) => r.status === "confirmed" && r.report_date === c.date), unread = day.filter((r) => r.has_file && !r.vet_info), said = v.printed.length + v.told.length > 0;
  const own = v.told[0] ?? day[0], loose = v.missed.length + v.conflicts.length;
  return h("section", { className: "panel" }, choose, h("h2", { className: "verdict" }, c.outside ? t.nt_some(c.outside, c.total) : t.nt_ok(c.total)), h("p", { className: "muted" }, t.nt_date(fmtFull(c.date), days)),
    h("h3", {}, t.vetSaid),
    v.printed.map(({ vet_info: i }) => h("div", { className: "note vet" }, h("p", {}, i[lang] || i.original), h("p", { className: "muted" }, i.author ? t.vetBy(i.author) : t.vetPrinted), h("details", {}, h("summary", {}, t.vetOriginal), h("p", { lang: "en" }, i.original)))),
    v.told.map((r) => h("div", { className: "note vet" }, h("p", { className: "keep" }, r.vet_note), h("p", { className: "muted" }, t.vetTold))),
    unread.length > 0 && S.ai && !S.demo && h("div", {}, h("p", { className: "muted" }, t.vetUnread), h("button", { className: "btn alt", onclick: act(async (b) => { b.textContent = t.vetReading; const done = await Promise.allSettled(unread.map((r) => api("POST", "vet/" + r.id))), bad = done.find((d) => d.status === "rejected"); if (bad) return err(bad.reason.message); }, t.vetReadDone) }, t.vetRead)),
    (said || !unread.length || !S.ai) && vetBox(own, said),
    v.follow_ups.length > 0 && h("div", {}, h("h3", {}, t.vetNext), h("ul", {}, v.follow_ups.map((f) => h("li", {}, f[lang] || f.en)))),
    v.known && (loose ? h("div", { className: "state soft_check" }, h("b", { "aria-hidden": "true" }, "?"), h("div", {}, h("b", {}, t.gapTitle), v.missed.map((i) => h("p", {}, t.gapMissed(names(i.values)))), v.conflicts.map((q) => h("p", {}, t.gapConflict(q.x.name, t["says_" + q.says], `${q.x.qualifier ?? ""}${q.x.value} ${q.x.unit}`, t["says_" + q.is]))), h("p", {}, t.gapHelp))) : c.outside > 0 && h("div", { className: "state" }, h("b", { "aria-hidden": "true" }, "✓"), h("span", {}, t.gapNone))),
    c.items.length > 0 && h("details", { open: !v.known }, h("summary", {}, t.nt_each), c.items.map((i) => h("div", { className: "note" + (i.vet === "missed" ? " ask" : "") }, h("p", {}, h("b", {}, names(i.values)), i.vet && i.vet !== "minor" && h("span", { className: "muted" }, "  " + t["iv_" + i.vet])), h("p", {}, i[lang])))),
    v.printed.some((r) => r.vet_info.remarks) && h("details", {}, h("summary", {}, t.vetRemarks), v.printed.filter((r) => r.vet_info.remarks).map(({ vet_info: i }) => h("p", { className: "keep muted" }, (lang === "zh" && i.remarks_zh) || i.remarks))),
    c.weight && h("p", {}, t.nt_weight), h("p", { className: "muted" }, t.nt_foot));
}

function labsView() {
  if (reviewing) return review(reviewing === "new" ? { id: "new", results: [] } : S.reports.find((r) => r.id === reviewing));
  const done = S.reports.filter((r) => r.status === "confirmed"), by = {};
  for (const r of [...done].reverse()) for (const x of r.results) if (x.code !== "OTHER" && x.value_si != null && !by[x.code]?.some((o) => o.d === r.report_date && o.value_si === x.value_si)) (by[x.code] ??= []).push({ ...x, d: r.report_date, clinic: r.clinic });
  const n = (v) => +v.toPrecision(3);
  const charts = Object.entries(by).map(([code, xs]) => {
    const last = xs.at(-1), prev = xs.at(-2), out = oor(last), ch = prev && ((last.value_si - prev.value_si) / prev.value_si) * 100;
    const area = xs.filter((x) => x.ref_low_si != null && x.ref_high_si != null).map((x) => ({ d: x.d, lo: x.ref_low_si, hi: x.ref_high_si }));
    return h("div", {}, h("h3", {}, code), h("p", {}, h("b", { className: out ? "oor" : "" }, `${last.qualifier}${n(last.value_si)} ${last.unit_si}`), prev && h("span", { className: "muted" }, "  " + t.vsPrev(`${ch >= 0 ? "+" : "−"}${Math.abs(ch).toFixed(0)}%`))), out !== 0 && h("p", { className: "oor" }, (out > 0 ? "▲ " : "▼ ") + t.outside),
      xs.length > 1 && plot({ pts: xs.map((x) => ({ d: x.d, v: x.value_si, out: oor(x) !== 0, tip: `${fmtFull(x.d)}\n${x.qualifier}${n(x.value_si)} ${x.unit_si}${x.unit !== x.unit_si ? `\n(${x.value} ${x.unit})` : ""}\n${x.clinic}` })), area, dots: true, H: 150, fmtDate, label: `${code} ${last.unit_si}` })); });
  const drafts = S.reports.filter((r) => r.status === "draft"), file = h("input", { id: "rf", type: "file", accept: "application/pdf,image/*", multiple: true }), info = h("p", { className: "muted", role: "status" });
  const uploadBox = !S.demo && h("section", { className: "panel" }, h("h2", {}, t.uploadTitle), h("p", {}, S.ai ? t.uploadHelp : t.noAi), h("label", { htmlFor: "rf" }, t.upload), file, info, h("button", { className: "link", onclick: () => { reviewing = "new"; render(); } }, t.manual));
  file.disabled = !!labBusy; info.textContent = labBusy;
  file.addEventListener("change", () => file.files.length && sendReports([...file.files].slice(0, 12)));
  return [uploadBox, drafts.length > 0 && h("section", { className: "panel" }, h("h2", {}, t.draft), drafts.map((r) => h("div", { className: "actions report" }, h("span", {}, r.report_date ? fmtFull(r.report_date) : r.clinic || t.original), h("button", { className: "btn", onclick: () => { reviewing = r.id; render(); } }, t.review), h("button", { className: "btn danger", onclick: twice(() => api("DELETE", "reports/" + r.id)) }, t.remove)))),
    notesView(),
    charts.length > 0 && h("section", { className: "panel" }, h("h2", {}, t.labTrends), h("p", { className: "muted" }, t.labHelp), h("div", { className: "multiples" }, charts)),
    h("section", { className: "panel" }, h("h2", {}, t.reports), done.length ? done.map((r) => h("details", { className: "report" }, h("summary", {}, [fmtFull(r.report_date), r.clinic].filter(Boolean).join(lang === "zh" ? "，" : ", ")), h("div", { className: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, [t.analyte, t.value, `${t.low} / ${t.high}`].map((x) => h("th", {}, x)))), h("tbody", {}, r.results.map((x) => h("tr", {}, h("td", {}, x.name), h("td", { className: oor(x) ? "oor" : "" }, `${oor(x) > 0 ? "▲ " : oor(x) < 0 ? "▼ " : ""}${x.qualifier}${x.value} ${x.unit}`), h("td", {}, `${x.ref_low ?? ""} – ${x.ref_high ?? ""}`)))))),
      r.auto && h("p", { className: "muted" }, t.autoNote), !S.demo && h("div", { className: "actions" }, r.has_file && h("a", { href: "/api/files/report/" + r.id, target: "_blank", rel: "noopener" }, t.original), h("button", { className: "link", onclick: () => { reviewing = r.id; render(); scrollTo(0, 0); } }, t.edit), h("button", { className: "btn danger", onclick: twice(() => api("DELETE", "reports/" + r.id)) }, t.remove)))) : h("p", { className: "muted" }, t.noReports))];
}

/* ---------- settings, method, sign in ---------- */
function settingsView() {
  const st = S.settings, f = (id, label, type, extra = {}) => h("div", {}, h("label", { htmlFor: id }, label), h("input", { id, type, value: st[id] ?? "", ...extra })), ids = ["cat_name", "ref_weight", "scale", "baseline_weight"];
  return [h("form", { className: "panel", onsubmit: act(() => api("PUT", "settings", Object.fromEntries(ids.map((k) => [k, document.getElementById(k).value])))) },
      h("div", { className: "row" }, f("cat_name", t.catName, "text"), f("ref_weight", `${t.refWeight} (kg)`, "number", { step: "0.01", min: "0.3", max: "20" })), h("p", { className: "muted" }, t.refHelp),
      h("div", {}, h("label", { htmlFor: "scale" }, t.scale), h("select", { id: "scale" }, ["pet", "held"].map((v) => h("option", { value: v, selected: (st.scale || "pet") === v }, t["scale_" + v])))),
      f("baseline_weight", t.baseStart, "date"), h("p", { className: "muted" }, t.baseHelp), h("button", { className: "btn" }, t.saveSettings)),
    h("section", { className: "panel" }, h("h2", {}, t.cat_title), h("label", { className: "check" }, h("input", { type: "checkbox", checked: store.get("mg_cat") !== "off", onchange: (e) => { store.set("mg_cat", e.target.checked ? "on" : "off"); wakeCat(); } }), t.cat_show),
      h("p", { className: "muted" }, S.look ? t.cat_breed(S.look["breed_" + lang]) : t.cat_need), S.ai && h("button", { type: "button", className: "btn alt", onclick: act(async (b) => { b.textContent = t.vetReading; await api("POST", "look"); }, t.cat_redrawn) }, S.look ? t.cat_redraw : t.cat_draw)),
    h("section", { className: "panel" }, h("p", {}, t.privacy), h("a", { href: "/api/export" }, t.exportData), h("p", { className: "muted" }, t.exportHelp))];
}
const methodView = () => [[t.m1, t.m1t], [t.m2, t.m2t, true], [t.m3, t.m3t], [t.m4, t.m4t]].map(([a, b, fig]) => h("section", { className: "panel" }, h("h2", {}, a), h("p", {}, b), fig && [h("img", { className: "plot", src: "/detection.png", alt: t.m2t }), h("p", { className: "muted" }, t.m2c)]));
function signin(e) {
  const p = h("input", { id: "pc", type: "password", autocomplete: "current-password", required: true });
  return h("form", { className: "signin", onsubmit: act(() => api("POST", "login", { passcode: p.value }), "") }, h("div", { className: "panel" }, h("h1", {}, "MultiGuard Diary"), h("p", { className: "muted" }, e ? err(e) : t.signinHelp), h("div", {}, h("label", { htmlFor: "pc" }, t.passcode), p), h("div", { className: "actions" }, h("button", { className: "btn" }, t.signin), h("a", { href: "/demo" }, t.openDemo))));
}
function go(x) { if (rec) return; vetDraft = null; labDate = null; faceDraft = null; tab = x; reviewing = null; render(); scrollTo(0, 0); }
let bootError = null;
function render() {
  t = T[lang]; document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
  const flip = h("button", { className: "link", lang: lang === "zh" ? "en" : "zh-Hant", onclick: () => { lang = lang === "zh" ? "en" : "zh"; store.set("mg_lang", lang); render(); } }, t.other);
  if (!S) { hideMascot(); return root.replaceChildren(isApp ? signin(bootError) : h("div", { className: "signin" }, err(bootError))); }
  const tabs = S.demo ? ["trends", "labs", "album", "method"] : ["log", "trends", "labs", "album", "settings"], view = { log: logView, trends: trendsView, labs: labsView, album: albumView, settings: settingsView, method: methodView }[tab]();
  root.replaceChildren(h("div", { className: "wrap" }, h("header", { className: "top" }, h("h1", {}, S.settings.cat_name || "MultiGuard Diary", S.settings.cat_name && h("span", {}, "  MultiGuard Diary")), flip, !S.demo && h("button", { className: "link", onclick: async () => { await api("POST", "logout").catch(() => {}); S = null; bootError = null; render(); } }, t.signout)),
    S.demo && h("p", { className: "banner" }, t.demoNote), tab !== "settings" && tab !== "method" && photoStrip(), h("main", {}, [view].flat(9).filter(Boolean))), h("nav", {}, tabs.map((x) => h("button", { "aria-current": x === tab ? "page" : null, onclick: () => go(x) }, t[x]))));
  if (film?.isConnected) film.scrollLeft = stripPos; wakeCat();
}
load().catch((e) => { bootError = e.message === "signed_out" ? null : e.message; }).finally(() => { render(); readPending(); });
// Phones suspend pages in the background, which cuts a reading off. Pick it up on return.
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { flush(); readPending(); } else flush(); });
