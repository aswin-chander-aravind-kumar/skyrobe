// Full-screen animated weather. setSky({kind, phase, wind, heavy}) changes the scene.
const SKY = {
  day: { clear: ['#1f6fc4', '#5ea6e0', '#b5d8ee'], partly: ['#2c6db3', '#6ca5d3', '#b9d3e2'], cloudy: ['#56697d', '#7f92a3', '#a9b6c0'], rain: ['#32424f', '#506472', '#768994'], storm: ['#20262f', '#38424f', '#59636e'], snow: ['#5d7186', '#8b9fb1', '#bccad4'], fog: ['#67747c', '#8b979d', '#adb6b9'] },
  dusk: { clear: ['#27386b', '#a0587a', '#ee9a68'], partly: ['#2c3a66', '#93587a', '#dd8f6d'], cloudy: ['#38405a', '#6b5f74', '#a37f7d'], rain: ['#252c3d', '#454a5c', '#6f6872'], storm: ['#171a26', '#2e2f42', '#544c5b'], snow: ['#434e6c', '#77789a', '#b59fae'], fog: ['#4c5163', '#747484', '#9c9198'] },
  night: { clear: ['#050b1f', '#0f2145', '#27426e'], partly: ['#080e20', '#152541', '#2c4262'], cloudy: ['#0f141e', '#1f2935', '#374350'], rain: ['#0a0f17', '#172029', '#2b3842'], storm: ['#07090f', '#13161f', '#252a35'], snow: ['#121b2c', '#26344a', '#4b5d73'], fog: ['#151b21', '#2a3238', '#454e54'] }
};
const cv = document.getElementById('sky'), g = cv.getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)');
// A soft-edged speck; the few large ones are close to the lens and out of focus.
const FLAKE = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(.35, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return c; })();
let W, H, scene = { kind: 'partly', phase: 'day', wind: 10, heavy: .5 }, drops = [], flakes = [], clouds = [], stars = [], splashes = [], bolt = 0, boltPath = [], nextBolt = 2, raf = 0, last = 0, T = 0, on = true;
const R = (a, b) => a + Math.random() * (b - a);

function puff(shade) { // a cloud from layered noise, drawn once and reused as a sprite
  const w = 320, h = 150, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), rnd = Array.from({ length: 4096 }, Math.random);
  const at = (i, j) => rnd[((j & 63) << 6) | (i & 63)], ease = t => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t;
  const noise = (u, v) => { const i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j); return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); };
  const fbm = (u, v) => { let s = 0, k = .5; for (let o = 0; o < 6; o++) { s += k * noise(u, v); u = u * 2.03 + 11; v = v * 2.03 + 7; k *= .5; } return s; };
  const dens = (px, py) => { const a = (px / w - .5) * 2, b = (py / h - .56) * 2, edge = 1 - Math.hypot(a * 1.02, b > 0 ? b * 1.5 : b * 1.12); return fbm(px / 62, py / 38) * 1.15 + edge * .75 - .72; };
  const lo = shade.low.split(',').map(Number), hi = shade.top.split(',').map(Number);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const d = dens(px, py), k = (py * w + px) * 4; if (d <= 0) continue;
    const alpha = ease(Math.min(1, d / .42)), rim = Math.min(px, w - px, py, h - py) / 14, lit = Math.max(0, Math.min(1, .62 + (d - dens(px - 5, py - 9)) * 2.4 - (py / h - .5) * .5));
    for (let n = 0; n < 3; n++) im.data[k + n] = lerp(lo[n], hi[n], lit); im.data[k + 3] = 255 * alpha * Math.min(1, rim) * .92;
  }
  x.putImageData(im, 0, 0); return c;
}
function build() {
  const { kind, phase, heavy } = scene, area = W * H / 9e5;
  const wet = kind === 'rain' || kind === 'storm';
  drops = wet ? Array.from({ length: Math.min(620, (180 + 320 * heavy) * area + 90) }, () => ({ x: R(-.2, 1.1) * W, y: R(0, H), z: R(.35, 1) })) : [];
  flakes = kind === 'snow' ? Array.from({ length: Math.min(620, 330 * area + 130) }, (_, i) => ({ x: R(0, W), y: R(0, H), z: i % 28 ? .15 + .75 * Math.random() ** 2 : 1.5, p: R(0, 7) })) : [];
  stars = phase === 'night' && (kind === 'clear' || kind === 'partly') ? Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random() ** 1.4 * .8, r: R(.4, 1.5), p: R(0, 7) })) : [];
  const n = { clear: 0, partly: 5, cloudy: 11, rain: 10, storm: 12, snow: 8, fog: 6 }[kind];
  const shade = phase === 'night' ? { top: '96,112,138', low: '28,36,52' } : phase === 'dusk' ? (kind === 'clear' || kind === 'partly' ? { top: '255,206,178', low: '142,86,116' } : { top: '150,134,148', low: '66,62,82' }) : kind === 'partly' ? { top: '236,243,250', low: '150,180,210' } : kind === 'storm' ? { top: '112,121,133', low: '38,44,54' } : kind === 'rain' ? { top: '142,155,166', low: '66,80,92' } : { top: '222,229,235', low: '132,147,161' };
  const sprites = [puff(shade), puff(shade), puff(shade)];
  clouds = Array.from({ length: n }, (_, i) => { const z = R(.5, 1.25); return { s: sprites[i % 3], x: (i + R(0, 1)) / n * (W + 700) - 500, y: R(-.1, kind === 'partly' ? .34 : .42) * H - 60, z, a: kind === 'partly' ? R(.4, .7) : R(.55, .95) }; }).sort((a, b) => a.z - b.z);
  splashes = [];
}
function strike() {
  bolt = 1; nextBolt = R(3.5, 9); let x = R(.15, .85) * W, y = 0; boltPath = [[x, y]];
  while (y < H * .55) { x += R(-34, 34); y += R(14, 44); boltPath.push([x, y]); }
}
function frame(dt) {
  T += dt; const { kind, phase, wind, heavy } = scene, col = SKY[phase][kind], push = 6 + wind * 1.1;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, col[0]); bg.addColorStop(.55, col[1]); bg.addColorStop(1, col[2]); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (const s of stars) { g.globalAlpha = .45 + .45 * Math.sin(T * 1.3 + s.p); g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x * W, s.y * H, s.r, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  if (kind === 'clear' || kind === 'partly') {
    const night = phase === 'night', x = W * (W > 979 ? .37 : .87), y = phase === 'dusk' && W > 979 ? H * .76 : W > 979 ? H * .2 : 66, r = night ? 28 : W > 979 ? 44 : 32, reach = Math.max(W, H) * (night ? .3 : .62);
    const tone = night ? '200,216,255' : phase === 'dusk' ? '255,190,130' : '255,246,214';
    const glow = g.createRadialGradient(x, y, r * .6, x, y, reach); glow.addColorStop(0, `rgba(${tone},${night ? .4 : .85})`); glow.addColorStop(.16, `rgba(${tone},${night ? .12 : .34})`); glow.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    if (night) { g.fillStyle = '#e9edf5'; g.beginPath(); g.arc(x, y, r * .8, 0, 7); g.fill(); }
    else { // the disc burns out into its own haze, as it does through a lens
      const k = 1 + .015 * Math.sin(T * .5), core = g.createRadialGradient(x, y, 0, x, y, r * 4.2 * k), dusk = phase === 'dusk';
      for (const [at, a] of [[0, 1], [.13, 1], [.2, .8], [.34, .42], [.6, .13], [1, 0]]) core.addColorStop(at, `rgba(${dusk ? '255,232,200' : '255,253,246'},${a})`);
      g.fillStyle = core; g.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
    }
    if (night) { g.fillStyle = 'rgba(150,166,196,.42)'; for (const [a, b, c] of [[-7, -5, 6], [6, 7, 4], [8, -8, 3], [-3, 10, 3]]) { g.beginPath(); g.arc(x + a, y + b, c, 0, 7); g.fill(); } }
  }
  for (const c of clouds) { const w = 640 * c.z * (W > 900 ? 1.15 : .78), h = w * .47; c.x += push * c.z * dt * .5; if (c.x > W + 40) c.x = -w; g.globalAlpha = c.a; g.drawImage(c.s, c.x, c.y, w, h); }
  g.globalAlpha = 1;
  if (kind === 'storm') {
    if ((nextBolt -= dt) < 0 && !still.matches) strike();
    if (bolt > 0) { g.fillStyle = `rgba(205,218,255,${bolt * .22})`; g.fillRect(0, 0, W, H); g.strokeStyle = `rgba(240,244,255,${bolt})`; g.lineJoin = 'round'; for (const w of [7, 2]) { g.lineWidth = w; g.globalAlpha = w > 2 ? .25 : 1; g.beginPath(); boltPath.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.stroke(); } g.globalAlpha = 1; bolt -= dt * 2.2; }
  }
  if (drops.length) {
    const slant = Math.min(.45, wind / 90); g.lineCap = 'round';
    for (const [lo, hi, w, a] of [[0, .6, 1, .28], [.6, 1.1, 1.6, .5]]) { g.strokeStyle = `rgba(214,229,242,${a})`; g.lineWidth = w; g.beginPath();
      for (const d of drops) { if (d.z < lo || d.z >= hi) continue; const v = (760 + 620 * heavy) * d.z; d.y += v * dt; d.x += v * slant * dt; if (d.y > H) { if (d.z > .72 && splashes.length < 70) splashes.push({ x: d.x, y: H - R(2, H * .1), t: 0 }); d.y = R(-90, 0); d.x = R(-.35, 1.05) * W; } const l = 24 * d.z + 8; g.moveTo(d.x, d.y); g.lineTo(d.x - l * slant, d.y - l); } g.stroke(); }
    g.lineWidth = 1; for (const s of splashes) { s.t += dt * 3; g.strokeStyle = `rgba(220,234,246,${Math.max(0, .5 - s.t * .5)})`; g.beginPath(); g.ellipse(s.x, s.y, 2 + s.t * 10, 1 + s.t * 3.4, 0, 0, 7); g.stroke(); } splashes = splashes.filter(s => s.t < 1);
  }
  if (flakes.length) { for (const f of flakes) { f.y += (26 + 62 * f.z) * dt; f.x += (Math.sin(T * .9 + f.p) * 20 + wind * 1.2) * f.z * dt; if (f.y > H + 6) { f.y = -6; f.x = R(-.1, 1) * W; } if (f.x > W + 6) f.x = -6; const near = f.z > 1, d = near ? 20 : 2.4 + f.z * 6; g.globalAlpha = near ? .16 : .4 + .5 * f.z; g.drawImage(FLAKE, f.x - d / 2, f.y - d / 2, d, d); } g.globalAlpha = 1; }
  if (kind === 'fog') for (let i = 0; i < 6; i++) { const y = H * (.12 + i * .16) + Math.sin(T * .22 + i * 2) * 26, h = H * .24, q = g.createLinearGradient(0, y - h / 2, 0, y + h / 2), a = .15 + .07 * Math.sin(T * .3 + i); q.addColorStop(0, 'rgba(226,232,234,0)'); q.addColorStop(.5, `rgba(226,232,234,${a})`); q.addColorStop(1, 'rgba(226,232,234,0)'); g.fillStyle = q; g.fillRect(0, y - h / 2, W, h); }
}
function loop(t) { raf = 0; if (!on || document.hidden) return; frame(Math.min(.05, (t - last) / 1000 || .016)); last = t; if (!still.matches) raf = requestAnimationFrame(loop); }
const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
function size() { const d = Math.min(devicePixelRatio || 1, 1.75); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); build(); frame(.016); kick(); }
addEventListener('resize', size); document.addEventListener('visibilitychange', kick); still.addEventListener('change', kick);
export function setSky(s) { scene = { ...scene, ...s }; build(); frame(.016); kick(); document.querySelector('meta[name=theme-color]').content = SKY[scene.phase][scene.kind][0]; }
export function runSky(v) { on = v; cv.hidden = !v; if (v) kick(); }
size();
