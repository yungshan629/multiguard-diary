import { analyse, type Analysis } from "./detector.ts";

export interface Log { date: string; weight_kg: number | null; kcal: number | null; meals: unknown[]; note: string; tags: string[] }
export interface Series extends Analysis { dates: string[]; values: number[]; baseline_start: string | null; onset_date: string | null; alert_date: string | null }
export const METRICS = {
  weight: { field: "weight_kg", floors: { floor_abs: 0.04 } },  // scale resolution plus daily fluctuation
  kcal: { field: "kcal", floors: { floor_rel: 0.05 } },
} as const;

export function analyseLogs(logs: Log[], settings: Record<string, string>): Record<keyof typeof METRICS, Series> {
  const run = (m: keyof typeof METRICS): Series => {
    const { field, floors } = METRICS[m], start = settings[`baseline_${m}`] || null;
    const rows = logs.filter((l) => l[field] !== null && (!start || l.date >= start)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const values = rows.map((r) => r[field] as number), dates = rows.map((r) => r.date), a = analyse(values, floors);
    return { ...a, dates, values, baseline_start: start, onset_date: a.onset == null ? null : dates[a.onset], alert_date: a.alert_at == null ? null : dates[a.alert_at] };
  };
  return { weight: run("weight"), kcal: run("kcal") };
}
export const localDate = (tz: string, at = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(at);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400_000).toISOString().slice(0, 10);
