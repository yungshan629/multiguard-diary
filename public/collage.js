import { catMarkup } from "./mascot.js";

const W = 1080, H = 1350, ROWS = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3] };
const FONT = 'system-ui,-apple-system,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
const picture = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
/** At most nine: one from each day first, so a day with many pictures does not crowd out the others. */
export function choose(photos, max = 9) {
  const days = new Map(); for (const p of photos) days.set(p.date, [...(days.get(p.date) ?? []), p]);
  const out = []; for (let i = 0; out.length < Math.min(max, photos.length); i++) for (const d of days.values()) if (d[i] && out.length < max) out.push(d[i]);
  return photos.filter((p) => out.includes(p));
}
/** Draws one week on a canvas in the browser. Photos never leave the device again for this. */
export async function collage({ photos, title, dates, foot, look, label }) {
  const imgs = (await Promise.all(choose(photos).map(async (p) => ({ p, i: await picture(p.url) })))).filter((x) => x.i); if (!imgs.length) return null;
  const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = W; c.height = H;
  g.fillStyle = "#dbe5e1"; g.fillRect(0, 0, W, H); g.textBaseline = "alphabetic"; g.fillStyle = "#172523";
  g.font = `700 64px ${FONT}`; g.fillText(title, 56, 104, 640); g.font = `400 34px ${FONT}`; g.fillStyle = "#56645f"; g.textAlign = "right"; g.fillText(dates, W - 56, 102, 360); g.textAlign = "left";
  const rows = ROWS[imgs.length], top = 146, gap = 18, bottom = 1186, rh = (bottom - top - gap * (rows.length - 1)) / rows.length; let n = 0;
  rows.forEach((m, r) => { const cw = (W - 112 - gap * (m - 1)) / m;
    for (let k = 0; k < m; k++, n++) {
      const { p, i } = imgs[n], x = 56 + k * (cw + gap), y = top + r * (rh + gap), tilt = imgs.length > 1 ? [-0.9, 0.7, -0.4, 1][n % 4] * Math.PI / 180 : 0, b = 12, foot = 50;
      g.save(); g.translate(x + cw / 2, y + rh / 2); g.rotate(tilt); g.shadowColor = "rgb(23 37 35 / .22)"; g.shadowBlur = 16; g.shadowOffsetY = 5; g.fillStyle = "#fff"; g.fillRect(-cw / 2, -rh / 2, cw, rh); g.shadowColor = "transparent";
      const w = cw - b * 2, h = rh - b - foot, s = Math.max(w / i.width, h / i.height), sw = w / s, sh = h / s;
      g.drawImage(i, (i.width - sw) / 2, (i.height - sh) * 0.35, sw, sh, -w / 2, -rh / 2 + b, w, h); // faces tend to sit above the middle
      g.fillStyle = "#56645f"; g.font = `400 26px ${FONT}`; g.textAlign = "center"; g.fillText(label(p.date), 0, rh / 2 - 16, w); g.restore();
    } });
  const url = URL.createObjectURL(new Blob([catMarkup(look, "sit")], { type: "image/svg+xml" })), cat = await picture(url); if (cat) g.drawImage(cat, W - 56 - 190, H - 24 - 174, 190, 174); URL.revokeObjectURL(url);
  g.fillStyle = "#172523"; g.font = `600 38px ${FONT}`; g.fillText(foot[0], 56, 1262, 740); g.fillStyle = "#56645f"; g.font = `400 26px ${FONT}`; g.fillText(foot[1], 56, 1306, 740);
  return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.9));
}
