// Port of analysis/detector.py. Change that file first, then run make_golden.py and `npm test`.
export const BASELINE_N = 14, K = 0.5, H = 12, Z_CLIP = 4, SOFT_Z = 2.5, CAP = 2 * H;

export type Status = "collecting" | "stable" | "soft_check" | "trend_down" | "trend_up";
export interface Analysis {
  status: Status; n: number; need?: number;
  mean?: number; sigma?: number; z?: number; lo?: number; hi?: number;
  cusum?: number[]; onset?: number | null; alert_at?: number | null;
}

export function analyse(values: number[], floors: { floor_abs?: number; floor_rel?: number } = {}): Analysis {
  const n = values.length;
  if (n < BASELINE_N) return { status: "collecting", n, need: BASELINE_N };
  const base = values.slice(0, BASELINE_N);
  const mean = base.reduce((a, b) => a + b, 0) / BASELINE_N;
  const sd = Math.sqrt(base.reduce((a, x) => a + (x - mean) ** 2, 0) / (BASELINE_N - 1));
  const sigma = Math.max(sd, floors.floor_abs ?? 0, (floors.floor_rel ?? 0) * Math.abs(mean));
  let lo = 0, hi = 0, z = 0;
  let onset: number | null = null, alertAt: number | null = null;
  const cusum: number[] = [];
  values.forEach((x, i) => {
    z = (x - mean) / sigma;
    if (i < BASELINE_N) { cusum.push(0); return; }
    const zc = Math.max(-Z_CLIP, Math.min(Z_CLIP, z));
    const prev = lo;
    lo = Math.min(CAP, Math.max(0, lo - zc - K));
    hi = Math.min(CAP, Math.max(0, hi + zc - K));
    if (lo > 0 && prev === 0) onset = i;
    if (lo === 0) onset = null;
    alertAt = lo > H ? (alertAt ?? i) : null;
    cusum.push(lo);
  });
  const status: Status = lo > H ? "trend_down" : n > BASELINE_N && z <= -SOFT_Z ? "soft_check" : hi > H ? "trend_up" : "stable";
  const down = status === "trend_down";
  return { status, n, mean, sigma, z, lo, hi, cusum, onset: down ? onset : null, alert_at: down ? alertAt : null };
}
