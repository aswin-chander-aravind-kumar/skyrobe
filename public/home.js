// The public page. Everything here runs on the sample clothes, never on the real wardrobe.
import { garment, esc } from './garments.js';
import { setSky, runSky } from './sky.js';
import { SEASONS, seasonFor, setSeason, runSeason } from './season.js';
import { PLATES, plan, planTrip, roleOf, fmt } from './stylist.js';
const $ = s => document.querySelector(s), cap = s => s[0].toUpperCase() + s.slice(1);
const items = await (await fetch('/samples.json')).json(), I = k => items.find(i => i.id === k);
if (/^en-US/.test(navigator.language)) fmt.unit = 'F';
const W = (words, kind, phase, lo, hi, rain, wind, uv, day) => ({ words, kind, dayKind: kind, phase, feelsLo: lo, feelsHi: hi, temp: hi, rain, wind, uv, rainAt: 15, day });
const WX = { Sunny: W('Clear', 'clear', 'day', 22, 28, 0, 8, 7), Breezy: W('Partly cloudy', 'partly', 'day', 12, 18, 10, 30, 3), Rainy: W('Rain', 'rain', 'day', 8, 12, 90, 22, 1), Snowy: W('Snow', 'snow', 'day', -5, -1, 85, 12, 1), Foggy: W('Fog', 'fog', 'day', 4, 9, 15, 4, 1), 'Clear night': W('Clear', 'clear', 'night', 9, 14, 0, 6, 0) };
function board(ids) {
  const a = ids.map(I), p = i => `<span class="piece">${garment(i, true)}</span>`, up = a.filter(i => ['outer', 'mid', 'base'].includes(roleOf(i))), low = a.filter(i => ['bottom', 'shoes'].includes(roleOf(i))), ex = a.filter(i => !up.includes(i) && !low.includes(i));
  return `<div class="board"><div class="n${up.length}">${up.map(p).join('')}</div><div>${low.map(p).join('')}<div class="extras">${ex.map(p).join('')}</div></div></div>`;
}
const press = (box, b) => box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
function show(k) {
  const w = WX[k], l = plan(items, w, { occasion: k === 'Clear night' ? 'evening' : 'everyday', seed: 'site' + k, count: 1 }).looks[0];
  setSky({ kind: w.kind, phase: w.phase, wind: w.wind, heavy: .55 });
  $('#demo').innerHTML = `<p class="by">${fmt.t(w.temp)}, ${w.words.toLowerCase()}</p><h2>${esc(l.title)}</h2>${board(l.ids)}<h3>Why it suits the weather</h3><p>${esc(l.weather)}</p><h3>Why the colours work</h3><p>${esc(l.colour)}</p>${l.book ? `<figure class="plate"><div>${PLATES.find(p => p.n === l.book).colours.map(c => `<i style="background:${c[1]}"></i>`).join('')}</div><figcaption>Combination ${l.book}</figcaption></figure>` : ''}`;
  press($('#wx'), $(`#wx [data-k="${k}"]`));
}
const now = seasonFor(new Date()); setSeason(now);
$('#wx').innerHTML = Object.keys(WX).map(k => `<button class="chip" data-k="${k}">${k}</button>`).join('');
$('#wx').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.k); };
show({ winter: 'Snowy', spring: 'Breezy', summer: 'Sunny', autumn: 'Rainy' }[now]);
$('#strip').innerHTML = [2, 12, 14, 24, 17, 29, 6, 25, 32, 19, 31, 34, 10, 27].map(n => items[n]).map(i => `<figure><span class="pic">${garment(i)}</span>${esc(i.name)}</figure>`).join('');
const days = [W('Showers', 'rain', 'day', 9, 14, 70, 18, 2, 'Friday'), W('Partly cloudy', 'partly', 'day', 11, 17, 10, 10, 3, 'Saturday'), W('Clear', 'clear', 'day', 13, 21, 0, 8, 5, 'Sunday'), W('Overcast', 'cloudy', 'day', 10, 15, 20, 14, 2, 'Monday')];
const trip = planTrip(items, days, days.map((_, i) => i === 1 ? 'evening' : 'everyday'));
$('#week').innerHTML = trip.map((l, i) => `<article><header><span>${days[i].day}</span><span>${fmt.t(days[i].temp)}</span></header><span class="small soft">${days[i].words}</span>${board(l.ids)}</article>`).join('');
$('#packline').textContent = `A sample long weekend: ${trip.length} outfits from ${new Set(trip.flatMap(l => l.ids)).size} pieces.`;
$('#sea').innerHTML = Object.keys(SEASONS).map(k => `<button class="chip" data-k="${k}">${cap(k)}</button>`).join(''); press($('#sea'), $(`#sea [data-k=${now}]`));
$('#sea').onclick = e => { const b = e.target.closest('button'); if (b) { setSeason(b.dataset.k); press($('#sea'), b); } };
// Two scenes share the backdrop: the sky behind the top, the season further down.
const watch = new IntersectionObserver(([e]) => { runSky(!e.isIntersecting); runSeason(e.isIntersecting); }, { rootMargin: '0px' }); watch.observe($('#seasons'));
