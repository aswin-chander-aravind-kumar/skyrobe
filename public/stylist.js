// The on-device stylist: scores combinations for warmth, rain, occasion and colour, and explains itself.
import { hsl, nameOf, lab } from './color.js';
// key, name in lists, name in a sentence, group in the form
export const CATS = [
  ['shirt', 'Full-sleeve shirts', 'shirt', 'Tops'], ['halfshirt', 'Half-sleeve shirts', 'half-sleeve shirt', 'Tops'], ['polo', 'Polo shirts', 'polo', 'Tops'], ['tshirt', 'T-shirts', 'T-shirt', 'Tops'], ['turtleneck', 'Turtlenecks', 'turtleneck', 'Tops'],
  ['quarterzip', 'Quarter zips', 'quarter zip', 'Tops'], ['sweatshirt', 'Sweatshirts', 'sweatshirt', 'Tops'], ['hoodie', 'Hoodies', 'hoodie', 'Tops'], ['jacket', 'Jackets', 'jacket', 'Tops'],
  ['jeans', 'Jeans', 'jeans', 'Pants'], ['chinos', 'Chinos', 'chinos', 'Pants'], ['dresspants', 'Dress pants', 'dress pants', 'Pants'], ['cargos', 'Cargos', 'cargos', 'Pants'], ['pants', 'Other pants', 'pants', 'Pants'], ['shorts', 'Shorts', 'shorts', 'Pants'],
  ['shoes', 'Shoes', 'shoes', 'Finishing'], ['glasses', 'Glasses', 'glasses', 'Finishing'], ['watch', 'Watches', 'watch', 'Finishing'], ['belt', 'Belts', 'belt', 'Finishing'], ['hat', 'Hats', 'hat', 'Finishing'], ['beanie', 'Beanies', 'beanie', 'Finishing'], ['perfume', 'Perfume', 'perfume', 'Finishing']];
export const OCC = { everyday: ['Everyday', 3.2], work: ['Work', 3.8], evening: ['Evening', 4], special: ['Special occasion', 4.4], active: ['Active', 1.2] };
const ROLE = { shirt: 'base', halfshirt: 'base', polo: 'base', turtleneck: 'base', tshirt: 'base', sweatshirt: 'mid', hoodie: 'mid', quarterzip: 'mid', jacket: 'outer', jeans: 'bottom', chinos: 'bottom', dresspants: 'bottom', cargos: 'bottom', pants: 'bottom', shorts: 'bottom', beanie: 'hat' };
export const roleOf = i => ROLE[i.category] || i.category;
export const ORDER = ['outer', 'mid', 'base', 'bottom', 'shoes', 'glasses', 'watch', 'belt', 'hat', 'perfume'];
const NEED = [[-12, 13], [-4, 11.5], [2, 10], [7, 8.3], [12, 6.2], [17, 4], [21, 2.4], [25, 1.3], [30, 1]];
const need = t => { if (t <= NEED[0][0]) return NEED[0][1]; for (let i = 1; i < NEED.length; i++) if (t <= NEED[i][0]) { const [a, x] = NEED[i - 1], [b, y] = NEED[i]; return x + (y - x) * (t - a) / (b - a); } return 1; };
const wetDay = w => w.rain >= 45 || ['rain', 'storm', 'snow'].includes(w.dayKind);
// How badly rain would mark a piece: splashes show on pale pants and shoes, and water stains suede and canvas.
const delicate = i => /suede|nubuck/i.test(`${i.name} ${i.material}`), soil = (i, w) => {
  const soak = wetDay(w) ? 1 : w.rain >= 30 ? .5 : 0, r = roleOf(i); if (!soak || i.waterproof) return 0;
  const l = tone(i).l, skin = delicate(i);
  return soak * (r === 'bottom' ? (l > .8 ? 9 : l > .64 ? 4 : 0) * (i.category === 'shorts' ? .6 : 1) : r === 'shoes' ? (skin ? 4 : l > .8 || /canvas/i.test(i.material) ? 3 : 0) : r === 'outer' ? (skin ? 5 : l > .8 ? 2.5 : 0) : 0);
};
// A warning for pieces that rain could spoil, or nothing.
export function caution(all, w) {
  const risk = wetDay(w) ? all.filter(i => soil(i, w)) : []; if (!risk.length) return '';
  const skin = risk.filter(delicate), pale = risk.filter(i => !delicate(i));
  return [pale.length && `Rain splashes would show on the ${list(pale.map(called))}.`, skin.length && `Rain can stain the ${list(skin.map(called))}.`].filter(Boolean).join(' ');
}
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

// ---- colour ----
export function tone(i) { const [h, s, l] = hsl(i.color); const blue = h > 200 && h < 250, earth = h >= 15 && h <= 70;
  return { h, s, l, neutral: s < .11 || l < .14 || l > .9 || (blue && l < .33) || (earth && s < .52 && l < .8) || (h > 60 && h < 110 && s < .35 && l < .45) || (earth && l >= .7 && s < .4) }; }
const gap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// Sanzo Wada, A Dictionary of Color Combinations: a hand-picked set of its quieter combinations.
export const PLATES = (await (await fetch('/wada.json')).json()).map(p => ({ ...p, labs: p.colours.map(c => lab(c[1])) }));
const memoD = new Map();
// Hue and saturation decide whether a garment reads as a colour in the book; depth is given more room.
function dists(hex) {
  let r = memoD.get(hex);
  if (!r) { const a = lab(hex); r = PLATES.map(p => p.labs.map(b => Math.sqrt(.3 * (a[0] - b[0]) ** 2 + 5 * ((a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)))); memoD.set(hex, r); }
  return r;
}
const paper = i => { const t = tone(i); return t.l > .9 && t.s < .35; }; // white is the page the colours sit on
const CLOTHES = ['outer', 'mid', 'base', 'bottom'];
// The combination an outfit follows: every garment near one of its colours, and as many of those colours worn as possible.
export function bookMatch(all, only) {
  const parts = all.filter(i => (CLOTHES.includes(roleOf(i)) || i.category === 'shoes') && !paper(i)).map(i => [dists(i.color), i.category === 'shoes' ? .45 : 1]);
  if (!parts.length) return null;
  let best = null;
  PLATES.forEach((p, k) => {
    if (only && p.n !== only) return;
    let off = 0, wt = 0, worst = 0; const hit = new Set();
    for (const [d, w] of parts) { let m = 0; for (let x = 1; x < d[k].length; x++) if (d[k][x] < d[k][m]) m = x; off += d[k][m] * w; wt += w; if (w === 1) worst = Math.max(worst, d[k][m]); if (d[k][m] < .15) hit.add(m); }
    const score = 1 - off / wt * 6 - Math.max(0, worst - .13) * 5 + hit.size / p.colours.length * .7;
    if (!best || score > best.score) best = { n: p.n, colours: p.colours, score, worst, hit: [...hit] };
  });
  best.follows = best.worst < .17 && best.hit.length > 1;
  return best;
}
function harmony(ps) {
  const m = bookMatch(ps), seen = ps.filter(p => !paper(p)), shades = new Set(seen.map(p => nameOf(p.color))).size, busy = ps.filter(p => ['stripe', 'check'].includes(p.pattern)).length;
  let flat = 0; for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (ps[i].category !== 'shoes' && ps[j].category !== 'shoes' && Math.abs(tone(ps[i]).l - tone(ps[j]).l) < .06) flat += .25;
  return (m ? m.score + (ps.length < 3 || m.follows ? 0 : -.6) : .6) - Math.max(0, shades - 3) * .5 - busy * .12 - Math.max(0, busy - 1) * .8 - flat;
}
// Clean, minimal, old money: classic shapes and natural cloth up, sporty and technical pieces down.
function classic(i) {
  let s = { shirt: .7, halfshirt: .4, polo: .5, turtleneck: .9, chinos: .3, dresspants: .3, cargos: -1.6, quarterzip: .8, hoodie: -3, sweatshirt: -.8, tshirt: -.2, shorts: -.2 }[i.category] || 0;
  s += { coat: .8, puffer: -.7, loafer: .8, boot: .6, cap: -1 }[i.kind] || 0;
  if (/wool|merino|cashmere|linen|oxford|suede|flannel|poplin|tweed|silk|camel|corduroy|twill/i.test(i.material)) s += .4;
  if (/technical|mesh|nylon|fleece|polyester/i.test(i.material)) s -= .7;
  if (i.pattern === 'check') s -= .4;
  return s;
}

// ---- scoring ----
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
function upperScore(u, w, f, casual) {
  const seen = casual && u.length > 1 ? u.filter(x => x.category !== 'tshirt') : u; // a T-shirt under a layer does not make it less dressy
  const want = need((w.feelsLo * 2 + w.feelsHi) / 3), warm = sum(u, x => +x.warmth), outer = u.find(x => x.category === 'jacket');
  let s = -Math.abs(warm - want) * 1.15;
  if (wetDay(w)) s += outer?.waterproof ? (Math.abs(outer.formality - f) > 1.5 ? 1 : 2.4) : outer ? -.3 : want < 2 ? -.4 : -1.4;
  if (outer && !wetDay(w) && w.feelsLo > 18) s -= 4;
  if (outer) s -= soil(outer, w);
  if (w.feelsHi - w.feelsLo > 7 && u.length > 1) s += .5;
  s -= sum(seen, x => Math.abs(x.formality - f) ** 1.5) / seen.length * .75;
  if (u.some(x => x.category === 'hoodie') && u.some(x => ['shirt', 'halfshirt', 'polo', 'turtleneck'].includes(x.category))) s -= .9;
  if (u.some(x => x.category === 'turtleneck')) s -= Math.max(0, w.feelsHi - 17) * .7; // a high neck is for cool days
  if (u.some(x => roleOf(x) === 'mid')) s -= u.some(x => x.category === 'turtleneck') ? 6 : u.some(x => x.category === 'halfshirt') ? .8 : 0; // these are worn on their own or under a jacket
  if (f > 3.3) s -= seen.filter(x => ['tshirt', 'hoodie', 'sweatshirt'].includes(x.category)).length * .9;
  if (u.some(x => x.category === 'hoodie') && outer?.kind === 'coat') s -= .5;
  if (f > 1.5) s += sum(u, classic) / Math.sqrt(u.length) - Math.max(0, u.length - 2) * .7;
  return s + harmony(u) * .8;
}
export function plan(items, w, o = {}) {
  const f = OCC[o.occasion]?.[1] ?? 3.2, seed = o.seed || '', use = o.used || {}, recent = o.recent || {};
  const ok = items.filter(i => !i.laundry && (!i.special || o.occasion === 'special' || i === o.must) && !(o.avoid || []).includes(i.id)), by = c => ok.filter(i => roleOf(i) === c);
  const base = by('base'), mid = by('mid'), outer = [null, ...by('outer')], bottoms = by('bottom'), pairs = by('shoes'), shoes = pairs.length ? pairs : [null]; // outfits still work before any shoes are added
  const missing = [!(base.length + mid.length) && 'a top', !bottoms.length && 'pants or shorts'].filter(Boolean);
  if (missing.length) return { looks: [], missing };
  const own = i => { // freshness, favourites, a little daily variety, and repeat rules on trips
    const n = use[i.id] || 0, r = roleOf(i), d = recent[i.id];
    let s = hash(seed + i.id) * .9 + (i.fav ? .5 : 0) + (i.special ? 2 : 0);
    if (o.trip && o.bag === 'checked') s -= n * ({ base: 4, mid: 2.2, bottom: 1.8, shoes: .8, outer: .7 }[r] ?? .3); // space for a fresh outfit every day
    else if (o.trip) s += r === 'base' ? -4 * n : r === 'mid' ? (n >= 2 ? -3 : n ? .1 : 0) : r === 'bottom' ? (n >= 3 ? -3 : n === 1 ? .3 : n ? -.6 : 0) : r === 'outer' ? (n ? 1.1 : -.4) : r === 'shoes' ? (n ? .8 : Object.keys(use).filter(k => items.find(x => x.id === k)?.category === 'shoes').length >= 2 ? -2.5 : 0) : (n ? .5 : 0);
    else if (d != null) s -= { outer: .3, mid: d <= 1 ? 2.4 : 1.2, shoes: .5, bottom: d <= 1 ? 1.9 : .8 }[r] ?? (d <= 1 ? 3 : d <= 4 ? 1.6 : .5);
    return s;
  };
  const memo = new Map(ok.map(i => [i.id, own(i)])), O = i => memo.get(i.id);
  // Shuffle: leave out outfits already shown, and let the pieces shown least come forward.
  const past = o.shown || [], count = {}, core = v => v.map(x => x.id).sort().join(), CORE = ['outer', 'mid', 'base', 'bottom', 'shoes'];
  for (const ids of past) for (const i of ids) count[i] = (count[i] || 0) + 1;
  const least = {}; for (const i of ok) { const r = roleOf(i); least[r] = Math.min(least[r] ?? 1e9, count[i.id] || 0); }
  const last = new Set(past.slice(-3).flat()), isTop = i => ['mid', 'base'].includes(roleOf(i)); // tops are what make an outfit feel repeated, so they rotate hardest
  const tired = i => Math.min(isTop(i) ? 5 : 2.5, ((count[i.id] || 0) - least[roleOf(i)]) * (isTop(i) ? 1 : .6)) + (last.has(i.id) ? (isTop(i) ? 2.5 : .5) : 0), rest = v => sum(v, tired);
  const done = new Set(past.map(ids => core(ids.map(i => items.find(x => x.id === i)).filter(x => x && CORE.includes(roleOf(x))))));
  // On a trip: how many pieces this outfit would add to the bag, and the outfits other days already wear.
  const fits = v => (o.room ?? Infinity) === Infinity || v.filter(x => !use[x.id]).length <= o.room, taken = (o.skip || []).map(ids => core(ids.map(i => items.find(x => x.id === i)).filter(x => x && CORE.includes(roleOf(x)))));
  let ups = [];
  const inner = [...base.map(b => [b]), ...mid.map(m => [m]), ...base.flatMap(b => mid.map(m => [m, b]))];
  // Everyday and work start from a T-shirt rather than a shirt; evenings and occasions wear a shirt when it is cold.
  const casual = ['everyday', 'work'].includes(o.occasion), dressy = ['evening', 'special'].includes(o.occasion), tees = base.some(b => b.category === 'tshirt');
  const layers = a => { const b = a.find(x => roleOf(x) === 'base'), c = b?.category; if (b && b === o.must) return 0;
    if (casual && tees) { if (c === 'shirt' || (a.length > 1 && ['halfshirt', 'polo'].includes(c))) return null; if (!b) return -1.5; }
    return dressy && w.feelsHi < 15 ? (c === 'shirt' ? 1.5 : c === 'tshirt' ? -2 : 0) : 0; };
  for (const u of inner) for (const j of outer) { const a = j ? [j, ...u] : u, rule = layers(a); if (rule === null || !fits(a)) continue; if (o.must && ['base', 'mid', 'outer'].includes(roleOf(o.must)) && !a.includes(o.must)) continue; ups.push([rule + upperScore(a, w, f, casual) + sum(a, O) / Math.sqrt(a.length), a]); }
  ups = ups.map(([s, a]) => [s, a, s - rest(a)]).sort((a, b) => b[2] - a[2]).slice(0, 200);
  const wet = wetDay(w), full = [];
  for (const [us, u] of ups) for (const b of bottoms) {
    if (o.must && roleOf(o.must) === 'bottom' && b !== o.must) continue;
    const isShort = b.category === 'shorts', warm = isShort ? (w.feelsHi - 21) * .5 : -Math.max(0, w.feelsHi - 25) * .3 - Math.abs(b.warmth - (w.feelsLo < 7 ? 4 : w.feelsLo < 16 ? 3 : 2)) * .3;
    const bs = us + (isShort ? Math.max(-9, Math.min(1.5, warm)) - (f > 3 ? 3 : 0) - (u.some(x => x.category === 'jacket') && !u.some(x => x.waterproof) ? 2 : 0) : warm) - Math.abs(b.formality - f) ** 1.5 * .55 + O(b) - soil(b, w);
    for (const s of shoes) {
      if (o.must && o.must.category === 'shoes' && s !== o.must) continue;
      const v = s ? [...u, b, s] : [...u, b];
      if (!s) { full.push([bs + (f > 1.5 ? classic(b) : 0) + harmony(v) * 3.4 - (Math.max(...v.map(x => +x.formality)) - Math.min(...v.map(x => +x.formality)) > 2 ? 1.2 : 0), v]); continue; }
      full.push([bs + O(s) - soil(s, w) + (wet ? (s.waterproof ? 1.3 : -.7) : 0) - Math.abs(s.warmth - (w.feelsLo < 8 ? 4 : w.feelsLo < 18 ? 3 : 1)) * .3 - (w.feelsHi > 24 && s.kind === 'boot' ? 2.5 : 0) - Math.abs(s.formality - f) ** 1.5 * .6 + (isShort && s.kind === 'boot' ? -3 : 0) + (f > 1.5 ? classic(b) + classic(s) : 0) + harmony(v) * 3.4 - (Math.max(...v.map(x => +x.formality)) - Math.min(...v.map(x => +x.formality)) > 2 ? 1.2 : 0), v]);
    }
  }
  if (o.room != null) for (let k = full.length; k--;) if (!fits(full[k][1])) full.splice(k, 1);
  // Unlike every other day if possible, with clothes (not only shoes) that differ from the days either side.
  const near = (o.skip || []).slice(-(o.near ?? 1)), cloth = v => core(v.filter(x => x.category !== 'shoes')), beside = new Set(o.skip?.length ? near.map(ids => cloth(ids.map(i => items.find(x => x.id === i)).filter(x => x && CORE.includes(roleOf(x))))) : []), all = new Set(taken), close = new Set(taken.slice(-(o.near ?? 1)));
  if (taken.length) for (const differs of [v => !all.has(core(v)) && !beside.has(cloth(v)), v => !beside.has(cloth(v)), v => !all.has(core(v)), v => !close.has(core(v))]) { const other = full.filter(([, v]) => differs(v)); if (other.length) { full.splice(0, full.length, ...other); break; } }
  let top = -1e9; for (const [s] of full) if (s > top) top = s;
  const unseen = room => full.filter(([s, v]) => s > top - room && !done.has(core(v))).map(([s, v]) => [s - rest(v), v]), enough = o.count || 3;
  let good = past.length ? unseen(5) : full; if (past.length && good.length < enough) good = unseen(8); // look a little further before starting over
  if (past.length && good.length < enough) return { ...plan(items, w, { ...o, shown: [] }), again: true }; // every good outfit has been shown, so start over
  good.sort((a, b) => b[0] - a[0]);
  const picks = [], roles = v => new Set(v.map(x => x.id));
  for (const strict of [true, false]) for (const [, v] of good) { if (picks.length >= (o.count || 3)) break;
    const tops = v.filter(x => ['base', 'mid', 'outer'].includes(roleOf(x))), t0 = tops.at(-1);
    if (picks.every(p => { const s = roles(p), same = v.filter(x => s.has(x.id)).length; return strict ? !(s.has(t0.id)) && same <= Math.max(1, v.length - 3) : same < v.length - (pairs.length ? 1 : 0); })) picks.push(v); }
  if (o.bare) return { looks: picks, missing: [] };
  return { looks: picks.map(v => { const all = finish(v, ok, w, f, i => O(i) - tired(i) * .5, o.must); return { ids: all.map(i => i.id), ...explain(all, w, o.occasion) }; }), missing: [] };
}
function finish(v, ok, w, f, O, must) {
  const out = [...v], shoes = v.find(x => x.category === 'shoes'), bot = v.find(x => roleOf(x) === 'bottom'), dress = sum(v, x => +x.formality) / v.length;
  const best = (cat, fn, min = -9) => { if (must?.category === cat) return out.push(must); const r = ok.filter(i => i.category === cat).map(i => [fn(i) + O(i) * .6 + (i.special ? 6 : 0), i]).sort((a, b) => b[0] - a[0])[0]; if (r && r[0] > min) out.push(r[1]); };
  // sunglasses for bright, dry days; everyday glasses otherwise, in frames that suit the dress code and leather
  const bright = w.uv >= 3 && ['clear', 'partly'].includes(w.dayKind) && !wetDay(w) && f < 4, leather = shoes || bot;
  best('glasses', i => (i.kind === 'sun' ? (bright ? 3 : -99) : 0) - Math.abs(i.formality - f) * .4 - Math.abs(tone(i).l - tone(leather).l), -20);
  best('watch', i => -Math.abs(i.formality - (f >= 3.8 ? 4.6 : (dress + f) / 2)));
  if (bot.category !== 'shorts' && bot.formality >= 2 && f > 1.5) best('belt', i => !shoes ? 0 : (gap(tone(i).h, tone(shoes).h) < 40 && Math.abs(tone(i).l - tone(shoes).l) < .16 ? 2 : -Math.abs(tone(i).l - tone(shoes).l)) + (nameOf(i.color) === nameOf(shoes.color) ? 1 : 0));
  const near = i => Math.min(...v.map(x => Math.abs(tone(x).l - tone(i).l)));
  if (must && roleOf(must) === 'hat') out.push(must); // one thing on the head
  else if (w.feelsLo < 3 && f < 4.5) best('beanie', i => 2 - near(i));
  else if (w.uv >= 4 && !wetDay(w)) best('hat', i => (i.kind === 'brim' ? (f < 1.5 ? .5 : f < 3 && w.uv >= 6 ? 2 : -9) : f < 1.5 ? 2 : -9) - near(i), -3);
  best('perfume', i => -Math.abs(i.warmth - (w.feelsHi > 21 ? 1 : w.feelsHi > 12 ? 2.6 : 5) - (f >= 4 ? .8 : 0)));
  if (must && !out.includes(must)) out.push(must);
  return sortLook(out);
}
export const sortLook = a => [...a].sort((x, y) => ORDER.indexOf(roleOf(x)) - ORDER.indexOf(roleOf(y)));

// ---- words ----
export const fmt = { unit: 'C', t(c) { return Math.round(this.unit === 'F' ? c * 9 / 5 + 32 : c) + '°'; } };
const cap = s => s[0].toUpperCase() + s.slice(1);
const noun = i => i.kind === 'sun' ? 'sunglasses' : i.kind === 'coat' ? 'overcoat' : i.kind === 'puffer' ? 'puffer' : i.kind === 'beanie' ? 'beanie' : i.kind === 'cap' ? 'cap' : i.kind === 'boot' ? 'boots' : i.kind === 'loafer' ? 'loafers' : i.kind === 'sneaker' ? 'sneakers' : CATS.find(c => c[0] === i.category)[2];
export const say = i => `${nameOf(i.color)} ${noun(i)}`;
// The piece's own name, with its colour added when the name does not already say it.
const COLOURS = /\b(white|ivory|cream|beige|tan|khaki|gr[ea]y|charcoal|black|navy|blue|indigo|teal|sage|olive|green|stone|oat|camel|brown|tortoiseshell|burgundy|maroon|red|pink|orange|mustard|yellow|purple|lilac|gold|silver)\b/i;
export const called = i => i.category === 'perfume' || COLOURS.test(i.name) ? i.name : `${i.name} in ${nameOf(i.color)}`;
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const hour = h => h === 0 ? 'midnight' : h === 12 ? 'noon' : h < 12 ? h + ' am' : h - 12 + ' pm';
export function explain(all, w, occasion) {
  const up = all.filter(x => ['outer', 'mid', 'base'].includes(roleOf(x))), outer = up.find(x => x.category === 'jacket'), shoes = all.find(x => x.category === 'shoes'), bot = all.find(x => roleOf(x) === 'bottom');
  const lo = fmt.t(w.feelsLo), hi = fmt.t(w.feelsHi), wet = wetDay(w), inner = up.filter(x => x !== outer), want = need((w.feelsLo * 2 + w.feelsHi) / 3), warm = sum(up, x => +x.warmth);
  const range = lo === hi ? `It feels like ${lo}` : `It feels like ${lo} to ${hi} while you are out`;
  const W = [];
  W.push(up.length > 1 ? `${range}, so the ${list(up.map(called))} ${up.length > 2 ? 'build three layers' : 'work as two layers'} you can adjust.` : `${range}, so the ${called(up[0])} is enough on its own.`);
  if (wet) { const what = w.dayKind === 'snow' ? 'Snow' : 'Rain', when = w.rain ? ` peaks at ${w.rain}%${w.rainAt != null ? ' around ' + hour(w.rainAt) : ''}` : ' is around'; const guard = all.filter(x => x.waterproof); W.push(`${what}${w.rain ? ' chance' : ''}${when}; ${guard.length ? `the ${list(guard.map(called))} will keep the water out.` : 'nothing here is waterproof, so take an umbrella.'}`); W.push(caution(all, w)); }
  else if (w.wind >= 28 && outer) W.push(`The ${called(outer)} also blocks the ${Math.round(w.wind)} km/h wind.`);
  else if (w.feelsHi - w.feelsLo > 6 && up.length > 1) W.push(`Take off the ${noun(up[0])} once it warms up.`);
  else if (bot?.category === 'shorts') W.push('It is warm enough for shorts all day.');
  if (warm < want - 2.4) W.push('This is lighter than ideal, so add a layer if you have one.'); else if (warm > want + 2.6) W.push('It runs warm, so open it up indoors.');

  const vis = [...up, bot, shoes].filter(Boolean), top = inner[0] || outer, book = bookMatch(vis), white = vis.filter(paper), C = [];
  const names = book ? list(book.hit.map(k => book.colours[k][0])) : '';
  if (book?.follows) {
    const from = book.hit.map(k => { const g = vis.filter(x => !paper(x)).map(x => [dists(x.color)[PLATES.findIndex(p => p.n === book.n)][k], x]).sort((a, b) => a[0] - b[0])[0][1]; return called(g); });
    C.push(`This follows combination ${book.n} in Sanzo Wada's A Dictionary of Color Combinations: ${names}.`);
    C.push(new Set(from).size === from.length ? `Your ${list(from)} are the nearest shades you own.` : 'Your pieces are the nearest shades you own.');
  } else C.push(`No combination in the book is a close match for these pieces, so this keeps to ${list([...new Set(vis.map(x => nameOf(x.color)))])}.`);
  if (white.length) C.push(`White sits outside the combination, as a plain background.`);
  else if (top && bot && Math.abs(tone(top).l - tone(bot).l) > .28) C.push(`The ${tone(top).l > tone(bot).l ? 'lighter' : 'darker'} ${noun(top)} gives a clean break at the waist.`);
  const belt = all.find(x => x.category === 'belt'); if (belt && shoes && nameOf(belt.color) === nameOf(shoes.color)) C.push(`Belt and shoes match in ${nameOf(shoes.color)}.`);
  const lead = [...up].filter(x => !paper(x)).sort((a, b) => tone(b).s - tone(a).s)[0] || top, a = nameOf(lead.color), b = nameOf(bot.color) === a && shoes ? nameOf(shoes.color) : nameOf(bot.color);
  return { title: a === b ? `All ${a}` : `${cap(a)} and ${b}`, weather: W.filter(Boolean).join(' '), colour: C.join(' '), book: book?.follows ? book.n : null };
}
export function occasionFrom(t) { return /(lunch|brunch|breakfast|coffee) with/i.test(t) ? 'everyday' : /gym|\brun\b|\brunning(?! errands)|\bhik|sport|training|walk the dog|cycling/i.test(t) ? 'active' : /wedding|party|gala|anniversary|ceremony|birthday|graduation|special|black tie|formal/i.test(t) ? 'special' : /dinner|date|theatre|drinks|evening|club|friends|going out|night out|\bbar\b|restaurant|concert/i.test(t) ? 'evening' : /work|office|\bmeeting(?! (my |some |with )?friend)|client|interview|business|conference|presentation/i.test(t) ? 'work' : /casual|coffee|relax|errand|weekend|travel|shopping/i.test(t) ? 'everyday' : null; }

// Luggage: name, and the most pieces it holds. A checked bag has no limit.
export const BAGS = { personal: ['Personal bag', 10], carry: ['Carry-on', 20], checked: ['Checked bag', Infinity] };
const EXTRAS = ['glasses', 'watch', 'belt', 'hat', 'perfume'];
const isExtra = i => EXTRAS.includes(roleOf(i));
const dress = (v, ok, w, occasion) => { const all = finish(v, ok.filter(i => !i.laundry && (!i.special || occasion === 'special')), w, OCC[occasion]?.[1] ?? 3.2, i => (i.special ? 2 : 0)); return { ids: all.map(i => i.id), ...explain(all, w, occasion) }; };
export function planTrip(items, days, occs, bag) {
  const cap = BAGS[bag]?.[1] ?? Infinity, kinds = new Set(items.filter(i => isExtra(i) && !i.laundry).map(roleOf)).size;
  const main = cap - (cap === Infinity ? 0 : Math.min(kinds, cap <= 10 ? 3 : 5)), used = {}, cores = [];
  // Clothes first, and rainy days before dry ones, so a small bag always has room for pieces that can take the wet.
  // New pieces are spread over the days, so the outfits still change from one day to the next.
  const order = days.map((_, n) => n).sort((a, b) => wetDay(days[b]) - wetDay(days[a]) || a - b), ids = c => c.map(i => i.id);
  order.forEach((n, k) => {
    const left = main - Object.keys(used).length, room = !k ? left : Math.min(left, Math.ceil(left / (days.length - k)) + (occs[n] !== occs[order[k - 1]] ? 2 : 0));
    const next = [cores[n - 1], cores[n + 1]].filter(Boolean), skip = [...cores.filter(c => c && !next.includes(c)), ...next].map(ids);
    const v = plan(items, days[n], { occasion: occs[n], used, trip: true, bag, count: 1, seed: 'trip0', room, skip, near: next.length || 1, bare: true }).looks[0] || null;
    v?.forEach(i => used[i.id] = (used[i.id] || 0) + 1); cores[n] = v;
  });
  // Then the finishing pieces: one of each kind while there is space, second choices after that.
  let extras = items.filter(isExtra);
  if (cap !== Infinity) {
    const want = {}; cores.forEach((v, n) => v && dress(v, extras, days[n], occs[n]).ids.forEach(k => want[k] = (want[k] || 0) + 1));
    const liked = extras.filter(i => want[i.id]).sort((a, b) => want[b.id] - want[a.id]), plain = extras.filter(i => i.category === 'glasses' && i.kind !== 'sun' && !i.laundry).sort((a, b) => (want[b.id] || 0) - (want[a.id] || 0))[0];
    const first = EXTRAS.map(r => r === 'glasses' && plain || liked.find(i => roleOf(i) === r)).filter(Boolean);
    extras = [...first, ...liked.filter(i => !first.includes(i))].slice(0, Math.max(0, cap - Object.keys(used).length));
  }
  return cores.map((v, n) => v && dress(v, extras, days[n], occs[n]));
}
// Another outfit for one day of a trip: new to that day, unlike the other days, and still within the bag.
export function replanDay(items, t, n, shown) {
  const cap = BAGS[t.bag]?.[1] ?? Infinity, R = k => items.find(i => i.id === k), used = {}, rest = t.looks.filter((l, k) => l && k !== n); const next = [t.looks[n - 1], t.looks[n + 1]].filter(Boolean);
  for (const l of rest) for (const k of l.ids) if (R(k)) used[k] = (used[k] || 0) + 1;
  const own = (t.looks[n]?.ids || []).map(R).filter(i => i && isExtra(i)), held = new Set([...Object.keys(used), ...own.map(i => i.id)]), o = { occasion: t.occs[n], used, trip: true, bag: t.bag, count: 1, seed: 'd' + n + (t.seeds[n] || 0), skip: [...rest.filter(l => !next.includes(l)), ...next].map(l => l.ids), near: next.length || 1, shown, bare: true };
  let r = plan(items, t.days[n], { ...o, room: cap - held.size }), v = r.looks[0]; if (!v) return { look: null };
  const full = dress(v, items.filter(isExtra), t.days[n], t.occs[n]);
  const fits = new Set([...Object.keys(used), ...full.ids]).size <= cap;
  return { look: fits ? full : dress(v, [...held].map(R).filter(isExtra), t.days[n], t.occs[n]), again: r.again };
}

// ---- changing one piece ----
const isCore = i => CLOTHES.includes(roleOf(i)) || i.category === 'shoes';
const matches = (a, b) => nameOf(a.color) === nameOf(b.color) || (gap(tone(a).h, tone(b).h) < 40 && Math.abs(tone(a).l - tone(b).l) < .16);
// How well a whole outfit works, on the same terms the stylist uses to pick one.
export function fit(all, w, occasion) {
  const f = OCC[occasion]?.[1] ?? 3.2, casual = ['everyday', 'work'].includes(occasion), core = all.filter(isCore), up = core.filter(i => ['outer', 'mid', 'base'].includes(roleOf(i)));
  const bot = core.find(i => roleOf(i) === 'bottom'), shoes = core.find(i => i.category === 'shoes'), forms = core.map(i => +i.formality);
  let s = harmony(core) * 3.4 + (up.length ? upperScore(up, w, f, casual) : -9) - (Math.max(...forms) - Math.min(...forms) > 2 ? 1.2 : 0);
  for (const i of [bot, shoes]) if (i) s += (f > 1.5 ? classic(i) : 0) - Math.abs(i.formality - f) ** 1.5 * .55;
  if (bot) s += bot.category === 'shorts' ? Math.max(-9, Math.min(1.5, (w.feelsHi - 21) * .5)) - (f > 3 ? 3 : 0) : -Math.abs(bot.warmth - (w.feelsLo < 7 ? 4 : w.feelsLo < 16 ? 3 : 2)) * .3;
  if (shoes && wetDay(w)) s += shoes.waterproof ? 1.3 : -.7;
  for (const i of [bot, shoes]) if (i) s -= soil(i, w);
  if (casual && up.some(i => i.category === 'shirt')) s -= 2;
  for (const i of all) {
    if (i.special && occasion !== 'special') s -= 3;
    if (i.category === 'belt' && shoes && shoes.kind !== 'sneaker') s += matches(i, shoes) ? 1 : -1;
    if (['watch', 'glasses'].includes(i.category)) s -= Math.abs(i.formality - f) * .3;
    if (i.kind === 'sun' && (w.uv < 3 || wetDay(w))) s -= 2;
    if (i.category === 'perfume') s -= Math.abs(i.warmth - (w.feelsHi > 21 ? 1 : w.feelsHi > 12 ? 2.6 : 5)) * .4;
  }
  return s;
}
// Says what one change does to an outfit, and how the whole of it then looks.
export function compare(before, after, was, now, w, occasion) {
  const f = x => +x.formality, r = roleOf(was), where = r === 'bottom' ? 'below the waist' : r === 'shoes' ? 'at your feet' : ['outer', 'mid', 'base'].includes(r) ? 'on top' : 'in the details';
  const change = [], overall = [];
  if (!now && r === 'perfume') change.push(`Without the ${was.name}, nothing you see changes; you just go without a scent.`);
  else if (!now) change.push(`Without the ${called(was)}, the outfit is simpler${['outer', 'mid', 'base'].includes(r) ? ' and lighter' : ''}.`);
  else {
    const a = tone(was), b = tone(now), bits = [], scent = r === 'perfume';
    if (scent) bits.push(+now.warmth > +was.warmth ? 'a richer scent' : +now.warmth < +was.warmth ? 'a fresher scent' : 'a scent of similar weight');
    else {
      if (Math.abs(a.l - b.l) > .1) bits.push(`a ${b.l > a.l ? 'lighter' : 'darker'} shade ${where}`);
      else if (nameOf(was.color) !== nameOf(now.color)) bits.push(`${nameOf(now.color)} in place of ${nameOf(was.color)} ${where}`);
      if (a.neutral && !b.neutral) bits.push('more colour'); else if (!a.neutral && b.neutral) bits.push('a quieter colour');
      const busy = i => ({ stripe: 'stripes', check: 'a check' })[i.pattern];
      if (busy(now) && !busy(was)) bits.push(`${busy(now)} instead of a plain surface`); else if (busy(was) && !busy(now)) bits.push('a plainer surface');
      if (f(now) - f(was) >= 1) bits.push('a dressier feel'); else if (f(was) - f(now) >= 1) bits.push('a more relaxed feel');
      if (isCore(was)) { if (now.warmth - was.warmth >= 1) bits.push('more warmth'); else if (was.warmth - now.warmth >= 1) bits.push('less warmth'); }
    }
    change.push(`Swapping the ${called(was)} for the ${called(now)} gives you ${bits.length ? list(bits) : 'much the same shade and feel, so the change is subtle'}.`);
  }
  const core = after.filter(isCore), up = core.filter(i => ['outer', 'mid', 'base'].includes(roleOf(i))), bot = core.find(i => roleOf(i) === 'bottom'), shoes = core.find(i => i.category === 'shoes'), belt = after.find(i => i.category === 'belt');
  const mean = sum(core, f) / core.length, mood = mean >= 3.6 ? 'polished' : mean >= 2.7 ? 'smart but relaxed' : mean >= 2 ? 'casual' : 'sporty';
  const shades = [...new Set(core.map(i => nameOf(i.color)))], d = bot && up[0] ? Math.abs(tone(up[0]).l - tone(bot).l) : 0;
  overall.push(`Overall it looks ${mood}, in ${list(shades)}, with ${d > .28 ? 'a clear contrast between top and bottom' : d > .1 ? 'a soft contrast between top and bottom' : 'top and bottom close in depth, which makes one long line'}.`);
  const m0 = bookMatch(before.filter(isCore)), m1 = bookMatch(core);
  if (isCore(was)) overall.push(m1?.follows ? `The colours ${m0?.follows && m0.n === m1.n ? 'still follow' : 'now follow'} combination ${m1.n} in Sanzo Wada's book.` : m0?.follows ? "The colours no longer follow a combination in Sanzo Wada's book." : '');
  const want = need((w.feelsLo * 2 + w.feelsHi) / 3), warm = sum(up, i => +i.warmth);
  if (['outer', 'mid', 'base'].includes(r)) overall.push(warm < want - 2.4 ? `It is light for a day that feels like ${fmt.t(w.feelsLo)} to ${fmt.t(w.feelsHi)}.` : warm > want + 2.6 ? `It is warm for a day that feels like ${fmt.t(w.feelsLo)} to ${fmt.t(w.feelsHi)}.` : 'It still suits the temperature.');
  if (wetDay(w) && was.waterproof && !now?.waterproof) overall.push(`You lose the waterproof ${noun(was)} on a wet day.`);
  if (now && caution([now], w)) overall.push(caution([now], w)); else if (now && caution([was], w)) overall.push('It is also a safer choice in the rain.');
  if (belt && shoes && shoes.kind !== 'sneaker' && ['belt', 'shoes'].includes(r)) overall.push(matches(belt, shoes) ? 'The belt and shoes match.' : `The ${nameOf(belt.color)} belt does not match the ${nameOf(shoes.color)} shoes, so change ${r === 'shoes' ? 'the belt' : 'the shoes'} too.`);
  if (now && isCore(now)) { const others = core.filter(i => i !== now), avg = sum(others, f) / Math.max(1, others.length); if (Math.abs(f(now) - avg) > 1.6) overall.push(`The ${noun(now)} ${/s$/.test(noun(now)) ? 'are' : 'is'} noticeably ${f(now) > avg ? 'dressier' : 'more casual'} than the rest.`); }
  if (now?.special && occasion !== 'special') overall.push(`You keep the ${now.name} for special occasions.`);
  if (now?.category === 'shirt' && ['everyday', 'work'].includes(occasion)) overall.push(`You prefer a T-shirt as the first layer for ${occasion === 'work' ? 'work' : 'every day'}.`);
  const gain = fit(after, w, occasion) - fit(before, w, occasion);
  const verdict = gain > .6 ? 'This is a stronger outfit than the one before.' : gain > -1 ? 'It works about as well as the one before.' : gain > -3 ? 'It works, though the one before is the better match.' : 'The one before is clearly the better match for today.';
  return { change: change.join(' '), overall: overall.filter(Boolean).join(' '), verdict };
}
