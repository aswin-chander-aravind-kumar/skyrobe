// The season sets the app's colours, and the light on the wall behind Collection and Trips:
// out-of-focus branch shadows moving in a light breeze, and fine snow in winter.
export const SEASONS = {
  winter: { accent: '#6b1e2f', bg: '#f4eee2', tile: '#e8dfcd', tile2: '#ded3bd', line: '#d8ccb6', sky: ['#a9b6bf', '#cfd3d1', '#ece6d9'], shade: '58,72,88', k: .17 },
  spring: { accent: '#74384b', bg: '#f6f0e5', tile: '#eae2d2', tile2: '#e0d6c2', line: '#d9cebb', sky: ['#dcd9c8', '#ebe5d7', '#f4eee2'], shade: '84,86,62', k: .23 },
  summer: { accent: '#1f4b53', bg: '#f7f0e1', tile: '#ebe1ca', tile2: '#e1d5ba', line: '#dacdb2', sky: ['#eadcba', '#f3e8d0', '#f8f1e3'], shade: '92,82,50', k: .25 },
  autumn: { accent: '#75371d', bg: '#f5ecdc', tile: '#e9dcc4', tile2: '#dfcfb2', line: '#d8c8ab', sky: ['#d9bf97', '#e8d6b8', '#f3e9d7'], shade: '98,62,34', k: .25 }
};
export function seasonFor(date, lat = 1) { const m = (date.getMonth() + (lat < 0 ? 6 : 0)) % 12; return m < 2 || m === 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn'; }

const cv = document.getElementById('season'), g = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)'), R = (a, b) => a + Math.random() * (b - a);
const small = document.createElement('canvas'), mid = document.createElement('canvas'), sg = small.getContext('2d'), mg = mid.getContext('2d');
let W, H, name = 'winter', trees = [], snow = [], loose = [], on = false, raf = 0, last = 0, T = 0;
const LEAVES = { winter: 0, spring: .62, summer: 1, autumn: .34 };

function twig(len, depth) {
  const t = { len, bend: R(-.16, .16), ph: R(0, 6), kids: [], leaves: [] };
  if (depth) for (let i = 0, n = depth > 2 ? 5 : 3; i < n; i++) t.kids.push({ at: .28 + .72 * (i + R(0, .6)) / n, a: (i % 2 ? 1 : -1) * R(.35, .85), t: twig(len * R(.42, .62), depth - 1) });
  if (depth < 3) for (let i = 0; i < 8; i++) if (Math.random() < LEAVES[name]) t.leaves.push({ at: R(.15, 1), a: (i % 2 ? 1 : -1) * R(.5, 1.2), s: R(.75, 1.25), ph: R(0, 6) });
  return t;
}
function build() {
  const u = Math.max(H * .62, Math.min(W * .5, H));
  trees = [ // two depths: the farther branch is softer and fainter
    { far: 1, x: W * .62, y: -H * .12, a: 2.05, t: twig(u * .95, 3), k: .62 }, { far: 1, x: W * 1.06, y: H * .5, a: 3.5, t: twig(u * .7, 3), k: .5 },
    { x: W * 1.05, y: -H * .06, a: 2.55, t: twig(u, 3), k: 1 }, { x: -W * .05, y: -H * .1, a: .95, t: twig(u * .72, 3), k: .85 }];
  loose = name === 'autumn' ? Array.from({ length: 5 }, () => ({ x: R(0, W), y: R(-H, H), p: R(0, 6), v: R(.7, 1.2) })) : [];
  snow = name === 'winter' ? Array.from({ length: Math.min(420, W * H / 3600) | 0 }, () => { const z = Math.random() ** 2.2; return { x: R(0, W), y: R(0, H), z, p: R(0, 6), r: .55 + z * 1.7, near: false }; })
    .concat(Array.from({ length: 12 }, () => ({ x: R(0, W), y: R(0, H), z: R(1.3, 1.9), p: R(0, 6), r: R(6, 13), near: true }))) : [];
}
const breeze = ph => Math.sin(T * .55 + ph) * .6 + Math.sin(T * .23 + ph * 1.7) * .4;
function branch(c, t, depth, leaf) {
  const L = t.len; c.rotate(breeze(t.ph) * .012 * (5 - depth));
  c.lineWidth = Math.max(1.2, L * .016 * (depth + 1) * .5); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, L * t.bend, L, 0); c.stroke();
  const at = k => [L * k, 2 * k * (1 - k) * L * t.bend];
  for (const l of t.leaves) { const [x, y] = at(l.at); c.save(); c.translate(x, y); c.rotate(l.a + breeze(l.ph) * .1); const s = leaf * l.s; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * .5, -s * .34, s, 0); c.quadraticCurveTo(s * .5, s * .34, 0, 0); c.fill(); c.restore(); }
  for (const k of t.kids) { const [x, y] = at(k.at); c.save(); c.translate(x, y); c.rotate(k.a); branch(c, k.t, depth - 1, leaf); c.restore(); }
}
// Drawing tiny and enlarging twice gives a true soft-focus edge in every browser.
function shadows(far, shrink, alpha) {
  const w = Math.ceil(W / shrink), h = Math.ceil(H / shrink), s = SEASONS[name];
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h; } else sg.clearRect(0, 0, w, h);
  sg.fillStyle = sg.strokeStyle = `rgb(${s.shade})`; sg.lineCap = 'round';
  const leaf = Math.max(26, Math.min(W, H) * .062) * (name === 'spring' ? .72 : 1);
  for (const t of trees) if (!!t.far === far) { sg.save(); sg.globalAlpha = t.k; sg.scale(1 / shrink, 1 / shrink); sg.translate(t.x, t.y); sg.rotate(t.a); branch(sg, t.t, 3, leaf * (far ? 1.25 : 1)); sg.restore(); }
  if (!far) for (const l of loose) { sg.save(); sg.scale(1 / shrink, 1 / shrink); sg.translate(l.x, l.y); sg.rotate(Math.sin(T * .7 + l.p) * 1.1 + l.p); sg.scale(1, .35 + .6 * Math.abs(Math.cos(T * .6 + l.p))); sg.globalAlpha = .8; sg.beginPath(); sg.moveTo(-leaf * .5, 0); sg.quadraticCurveTo(0, -leaf * .4, leaf * .5, 0); sg.quadraticCurveTo(0, leaf * .4, -leaf * .5, 0); sg.fill(); sg.restore(); }
  const mw = Math.ceil(W / (shrink / 2.5)), mh = Math.ceil(H / (shrink / 2.5)); if (mid.width !== mw || mid.height !== mh) { mid.width = mw; mid.height = mh; } else mg.clearRect(0, 0, mw, mh);
  mg.imageSmoothingEnabled = g.imageSmoothingEnabled = true; mg.imageSmoothingQuality = g.imageSmoothingQuality = 'high';
  mg.globalCompositeOperation = 'lighter'; mg.globalAlpha = 1 / 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) mg.drawImage(small, i * 1.9, j * 1.9, mw, mh); mg.globalAlpha = 1; mg.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha; g.drawImage(mid, 0, 0, W, H); g.globalAlpha = 1;
}
const flake = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return c; })();
function frame(dt) {
  T += dt; const s = SEASONS[name], q = g.createLinearGradient(W * .75, 0, W * .25, H); s.sky.forEach((c, i) => q.addColorStop(i / 2, c)); g.globalAlpha = 1; g.fillStyle = q; g.fillRect(0, 0, W, H);
  if (name !== 'winter') { const x = W * .8, l = g.createRadialGradient(x, 0, 0, x, 0, Math.max(W, H) * .9); l.addColorStop(0, 'rgba(255,250,236,.7)'); l.addColorStop(1, 'rgba(255,250,236,0)'); g.fillStyle = l; g.fillRect(0, 0, W, H); }
  shadows(true, 20, s.k * .55); shadows(false, 9, s.k);
  const gust = 9 + 7 * Math.sin(T * .19) + 4 * Math.sin(T * .47);
  for (const l of loose) { l.y += 24 * l.v * dt; l.x += (gust + Math.sin(T * .7 + l.p) * 26) * dt; if (l.y > H + 60) { l.y = R(-H * .6, -60); l.x = R(-.1, .9) * W; } }
  for (const f of snow) {
    f.y += (13 + f.z * 30) * dt; f.x += (gust * (.4 + f.z) + Math.sin(T * .6 + f.p) * 5) * dt;
    if (f.y > H + 20) { f.y = -20; f.x = R(-.1, 1) * W; } if (f.x > W + 20) f.x = -20;
    g.globalAlpha = f.near ? .2 : .5 + .45 * f.z; const d = f.r * (f.near ? 2 : 3); g.drawImage(flake, f.x - d / 2, f.y - d / 2, d, d);
  }
  g.globalAlpha = 1;
}
function loop(t) { raf = 0; if (!on || document.hidden) return; if (t - last >= 30 || still.matches) { frame(Math.min(.05, (t - last) / 1000 || .016)); last = t; } if (!still.matches) raf = requestAnimationFrame(loop); }
const kick = () => { if (on && !raf) { last = performance.now() - 33; raf = requestAnimationFrame(loop); } };
function size() { const w = innerWidth, h = innerHeight; if (w === W && Math.abs(h - H) < 120 && h <= H) return; const d = Math.min(devicePixelRatio || 1, 1.5); W = w; H = h; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); build(); if (on) { frame(.016); kick(); } }
addEventListener('resize', size); document.addEventListener('visibilitychange', kick); still.addEventListener('change', kick);
export function setSeason(n) {
  const p = SEASONS[n], st = document.documentElement.style; for (const k of ['accent', 'bg', 'tile', 'tile2', 'line']) st.setProperty('--' + k, p[k]);
  if (n !== name) { name = n; build(); } if (on) { frame(.016); kick(); }
}
export function runSeason(v) { on = v; cv.hidden = !v; if (v) { document.querySelector('meta[name=theme-color]').content = SEASONS[name].sky[0]; frame(.016); kick(); } }
size();
