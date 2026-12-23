"""Writes test/golden.json: inputs and reference outputs the TypeScript port must match."""
import json, pathlib, random
from detector import weight, taps
rnd = random.Random(7); cases = []
g = lambda n, slope=0, sd=.05: [round(4.4 + rnd.gauss(0, sd) + slope * max(0, i - 6), 2) for i in range(n)]
def w(name, v, scale="pet"): cases.append({"kind": "weight", "name": name, "values": v, "scale": scale, "expected": weight(v, scale)})
def t(name, v): cases.append({"kind": "taps", "name": name, "values": v, "expected": taps(v)})
w("too_few", g(2)); w("just_enough", g(3)); w("stable", [4.4, 4.42, 4.38, 4.41, 4.37, 4.42, 4.4, 4.39]); w("slow_decline", g(26, -.02)); w("rise", g(26, .02))
w("typo", [4.4] * 8 + [0.44]); w("held", g(26, -.02, .1), "held"); w("recovery", g(20, -.02) + g(20))
t("none_recorded", []); t("ordinary", [2, 2, 1, 2, 2, 3, 2, 2, 2, 1, 2]); t("less_for_days", [2] * 10 + [1, 1, 0, 1, 2, 1]); t("recovers", [1] * 6 + [2] * 25)
p = pathlib.Path(__file__).parent.parent / "test" / "golden.json"
p.write_text(json.dumps(cases)); print([(c["name"], c["expected"]["status"]) for c in cases])
