import { type Env, HttpError } from "./env.ts";
import { login, logout, signedIn } from "./auth.ts";
import { cleanLab, type LabRow } from "./labs.ts";
import { readPhoto, readReport } from "./gemini.ts";
import { addDays, analyseLogs, localDate, type Log } from "./state.ts";
import { demoState } from "./demo.ts";
import { deleteFile, getFile, putFile } from "./files.ts";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s: unknown): s is string => typeof s === "string" && ISO.test(s) && !Number.isNaN(Date.parse(s)) && addDays(s, 0) === s;
const text = (x: unknown, max: number) => (typeof x === "string" ? x : "").trim().slice(0, max);
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const TAGS = ["cold", "food_change", "vet", "medication", "visitor", "away"];
const SETTINGS = ["cat_name", "ref_weight", "baseline_weight", "baseline_kcal"];

async function logs(env: Env): Promise<Log[]> {
  const { results } = await env.DB.prepare("SELECT date, weight_kg, kcal, meals, note, tags FROM daily_logs ORDER BY date").all<any>();
  return results.map((r) => ({ ...r, meals: JSON.parse(r.meals), tags: JSON.parse(r.tags) }));
}
async function settings(env: Env): Promise<Record<string, string>> {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  return Object.fromEntries(results.map((r) => [r.key, r.value]));
}

async function state(env: Env) {
  const [l, s, foods, photos, reports, results] = await Promise.all([
    logs(env), settings(env),
    env.DB.prepare("SELECT id, name, kcal100, active FROM foods ORDER BY id").all(),
    env.DB.prepare("SELECT id, date, observation, error FROM photos ORDER BY date DESC, created_at DESC LIMIT 60").all<any>(),
    env.DB.prepare("SELECT id, status, report_date, clinic, error, raw_extraction, file_key IS NOT NULL AS has_file FROM lab_reports ORDER BY report_date DESC, created_at DESC").all<any>(),
    env.DB.prepare("SELECT * FROM lab_results ORDER BY report_id, position").all<any>(),
  ]);
  const by: Record<string, any[]> = {};
  for (const r of results.results) (by[r.report_id] ??= []).push(r);
  return {
    demo: false, today: localDate(env.TIMEZONE), settings: s, logs: l, foods: foods.results, ai: Boolean(env.GEMINI_API_KEY),
    photos: photos.results.map((p) => ({ ...p, url: `/api/files/photo/${p.id}`, observation: p.observation && JSON.parse(p.observation) })),
    reports: reports.results.map(({ raw_extraction, ...r }) => ({ ...r, has_file: Boolean(r.has_file),
      results: r.status === "draft" ? draftRows(raw_extraction) : by[r.id] ?? [] })),
    analysis: analyseLogs(l, s),
  };
}
const draftRows = (raw: string | null): LabRow[] =>
  raw ? (JSON.parse(raw).results ?? []).slice(0, 80).map(cleanLab).filter((x: LabRow | null) => x !== null) : [];

async function saveLog(env: Env, date: string, b: any) {
  if (!isDate(date) || date > addDays(localDate(env.TIMEZONE), 1)) throw new HttpError(400, "bad_date");
  const w = b.weight_kg === null || b.weight_kg === "" || b.weight_kg === undefined ? null : Number(b.weight_kg);
  if (w !== null && !(w >= 0.3 && w <= 20)) throw new HttpError(400, "bad_weight");
  const { results: foods } = await env.DB.prepare("SELECT id, name, kcal100 FROM foods").all<{ id: number; name: string; kcal100: number | null }>();
  const old = await env.DB.prepare("SELECT meals FROM daily_logs WHERE date = ?").bind(date).first<{ meals: string }>();
  const frozen: any[] = old ? JSON.parse(old.meals) : [];
  const meals = (Array.isArray(b.meals) ? b.meals : []).slice(0, 20).map((m: any) => {
    const f = foods.find((x) => x.id === Number(m.food_id)), g = Number(m.g);
    if (!f || m.g === "" || m.g === null || !(g >= 0 && g <= 1000)) throw new HttpError(400, "bad_meal");
    // Editing an old day must not re-price it with today's food label.
    return { food_id: f.id, name: f.name, g, kcal100: frozen.find((x) => x.food_id === f.id)?.kcal100 ?? f.kcal100 };
  });
  const known = meals.length > 0 && meals.every((m: any) => m.kcal100 !== null || m.g === 0);
  const kcal = known ? Math.round(meals.reduce((a: number, m: any) => a + (m.g * (m.kcal100 ?? 0)) / 100, 0)) : null;
  const tags = (Array.isArray(b.tags) ? b.tags : []).filter((t: string) => TAGS.includes(t));
  await env.DB.prepare(`INSERT INTO daily_logs (date, weight_kg, meals, kcal, note, tags, updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7)
    ON CONFLICT(date) DO UPDATE SET weight_kg=?2, meals=?3, kcal=?4, note=?5, tags=?6, updated_at=?7`)
    .bind(date, w, JSON.stringify(meals), kcal, text(b.note, 1000), JSON.stringify(tags), new Date().toISOString()).run();
  await recordAlerts(env);
}

/** Keeps a dated history of trend alerts, so later error analysis can see what was raised and when. */
async function recordAlerts(env: Env) {
  const a = analyseLogs(await logs(env), await settings(env));
  const ins = Object.entries(a).filter(([, s]) => s.status === "trend_down").map(([m, s]) =>
    env.DB.prepare("INSERT OR IGNORE INTO alerts (metric, onset, raised_on, detail) VALUES (?,?,?,?)")
      .bind(m, s.onset_date, s.alert_date, JSON.stringify({ mean: s.mean, sigma: s.sigma, cusum: s.lo, value: s.values.at(-1) })));
  if (ins.length) await env.DB.batch(ins);
}

async function upload(req: Request, maxMb: number, pdf: boolean) {
  const mime = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!EXT[mime] || (mime === "application/pdf" && !pdf)) throw new HttpError(415, "bad_file_type");
  if (Number(req.headers.get("content-length") ?? 0) > maxMb * 1e6) throw new HttpError(413, "file_too_big");
  const bytes = await req.arrayBuffer();
  if (!bytes.byteLength) throw new HttpError(400, "empty_file");
  if (bytes.byteLength > maxMb * 1e6) throw new HttpError(413, "file_too_big");
  // Trust the first bytes, not the declared type.
  const b = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength)), at = (i: number, s: string) => [...s].every((c, j) => b[i + j] === c.charCodeAt(0));
  const real = at(0, "%PDF") ? "application/pdf" : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : at(1, "PNG") ? "image/png" : at(0, "RIFF") && at(8, "WEBP") ? "image/webp" : "";
  if (real !== mime) throw new HttpError(415, "bad_file_type");
  return { mime, bytes };
}
const errCode = (e: unknown) => (e instanceof HttpError ? e.code : (console.error(e), "ai_failed"));

async function addPhoto(req: Request, env: Env, url: URL) {
  const date = url.searchParams.get("date"), lang = url.searchParams.get("lang") ?? "zh";
  if (!isDate(date)) throw new HttpError(400, "bad_date");
  const file = await upload(req, 6, false), id = crypto.randomUUID(), file_key = `photos/${id}.${EXT[file.mime]}`;
  await putFile(env, file_key, file.mime, file.bytes);
  const now = new Date().toISOString();
  await env.DB.prepare("INSERT INTO photos (id, date, file_key, mime, created_at) VALUES (?,?,?,?,?)").bind(id, date, file_key, file.mime, now).run();
  // The photo is already safe; a failed description must not lose it.
  const log = await env.DB.prepare("SELECT note FROM daily_logs WHERE date = ?").bind(date).first<{ note: string }>();
  let observation = null, error = null;
  try { observation = await readPhoto(env, file, log?.note ?? "", lang); } catch (e) { error = errCode(e); }
  await env.DB.prepare("UPDATE photos SET observation = ?, error = ? WHERE id = ?").bind(observation && JSON.stringify(observation), error, id).run();
  return { id, observation, error };
}

async function addReport(req: Request, env: Env) {
  const file = await upload(req, 8, true);
  const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", file.bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const dup = await env.DB.prepare("SELECT id, status, error FROM lab_reports WHERE sha256 = ?").bind(sha).first<{ id: string; status: string; error: string | null }>();
  if (dup && !(dup.status === "draft" && dup.error)) return { id: dup.id, duplicate: true };
  const id = dup?.id ?? crypto.randomUUID();
  if (!dup) {
    const file_key = `reports/${id}.${EXT[file.mime]}`;
    await putFile(env, file_key, file.mime, file.bytes);
    await env.DB.prepare("INSERT INTO lab_reports (id, sha256, file_key, mime, status, created_at) VALUES (?,?,?,?,'draft',?)").bind(id, sha, file_key, file.mime, new Date().toISOString()).run();
  }
  let raw: any = null, error: string | null = null;
  try {
    raw = await readReport(env, file);
    if (!raw.is_lab_report || !Array.isArray(raw.results) || !raw.results.length) error = "not_a_report";
  } catch (e) { error = errCode(e); }
  await env.DB.prepare("UPDATE lab_reports SET raw_extraction = ?, error = ?, report_date = ?, clinic = ? WHERE id = ?")
    .bind(raw && JSON.stringify(raw), error, isDate(raw?.report_date) ? raw.report_date : null, text(raw?.clinic, 100), id).run();
  return { id, error };
}

/** Saves the values the owner has checked. Nothing from the model reaches a chart before this. */
async function confirmReport(env: Env, id: string, b: any) {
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

async function remove(env: Env, table: "photos" | "lab_reports", id: string) {
  const row = await env.DB.prepare(`SELECT file_key FROM ${table} WHERE id = ?`).bind(id).first<{ file_key: string | null }>();
  if (!row) throw new HttpError(404, "not_found");
  await env.DB.batch([...(table === "lab_reports" ? [env.DB.prepare("DELETE FROM lab_results WHERE report_id = ?").bind(id)] : []), env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id)]);
  if (row.file_key) await deleteFile(env, row.file_key);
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
    case "POST foods": case "PUT foods": {
      const f = await json(), name = text(f.name, 60), k = f.kcal100 === null || f.kcal100 === "" || f.kcal100 === undefined ? null : Number(f.kcal100);
      if (!name || (k !== null && !(k >= 0 && k <= 900))) throw new HttpError(400, "bad_food");
      if (m === "POST") await env.DB.prepare("INSERT INTO foods (name, kcal100) VALUES (?, ?)").bind(name, k).run();
      else await env.DB.prepare("UPDATE foods SET name = ?, kcal100 = ?, active = ? WHERE id = ?").bind(name, k, f.active === false ? 0 : 1, Number(b)).run();
      break;
    }
    case "PUT settings": {
      const s = await json(), ops = [];
      for (const k of SETTINGS) if (typeof s[k] === "string") {
        const v = text(s[k], 40);
        if (k.startsWith("baseline_") && v && !isDate(v)) throw new HttpError(400, "bad_date");
        if (k === "ref_weight" && v && !(Number(v) >= 0.3 && Number(v) <= 20)) throw new HttpError(400, "bad_weight");
        ops.push(env.DB.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2").bind(k, v));
      }
      if (ops.length) await env.DB.batch(ops);
      break;
    }
    case "POST photos": return Response.json(await addPhoto(req, env, url));
    case "DELETE photos": await remove(env, "photos", b); break;
    case "POST reports": return Response.json(await addReport(req, env));
    case "PUT reports": { const body = await json(); return Response.json(await confirmReport(env, b, { ...body, manual: b === "new" })); }
    case "DELETE reports": await remove(env, "lab_reports", b); break;
    case "GET files": {
      const row = await env.DB.prepare(`SELECT file_key, mime FROM ${b === "photo" ? "photos" : "lab_reports"} WHERE id = ?`).bind(c ?? "").first<{ file_key: string | null; mime: string }>();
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
