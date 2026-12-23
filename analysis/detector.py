"""Reference implementation of the MultiGuard detectors (pure Python, no dependencies).

src/detector.ts is a port of this file; test/golden.json (written by make_golden.py)
keeps the two in step.

Designed for what an owner will really record: a weight every week or two, and one tap
on some days for "ate less than usual". Neither needs daily data.
"""
from math import log

# --- weight: fixed baseline + CUSUM -----------------------------------------------
BASELINE_N = 3                          # readings averaged into the frozen baseline
SIGMA = {"pet": 0.05, "held": 0.10}     # kg; pet/baby scale, or holding the cat on a bathroom scale
K, H, Z_CLIP = 0.5, 5.0, 3.0            # clip: one typo cannot raise an alert alone
CAP = 2 * H


def weight(values, scale="pet"):
    n = len(values)
    if n < BASELINE_N:
        return {"status": "collecting", "n": n, "need": BASELINE_N}
    mu, sigma = sum(values[:BASELINE_N]) / BASELINE_N, SIGMA[scale]
    lo = hi = 0.0
    onset = alert_at = None
    los = []
    for i, x in enumerate(values):
        if i >= BASELINE_N:
            z = max(-Z_CLIP, min(Z_CLIP, (x - mu) / sigma))
            prev = lo
            lo = min(CAP, max(0.0, lo - z - K))
            hi = min(CAP, max(0.0, hi + z - K))
            onset = None if lo == 0 else (i if prev == 0 else onset)
            alert_at = (i if alert_at is None else alert_at) if lo > H else None
        los.append(lo)
    down = lo > H
    return {"status": "trend_down" if down else "trend_up" if hi > H else "stable", "n": n,
            "mean": mu, "sigma": sigma, "cusum": los,
            "onset": onset if down else None, "alert_at": alert_at if down else None}


# --- appetite and activity: Bernoulli CUSUM on "less than usual" ---------------------
P0, P1 = 0.15, 0.45                     # share of "less" days: ordinary, and worth noticing
UP, DOWN = log(P1 / P0), log((1 - P1) / (1 - P0))
H_TAP = 3.5
CAP_TAP = 2 * H_TAP
MIN_TAPS = 5                            # too few answers to call anything steady


def taps(levels):
    """levels: 0 almost none, 1 less, 2 usual, 3 more. Days without a tap are left out."""
    s, onset, alert_at, ss = 0.0, None, None, []
    for i, v in enumerate(levels):
        prev = s
        s = min(CAP_TAP, max(0.0, s + (UP if v <= 1 else DOWN)))
        onset = None if s == 0 else (i if prev == 0 else onset)
        alert_at = (i if alert_at is None else alert_at) if s > H_TAP else None
        ss.append(s)
    down = s > H_TAP
    status = "trend_down" if down else "collecting" if len(levels) < MIN_TAPS else "stable"
    return {"status": status, "n": len(levels), "cusum": ss,
            "onset": onset if down else None, "alert_at": alert_at if down else None}
