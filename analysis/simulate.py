"""How often does each rule notice a slow decline, at the SAME false-alarm rate?

Simulated daily weights for a 4.4 kg cat: AR(1) noise, 0.05 kg SD, 0.01 kg scale.
All data here are simulated. Run: python analysis/simulate.py
"""
import json, pathlib
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from detector import BASELINE_N, K, H, Z_CLIP

OUT = pathlib.Path(__file__).parent
R, WARM, HORIZON = 8000, 30, 90      # runs, days before change, days followed
MU, SD, FLOOR = 4.4, 0.05, 0.04
rng = np.random.default_rng(20261223)


def series(rate_per_week, rho, runs=R):
    T = WARM + HORIZON
    e = rng.normal(0, SD * np.sqrt(1 - rho**2), (runs, T))
    x = np.empty_like(e); x[:, 0] = rng.normal(0, SD, runs)
    for t in range(1, T):
        x[:, t] = rho * x[:, t-1] + e[:, t]
    d = np.maximum(0, np.arange(T) - WARM + 1) / 7
    return np.round(MU * (1 - rate_per_week * d) + x, 2)


def cusum_path(x):
    b = x[:, :BASELINE_N]
    mu, s = b.mean(1), np.maximum(b.std(1, ddof=1), FLOOR)
    S, out = np.zeros(len(x)), np.zeros_like(x)
    for t in range(BASELINE_N, x.shape[1]):
        z = np.clip((x[:, t] - mu) / s, -Z_CLIP, Z_CLIP)
        S = np.maximum(0, S - z - K); out[:, t] = S
    return out


def rolling_z(x, w):
    out = np.zeros_like(x)
    for t in range(w, x.shape[1]):
        b = x[:, t-w:t]
        out[:, t] = (x[:, t] - b.mean(1)) / np.maximum(b.std(1, ddof=1), FLOOR)
    return out


def three_low(x, w):
    """Original plan, level 2: score is the depth held for 3 days running."""
    z = -rolling_z(x, w)
    out = np.zeros_like(z)
    out[:, 2:] = np.minimum(np.minimum(z[:, 2:], z[:, 1:-1]), z[:, :-2])
    return out


def first(score, thr):
    hit = score[:, WARM:] > thr
    return np.where(hit.any(1), hit.argmax(1) + 1, np.inf)


RULES = {
    "Rolling 14-day baseline": lambda x: three_low(x, 14),
    "Rolling 30-day baseline": lambda x: three_low(x, 30),
    "Fixed baseline + CUSUM": cusum_path,
}
ORIGINAL = {"Rolling 14-day baseline": 1.0, "Rolling 30-day baseline": 1.0, "Fixed baseline + CUSUM": H}
RATES = [0.0025, 0.005, 0.01, 0.02]
summary = {}
for rho in (0.0, 0.3, 0.6):
    null = series(0, rho); res = {}
    for name, f in RULES.items():
        s0 = f(null)
        thr = float(np.quantile(s0[:, WARM:].max(1), 0.90))   # 10% false alarms in 90 days
        res[name] = {"false_alarm_90d_as_designed": round(float(np.isfinite(first(s0, ORIGINAL[name])).mean()), 3),
                     "matched_threshold": round(thr, 2), "matched": {}, "as_designed": {}}
    for r in RATES:
        x = series(r, rho)
        for name, f in RULES.items():
            s = f(x)
            for key, thr in (("matched", res[name]["matched_threshold"]), ("as_designed", ORIGINAL[name])):
                d = first(s, thr); med = np.median(d)
                res[name][key][str(r)] = {"detected_90d": round(float(np.isfinite(d).mean()), 3),
                                          "median_days": None if np.isinf(med) else float(med)}
    # Level 1 of the original plan: any single day below -1.5 rolling SDs
    z1 = rolling_z(null, 14)[:, WARM:] < -1.5
    res["_level1_question_rate_per_day_one_metric"] = round(float(z1.mean()), 3)
    summary[f"rho={rho}"] = res
(OUT / "results.json").write_text(json.dumps(summary, indent=1))

fig, ax = plt.subplots(figsize=(7.2, 4.2), dpi=160)
cols = ["#f47230", "#00b894", "#257de0"]
for name, c in zip(RULES, cols):
    y = [100 * summary["rho=0.3"][name]["matched"][str(r)]["detected_90d"] for r in RATES]
    ax.plot([100 * r for r in RATES], y, color=c, lw=2, marker="o", ms=7, label=name)
ax.set(xlabel="Weight loss per week (% of body weight)", ylabel="Noticed within 90 days (%)", ylim=(0, 104))
ax.set_xticks([.25, .5, 1, 2]); ax.grid(axis="y", color="#e7e7e7", lw=.8); ax.set_axisbelow(True)
for s in ("top", "right"): ax.spines[s].set_visible(False)
ax.legend(frameon=False, fontsize=8.5)
fig.text(.01, .01, "Simulated data, 8,000 runs per point. Every rule tuned to 10% false alarms per 90 days.", fontsize=7, color="#555")
fig.tight_layout(rect=(0, .03, 1, 1)); fig.savefig(OUT.parent / "public" / "detection.png")
print(json.dumps(summary))
