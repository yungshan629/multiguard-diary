"""Does occasional recording still catch a slow decline? All data here are simulated.

Weight: a 4.4 kg cat weighed once a week for 6 months, reading noise 0.05 or 0.10 kg.
Taps:   "ate less than usual" on 15% of ordinary days, recorded on about 60% of days.
Run: python analysis/simulate.py
"""
import json, pathlib
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from detector import BASELINE_N, SIGMA, K, H, Z_CLIP, UP, DOWN, H_TAP

OUT, R = pathlib.Path(__file__).parent, 20000
rng = np.random.default_rng(20261223)
WARM, WEEKS, MU = 6, 26, 4.4             # readings before the decline, readings followed


def weights(rate, sigma, every=1):
    t = np.arange(WARM + WEEKS // every)
    d = np.maximum(0, t - WARM + 1) * every
    return np.round(MU * (1 - rate * d) + rng.normal(0, sigma, (R, len(t))), 2)


def cusum(x, sigma):
    mu, S, out = x[:, :BASELINE_N].mean(1), np.zeros(len(x)), np.zeros_like(x)
    for t in range(BASELINE_N, x.shape[1]):
        z = np.clip((x[:, t] - mu) / sigma, -Z_CLIP, Z_CLIP)
        S = np.maximum(0, S - z - K); out[:, t] = S
    return out


def rolling(x, sigma, w=4):
    out = np.full_like(x, -9.0)
    for t in range(w, x.shape[1]):
        out[:, t] = (x[:, t-w:t].mean(1) - x[:, t]) / sigma
    return out


def summarise(score, thr, every=1):
    hit = score[:, WARM:] > thr
    first = np.where(hit.any(1), (hit.argmax(1) + 1) * every, np.inf); m = np.median(first)
    return {"noticed": round(float(hit.any(1).mean()), 3), "median_weeks": None if np.isinf(m) else float(m)}


RATES, RULES, res = [0.0025, 0.005, 0.0075, 0.01], {"Rolling average": rolling, "Fixed baseline + CUSUM": cusum}, {}
for scale, sg in SIGMA.items():
    r = res[scale] = {}
    null = weights(0, sg)
    thr = {n: float(np.quantile(f(null, sg)[:, WARM:].max(1), .90)) for n, f in RULES.items()}
    r["false_alarm_26w_in_app"] = summarise(cusum(null, sg), H)["noticed"]
    r["false_alarm_26w_in_app_fortnightly"] = summarise(cusum(weights(0, sg, 2), sg), H, 2)["noticed"]
    for q in RATES:
        x = weights(q, sg)
        r[str(q)] = {**{n: summarise(f(x, sg), thr[n]) for n, f in RULES.items()},
                     "in_app": summarise(cusum(x, sg), H), "in_app_fortnightly": summarise(cusum(weights(q, sg, 2), sg), H, 2)}

def tap_run(p, days, seen=.6):
    S, first = np.zeros(R), np.full(R, np.inf)
    for t in range(days):
        rec, less = rng.random(R) < seen, rng.random(R) < p
        S = np.where(rec, np.maximum(0, S + np.where(less, UP, DOWN)), S)
        first = np.where((S > H_TAP) & np.isinf(first), t + 1, first)
    m = np.median(first)
    return {"noticed": round(float(np.isfinite(first).mean()), 3), "median_days": None if np.isinf(m) else float(m)}
res["taps"] = {"false_alarm_90d": tap_run(.15, 90)["noticed"], "less_on_45pct_30d": tap_run(.45, 30), "less_on_70pct_30d": tap_run(.70, 30)}
(OUT / "results.json").write_text(json.dumps(res, indent=1)); print(json.dumps(res, indent=1))

fig, ax = plt.subplots(figsize=(7.2, 4.2), dpi=160)
for n, c in zip(RULES, ["#f47230", "#257de0"]):
    ax.plot([100 * q for q in RATES], [100 * res["pet"][str(q)][n]["noticed"] for q in RATES], color=c, lw=2, marker="o", ms=7, label=n)
ax.set(xlabel="Weight loss per week (% of body weight)", ylabel="Noticed within 6 months (%)", ylim=(0, 104))
ax.set_xticks([100 * q for q in RATES]); ax.grid(axis="y", color="#e7e7e7", lw=.8); ax.set_axisbelow(True)
for s in ("top", "right"): ax.spines[s].set_visible(False)
ax.legend(frameon=False, fontsize=9, loc="lower right")
fig.text(.01, .01, "Simulated: weighed once a week, 20,000 runs per point. Both rules tuned to 10% false alarms per 6 months.", fontsize=7, color="#555")
fig.tight_layout(rect=(0, .03, 1, 1)); fig.savefig(OUT.parent / "public" / "detection.png")
