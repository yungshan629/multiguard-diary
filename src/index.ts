import { type Env, HttpError } from "./env.ts";
import { login, logout, signedIn } from "./auth.ts";
import { cleanLab, doubts, type LabRow } from "./labs.ts";
import { comparePhotos, describeCat, hearNote, hearVet, readFace, readLook, readReport, readVetComments, readVetNote, TAGS, type Media } from "./gemini.ts";
import { faceScore, markFaces, photoSigns, type Comparison } from "./detector.ts";
import { addDays, analyseLogs, localDate, type Log } from "./state.ts";
import { demoState } from "./demo.ts";
import { deleteFile, getFile, putFile } from "./files.ts";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s: unknown): s is string => typeof s === "string" && ISO.test(s) && !Number.isNaN(Date.parse(s)) && addDays(s, 0) === s;
const text = (x: unknown, max: number) => (typeof x === "string" ? x : "").trim().slice(0, max);
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf", "audio/wav": "wav" };
const SETTINGS = ["cat_name", "ref_weight", "baseline_weight", "scale"];

async function logs(env: Env): Promise<Log[]> {
  const { results } = await env.DB.prepare("SELECT date, weight_kg, appetite, activity, note, tags FROM daily_logs ORDER BY date").all<any>();
  return results.map((r) => ({ ...r, tags: JSON.parse(r.tags) }));
}
async function settings(env: Env): Promise<Record<string, string>> {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  return Object.fromEntries(results.map((r) => [r.key, r.value]));
}

async function state(env: Env) {
  const [l, { look, ...s }, photos, reports, results, voice, wall] = await Promise.all([
    logs(env), settings(env),
    env.DB.prepare("SELECT id, date, kind, observation, comparison, owner_face, error FROM photos WHERE kind <> 'album' ORDER BY date DESC, created_at DESC LIMIT 120").all<any>(),
    env.DB.prepare("SELECT id, status, report_date, clinic, error, raw_extraction, vet_info, vet_note, vet_note_info, file_key IS NOT NULL AS has_file FROM lab_reports ORDER BY report_date DESC, created_at DESC").all<any>(),
    env.DB.prepare("SELECT * FROM lab_results ORDER BY report_id, position").all<any>(),
    env.DB.prepare("SELECT id, date, heard, error, created_at FROM voice_notes ORDER BY created_at").all<any>(),
    album(env, 0, 24),
  ]);
  const by: Record<string, any[]> = {};
  for (const r of results.results) (by[r.report_id] ??= []).push(r.value_si === null ? { ...r, ...siOf(r) } : r); // units learned since it was saved
  return {
    demo: false, today: localDate(env.TIMEZONE), settings: s, look: look ? JSON.parse(look) : null, wall: wall.photos, logs: l, ai: Boolean(env.GEMINI_API_KEY || (env.OTHER_AI_KEY && env.OTHER_AI_MODEL)),
    photos: markFaces(photos.results.map((p) => ({ ...p, url: `/api/files/photo/${p.id}`, observation: p.observation && JSON.parse(p.observation), comparison: p.comparison && JSON.parse(p.comparison), owner_face: p.owner_face && JSON.parse(p.owner_face) }))),
    photo_signs: photoSigns(photos.results.filter((p) => p.comparison && p.date >= (s.baseline_weight ?? "")).reverse().map((p) => JSON.parse(p.comparison) as Comparison)),
    reports: reports.results.map(({ raw_extraction, ...r }) => ({ ...r, has_file: Boolean(r.has_file),
      ...readingInfo(raw_extraction), vet_info: r.vet_info && JSON.parse(r.vet_info), vet_note: r.vet_note ?? "", vet_note_info: r.vet_note_info && JSON.parse(r.vet_note_info),
      results: r.status === "draft" ? draftRows(raw_extraction) : by[r.id] ?? [] })),
    voice: voice.results.map((v) => ({ ...v, heard: v.heard && JSON.parse(v.heard), url: `/api/files/voice/${v.id}` })),
    analysis: analyseLogs(l, s),
  };
}
const siOf = (r: any) => { const c = cleanLab(r); return c && { code: c.code, value_si: c.value_si, unit_si: c.unit_si, ref_low_si: c.ref_low_si, ref_high_si: c.ref_high_si }; };
const readingInfo = (raw: string | null) => { const o = raw ? JSON.parse(raw) : null; return { auto: o?.auto_saved === true, unverified: o?.unverified === true, missed: o?.missed ?? [] }; };
const cleanRows = (raw: any): LabRow[] => (Array.isArray(raw?.results) ? raw.results : []).slice(0, 80).map(cleanLab).filter((x: LabRow | null) => x !== null);
const draftRows = (raw: string | null): LabRow[] => {
  const o = raw ? JSON.parse(raw) : null;
  return cleanRows(o).map((r, i) => ({ ...r, warnings: (o.doubts?.[i] ?? r.warnings).filter((w: string) => w !== "unit" || r.warnings.includes("unit")) }));
};

/** Updates only the fields that were sent, so a single tap never overwrites the rest of the day. */
async function saveLog(env: Env, date: string, b: any) {
  if (!isDate(date) || date > addDays(localDate(env.TIMEZONE), 1)) throw new HttpError(400, "bad_date");
  const set: Record<string, string | number | null> = {};
  if ("weight_kg" in b) {
    const w = b.weight_kg === null || b.weight_kg === "" ? null : Number(b.weight_kg);
    if (w !== null && !(w >= 0.3 && w <= 20)) throw new HttpError(400, "bad_weight");
    set.weight_kg = w;
  }
  for (const k of ["appetite", "activity"]) if (k in b) {
    if (b[k] !== null && ![0, 1, 2, 3].includes(b[k])) throw new HttpError(400, "bad_level");
    set[k] = b[k];
  }
  if ("note" in b) set.note = text(b.note, 4000);
  if ("tags" in b) set.tags = JSON.stringify((Array.isArray(b.tags) ? b.tags : []).filter((t: string) => TAGS.includes(t)));
  const cols = Object.keys(set); // fixed names from the code above, never from the request
  if (!cols.length) throw new HttpError(400, "bad_json");
  await env.DB.prepare(`INSERT INTO daily_logs (date, updated_at, ${cols.join(", ")}) VALUES (?, ?, ${cols.map(() => "?").join(", ")})
    ON CONFLICT(date) DO UPDATE SET updated_at = excluded.updated_at, ${cols.map((c) => `${c} = excluded.${c}`).join(", ")}`)
    .bind(date, new Date().toISOString(), ...Object.values(set)).run();
  await recordAlerts(env);
}

/** Keeps a dated history of trend alerts, so later error analysis can see what was raised and when. */
async function recordAlerts(env: Env) {
  const a = analyseLogs(await logs(env), await settings(env));
  const ins = Object.entries(a).filter(([, s]) => s.status === "trend_down").map(([m, s]) =>
    env.DB.prepare("INSERT OR IGNORE INTO alerts (metric, onset, raised_on, detail) VALUES (?,?,?,?)")
      .bind(m, s.onset_date, s.alert_date, JSON.stringify({ mean: s.mean, cusum: s.cusum?.at(-1), value: s.values.at(-1), n: s.n })));
  if (ins.length) await env.DB.batch(ins);
}

async function upload(req: Request, maxMb: number, allowed: "image" | "report" | "audio"): Promise<Media> {
  const mime = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  const ok = allowed === "audio" ? mime === "audio/wav" : mime in EXT && mime !== "audio/wav" && (allowed === "report" || mime !== "application/pdf");
  if (!ok) throw new HttpError(415, "bad_file_type");
  if (Number(req.headers.get("content-length") ?? 0) > maxMb * 1e6) throw new HttpError(413, "file_too_big");
  const bytes = await req.arrayBuffer();
  if (!bytes.byteLength) throw new HttpError(400, "empty_file");
  if (bytes.byteLength > maxMb * 1e6) throw new HttpError(413, "file_too_big");
  // Trust the first bytes, not the declared type.
  const b = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength)), at = (i: number, s: string) => [...s].every((c, j) => b[i + j] === c.charCodeAt(0));
  const real = at(0, "%PDF") ? "application/pdf" : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : at(1, "PNG") ? "image/png" : at(0, "RIFF") && at(8, "WEBP") ? "image/webp" : at(0, "RIFF") && at(8, "WAVE") ? "audio/wav" : "";
  if (real !== mime) throw new HttpError(415, "bad_file_type");
  return { mime, bytes };
}
const errCode = (e: unknown) => (e instanceof HttpError ? e.code : (console.error(e), "ai_failed"));

const load = async (env: Env, p: { file_key: string; mime: string }): Promise<Media | null> => {
  const f = await getFile(env, p.file_key);
  return f === null ? null : { mime: p.mime, bytes: await new Response(f).arrayBuffer() };
};

async function addPhoto(req: Request, env: Env, url: URL) {
  const date = url.searchParams.get("date"), asked = url.searchParams.get("kind") ?? "", kind = ["face", "album"].includes(asked) ? asked : "cat";
  if (!isDate(date) || date > addDays(localDate(env.TIMEZONE), 1)) throw new HttpError(400, "bad_date");
  const file = await upload(req, 6, "image"), id = crypto.randomUUID(), file_key = `photos/${id}.${EXT[file.mime]}`;
  await putFile(env, file_key, file.mime, file.bytes);
  await env.DB.prepare("INSERT INTO photos (id, date, kind, file_key, mime, created_at) VALUES (?,?,?,?,?,?)").bind(id, date, kind, file_key, file.mime, new Date().toISOString()).run();
  // Reading comes as a second request. A phone may drop this page at any time, and then only the reading is lost, never the photo.
  return { id, kind };
}

/** The photo wall: every picture of the cat, newest first, a page at a time. */
async function album(env: Env, offset: number, size = 60) {
  const [page, total] = await env.DB.batch<any>([
    env.DB.prepare("SELECT id, date, kind, json_extract(observation, '$.description') AS description FROM photos ORDER BY date DESC, created_at DESC, id LIMIT ? OFFSET ?").bind(size, offset),
    env.DB.prepare("SELECT COUNT(*) AS n FROM photos")]);
  return { photos: page.results.map(withLinks), total: total.results[0].n };
}
const withLinks = (p: any) => ({ ...p, url: `/api/files/photo/${p.id}`, thumb: `/api/files/thumb/${p.id}` });
/** Every picture of one week, for the weekly collage. The collage itself is drawn in the browser and not stored. */
async function week(env: Env, start: string | null) {
  if (!isDate(start)) throw new HttpError(400, "bad_date");
  const { results } = await env.DB.prepare("SELECT id, date, kind FROM photos WHERE date BETWEEN ? AND ? ORDER BY date, created_at LIMIT 100").bind(start, addDays(start, 6)).all<any>();
  return { photos: results.map(withLinks) };
}
/** Colours in the cartoon from the latest clear face photo, plus a clear body photo when there is one. */
async function drawLook(env: Env) {
  const newest = (kind: string, seen: string) => env.DB.prepare(`SELECT file_key, mime FROM photos WHERE kind = ? AND json_extract(observation, ?) = 1 AND json_extract(observation, '$.image_quality') = 'good' ORDER BY date DESC, created_at DESC LIMIT 1`).bind(kind, seen).first<{ file_key: string; mime: string }>();
  const rows = (await Promise.all([newest("face", "$.face_visible"), newest("cat", "$.cat_visible")])).filter((r) => r !== null);
  const files = (await Promise.all(rows.map((r) => load(env, r)))).filter((f) => f !== null);
  if (!files.length) throw new HttpError(409, "no_photo");
  const look = await readLook(env, files);
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('look', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(JSON.stringify(look)).run();
  return look;
}
const thumbKey = (id: string) => `thumbs/${id}.jpg`;

/** Keeps a recording first. Turning it into text is a second request, so closing the page cannot lose what was said. */
async function addVoice(req: Request, env: Env, date: string | null) {
  if (!isDate(date) || date > addDays(localDate(env.TIMEZONE), 1)) throw new HttpError(400, "bad_date");
  const audio = await upload(req, 5, "audio"), id = crypto.randomUUID(), file_key = `voice/${id}.wav`;
  await putFile(env, file_key, audio.mime, audio.bytes);
  await env.DB.prepare("INSERT INTO voice_notes (id, date, file_key, mime, created_at) VALUES (?,?,?,?,?)").bind(id, date, file_key, audio.mime, new Date().toISOString()).run();
  return { id };
}
async function readVoice(env: Env, id: string) {
  const row = await env.DB.prepare("SELECT file_key, mime FROM voice_notes WHERE id = ?").bind(id).first<{ file_key: string; mime: string }>(), file = row && (await load(env, row));
  if (!file) throw new HttpError(404, "not_found");
  let heard: any = null, error: string | null = null;
  try { heard = await hearNote(env, file); if (!heard.transcript) { heard = null; error = "no_speech"; } } catch (e) { error = errCode(e); }
  await env.DB.prepare("UPDATE voice_notes SET heard = ?, error = ? WHERE id = ?").bind(heard && JSON.stringify(heard), error, id).run();
  return { heard, error };
}

/** Has the AI read a stored photo: right after the upload, or again after a failure. */
async function rereadPhoto(env: Env, id: string, lang: string) {
  const row = await env.DB.prepare("SELECT id, date, kind, file_key, mime FROM photos WHERE id = ?").bind(id).first<{ id: string; date: string; kind: string; file_key: string; mime: string }>();
  const file = row && (await load(env, row));
  if (!row || !file) throw new HttpError(404, "not_found");
  return readPhoto(env, row, file, lang);
}

async function readPhoto(env: Env, { id, date, kind }: { id: string; date: string; kind: string }, file: Media, lang: string) {
  let observation: any = null, comparison: Comparison | null = null, error: string | null = null;
  try {
    if (kind === "face") {
      observation = await readFace(env, file, lang);
    } else {
      observation = await describeCat(env, file, lang);
      if (observation.cat_visible && observation.image_quality === "good") {
        // Reference: the earliest clear photo from the same angle since the baseline date.
        const start = (await settings(env)).baseline_weight ?? "";
        const ref = await env.DB.prepare(`SELECT id, date, file_key, mime FROM photos WHERE kind = 'cat' AND date >= ? AND date < ? AND json_extract(observation, '$.cat_visible') = 1
          AND json_extract(observation, '$.image_quality') = 'good' AND json_extract(observation, '$.view') = ? ORDER BY date, created_at LIMIT 1`)
          .bind(start, date, observation.view).first<{ id: string; date: string; file_key: string; mime: string }>();
        const old = ref && (await load(env, ref));
        if (ref && old) comparison = { ref_id: ref.id, ref_date: ref.date, ...(await comparePhotos(env, old, file, lang)) };
      }
    }
  } catch (e) { error = errCode(e); }
  await env.DB.prepare("UPDATE photos SET observation = ?, comparison = ?, error = ? WHERE id = ?").bind(observation && JSON.stringify(observation), comparison && JSON.stringify(comparison), error, id).run();
  return { id, kind, observation, comparison, error };
}

async function addReport(req: Request, env: Env) {
  const file = await upload(req, 8, "report");
  const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", file.bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const dup = await env.DB.prepare("SELECT id, status, error FROM lab_reports WHERE sha256 = ?").bind(sha).first<{ id: string; status: string; error: string | null }>();
  if (dup && !(dup.status === "draft" && dup.error)) return { id: dup.id, duplicate: true };
  const id = dup?.id ?? crypto.randomUUID();
  if (!dup) {
    const file_key = `reports/${id}.${EXT[file.mime]}`;
    await putFile(env, file_key, file.mime, file.bytes);
    await env.DB.prepare("INSERT INTO lab_reports (id, sha256, file_key, mime, status, created_at) VALUES (?,?,?,?,'draft',?)").bind(id, sha, file_key, file.mime, new Date().toISOString()).run();
  }
  return readAndSave(env, id, file);
}

/** Tries a stored report again, for example after the AI service was busy. */
async function rereadReport(env: Env, id: string) {
  const row = await env.DB.prepare("SELECT file_key, mime FROM lab_reports WHERE id = ? AND status = 'draft' AND file_key IS NOT NULL").bind(id).first<{ file_key: string; mime: string }>();
  const file = row && (await load(env, row));
  if (!file) throw new HttpError(404, "not_found");
  return readAndSave(env, id, file);
}

async function readAndSave(env: Env, id: string, file: Media) {
  let raw: any = null, error: string | null = null, rows: LabRow[] = [];
  try {
    const [first, second, vet] = await Promise.allSettled([readReport(env, file, 1), readReport(env, file, 2), readVetComments(env, file)]);
    // The comments are kept apart from the numbers: if they cannot be read, the page offers to try again.
    if (vet.status === "fulfilled") await env.DB.prepare("UPDATE lab_reports SET vet_info = ? WHERE id = ?").bind(JSON.stringify(vet.value), id).run();
    if (first.status === "rejected") throw first.reason;
    raw = first.value; rows = cleanRows(raw);
    if (!raw.is_lab_report || !rows.length) error = "not_a_report";
    const again = second.status === "fulfilled" ? cleanRows(second.value) : [];
    raw.unverified = second.status === "rejected"; // only one reading: a person checks everything
    if (second.status === "fulfilled") {
      if (second.value.report_date !== raw.report_date) raw.report_date = null; // the date places the point on the chart
      const { results } = await env.DB.prepare("SELECT r.code, r.value_si FROM lab_results r JOIN lab_reports p ON p.id = r.report_id WHERE p.status = 'confirmed' AND r.value_si IS NOT NULL AND r.code <> 'OTHER' ORDER BY p.report_date").all<{ code: string; value_si: number }>();
      const d = doubts(rows, again, Object.fromEntries(results.map((x) => [x.code, x.value_si])));
      raw.doubts = d.perRow; raw.missed = d.missed;
      // A row the cleaner had to drop had no usable number, so it cannot pass unseen.
      if (rows.length < raw.results.length) raw.missed.push(...raw.results.filter((x: any) => !cleanLab(x)).map((x: any) => text(x?.name, 60) || "?"));
    }
  } catch (e) { error = errCode(e); }
  const date = isDate(raw?.report_date) && raw.report_date <= localDate(env.TIMEZONE) ? raw.report_date : null, clinic = text(raw?.clinic, 100);
  const clean = !error && !!date && !raw.unverified && !raw.missed.length && raw.doubts.every((w: string[]) => !w.length);
  if (clean) raw.auto_saved = true;
  await env.DB.prepare("UPDATE lab_reports SET raw_extraction = ?, error = ?, report_date = ?, clinic = ? WHERE id = ?").bind(raw && JSON.stringify(raw), error, date, clinic, id).run();
  if (clean) await saveReport(env, id, { report_date: date, clinic, results: rows });
  return { id, error, auto_saved: clean };
}

/** Reads the printed comments of a stored report, for files added before this existed or when the AI was busy. */
async function rereadVet(env: Env, id: string) {
  const row = await env.DB.prepare("SELECT file_key, mime FROM lab_reports WHERE id = ? AND file_key IS NOT NULL").bind(id).first<{ file_key: string; mime: string }>();
  const file = row && (await load(env, row));
  if (!file) throw new HttpError(404, "not_found");
  await env.DB.prepare("UPDATE lab_reports SET vet_info = ? WHERE id = ?").bind(JSON.stringify(await readVetComments(env, file)), id).run();
}

/** The owner's record of what the vet said. The words are saved even if the comparison cannot be made. */
async function saveVetNote(env: Env, id: string, b: any) {
  const note = text(b.note, 2000);
  const done = await env.DB.prepare("UPDATE lab_reports SET vet_note = ?, vet_note_info = NULL WHERE id = ?").bind(note || null, id).run();
  if (!done.meta.changes) throw new HttpError(404, "not_found");
  if (!note) return { compared: true };
  try { await env.DB.prepare("UPDATE lab_reports SET vet_note_info = ? WHERE id = ? AND vet_note = ?").bind(JSON.stringify(await readVetNote(env, note)), id, note).run(); }
  catch (e) { return { compared: false, error: errCode(e) }; }
  return { compared: true };
}

async function confirmReport(env: Env, id: string, b: any) {
  const saved = await saveReport(env, id, b);
  await env.DB.prepare("UPDATE lab_reports SET raw_extraction = json_remove(raw_extraction, '$.auto_saved') WHERE id = ? AND raw_extraction IS NOT NULL").bind(saved.id).run();
  return saved;
}

/** Puts values on the charts: after the owner confirms them, or directly when two readings agree and nothing looks unusual. */
async function saveReport(env: Env, id: string, b: any) {
  if (!isDate(b.report_date) || b.report_date > addDays(localDate(env.TIMEZONE), 1)) throw new HttpError(400, "bad_date");
  const rows = (Array.isArray(b.results) ? b.results : []).slice(0, 80).map(cleanLab);
  if (!rows.length || rows.includes(null)) throw new HttpError(400, "bad_result");
  const now = new Date().toISOString(), clinic = text(b.clinic, 100);
  const head = id === "new"
    ? env.DB.prepare("INSERT INTO lab_reports (id, sha256, status, report_date, clinic, created_at, confirmed_at) VALUES (?1,?2,'confirmed',?3,?4,?5,?5)").bind((id = crypto.randomUUID()), `manual-${id}`, b.report_date, clinic, now)
    : env.DB.prepare("UPDATE lab_reports SET status='confirmed', error=NULL, report_date=?, clinic=?, confirmed_at=? WHERE id=?").bind(b.report_date, clinic, now, id);
  if (!(await env.DB.prepare("SELECT 1 FROM lab_reports WHERE id = ?").bind(id).first()) && !b.manual) throw new HttpError(404, "not_found");
  await env.DB.batch([head, env.DB.prepare("DELETE FROM lab_results WHERE report_id = ?").bind(id), ...rows.map((r: LabRow, i: number) =>
    env.DB.prepare("INSERT INTO lab_results (report_id,position,code,name,qualifier,value,unit,ref_low,ref_high,value_si,unit_si,ref_low_si,ref_high_si) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id, i, r.code, r.name, r.qualifier, r.value, r.unit, r.ref_low, r.ref_high, r.value_si, r.unit_si, r.ref_low_si, r.ref_high_si))]);
  return { id };
}

async function remove(env: Env, table: "photos" | "lab_reports" | "voice_notes", id: string) {
  const row = await env.DB.prepare(`SELECT file_key FROM ${table} WHERE id = ?`).bind(id).first<{ file_key: string | null }>();
  if (!row) throw new HttpError(404, "not_found");
  await env.DB.batch([...(table === "lab_reports" ? [env.DB.prepare("DELETE FROM lab_results WHERE report_id = ?").bind(id)] : []), env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id)]);
  if (row.file_key) await deleteFile(env, row.file_key);
  if (table === "photos") await deleteFile(env, thumbKey(id));
}

async function api(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url), [, , a, b, c] = url.pathname.split("/"), m = req.method, route = `${m} ${a ?? ""}`;
  if (route === "GET demo") return Response.json(demoState(localDate(env.TIMEZONE)), { headers: { "cache-control": "public, max-age=600" } });
  if (m !== "GET" && req.headers.get("origin") !== url.origin) throw new HttpError(403, "bad_origin");
  if (route === "POST login") return login(req, env);
  if (route === "POST logout") return logout(req);
  if (!(await signedIn(req, env))) throw new HttpError(401, "signed_out");
  const json = () => req.json<any>().catch(() => { throw new HttpError(400, "bad_json"); });

  switch (route) {
    case "GET state": return Response.json(await state(env));
    case "GET export": {
      const alerts = await env.DB.prepare("SELECT * FROM alerts ORDER BY raised_on").all();
      const raw = await env.DB.prepare("SELECT id, raw_extraction FROM lab_reports").all();
      return new Response(JSON.stringify({ ...(await state(env)), alerts: alerts.results, model_readings: raw.results }, null, 1),
        { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="multiguard-${localDate(env.TIMEZONE)}.json"` } });
    }
    case "PUT logs": await saveLog(env, b, await json()); break;
    case "DELETE logs": await env.DB.prepare("DELETE FROM daily_logs WHERE date = ?").bind(b ?? "").run(); break;
    case "PUT settings": {
      const s = await json(), ops = [];
      for (const k of SETTINGS) if (typeof s[k] === "string") {
        const v = text(s[k], 40);
        if (k.startsWith("baseline_") && v && !isDate(v)) throw new HttpError(400, "bad_date");
        if (k === "ref_weight" && v && !(Number(v) >= 0.3 && Number(v) <= 20)) throw new HttpError(400, "bad_weight");
        if (k === "scale" && v !== "pet" && v !== "held") throw new HttpError(400, "bad_json");
        ops.push(env.DB.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2").bind(k, v));
      }
      if (ops.length) await env.DB.batch(ops);
      break;
    }
    case "POST photos": return Response.json(b ? await rereadPhoto(env, b, url.searchParams.get("lang") ?? "zh") : await addPhoto(req, env, url));
    // The recording is read once and never stored; the owner checks the text before saving it.
    case "POST voice": return Response.json(b === "vet" ? await hearVet(env, await upload(req, 5, "audio")) : b ? await readVoice(env, b) : await addVoice(req, env, url.searchParams.get("date")));
    case "DELETE voice": await remove(env, "voice_notes", b); break;
    case "PUT photos": { // the owner's correction of a face score
      const face = faceScore((await json()).parts);
      if (!face) throw new HttpError(400, "bad_face");
      const done = await env.DB.prepare("UPDATE photos SET owner_face = ? WHERE id = ? AND kind = 'face'").bind(JSON.stringify(face), b ?? "").run();
      if (!done.meta.changes) throw new HttpError(404, "not_found");
      break;
    }
    case "GET album": return Response.json(await album(env, Math.max(0, Math.trunc(Number(url.searchParams.get("offset"))) || 0)));
    case "GET week": return Response.json(await week(env, url.searchParams.get("start")));
    case "POST look": return Response.json(await drawLook(env));
    case "PUT thumbs": { // a small copy for the photo wall, made in the browser
      const small = await upload(req, 0.3, "image");
      if (small.mime !== "image/jpeg") throw new HttpError(415, "bad_file_type");
      if (!(await env.DB.prepare("SELECT 1 FROM photos WHERE id = ?").bind(b ?? "").first())) throw new HttpError(404, "not_found");
      await deleteFile(env, thumbKey(b)); await putFile(env, thumbKey(b), small.mime, small.bytes);
      break;
    }
    case "DELETE photos": await remove(env, "photos", b); break;
    case "POST reports": return Response.json(b ? await rereadReport(env, b) : await addReport(req, env));
    case "POST vet": await rereadVet(env, b); break;
    case "PUT vet": return Response.json(await saveVetNote(env, b, await json()));
    case "PUT reports": { const body = await json(); return Response.json(await confirmReport(env, b, { ...body, manual: b === "new" })); }
    case "DELETE reports": await remove(env, "lab_reports", b); break;
    case "GET files": {
      const small = b === "thumb" ? await getFile(env, thumbKey(c ?? "")) : null;
      if (small) return new Response(small, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=604800" } });
      const row = await env.DB.prepare(`SELECT file_key, mime FROM ${b === "photo" || b === "thumb" ? "photos" : b === "voice" ? "voice_notes" : "lab_reports"} WHERE id = ?`).bind(c ?? "").first<{ file_key: string | null; mime: string }>();
      const o = row?.file_key ? await getFile(env, row.file_key) : null;
      if (!o) throw new HttpError(404, "not_found");
      return new Response(o, { headers: { "content-type": row!.mime, "cache-control": "private, max-age=3600" } });
    }
    default: throw new HttpError(404, "not_found");
  }
  return Response.json({ ok: true });
}

export default {
  async fetch(req, env) {
    let res: Response;
    try { res = await api(req, env); }
    catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      const h = e instanceof HttpError ? e : new HttpError(500, "server_error");
      res = Response.json({ error: h.code }, { status: h.status });
    }
    res = new Response(res.body, res);
    if (!res.headers.has("cache-control")) res.headers.set("cache-control", "no-store");
    res.headers.set("x-content-type-options", "nosniff");
    return res;
  },
  async scheduled(_c, env) { await recordAlerts(env); },
} satisfies ExportedHandler<Env>;
