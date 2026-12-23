/**
 * A small cartoon of the cat that lives on top of the bottom bar. The model only fills in the coat (pattern and colours);
 * the drawing itself is this file, so it is free to animate and never needs an image generator.
 */
export const DEFAULT_LOOK = { pattern: "solid", base: "#b9b4ab", mark: "#7d776d", light: "#f3efe8", eye: "#d9b44a", nose: "#c98a80", patch: "#8f887d", white_chest: false, white_paws: false, long_hair: false, ears: "upright" };
const HEX = /^#[0-9a-f]{6}$/i;
const clean = (look) => { const k = { ...DEFAULT_LOOK, ...(look ?? {}) }; for (const c of ["base", "mark", "light", "eye", "nose", "patch"]) if (!HEX.test(k[c])) k[c] = DEFAULT_LOOK[c]; return { ...k, line: shade(k.base, -0.24), lid: lum(k.pattern === "colourpoint" ? k.mark : k.base) < 0.3 ? "#cfc7bb" : "#2b2622" }; };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lum = (h) => rgb(h).reduce((a, v, i) => a + v * [0.3, 0.59, 0.11][i], 0) / 255;
/** A slightly darker edge, or a lighter one for a black cat, so the shapes stay apart on any background. */
const shade = (h, by) => "#" + rgb(h).map((v) => Math.round(lum(h) < 0.25 ? v + (255 - v) * 0.22 : v * (1 + by)).toString(16).padStart(2, "0")).join("");

function head(k, asleep) {
  const tabby = k.pattern === "tabby", point = k.pattern === "colourpoint", patches = k.pattern === "calico" || k.pattern === "tortoiseshell", white = k.pattern === "bicolour" || k.pattern === "tuxedo" || k.pattern === "calico";
  const ear = point ? k.mark : k.base, folded = k.ears === "folded";
  const ears = folded
    ? `<path d="M-30-12q-2-18 12-17l8 9zM30-12q2-18-12-17l-8 9z" fill="${ear}"/>`
    : `<g class="ear"><path d="M-33-6Q-39-34-33-42Q-19-38-7-25z" fill="${ear}" stroke="${k.line}" stroke-width="1.4"/><path d="M-30-14Q-34-30-31-35Q-23-32-15-25z" fill="${k.nose}" opacity=".55"/></g><g class="ear r"><path d="M33-6Q39-34 33-42Q19-38 7-25z" fill="${ear}" stroke="${k.line}" stroke-width="1.4"/><path d="M30-14Q34-30 31-35Q23-32 15-25z" fill="${k.nose}" opacity=".55"/></g>`;
  const fluff = k.long_hair ? `<path d="M-34 4l-9 8 9 1-6 9 13-2zM34 4l9 8-9 1 6 9-13-2z" fill="${k.base}"/>` : "";
  const coat = (tabby ? `<g stroke="${k.mark}" stroke-width="3.4" stroke-linecap="round" fill="none"><path d="M0-27v11M-8-26l1.5 10M8-26l-1.5 10M-15-22l2.5 6M15-22l-2.5 6"/><path d="M-35 0l9 1.5M-34 8l8-.5M35 0l-9 1.5M34 8l-8-.5"/></g>` : "")
    + (patches ? `<path d="M2-28Q30-28 34-2Q24 6 12-4Q4-12 2-28z" fill="${k.mark}"/><path d="M-34 2Q-32-20-16-25Q-10-14-18-4Q-26 4-34 2z" fill="${k.patch}"/>` : "")
    + (point ? `<ellipse cx="0" cy="8" rx="22" ry="17" fill="${k.mark}" opacity=".85"/>` : "")
    + (white ? `<path d="M0-20Q5-4 16 4Q24 14 13 24Q0 31-13 24Q-24 14-16 4Q-5-4 0-20z" fill="${k.light}"/>` : "");
  const eye = (x) => asleep ? `<path d="M${x - 7} 3q7 6 14 0" fill="none" stroke="${k.lid}" stroke-width="2.6" stroke-linecap="round"/>`
    : `<g class="eye"><ellipse cx="${x}" cy="1" rx="8.6" ry="9.2" fill="#2b2622"/><ellipse cx="${x}" cy="1.4" rx="7.3" ry="7.9" fill="${k.eye}"/><ellipse cx="${x}" cy="1.4" rx="4.3" ry="6.4" fill="#1c1815"/><circle cx="${x + 2.4}" cy="-2.4" r="2.3" fill="#fff"/><circle cx="${x - 2}" cy="4.6" r="1.1" fill="#fff" opacity=".8"/></g>`;
  return `${ears}${fluff}<ellipse rx="36" ry="29" fill="${k.base}" stroke="${k.line}" stroke-width="1.4"/>${coat}
    ${point ? "" : `<ellipse cx="-6" cy="16.5" rx="9" ry="7" fill="${k.light}"/><ellipse cx="6" cy="16.5" rx="9" ry="7" fill="${k.light}"/><ellipse cy="22" rx="7" ry="5" fill="${k.light}"/>`}
    ${eye(-15)}${eye(15)}<path d="M-3.8 10h7.6L0 14z" fill="${k.nose}" stroke="#2b2622" stroke-width="1" stroke-linejoin="round"/>
    <path d="M0 14v2.5q-1.5 3.5-5.5 2.5M0 16.5q1.5 3.5 5.5 2.5" fill="none" stroke="#2b2622" stroke-width="1.6" stroke-linecap="round"/>
    <g stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".9"><path d="M-14 15l-24-3M-14 18l-23 4M14 15l24-3M14 18l23 4"/></g>`;
}
/** Rings along a tail drawn as a thick line, by laying dashes of the marking colour over it. */
const tail = (k, d) => `<g class="tail" fill="none" stroke-linecap="round"><path d="${d}" stroke="${k.pattern === "colourpoint" || k.pattern === "calico" ? k.mark : k.base}" stroke-width="${k.long_hair ? 14 : 9}"/>${k.pattern === "tabby" ? `<path d="${d}" pathLength="100" stroke="${k.mark}" stroke-width="9" stroke-linecap="butt" stroke-dasharray="0 34 7 9 7 9 7 9 18 100"/>` : ""}</g>`;
const paw = (k, x, y, cls = "") => `<g class="${cls}"><rect x="${x - 6}" y="${y - 22}" width="12" height="22" rx="6" fill="${k.pattern === "colourpoint" ? k.mark : k.base}" stroke="${k.line}" stroke-width="1.2"/>${k.pattern === "tabby" ? `<path d="M${x - 5} ${y - 15}h10M${x - 5} ${y - 10}h10" stroke="${k.mark}" stroke-width="2.4"/>` : ""}<ellipse cx="${x}" cy="${y - 3.5}" rx="7" ry="4.5" fill="${k.white_paws ? k.light : k.pattern === "colourpoint" ? k.mark : k.base}" stroke="${k.line}" stroke-width="1.2"/></g>`;
const poses = {
  sit: (k) => `${tail(k, "M78 101Q104 104 103 84Q102 72 109 66")}<g class="breathe"><path d="M60 58Q90 62 88 100Q87 108 76 108H44Q33 108 32 100Q30 62 60 58z" fill="${k.base}" stroke="${k.line}" stroke-width="1.4"/>${k.pattern === "tabby" ? `<path d="M34 84l8 2M33 93l9 1M86 84l-8 2M87 93l-9 1" stroke="${k.mark}" stroke-width="3" stroke-linecap="round"/>` : ""}<ellipse cx="60" cy="86" rx="13" ry="15" fill="${k.light}" opacity="${k.white_chest ? 1 : .45}"/></g>${paw(k, 50, 108)}${paw(k, 70, 108)}<g transform="translate(60 44)"><g class="head">${head(k)}</g></g>`,
  walk: (k) => `${tail(k, "M99 78Q113 66 108 46Q105 34 111 24")}${paw(k, 60, 108, "leg b")}${paw(k, 98, 108, "leg a")}<g class="breathe"><rect x="42" y="62" width="64" height="35" rx="17.5" fill="${k.base}" stroke="${k.line}" stroke-width="1.4"/>${k.pattern === "tabby" ? `<path d="M72 63v12M81 62v14M90 63v12M98 66v9" stroke="${k.mark}" stroke-width="4" stroke-linecap="round"/>` : ""}${k.pattern === "calico" || k.pattern === "tortoiseshell" ? `<ellipse cx="86" cy="72" rx="13" ry="9" fill="${k.mark}"/>` : ""}${k.white_chest ? `<ellipse cx="66" cy="94" rx="18" ry="4" fill="${k.light}"/>` : ""}</g>${paw(k, 52, 108, "leg a")}${paw(k, 90, 108, "leg b")}<g transform="translate(40 53) scale(.92)"><g class="head">${head(k)}</g></g>`,
  sleep: (k) => `<g class="breathe"><path d="M20 108Q14 74 58 72Q106 70 106 108z" fill="${k.base}" stroke="${k.line}" stroke-width="1.4"/>${k.pattern === "tabby" ? `<path d="M70 73v13M81 75v13M91 81v11" stroke="${k.mark}" stroke-width="4" stroke-linecap="round"/>` : ""}</g>${tail(k, "M102 101Q84 107 60 102")}<g transform="translate(40 80) scale(.9)"><g class="head">${head(k, true)}</g></g><g class="zzz" fill="none" stroke="#7d8a86" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M76 50h8l-8 9h8"/><path d="M90 34h10l-10 11h10"/></g>`,
};
export const catMarkup = (look, pose = "sit") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 110" width="480" height="440">${poses[pose](clean(look))}</svg>`;
const draw = (look, pose) => { const e = document.importNode(new DOMParser().parseFromString(catMarkup(look, pose), "image/svg+xml").documentElement, true); e.removeAttribute("width"); e.removeAttribute("height"); e.setAttribute("aria-hidden", "true"); return e; };

const still = matchMedia("(prefers-reduced-motion: reduce)"), W = 96;
let el, art, bubble, sig = "", pose = "", look = null, x = null, drag = null, onTap = null, bubbleTimer = 0, rest = false, moving = 0;
const room = () => Math.max(0, document.documentElement.clientWidth - W - 8);
const place = (nx, ms = 0) => { x = Math.max(8, Math.min(room(), nx)); el.style.transition = ms ? `transform ${ms}ms linear` : "none"; el.style.transform = `translate(${x}px, 0)`; bubbleSide(); };
const bubbleSide = () => { const w = Math.min(240, document.documentElement.clientWidth - 16); bubble.style.left = `${Math.max(8 - x, Math.min(W / 2 - w / 2, document.documentElement.clientWidth - 8 - w - x))}px`; bubble.style.width = `${w}px`; };
function setPose(p) { if (p === pose && art.firstChild) return; pose = p; art.replaceChildren(draw(look, p)); }
const settle = () => setPose(rest ? "sleep" : "sit");
function stroll() {
  if (!el?.isConnected || el.hidden || drag || rest || still.matches || document.hidden || el.dataset.busy || !bubble.hidden) return;
  const to = 8 + Math.random() * (room() - 8), far = Math.abs(to - x); if (far < 50) return;
  setPose("walk"); art.style.transform = to > x ? "scaleX(-1)" : ""; const ms = far * 22; place(to, ms);
  clearTimeout(moving); moving = setTimeout(() => { art.style.transform = ""; settle(); }, ms);
}
export function say(text, ms = 6000) {
  if (!el || el.hidden) return; stop(); bubble.textContent = text; bubble.hidden = false; bubbleSide();
  clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => (bubble.hidden = true), ms);
}
/** Freezes a walk where it is. */
function stop() { if (pose !== "walk") return; clearTimeout(moving); place(el.getBoundingClientRect().left); art.style.transform = ""; settle(); }
export function cheer() { if (!el || el.hidden) return; stop(); setPose("sit"); el.classList.remove("hop"); void el.offsetWidth; el.classList.add("hop"); setTimeout(() => { el.classList.remove("hop"); settle(); }, 1400); }

function build() {
  art = document.createElement("button"); art.type = "button"; art.className = "art";
  bubble = document.createElement("p"); bubble.className = "bubble"; bubble.hidden = true; bubble.setAttribute("role", "status");
  el = document.createElement("div"); el.className = "mascot"; el.append(bubble, art);
  let moved = false;
  art.addEventListener("pointerdown", (e) => { stop(); drag = { x: e.clientX, y: e.clientY, from: x }; moved = false; art.setPointerCapture(e.pointerId); });
  art.addEventListener("pointermove", (e) => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = Math.min(0, e.clientY - drag.y); if (!moved && Math.hypot(dx, dy) < 7) return;
    if (!moved) { moved = true; bubble.hidden = true; setPose("sit"); el.classList.add("held"); }
    x = Math.max(8, Math.min(room(), drag.from + dx)); el.style.transition = "none"; el.style.transform = `translate(${x}px, ${dy}px)`;
  });
  const drop = () => { if (!drag) return; drag = null; el.classList.remove("held"); if (moved) { el.style.transition = still.matches ? "none" : "transform .35s cubic-bezier(.5,0,.9,.6)"; el.style.transform = `translate(${x}px, 0)`; setTimeout(settle, 400); } };
  art.addEventListener("pointerup", drop); art.addEventListener("pointercancel", drop);
  art.addEventListener("click", () => { if (moved) return (moved = false); onTap?.(); });
  bubble.addEventListener("click", () => onTap?.(true));
  document.body.append(el); place(room());
  addEventListener("resize", () => drag || place(x)); setInterval(stroll, 14000);
}
/** Called after every redraw of the page. Cheap when nothing changed. */
export function syncMascot({ show, look: l, label, asleep, listening, tap }) {
  if (!el) { if (!show) return; look = clean(l); build(); }
  el.hidden = !show; onTap = tap; art.setAttribute("aria-label", label); rest = asleep; el.classList.toggle("listening", listening); if (listening) el.dataset.busy = 1; else delete el.dataset.busy;
  const s = JSON.stringify(l ?? null); if (s !== sig) { sig = s; look = clean(l); pose = ""; }
  if (pose !== "walk") listening ? setPose("sit") : settle();
}
export const hideMascot = () => { if (el) el.hidden = true; };
