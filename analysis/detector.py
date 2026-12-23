"""Reference implementation of the MultiGuard detector (pure Python, no dependencies).

src/detector.ts is a port of this file; test/golden.json (written by make_golden.py)
keeps the two in step.

Fixed baseline + two-sided CUSUM. The baseline is estimated once from the first
BASELINE_N readings after a start date the owner chooses, then frozen, so a slow
decline cannot drag its own reference down with it.
"""
from math import sqrt

BASELINE_N = 14   # readings used to estimate the baseline
K = 0.5           # slack, in baseline SDs
H = 12.0          # decision threshold, chosen in simulate.py
Z_CLIP = 4.0      # one typo must not be able to raise a trend alert alone
SOFT_Z = 2.5      # single-reading "was this expected?" question
CAP = 2 * H       # lets the statistic recover in reasonable time


def analyse(values, floor_abs=0.0, floor_rel=0.0):
    """values: chronological readings, missing days already dropped."""
    n = len(values)
    if n < BASELINE_N:
        return {"status": "collecting", "n": n, "need": BASELINE_N}
    base = values[:BASELINE_N]
    mu = sum(base) / BASELINE_N
    sd = sqrt(sum((x - mu) ** 2 for x in base) / (BASELINE_N - 1))
    # Scale resolution or an oddly quiet fortnight must not make sigma ~ 0.
    sigma = max(sd, floor_abs, floor_rel * abs(mu))
    lo = hi = 0.0
    onset = None      # index of first reading in the current downward run
    alert_at = None   # index at which the current alert was raised
    zs, los = [], []
    for i, x in enumerate(values):
        z = (x - mu) / sigma
        zs.append(z)
        if i < BASELINE_N:
            los.append(0.0)
            continue
        zc = max(-Z_CLIP, min(Z_CLIP, z))
        prev = lo
        lo = min(CAP, max(0.0, lo - zc - K))
        hi = min(CAP, max(0.0, hi + zc - K))
        if lo > 0 and prev == 0:
            onset = i
        if lo == 0:
            onset = None
        if lo > H:
            alert_at = i if alert_at is None else alert_at
        else:
            alert_at = None
        los.append(lo)
    last_z = zs[-1]
    if lo > H:
        status = "trend_down"
    elif n > BASELINE_N and last_z <= -SOFT_Z:
        status = "soft_check"
    elif hi > H:
        status = "trend_up"
    else:
        status = "stable"
    return {"status": status, "n": n, "mean": mu, "sigma": sigma, "z": last_z,
            "lo": lo, "hi": hi, "cusum": los,
            "onset": onset if status == "trend_down" else None,
            "alert_at": alert_at if status == "trend_down" else None}
