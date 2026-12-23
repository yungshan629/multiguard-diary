import { taps, weight, type Analysis, type Scale } from "./detector.ts";

export interface Log { date: string; weight_kg: number | null; appetite: number | null; activity: number | null; note: string; tags: string[] }
export interface Series extends Analysis { dates: string[]; values: number[]; onset_date: string | null; alert_date: string | null }
export type Metric = "weight" | "appetite" | "activity";

export function analyseLogs(logs: Log[], settings: Record<string, string>): Record<Metric, Series> {
  const run = (field: "weight_kg" | "appetite" | "activity", from: string, f: (v: number[]) => Analysis): Series => {
    const rows = logs.filter((l) => l[field] !== null && l.date >= from).sort((a, b) => (a.date < b.date ? -1 : 1));
    const values = rows.map((r) => r[field] as number), dates = rows.map((r) => r.date), a = f(values);
    return { ...a, dates, values, onset_date: a.onset == null ? null : dates[a.onset], alert_date: a.alert_at == null ? null : dates[a.alert_at] };
  };
  const scale: Scale = settings.scale === "held" ? "held" : "pet";
  return { weight: run("weight_kg", settings.baseline_weight ?? "", (v) => weight(v, scale)), appetite: run("appetite", "", taps), activity: run("activity", "", taps) };
}
export const localDate = (tz: string, at = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(at);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400_000).toISOString().slice(0, 10);
