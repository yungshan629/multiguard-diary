const NS = "http://www.w3.org/2000/svg";
export const s = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]); e.append(...kids.filter((x) => x != null)); return e; };
const day = (d) => Date.parse(d + "T00:00:00Z") / 86400000;

function ticks(lo, hi, n = 4) {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw), out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toPrecision(10));
  const dec = Math.max(0, Math.min(3, -Math.floor(Math.log10(step) + 1e-9) + (String(step / p) === "2.5" ? 1 : 0)));
  return { out, fmt: (v) => v.toFixed(dec) };
}

/** One time-series plot. pts: [{d, v, tip, out}], bands: [{d, lo, hi, cls}] drawn as an area. */
export function plot({ pts, area = [], areaClass = "band", lineArea = false, rolling = [], H = 200, zero = false, threshold = null, filled = false, dots = false, fmtDate, label, lang }) {
  const fig = document.createElement("figure"), tip = document.createElement("div"); tip.className = "tip"; tip.hidden = true;
  const draw = () => {
    const W = Math.max(240, Math.round(fig.clientWidth || 340)), L = 42, R = 14, T = 12, B = 24;
    const xs = pts.map((p) => day(p.d)); let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 1; x1 += 1; }
    const all = [...pts.map((p) => p.v), ...area.flatMap((a) => [a.lo, a.hi]), ...rolling.flatMap((a) => [a.lo, a.hi]), threshold].filter((v) => v != null);
    let y0 = zero ? 0 : Math.min(...all), y1 = Math.max(...all); const pad = (y1 - y0 || Math.abs(y1) * 0.1 || 1) * 0.08; if (!zero) y0 -= pad; y1 += pad;
    const x = (d) => L + ((day(d) - x0) / (x1 - x0)) * (W - L - R), y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label });
    const tk = ticks(y0, y1, H < 130 ? 2 : 4);
    for (const v of tk.out) svg.append(s("line", { class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v) }), s("text", { x: L - 7, y: y(v) + 4, "text-anchor": "end" }, tk.fmt(v)));
    const n = Math.min(W < 420 ? 3 : 5, new Set(xs).size); let last = "";
    for (let i = 0; i < n; i++) {
      const d = new Date(Math.round(x0 + (n === 1 ? 0.5 : i / (n - 1)) * (x1 - x0)) * 86400000).toISOString().slice(0, 10), t = fmtDate(d, x1 - x0 > 300);
      if (t !== last) svg.append(s("text", { x: x(d), y: H - 5, "text-anchor": n === 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle" }, t)); last = t;
    }
    const ribbon = (a, cls) => a.length > 1 && svg.append(s("path", { class: cls, d: "M" + a.map((p) => `${x(p.d)} ${y(p.hi)}`).join("L") + "L" + [...a].reverse().map((p) => `${x(p.d)} ${y(p.lo)}`).join("L") + "Z" }));
    ribbon(area, areaClass);
    if (rolling.length > 1) for (const k of ["lo", "hi"]) svg.append(s("path", { class: "l2", d: "M" + rolling.map((p) => `${x(p.d)} ${y(p[k])}`).join("L") }));
    const path = "M" + pts.map((p) => `${x(p.d)} ${y(p.v)}`).join("L");
    if (filled && pts.length > 1) svg.append(s("path", { class: "fill", d: `${path}L${x(pts.at(-1).d)} ${y(0)}L${x(pts[0].d)} ${y(0)}Z` }));
    if (threshold != null) svg.append(s("line", { class: "thr", x1: L, x2: W - R, y1: y(threshold), y2: y(threshold) }));
    svg.append(s("line", { class: "axis", x1: L, x2: W - R, y1: H - B, y2: H - B }), s("path", { class: "l1", d: path }));
    pts.forEach((p, i) => { if (dots || p.out || i === pts.length - 1) svg.append(s("circle", { class: p.out ? "out" : "dot", cx: x(p.d), cy: y(p.v), r: 5 })); });
    const hair = s("line", { class: "axis", y1: T, y2: H - B, visibility: "hidden" }), mark = s("circle", { class: "dot", r: 5, visibility: "hidden" });
    svg.append(hair, mark);
    const show = (i) => {
      const p = pts[i], px = x(p.d), k = svg.getBoundingClientRect().width / W;
      hair.setAttribute("x1", px); hair.setAttribute("x2", px); mark.setAttribute("cx", px); mark.setAttribute("cy", y(p.v));
      hair.setAttribute("visibility", "visible"); mark.setAttribute("visibility", "visible");
      tip.hidden = false; tip.textContent = p.tip; const half = tip.offsetWidth / 2, w = svg.getBoundingClientRect().width;
      tip.style.left = Math.max(half, Math.min(w - half, px * k)) + "px"; tip.style.top = Math.max(tip.offsetHeight - 8, y(p.v) * k - 12) + "px"; cur = i;
    };
    const hide = () => { tip.hidden = true; hair.setAttribute("visibility", "hidden"); mark.setAttribute("visibility", "hidden"); };
    let cur = pts.length - 1;
    const move = (e) => { const b = svg.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W; let best = 0; pts.forEach((p, i) => { if (Math.abs(x(p.d) - px) < Math.abs(x(pts[best].d) - px)) best = i; }); show(best); };
    svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move); svg.addEventListener("pointerleave", hide);
    svg.setAttribute("tabindex", "0"); svg.addEventListener("focus", () => svg.matches(":focus-visible") && show(cur)); svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", (e) => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (m) { e.preventDefault(); show(Math.max(0, Math.min(pts.length - 1, cur + m))); } });
    fig.replaceChildren(svg, tip);
  };
  let w = 0; new ResizeObserver(() => { if (fig.clientWidth && fig.clientWidth !== w) { w = fig.clientWidth; draw(); } }).observe(fig);
  return fig;
}

/** Ordered answers by day: one mark per recorded day, higher row = more. Gaps stay empty. */
export function strip({ days, rows, items, fmtDate, label }) {
  const fig = document.createElement("figure"), tip = document.createElement("div"); tip.className = "tip"; tip.hidden = true;
  const draw = () => {
    const W = Math.max(240, Math.round(fig.clientWidth || 340)), L = 76, R = 8, RH = 20, B = 22, H = rows.length * RH + B, step = (W - L - R) / days.length, w = Math.max(2, Math.min(14, step - 1.5));
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label }), y = (v) => (rows.length - 1 - v) * RH;
    rows.forEach((r, v) => svg.append(s("text", { x: L - 8, y: y(v) + 14, "text-anchor": "end" }, r), s("line", { class: "grid", x1: L, x2: W - R, y1: y(v) + RH, y2: y(v) + RH })));
    for (const it of items) { const i = days.indexOf(it.d); if (i < 0) continue; svg.append(s("rect", { class: it.v <= 1 ? "less" : "usual", x: L + i * step + (step - w) / 2, y: y(it.v) + 3, width: w, height: RH - 6, rx: 2 })); }
    for (const [i, a] of [[0, "start"], [days.length - 1, "end"]]) svg.append(s("text", { x: a === "start" ? L : W - R, y: H - 5, "text-anchor": a }, fmtDate(days[i])));
    const show = (e) => { const b = svg.getBoundingClientRect(), i = Math.floor((((e.clientX - b.left) / b.width) * W - L) / step), it = items.find((q) => q.d === days[i]); tip.hidden = !it; if (!it) return; tip.textContent = it.tip; const x = ((L + (i + 0.5) * step) / W) * b.width, half = tip.offsetWidth / 2; tip.style.left = Math.max(half, Math.min(b.width - half, x)) + "px"; tip.style.top = "-4px"; };
    svg.addEventListener("pointermove", show); svg.addEventListener("pointerdown", show); svg.addEventListener("pointerleave", () => (tip.hidden = true));
    fig.replaceChildren(svg, tip);
  };
  let w = 0; new ResizeObserver(() => { if (fig.clientWidth && fig.clientWidth !== w) { w = fig.clientWidth; draw(); } }).observe(fig);
  return fig;
}
