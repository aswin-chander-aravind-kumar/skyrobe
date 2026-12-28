// Colour maths shared by the drawings and the stylist.
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const hex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
export const dark = (c, t) => mix(c, '#07080c', t);
export const light = (c, t) => mix(c, '#ffffff', t);

export function hsl(h) {
  const [r, g, b] = rgb(h).map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const hue = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, s, l];
}

const NAMED = [['white', '#f6f5f2'], ['ivory', '#ece4d2'], ['light grey', '#c6c8ca'], ['grey', '#8f9296'], ['charcoal', '#45484d'], ['black', '#1c1d1f'],
  ['navy', '#25304a'], ['blue', '#3f6fb5'], ['pale blue', '#b9cbe6'], ['teal', '#2c6f73'], ['sage', '#9dab93'], ['olive', '#666b4c'], ['green', '#3c7a4b'],
  ['stone', '#c9bda5'], ['camel', '#b48a5a'], ['brown', '#6a4429'], ['dark brown', '#4a2f22'], ['burgundy', '#6b2633'], ['red', '#b8313a'], ['pink', '#e0a7b1'],
  ['orange', '#d0702f'], ['mustard', '#c99a35'], ['yellow', '#ecd35b'], ['purple', '#6a4c86'], ['lilac', '#b9a9d2']];
// Oklab distance, with hue counted more than lightness so olive never reads as charcoal.
export function lab(h) {
  const [r, g, b] = rgb(h).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .6300 * b);
  return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s];
}
const LABS = NAMED.map(([n, c]) => [n, lab(c)]);
export function nameOf(h) {
  const a = lab(h); let best, bd = 1e9;
  for (const [n, b] of LABS) { const d = (a[0] - b[0]) ** 2 + 6 * ((a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2); if (d < bd) { bd = d; best = n; } }
  return best;
}
