// Prepares a clothing photo in the browser: shrink, lift it off a plain background, read its colour.
import { hex } from './color.js';
export async function load(file) {
  const url = URL.createObjectURL(file), im = new Image(); im.src = url;
  try { await im.decode(); } catch { throw Error(/heic|heif/i.test(file.name + file.type) ? 'This browser cannot open HEIC photos. Open the app in Safari, or save the photo as JPEG.' : 'That file could not be opened as a photo.'); } finally { URL.revokeObjectURL(url); }
  const k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return c;
}
// Flood-fills inward from the photo's edges while neighbouring pixels stay close to the background.
export function cut(src, tol = 30) {
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h), p = d.data, out = new Uint8Array(w * h), q = [];
  const edge = []; for (let x = 0; x < w; x += 4) edge.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += 4) edge.push(y * w, y * w + w - 1);
  const med = [0, 1, 2].map(k => edge.map(i => p[i * 4 + k]).sort((a, b) => a - b)[edge.length >> 1]);
  const far = i => Math.hypot(p[i * 4] - med[0], p[i * 4 + 1] - med[1], p[i * 4 + 2] - med[2]), step = (i, j) => Math.hypot(p[i * 4] - p[j * 4], p[i * 4 + 1] - p[j * 4 + 1], p[i * 4 + 2] - p[j * 4 + 2]);
  const seed = i => { if (!out[i] && far(i) < tol * 1.6) { out[i] = 1; q.push(i); } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); } for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (q.length) { const i = q.pop(), x = i % w; for (const j of [x && i - 1, x < w - 1 && i + 1, i >= w && i - w, i < w * (h - 1) && i + w]) if (j !== false && j !== 0 && !out[j] && far(j) < tol * 1.6 && step(i, j) < tol * .6) { out[j] = 1; q.push(j); } }
  let x0 = w, x1 = 0, y0 = h, y1 = 0, kept = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) n += out[Math.min(h - 1, Math.max(0, y + a)) * w + Math.min(w - 1, Math.max(0, x + b))]; p[i * 4 + 3] = out[i] ? 0 : 255 * (1 - n / 9); if (!out[i] && n < 5) { kept++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  if (kept < w * h * .04 || kept > w * h * .97) return null; // nothing sensible to lift out
  const full = document.createElement('canvas'); full.width = w; full.height = h; full.getContext('2d').putImageData(d, 0, 0);
  const m = 8, c = document.createElement('canvas'); c.width = x1 - x0 + m * 2; c.height = y1 - y0 + m * 2; c.getContext('2d').drawImage(full, m - x0, m - y0); return c;
}
export function mainColour(c) {
  const w = c.width, h = c.height, p = c.getContext('2d').getImageData(0, 0, w, h).data, bins = {};
  for (let y = h * .2 | 0; y < h * .85; y += 3) for (let x = w * .25 | 0; x < w * .75; x += 3) { const i = (y * w + x) * 4; if (p[i + 3] < 200) continue; const k = [p[i] >> 5, p[i + 1] >> 5, p[i + 2] >> 5].join(), b = bins[k] ||= [0, 0, 0, 0]; b[0]++; b[1] += p[i]; b[2] += p[i + 1]; b[3] += p[i + 2]; }
  const b = Object.values(bins).sort((a, b) => b[0] - a[0])[0]; return b ? hex([b[1] / b[0], b[2] / b[0], b[3] / b[0]]) : '#888888';
}
export const toUrl = c => { const u = c.toDataURL('image/webp', .9); if (u.startsWith('data:image/webp')) return u;
  let p = c.toDataURL('image/png'); // browsers without WebP: shrink until the upload is small enough for the host
  for (let k = .8; p.length > 3e6 && k > .2; k *= .8) { const s = document.createElement('canvas'); s.width = c.width * k | 0; s.height = c.height * k | 0; const g = s.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height); p = s.toDataURL('image/png'); }
  return p; };
