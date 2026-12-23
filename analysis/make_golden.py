"""Writes test/golden.json: inputs and reference outputs the TypeScript port must match."""
import json, pathlib, random
from detector import analyse
rnd = random.Random(7); cases = []
def add(name, v, **f): cases.append({"name": name, "values": v, "floors": f, "expected": analyse(v, **f)})
g = lambda n, mu, sd, slope=0: [round(mu + rnd.gauss(0, sd) + slope * max(0, i - 20), 2) for i in range(n)]
add("too_few", g(9, 4.4, .05), floor_abs=.04)
add("exactly_baseline", g(14, 4.4, .05), floor_abs=.04)
add("stable", g(80, 4.4, .05), floor_abs=.04)
add("slow_decline", g(80, 4.4, .05, -.006), floor_abs=.04)
add("rise", g(80, 4.4, .05, .006), floor_abs=.04)
add("constant_then_typo", [4.4] * 30 + [0.44], floor_abs=.04)
add("kcal_decline", g(90, 230, 25, -1.2), floor_rel=.05)
add("decline_then_recovery", g(60, 4.4, .05, -.008) + g(40, 4.4, .05), floor_abs=.04)
p = pathlib.Path(__file__).parent.parent / "test" / "golden.json"
p.write_text(json.dumps(cases)); print([(c["name"], c["expected"]["status"]) for c in cases])
