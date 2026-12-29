import { garment, esc } from './garments.js';
import { nameOf } from './color.js';
import { setSky, runSky } from './sky.js';
import { SEASONS, seasonFor, setSeason, runSeason } from './season.js';
import * as wx from './weather.js';
import { PLATES, CATS, OCC, roleOf, sortLook, plan, planTrip, explain, occasionFrom, fmt, say, called, fit, compare, BAGS, replanDay, caution } from './stylist.js';
import * as photo from './cutout.js';
import { zip } from './zip.js';

const $ = (s, r = document) => r.querySelector(s), main = $('#main'), sheet = $('#sheet');
const mem = { get: k => { try { return JSON.parse(localStorage.getItem('w.' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('w.' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const S = { items: [], wears: [], trips: [], ai: false, place: mem.get('place'), w: null, live: null, sky: null, occ: mem.get('occ') || 'everyday', looks: [], pick: 0, by: 'mac', shuffle: 0, past: [], note: '', must: null, cat: 'all', q: '', sort: 'new', trip: null, busy: false, msg: '', missing: [], err: '' };
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), I = k => S.items.find(i => i.id === k), today = () => wx.iso(new Date());
const cur = () => mem.get('cur') || '$', money = v => cur() + (v >= 100 ? Math.round(v) : v.toFixed(2));
const tint = () => setSeason(SEASONS[mem.get('season')] ? mem.get('season') : seasonFor(new Date(), S.place?.lat));
const nice = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => wx.day(s).toLocaleDateString(undefined, o);

async function api(path, method = 'GET', body) {
  let r; try { r = await fetch('/api/' + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); } catch { throw Error('The wardrobe server has stopped. Start it again with start.command.'); }
  if (r.status === 401) { location.href = '/login'; throw Error('Please sign in again.'); }
  const j = await r.json(); if (!r.ok) throw Error(j.error || 'Something went wrong.'); return j;
}
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3600); };
const safe = fn => async (...a) => { try { return await fn(...a); } catch (e) { console.error(e); toast(e.message); } };

// ---------- shared pieces ----------
const pic = (i, tight) => i.image ? `<img src="${esc(i.image)}" alt="${esc(i.name)}" loading="lazy">` : garment(i, tight);
const wears = i => (i.wornBefore || 0) + S.wears.filter(w => w.items.includes(i.id)).length;
function board(ids, tap) {
  const all = sortLook(ids.map(I).filter(Boolean)), p = i => tap ? `<button class="piece" data-swap="${i.id}" title="Swap ${esc(i.name)}">${pic(i, true)}</button>` : `<span class="piece">${pic(i, true)}</span>`;
  const up = all.filter(i => ['outer', 'mid', 'base'].includes(roleOf(i))), low = all.filter(i => ['bottom', 'shoes'].includes(roleOf(i))), ex = all.filter(i => !up.includes(i) && !low.includes(i));
  return `<div class="board"><div class="n${up.length}">${up.map(p).join('')}</div><div>${low.map(p).join('')}${ex.length ? `<div class="extras">${ex.map(p).join('')}</div>` : ''}</div></div>`;
}
const listed = (ids, edit) => `<ul class="pieces">${ids.map(I).filter(Boolean).map(i => `<li><i class="dot" style="background:${esc(i.color)}"></i><span><b>${esc(i.name)}</b>${i.category === 'perfume' ? 'perfume' : esc(say(i))}</span>${edit ? `<button class="link" data-swap="${i.id}" aria-label="Change ${esc(i.name)}">Change</button>` : ''}</li>`).join('')}</ul>`;
const swatches = ids => { const seen = new Set(); return `<div class="sw">${ids.map(I).filter(i => i && !['perfume', 'watch', 'glasses'].includes(i.category)).filter(i => !seen.has(nameOf(i.color)) && seen.add(nameOf(i.color))).map(i => `<span><i class="dot" style="background:${esc(i.color)}"></i>${nameOf(i.color)}</span>`).join('')}</div>`; };
function open(html) { sheet.innerHTML = `<div class="in">${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const close = () => sheet.close(), head = (t, s = '') => `<header><div><h2>${t}</h2>${s ? `<p class="soft small">${s}</p>` : ''}</div><button class="x" data-close aria-label="Close">×</button></header>`;
sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-close]')) close(); });

// ---------- today ----------
const recent = () => { const r = {}, now = wx.day(today()); for (const w of S.wears) { const d = Math.round((now - wx.day(w.date)) / 864e5); if (d > 0 && d < 8) for (const i of w.items) r[i] = Math.min(r[i] ?? 9, d); } return r; };
// Remembers what Shuffle has shown today, so it moves on to new outfits until the good ones run out.
function shuffle() {
  const key = [today(), S.occ, S.must?.id].join(), old = mem.get('shown'), list = old?.key === key ? old.list : S.past, has = new Set(list.map(x => x.join()));
  S.past = [...list, ...S.looks.map(l => l.ids).filter(x => !has.has(x.join()))].slice(-400); mem.set('shown', { key, list: S.past }); mem.set('mine', null); S.shuffle++;
}
function restyle() {
  if (!S.w) return; const r = plan(S.items, S.w, { occasion: S.occ, seed: S.w.date + S.shuffle, recent: recent(), must: S.must, count: 3, shown: S.past });
  if (r.again) { S.past = []; mem.set('shown', null); }
  S.looks = r.looks; S.missing = r.missing; S.pick = 0; S.by = 'mac'; applyMine();
}
const brief = w => ({ date: w.date, summary: w.words, feels_like_low_c: Math.round(w.feelsLo), feels_like_high_c: Math.round(w.feelsHi), rain_chance_percent: w.rain, rainiest_hour: w.rainAt, wind_kmh: Math.round(w.wind), uv_index: w.uv, kind: w.dayKind });
const plate = n => { const p = PLATES.find(x => x.n === n); return p ? `<figure class="plate"><div>${p.colours.map(c => `<i style="background:${c[1]}" title="${esc(c[0])}"></i>`).join('')}</div><figcaption>Combination ${n}</figcaption></figure>` : ''; };
const fromAI = l => { const all = l.item_ids.map(I).filter(Boolean); return { ids: sortLook(all).map(i => i.id), title: l.title, weather: l.weather_reason, colour: l.colour_reason, book: l.combination }; };
async function askClaude(force) {
  if (!S.ai || S.sky || S.must || !S.w || S.missing.length || (!force && S.looks.some(l => l.orig))) return;
  const key = [S.w.date, S.occ, S.place.name, S.note, S.items.filter(i => !i.laundry).length, S.items.filter(i => i.special).length, 'v2'].join('|'), old = mem.get('ai');
  const use = looks => { S.looks = looks.map(fromAI); S.pick = 0; S.by = 'claude'; };
  if (!force && old?.key === key && old.looks.every(l => l.item_ids.every(I))) return use(old.looks);
  S.busy = true; S.msg = ''; drawToday();
  try { const r = await api('ai/style', 'POST', { weather: brief(S.w), occasion: S.occ, note: S.note }); mem.set('ai', { key, looks: r.looks }); use(r.looks); }
  catch (e) { S.msg = e.message + ' Showing the on-device pick instead.'; }
  S.busy = false; if (route() === 'today') drawToday();
}
const pin = '<svg viewBox="0 0 24 24"><path d="M12 21.500s7-6.300 7-11.700a7 7 0 1 0-14 0c0 5.400 7 11.700 7 11.700z"/><circle cx="12" cy="9.700" r="2.400"/></svg>';
// Saves the coming week's outfits, so Alexa can read one out without the app being open.
let voiceT = 0, voiceWas = '';
function voiceSoon() { clearTimeout(voiceT); if (S.hosted && S.w && !S.sky && S.looks[S.pick]) voiceT = setTimeout(() => saveVoice().catch(e => console.warn('Alexa plan not saved:', e.message)), 1500); }
async function saveVoice() {
  const first = S.w.date, look = S.looks[S.pick], key = [first, S.occ, S.place.lat, S.place.lon, fmt.unit, look.ids, S.items.map(i => i.id + i.name + i.color + !!i.laundry)].join(); if (key === voiceWas) return;
  const after = await wx.forTrip(S.place, wx.addDays(first, 1), wx.addDays(first, 6)), days = [], used = recent(), all = [[S.w, look], ...after.map(w => [w, null])];
  // One outfit per kind of plan too, so Alexa can answer "I'm going out with friends" for any of these days.
  for (const [w, l0] of all) {
    const usual = l0 ? S.occ : S.occ === 'special' ? 'everyday' : S.occ, plans = {}; let l = l0;
    for (const o of Object.keys(OCC)) {
      const x = o === usual && l0 || plan(S.items, w, { occasion: o, seed: w.date + '0', recent: used, count: 1 }).looks[0]; if (!x) continue;
      if (o === usual) l = x; plans[o] = spoken(x, w, S.place.name); await new Promise(r => setTimeout(r));
    }
    if (!l) continue; days.push({ date: w.date, ...spoken(l, w, S.place.name), plans }); for (const k in used) used[k]++; l.ids.forEach(i => used[i] = 1);
  }
  await api('plans/week', 'PUT', { saved: today(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, days }); voiceWas = key;
}
function spoken(l, w, place) {
  const a = l.ids.map(I).filter(Boolean), nm = i => called(i).replace(/&/g, 'and').replace(/,/g, ''), and = x => x.length < 2 ? x.join('') : x.slice(0, -1).join(', ') + ' and ' + x.at(-1);
  const of = (...r) => a.filter(i => r.includes(roleOf(i))).map(nm), top = of('outer', 'mid', 'base'), rest = of('glasses', 'watch', 'belt', 'hat'), scent = of('perfume');
  return { wear: `in ${place}, the outfit is ${l.title}. Wear your ${top.length > 1 ? `${top[0]} over the ${and(top.slice(1))}` : top[0]}, with the ${and(of('bottom', 'shoes'))}.${rest.length ? ` Add the ${and(rest)}.` : ''}${scent.length ? ` For scent, ${scent[0]}.` : ''}`, why: `${l.weather} ${l.colour}`.replace(/°/g, ' degrees') };
}
function drawToday() {
  voiceSoon();
  const w = S.w, L = S.looks[S.pick], worn = S.wears.find(x => x.id === today());
  if (!w) { main.innerHTML = `<div class="now"><button class="where" data-place>${pin}${S.place ? esc(S.place.name) : 'Finding where you are'}</button><h1>${S.err ? 'No weather yet' : 'Checking the sky'}</h1>${S.err ? `<p style="margin:10px 0 16px">${esc(S.err)}</p><button class="btn" data-retry>Try again</button>` : ''}</div>`; return; }
  const alts = S.looks.map((l, i) => [l, i]).filter(([, i]) => i !== S.pick);
  main.innerHTML = `<div class="today"><section class="now" aria-label="Weather now">
    ${S.sky ? `<div class="preview">Previewing ${esc(S.sky)}</div><br>` : ''}
    <button class="where" data-place>${pin}<span>${esc(S.place.name)}${S.place.how === 'approximate' ? ' (approximate)' : ''}</span></button>
    <div class="temp"><b>${fmt.t(w.temp)}</b><span>${esc(w.words)}<small>Feels like ${fmt.t(w.feels)}</small><small>${fmt.t(w.hi)} high, ${fmt.t(w.lo)} low</small></span></div>
    <div class="facts"><span>Rain ${w.rain}%</span><span>Wind ${Math.round(w.wind)} km/h</span><span>Humidity ${w.humidity}%</span><span>UV ${Math.round(w.uv)}</span></div>
    <div class="hours">${w.hours.slice(0, 10).map((h, i) => `<div>${i ? new Date(2020, 0, 1, h.h).toLocaleTimeString(undefined, { hour: 'numeric' }) : 'Now'}<b>${fmt.t(i ? h.temp : w.temp)}</b><i>${h.rain >= 20 ? h.rain + '%' : '&nbsp;'}</i></div>`).join('')}</div>
    <div class="ask"><form id="askf"><input id="note" maxlength="300" autocomplete="off" aria-label="Tell the stylist your plans" placeholder="Dinner with clients at 7" value="${esc(S.note)}"><button class="btn" ${S.busy ? 'disabled' : ''}>Style me</button></form><p>${S.msg ? esc(S.msg) : S.busy ? 'Claude is going through your wardrobe' : S.ai ? 'Tell Claude your plans, mood or dress code.' : 'Tell the stylist your plans for the day.'}</p></div>
  </section><div class="r">${L ? `<section class="panel"><header><div><p class="by">Today's outfit, ${S.by === 'claude' ? 'styled by Claude' : 'styled from your wardrobe'}</p><h2>${esc(L.title)}</h2></div></header>
    ${board(L.ids, true)}
    <div class="info"><h3>What to wear</h3>${listed(L.ids, true)}</div>
    <div class="why"><div><h3>Why it suits the weather</h3><p>${esc(L.weather)}</p></div><div><h3>Why the colours work</h3><p>${esc(L.colour)}</p>${plate(L.book)}</div></div>
    <div class="acts">${S.sky ? '' : `<button class="btn" data-wear>${worn && worn.items.join() === L.ids.join() ? 'Wearing this today' : 'Wear this today'}</button>`}<button class="btn alt" data-shuffle>Shuffle</button></div>
    <p class="small soft" style="margin-top:12px">${S.must ? `Built around your ${esc(say(S.must))}. <button class="link" data-free>Show any outfit</button>` : L.orig ? 'You changed this outfit. <button class="link" data-undo>Go back to the original</button>' : 'Change any one piece to see how the outfit would look.'}</p>
    ${L.ids.some(i => I(i)?.category === 'shoes') ? '' : `<p class="small soft" style="margin-top:6px">${S.items.some(i => i.category === 'shoes' && !i.special && i.laundry) ? 'Your shoes are in the laundry, so this leaves them out.' : S.items.some(i => i.category === 'shoes' && i.special) ? 'Your other shoes are kept for special occasions, so this leaves them out.' : 'Add a pair of shoes to complete your outfits. <button class="link" data-add>Add shoes</button>'}</p>`}
    <div class="occ chips" role="group" aria-label="Occasion">${Object.entries(OCC).map(([k, [n]]) => `<button class="chip" data-occ="${k}" aria-pressed="${k === S.occ}">${n}</button>`).join('')}</div></section>
    ${alts.length ? `<section class="alts"><h2>${alts.length === 1 ? 'One alternative' : 'Two alternatives'}</h2>${alts.map(([l, i]) => `<article class="altc">${board(l.ids)}<div><h3>${esc(l.title)}</h3><p>${esc(l.ids.map(I).filter(Boolean).map(called).join(', '))}.</p><button class="btn alt" data-pick="${i}">Choose this</button></div></article>`).join('')}</section>` : ''}`
    : `<section class="panel" style="display:block"><h2>Not enough to dress you yet</h2><p style="margin:10px 0 18px">Add ${esc(S.missing.join(', ')) || 'more clothes'} that ${S.missing.length > 1 ? 'are' : 'is'} not in the laundry, and today's outfit appears here.</p><button class="btn" data-add>Add clothes</button></section>`}</div></div>`;
}
function applyWeather(w) { S.w = w; setSky({ kind: w.kind, phase: w.phase, wind: w.wind, heavy: /Heavy|Thunder/.test(w.words) ? 1 : /Light|drizzle/i.test(w.words) ? .2 : .55 }); restyle(); }
const US = ['US', 'BS', 'BZ', 'KY', 'PW', 'LR'];
async function refresh() {
  S.err = ''; try {
    if (!S.place) { S.place = await wx.locate(async p => { if (S.place?.how === 'approximate') { S.place = p; await refresh(); } }); }
    if (S.place.country && !mem.get('unit') && US.includes(S.place.country)) fmt.unit = 'F';
    tint(); if (!S.w && route() === 'today') drawToday();
    S.live = await wx.today(S.place); S.at = Date.now(); if (!S.sky) { applyWeather(S.live); if (route() === 'today') drawToday(); await askClaude(); }
  } catch (e) { console.error(e); S.err = S.w ? 'The outfit could not be put together: ' + e.message : S.place ? 'The weather service could not be reached. Check your connection and try again.' : 'Your location could not be found. Tap above to choose a city.'; }
  if (S.err && S.w) S.w = null;
  if (route() === 'today') drawToday();
}
const TEST = { sunny: [0, 27, 8, 0, 6], 'partly cloudy': [2, 19, 14, 10, 4], overcast: [3, 13, 16, 20, 1], rain: [63, 11, 24, 90, 1], thunderstorm: [95, 18, 38, 95, 2], snow: [73, -2, 12, 85, 1], fog: [45, 6, 4, 15, 1] };
function previewSky(k, phase) {
  if (!k) { S.sky = null; applyWeather(S.live); drawToday(); askClaude().then(() => route() === 'today' && drawToday()); return; }
  const [code, t, wind, rain, uv] = TEST[k]; S.sky = k + (phase === 'day' ? '' : ' at ' + (phase === 'dusk' ? 'sunset' : 'night'));
  applyWeather({ ...S.live, code, temp: t, feels: t - 1, feelsLo: t - 4, feelsHi: t, hi: t + 1, lo: t - 6, wind, rain, uv, rainAt: 15, kind: wx.kindOf(code), dayKind: wx.kindOf(code), words: wx.wordsFor(code), phase, hours: S.live.hours.map((h, i) => ({ ...h, temp: t - Math.abs(i - 3) * .5, rain })) }); drawToday();
}
function placeSheet() {
  open(`${head('Location and weather', S.place ? `Currently ${esc([S.place.name, S.place.region].filter(Boolean).join(', '))}` : '')}
    <button class="btn" data-gps>Use my current location</button>
    <label>Or choose a city<div class="pick"><input id="city" autocomplete="off" placeholder="Lisbon"><div class="opts" id="cityo" style="position:static;box-shadow:none"></div></div></label>
    <div class="two"><label>Temperature<select id="unit"><option value="C">Celsius</option><option value="F" ${fmt.unit === 'F' ? 'selected' : ''}>Fahrenheit</option></select></label><label>Currency<select id="cur">${['$', '£', '€', '₹', '¥', 'A$', 'C$', 'AED '].map(c => `<option ${c === cur() ? 'selected' : ''} value="${c}">${c}</option>`).join('')}</select></label></div>
    <label>Season colours<select id="season-pick"><option value="">Automatic, from the date and your location</option>${Object.keys(SEASONS).map(k => `<option value="${k}" ${k === mem.get('season') ? 'selected' : ''}>${k[0].toUpperCase() + k.slice(1)}</option>`).join('')}</select></label>
    ${S.live ? `<div><h3>Preview another sky</h3><p class="soft small" style="margin-bottom:10px">See the animation and what you would wear.</p><label style="margin-bottom:12px">Time of day<select id="phase"><option value="day">Day</option><option value="dusk">Sunset</option><option value="night">Night</option></select></label><div class="chips" style="flex-wrap:wrap">${Object.keys(TEST).map(k => `<button class="chip" data-sky="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}${S.sky ? '<button class="chip" data-sky="">Back to live weather</button>' : ''}</div></div>` : ''}
    <div class="acts"><button class="btn alt" data-backup>Download a backup</button>${S.hosted ? '<form method="post" action="/logout"><button class="btn alt">Sign out</button></form>' : ''}</div>`);
  if (S.live && S.w) $('#phase').value = S.w.phase;
  cityPicker($('#city'), $('#cityo'), p => { S.place = { ...p, how: 'chosen' }; mem.set('place', S.place); go(); });
}
const go = () => { S.sky = null; S.w = null; close(); drawToday(); refresh(); };
function cityPicker(inp, box, done) {
  let n = 0, tm; inp.addEventListener('input', () => { clearTimeout(tm); const q = inp.value.trim(), k = ++n; if (q.length < 2) return box.replaceChildren(); tm = setTimeout(async () => {
    try { const r = await wx.search(q); if (k !== n) return; box.innerHTML = r.length ? r.map((p, i) => `<button type="button" data-i="${i}">${esc(p.name)}<span>${esc(p.region)}</span></button>`).join('') : '<p class="small soft" style="padding:12px 14px">No place with that name.</p>'; box.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { n++; box.replaceChildren(); done(r[b.dataset.i]); } }; } catch { box.innerHTML = '<p class="small soft" style="padding:12px 14px">Place search is not answering.</p>'; } }, 250); });
}
// Change one piece: choose a replacement, see the whole outfit and what it does, then keep it or not.
let swapN = 0;
const swapped = (L, k, to) => sortLook(L.ids.filter(x => x !== k).concat(to || []).map(I).filter(Boolean));
// Where the outfit being changed lives: today's, or one day of a trip.
const todayLook = () => ({
  L: S.looks[S.pick], w: S.w, occ: S.occ, by: S.by,
  keep(look) { S.looks[S.pick] = look; S.by = look.by || 'mac'; mem.set('mine', !S.sky && look.orig ? { date: S.w.date, occ: S.occ, ids: look.ids } : null); drawToday(); },
});
const tripLook = (t, n) => {
  const cap = BAGS[t.bag]?.[1] ?? Infinity, rest = t.looks.filter((l, i) => l && i !== n), others = new Set(rest.flatMap(l => l.ids).filter(I)), size = ids => new Set([...others, ...ids]).size;
  return {
    L: t.looks[n], w: t.days[n], occ: t.occs[n], by: t.by, trip: true, cap, others, size, bag: BAGS[t.bag]?.[0].toLowerCase(),
    over: ids => size(ids) > cap && size(ids) > size(t.looks[n].ids),
    async keep(look) {
      const next = { ...t, looks: t.looks.map((l, i) => i === n ? look : l) }, ids = new Set(next.looks.flatMap(l => l?.ids || []));
      next.packed = t.packed.filter(k => k.startsWith('x-') || ids.has(k)); await saveTrip(next); const y = scrollY; drawTrip(next); scrollTo(0, y);
    },
  };
};
function swapSheet(k, at = todayLook()) {
  swapN++;
  const { L, w, occ } = at, old = I(k), r = roleOf(old), was = fit(L.ids.map(I).filter(Boolean), w, occ);
  const pool = S.items.filter(i => !i.laundry && !L.ids.includes(i.id) && roleOf(i) === r).map(i => [fit(swapped(L, k, i.id), w, occ) - was, i, !!at.over?.(swapped(L, k, i.id).map(x => x.id))]).sort((a, b) => a[2] - b[2] || b[0] - a[0]), full = pool.filter(x => x[2]).length;
  const canDrop = !['bottom', 'shoes'].includes(r) && swapped(L, k).some(i => ['base', 'mid'].includes(roleOf(i)));
  open(`${head('Change the ' + esc(say(old)), `You have ${pool.length || 'no'} other${pool.length === 1 ? ' piece' : ' pieces'} that could take the place of ${esc(old.name)}.`)}${full ? `<p class="small" style="margin-bottom:14px">Your ${at.bag} is full at ${at.cap} pieces, so ${full === pool.length ? 'none of these fit' : 'some of these do not fit'}. Leave out a piece on another day or choose larger luggage to use them.</p>` : ''}<div class="grid swaps">${pool.map(([g, i, over], n) => `<div${over ? ' class="over"' : ''}>${card(i, 'data-to')}<span class="fit">${over ? 'Over the bag limit' : i.special && occ !== 'special' ? 'Special occasions only' : !n && g > -3 ? 'Best match' : g > -1 ? 'Good match' : g > -3 ? 'Works' : 'Weaker match'}${at.trip && !over ? `<small>${at.others.has(i.id) ? 'Already packed' : 'New to your bag'}</small>` : ''}</span></div>`).join('')}</div><div class="acts">${canDrop ? '<button class="btn alt" data-to="">Leave it out</button>' : ''}${at.trip ? '' : `<button class="btn alt" data-around="${old.id}">Build an outfit around it</button>`}</div>`);
  sheet.querySelectorAll('.over button').forEach(b => b.disabled = true);
  sheet.scrollTop = 0;
  sheet.querySelectorAll('[data-to]').forEach(b => b.onclick = () => previewSwap(k, b.dataset.to, at));
}
function previewSwap(k, to, at) {
  const { L, w, occ } = at, old = I(k), now = to ? I(to) : null, before = L.ids.map(I).filter(Boolean), after = swapped(L, k, to), ids = after.map(i => i.id), c = compare(before, after, old, now, w, occ), n = ++swapN, a = at.trip && at.size(L.ids), b = at.trip && at.size(ids);
  open(`${head('How it would look', now ? `${esc(now.name)} instead of ${esc(old.name)}` : `Without ${esc(old.name)}`)}${board(ids)}
  <div class="why" id="cmp" aria-live="polite"><div><h3>What changes</h3><p data-c>${esc(c.change)}</p></div><div><h3>The whole outfit</h3><p data-o>${esc(c.overall)}</p></div><p class="verdict">${esc(c.verdict)}</p>${at.trip ? `<p>${a === b ? `You still pack ${b} pieces for the trip` : `You would pack ${b} pieces for the trip instead of ${a}`}${at.cap < Infinity ? `, of the ${at.cap} your ${at.bag} holds` : ''}.</p>` : ''}</div>
  ${S.ai ? '<p class="small soft" id="cmpby" style="margin:-6px 0 14px">Claude is looking at the change</p>' : ''}
  <div class="acts"><button class="btn" id="keep">Use this outfit</button><button class="btn alt" id="other">Try another</button><button class="btn alt" data-close>Keep the original</button></div>`);
  sheet.scrollTop = 0;
  if (to) sheet.querySelectorAll('.board .piece')[ids.indexOf(to)]?.classList.add('new');
  $('#other').onclick = () => swapSheet(k, at);
  $('#keep').onclick = safe(async e => {
    e.target.disabled = true; try { await at.keep({ ids, ...explain(after, w, occ), orig: L.orig || { ...L, by: at.by } }); } catch (x) { e.target.disabled = false; throw x; }
    close(); toast('Outfit changed');
  });
  if (!S.ai) return;
  const key = [L.ids.join(), ids.join(), occ, w.date].join('|'), put = x => { if (n !== swapN || !sheet.open || !$('#cmp')) return; $('[data-c]', sheet).textContent = x.change; $('[data-o]', sheet).textContent = x.overall; $('.verdict', sheet).hidden = true; $('#cmpby').textContent = 'Described by Claude.'; };
  if (told.has(key)) return put(told.get(key));
  api('ai/swap', 'POST', { weather: brief(w), occasion: occ, before: L.ids, after: ids }).then(x => { told.set(key, x); put(x); }).catch(e => { console.warn(e.message); if (n === swapN && $('#cmpby')) $('#cmpby').textContent = 'Claude could not answer, so this is the built-in description.'; });
}
const told = new Map();
// Puts back an outfit changed earlier today, so a refresh does not lose it.
function applyMine() {
  const m = mem.get('mine'); if (!m || S.sky || S.must || S.past.length || m.date !== S.w.date || m.occ !== S.occ || !S.looks.length) return false;
  const all = m.ids.map(I); if (!all.every(i => i && !i.laundry)) return false;
  if (S.looks[0].ids.join() !== m.ids.join()) S.looks[0] = { ids: m.ids, ...explain(all, S.w, S.occ), orig: { ...S.looks[0], by: 'mac' } };
  return true;
}

// ---------- collection ----------
function card(i, attr = 'data-item') {
  const n = wears(i), v = +i.price ? `${money(i.price / Math.max(1, n))} per wear` : '';
  return `<button class="item ${i.laundry ? 'off' : ''}" ${attr}="${i.id}"><span class="pic">${pic(i)}${i.fav ? '<svg class="fav" viewBox="0 0 24 24" aria-label="Favourite"><path d="M12 21C5 15.500 2.500 12 2.500 8.300A4.800 4.800 0 0 1 12 6.500a4.800 4.800 0 0 1 9.500 1.800C21.500 12 19 15.500 12 21z"/></svg>' : ''}${i.laundry ? '<em>In the laundry</em>' : ''}</span><b>${esc(i.name)}</b><span class="small">${attr === 'data-item' ? [v, n + (n === 1 ? ' wear' : ' wears')].filter(Boolean).join(', ') : nameOf(i.color)}</span></button>`;
}
const SORT = { new: ['Newest', (a, b) => (b.created || 0) - (a.created || 0)], most: ['Most worn', (a, b) => wears(b) - wears(a)], least: ['Least worn', (a, b) => wears(a) - wears(b)], value: ['Best value', (a, b) => (a.price || 1e9) / Math.max(1, wears(a)) - (b.price || 1e9) / Math.max(1, wears(b))], name: ['Name', (a, b) => a.name.localeCompare(b.name)] };
const cells = () => {
  const q = S.q.toLowerCase(), list = S.items.filter(i => (S.cat === 'all' || i.category === S.cat) && (!q || [i.name, nameOf(i.color), i.material, i.brand, i.pattern].join(' ').toLowerCase().includes(q))).sort(SORT[S.sort][1]);
  return list.map(i => card(i)).join('') || `<div class="empty"><h2>${q ? 'No matches' : 'Nothing here yet'}</h2><p class="soft">${q ? 'Try a colour, a material or part of the name.' : 'Lay the piece flat on a plain floor or bed, take a photo, and add it here.'}</p>${q ? '' : '<button class="btn" data-add>Add clothes</button>'}</div>`;
};
function drawCollection() {
  const samples = S.items.filter(i => i.sample).length, n = c => S.items.filter(i => i.category === c).length;
  main.innerHTML = `<div class="top"><div><h1>My wardrobe</h1><p>${S.items.length} ${S.items.length === 1 ? 'piece' : 'pieces'}${S.items.some(i => i.laundry) ? `, ${S.items.filter(i => i.laundry).length} in the laundry` : ''}</p></div><div class="tools"><input id="q" type="search" placeholder="Search colour, material, name" aria-label="Search" value="${esc(S.q)}"><select id="sort" aria-label="Sort">${Object.entries(SORT).map(([k, [t]]) => `<option value="${k}" ${k === S.sort ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
  ${samples ? `<div class="note"><span>${samples} sample pieces are here so you can try the app. Remove them once your own clothes are in.</span><button class="link" data-clear>Remove samples</button></div>` : ''}
  <div class="tabs" role="group" aria-label="Category"><button data-cat="all" aria-pressed="${S.cat === 'all'}">All<small>${S.items.length}</small></button>${CATS.filter(([k]) => k !== 'pants' || n(k) || S.cat === k).map(([k, t]) => `<button data-cat="${k}" aria-pressed="${S.cat === k}">${t}<small>${n(k)}</small></button>`).join('')}</div><div class="grid" id="cells">${cells()}</div>`;
  const row = $('.tabs'), on = row.querySelector('[aria-pressed=true]'); if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
}

// ---------- add and edit ----------
let queue = [], draft = null;
const KINDS = { jacket: [['zip', 'Zip or casual'], ['coat', 'Overcoat or blazer'], ['puffer', 'Puffer']], shoes: [['sneaker', 'Sneakers'], ['boot', 'Boots'], ['loafer', 'Loafers or dress shoes']], hat: [['cap', 'Cap'], ['brim', 'Brimmed hat']], glasses: [['', 'Everyday glasses'], ['sun', 'Sunglasses']], watch: [['', 'Strap'], ['steel', 'Metal bracelet']] };
const WARM = { glasses: 1, halfshirt: 1, polo: 1, turtleneck: 3, jeans: 3, chinos: 2, dresspants: 2, cargos: 3, beanie: 4, shirt: 2, tshirt: 1, sweatshirt: 3, hoodie: 4, quarterzip: 3, jacket: 3, pants: 2, shorts: 1, shoes: 2, watch: 1, belt: 1, hat: 1, perfume: 3 }, FORM = { glasses: 3, halfshirt: 3, polo: 3, turtleneck: 4, jeans: 2, chinos: 3, dresspants: 5, cargos: 2, beanie: 1, shirt: 4, tshirt: 2, sweatshirt: 2, hoodie: 1, quarterzip: 3, jacket: 3, pants: 3, shorts: 2, shoes: 2, watch: 3, belt: 3, hat: 1, perfume: 3 };
async function next() {
  const f = queue.shift(); if (!f) return;
  const src = await photo.load(f), c = photo.cut(src, 30), use = c || src;
  draft = { src, cut: c, useCut: !!c, tol: 30 };
  const cat = S.cat !== 'all' ? S.cat : 'shirt';
  form({ id: id(), name: '', category: cat, color: photo.mainColour(use), pattern: 'solid', material: '', warmth: WARM[cat], formality: FORM[cat], created: Date.now(), wornBefore: 0, v: 2 }, true);
  if (S.ai) tag(); 
}
async function tag() {
  const d = draft, b = $('#tagmsg'); if (b) b.textContent = 'Claude is reading the photo';
  try { const t = await api('ai/tag', 'POST', { image: d.src.toDataURL('image/jpeg', .85) }); if (draft !== d || !sheet.open) return; const F = $('#itemf').elements; for (const k of ['name', 'category', 'color', 'pattern', 'material', 'warmth', 'formality']) F[k].value = t[k]; F.waterproof.checked = t.waterproof; kinds(); $('#cname').textContent = nameOf(t.color); if ($('#tagmsg')) $('#tagmsg').textContent = 'Filled in by Claude. Change anything that looks wrong.'; }
  catch (e) { if ($('#tagmsg')) $('#tagmsg').textContent = e.message + ' You can fill it in yourself.'; }
}
const kinds = v => { const F = $('#itemf').elements, k = KINDS[F.category.value]; $('#kindw').hidden = !k; F.kind.innerHTML = (k || [['', '']]).map(([a, b]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${b}</option>`).join(''); const p = F.category.value === 'perfume'; $('#wl').textContent = p ? 'Scent' : 'Warmth'; $('#we').innerHTML = p ? '<span>Fresh</span><span>Rich</span>' : '<span>Light</span><span>Heavy winter</span>'; };
function form(i, isNew) {
  const opt = (a, v) => a.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
  open(`${head(isNew ? 'Add a piece' : esc(i.name), isNew ? (queue.length ? `${queue.length} more after this` : '') : `Worn ${wears(i)} times`)}
  <form id="itemf" style="display:grid;gap:16px"><div class="big ${isNew ? 't' : ''}" id="prev">${isNew ? '' : pic(i)}</div>
  ${isNew && draft ? `<div class="two"><label class="ck"><input type="checkbox" id="cutc" ${draft.useCut ? 'checked' : ''}>Remove background</label><label>Strength<input type="range" id="tol" min="10" max="80" value="30"></label></div>` : ''}<p class="small soft" id="tagmsg"></p>
  <label>Name<input name="name" id="f-name" required maxlength="60" placeholder="Navy linen shirt" value="${esc(i.name)}"></label>
  <div class="two"><label>Category<select name="category" id="f-cat">${[...new Set(CATS.map(c => c[3]))].map(g => `<optgroup label="${g}">${opt(CATS.filter(c => c[3] === g).map(c => [c[0], c[1]]), i.category)}</optgroup>`).join('')}</select></label><label id="kindw">Type<select name="kind" id="f-kind"></select></label></div>
  <div class="two"><label>Colour<span class="colr"><input type="color" name="color" id="f-color" value="${esc(i.color)}"><span id="cname">${nameOf(i.color)}</span></span></label><label>Pattern<select name="pattern" id="f-pat">${opt([['solid', 'Plain'], ['stripe', 'Striped'], ['check', 'Checked'], ['denim', 'Denim'], ['knit', 'Knit']], i.pattern)}</select></label></div>
  <div class="two"><label><span id="wl">Warmth</span><input type="range" name="warmth" id="f-warm" min="1" max="5" value="${+i.warmth}"><span class="ends" id="we"></span></label><label>Dressiness<input type="range" name="formality" id="f-form" min="1" max="5" value="${+i.formality}"><span class="ends"><span>Sporty</span><span>Formal</span></span></label></div>
  <div class="two"><label>Material<input name="material" id="f-mat" maxlength="40" placeholder="Linen" value="${esc(i.material)}"></label><label>Price<input name="price" id="f-price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Optional" value="${esc(i.price)}"></label></div>
  <div class="two" style="gap:0 14px"><label class="ck"><input type="checkbox" name="waterproof" id="f-wp" ${i.waterproof ? 'checked' : ''}>Waterproof</label><label class="ck"><input type="checkbox" name="fav" id="f-fav" ${i.fav ? 'checked' : ''}>Favourite</label><label class="ck"><input type="checkbox" name="laundry" id="f-l" ${i.laundry ? 'checked' : ''}>In the laundry</label><label class="ck"><input type="checkbox" name="special" id="f-sp" ${i.special ? 'checked' : ''}>Special occasions only</label></div>
  <div class="acts"><button class="btn">${isNew ? 'Add to wardrobe' : 'Save'}</button>${isNew ? '' : `<button type="button" class="btn alt" data-around="${i.id}">Build an outfit</button><button type="button" class="btn bad" data-del="${i.id}">Delete</button>`}</div></form>`);
  kinds(i.kind); const F = $('#itemf'), show = () => { const c = draft.useCut && draft.cut ? draft.cut : draft.src; $('#prev').replaceChildren(Object.assign(new Image(), { src: photo.toUrl(c), alt: 'Your photo' })); };
  if (isNew) { show(); $('#cutc').onchange = e => { draft.useCut = e.target.checked; if (draft.useCut && !draft.cut) toast('No plain background found. Try changing the strength.'); show(); }; $('#tol').onchange = e => { draft.cut = photo.cut(draft.src, +e.target.value); if (!draft.cut) toast('That strength removes too much or too little.'); show(); }; if (!draft.cut) $('#tagmsg').textContent = 'The background is too busy to remove, so the whole photo is kept.'; }
  F.elements.category.onchange = e => { kinds(); if (isNew) { F.elements.warmth.value = WARM[e.target.value]; F.elements.formality.value = FORM[e.target.value]; } };
  F.elements.kind.onchange = e => { if (isNew && F.elements.category.value === 'shoes') F.elements.special.checked = e.target.value === 'loafer'; };
  F.elements.color.oninput = e => $('#cname').textContent = nameOf(e.target.value);
  F.onsubmit = safe(async e => {
    e.preventDefault(); const d = new FormData(F), b = F.querySelector('.acts .btn'); b.disabled = true;
    try { const row = { ...i, ...Object.fromEntries(d), warmth: +d.get('warmth'), formality: +d.get('formality'), price: +d.get('price') || null, colorName: nameOf(d.get('color')) }; for (const k of ['waterproof', 'fav', 'laundry', 'special']) row[k] = d.has(k);
      if (isNew) row.image = (await api('image', 'POST', { image: photo.toUrl(draft.useCut && draft.cut ? draft.cut : draft.src) })).url;
      await api('items/' + row.id, 'PUT', row); S.items = S.items.filter(x => x.id !== row.id).concat(row);
    } finally { b.disabled = false; }
    toast(isNew ? 'Added to your wardrobe' : 'Saved'); restyle(); if (queue.length) { draw(); await next(); } else { close(); draw(); }
  });
}

// ---------- trips ----------
let dest = null;
const PURP = { everyday: 'Sightseeing', work: 'Business', evening: 'Smart evenings', special: 'Special occasion', active: 'Outdoors' };
const press = (box, b) => box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
const bagText = k => BAGS[k][1] === Infinity ? 'no limit' : `up to ${BAGS[k][1]} pieces`;
const bagChips = on => `<div class="chips" role="group" aria-label="Luggage" id="bags">${Object.keys(BAGS).map(k => `<button type="button" class="chip" data-bag="${k}" aria-pressed="${k === on}">${BAGS[k][0]}, ${bagText(k)}</button>`).join('')}</div>`;
const packed = looks => new Set(looks.flatMap(l => l?.ids || []).filter(I)).size;
function drawTrips() {
  const t = S.trips.find(x => x.id === S.trip); if (t) return drawTrip(t);
  const a = wx.addDays(today(), 3), b = wx.addDays(today(), 6);
  main.innerHTML = `<h1>Where to next?</h1><p class="soft" style="margin-top:8px;max-width:56ch">Pick a place and dates. You get an outfit for each day, matched to the weather there, and one packing list.</p>
  <form class="newtrip" id="tripf"><label class="pick">Destination<input id="dest" autocomplete="off" required placeholder="Kyoto" value="${dest ? esc(dest.name) : ''}"><div class="opts" id="desto"></div></label><label class="half">From<input id="from" type="date" required min="${today()}" value="${a}"></label><label class="half">Until<input id="to" type="date" required min="${today()}" value="${b}"></label>
  <div><h3 style="margin-bottom:8px">Mostly for</h3><div class="chips" role="group" id="purp">${Object.entries(PURP).map(([k, n], i) => `<button type="button" class="chip" data-p="${k}" aria-pressed="${!i}">${n}</button>`).join('')}</div></div><div><h3 style="margin-bottom:8px">Luggage</h3>${bagChips(mem.get('bag') || 'carry')}</div>${S.ai ? '<label>Anything else<input id="tnote" maxlength="300" placeholder="One formal dinner on the last night, mostly walking"></label>' : ''}<div><button class="btn">Plan my outfits</button> <span class="err" id="terr"></span></div></form>
  ${S.trips.length ? `<h2 style="margin-bottom:8px">Your trips</h2><div class="trips">${[...S.trips].sort((x, y) => x.from < y.from ? -1 : 1).map(x => `<button data-trip="${x.id}"><b>${esc(x.place.name)}</b><span class="soft">${nice(x.from)} to ${nice(x.to)}</span></button>`).join('')}</div>` : ''}`;
  cityPicker($('#dest'), $('#desto'), p => { dest = p; $('#dest').value = p.name; }); $('#dest').addEventListener('input', () => dest = null);
  $('#from').onchange = e => { if ($('#to').value < e.target.value) $('#to').value = wx.addDays(e.target.value, 3); $('#to').min = e.target.value; };
  $('#purp').onclick = e => { const b = e.target.closest('.chip'); if (b) $('#purp').querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); };
  $('#bags').onclick = e => { const b = e.target.closest('.chip'); if (b) press($('#bags'), b); };
  $('#tripf').onsubmit = async e => {
    e.preventDefault(); const er = $('#terr'), btn = e.target.querySelector('.btn'), from = $('#from').value, to = $('#to').value; er.textContent = '';
    const occ = $('#purp [aria-pressed=true]').dataset.p, bag = $('#bags [aria-pressed=true]').dataset.bag, note = $('#tnote')?.value || '';
    if (to < from) return er.textContent = 'The end date is before the start.'; if (to > wx.addDays(from, 20)) return er.textContent = 'Plan up to 21 days at a time.';
    btn.disabled = true; btn.textContent = 'Checking the weather there';
    try {
      if (!dest) { dest = (await wx.search($('#dest').value.trim()))[0]; if (!dest) throw Error('No place with that name.'); }
      const days = await wx.forTrip(dest, from, to); if (!days.length) throw Error('No weather data for those dates.');
      const t = { id: id(), place: dest, from, to, days, occs: days.map(() => occ), seeds: days.map(() => 0), packed: [], shown: {}, bag, by: 'mac' }; mem.set('bag', bag); t.looks = planTrip(S.items, days, t.occs, bag);
      if (t.looks.every(l => !l)) throw Error('Add a top and a pair of pants or shorts to your wardrobe first.');
      if (S.ai) { btn.textContent = 'Claude is packing'; try { const r = await api('ai/trip', 'POST', { place: dest.name, days: days.map((d, i) => ({ ...brief(d), occasion: PURP[t.occs[i]] })), note, bag: BAGS[bag][0], limit: BAGS[bag][1] === Infinity ? null : BAGS[bag][1] }), looks = [...t.looks]; r.days.forEach(d => { const n = days.findIndex(x => x.date === d.date); if (n >= 0) looks[n] = fromAI(d); }); if (packed(looks) > BAGS[bag][1]) throw Error('Claude packed more than fits.'); t.looks = looks; if (r.days.length) t.by = 'claude'; } catch (x) { toast(x.message + ' Planned on this Mac instead.'); } }
      await saveTrip(t); S.trip = t.id; dest = null; drawTrips(); scrollTo(0, 0);
    } catch (x) { console.error(x); er.textContent = x.message; btn.disabled = false; btn.textContent = 'Plan my outfits'; }
  };
}
const saveTrip = async t => { await api('trips/' + t.id, 'PUT', t); S.trips = S.trips.filter(x => x.id !== t.id).concat(t); };
// Trips planned earlier get the rain warning too.
const warn = (l, d) => { const c = caution(l.ids.map(I).filter(Boolean), d); return c && !l.weather.includes(c) ? `<p><b>${esc(c)}</b> Shuffle or change that piece for a safer choice.</p>` : ''; };
function drawTrip(t) {
  const use = {}; t.looks.forEach(l => l?.ids.forEach(i => I(i) && (use[i] = (use[i] || 0) + 1))); const pieces = sortLook(Object.keys(use).map(I)), n = t.days.length;
  const los = Math.min(...t.days.map(d => d.lo)), his = Math.max(...t.days.map(d => d.hi)), wet = t.days.filter(d => d.rain >= 45).length, typ = t.days.filter(d => d.source === 'typical').length;
  const ess = [['Underwear', n + 1], ['Socks', n + 1], ...(wet ? [['Umbrella', 1]] : []), ...(his >= 26 ? [['Sunscreen', 1]] : [])];
  const li = (k, name, c) => `<li><label><input type="checkbox" data-pack="${esc(k)}" ${t.packed.includes(k) ? 'checked' : ''}>${esc(name)}<small>${c}</small></label></li>`;
  main.innerHTML = `<button class="link" data-back>All trips</button><h1>${esc(t.place.name)}, ${n} ${n === 1 ? 'day' : 'days'}</h1><p class="soft" style="margin:10px 0 24px;max-width:64ch">${nice(t.from)} to ${nice(t.to)}. Between ${fmt.t(los)} and ${fmt.t(his)}, with ${wet ? wet + (wet === 1 ? ' wet day' : ' wet days') : 'mostly dry weather'}. ${typ ? `${typ === n ? 'These dates are' : typ + ' of these days are'} too far ahead for a forecast, so ${typ === n ? 'this is' : 'they use'} the average of the same dates in the last three years.` : 'Based on the live forecast when you planned it.'} ${t.by === 'claude' ? 'Styled by Claude.' : ''}</p>
  <div class="bagrow"><h3>Luggage</h3>${bagChips(t.bag)}<p class="soft small">${t.bag ? 'Choosing another size plans every day again.' : 'Choose a size to plan this trip within its limit.'}</p></div>
  <div class="days">${t.days.map((d, i) => { const l = t.looks[i]; return `<article class="dayc" data-tday="${i}"><header><div><h3>${nice(d.date, { weekday: 'long' })}</h3><span class="soft small">${nice(d.date, { day: 'numeric', month: 'long' })}</span></div><div class="t">${fmt.t(d.hi)} / ${fmt.t(d.lo)}<div class="soft small" style="font-weight:400">${d.source === 'typical' ? 'Typically ' + d.rain + '% rain' : esc(d.words) + ', ' + d.rain + '% rain'}</div></div></header>${l ? board(l.ids, true) + `<h3>${esc(l.title)}</h3>${l.orig ? '<p class="small soft">You changed this outfit. <button class="link" data-undo>Go back to the original</button></p>' : ''}${listed(l.ids, true)}<div class="daywhy"><h3>Why it suits the weather</h3><p>${esc(l.weather)}</p>${warn(l, d)}${l.colour ? `<h3>Why the colours work</h3><p>${esc(l.colour)}</p>` : ''}</div>` : '<p>Not enough clean clothes for this day.</p>'}<footer><select data-docc="${i}" aria-label="Plan for ${nice(d.date)}">${Object.entries(PURP).map(([k, v]) => `<option value="${k}" ${k === t.occs[i] ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn alt" data-dsh="${i}">Shuffle</button></footer></article>`; }).join('')}</div>
  <section class="pack"><h2>Pack ${pieces.length} pieces</h2><p>${!t.bag ? '' : BAGS[t.bag][1] === Infinity ? 'Your checked bag has no limit. ' : pieces.length > BAGS[t.bag][1] ? `That is over the ${BAGS[t.bag][1]} a ${BAGS[t.bag][0].toLowerCase()} holds. ` : `A ${BAGS[t.bag][0].toLowerCase()} holds up to ${BAGS[t.bag][1]}, not counting underwear, socks and other basics. `}They make ${t.looks.filter(Boolean).length} outfits. Wear the bulkiest pieces on the journey.</p><ul>${pieces.map(i => li(i.id, i.name, use[i.id] + (use[i.id] === 1 ? ' day' : ' days'))).join('')}${ess.map(([a, c]) => li('x-' + a, a, 'Bring ' + c)).join('')}</ul></section>
  <button class="btn bad" data-deltrip>Delete this trip</button>`;
  const again = () => { const y = scrollY; drawTrip(t); scrollTo(0, y); };
  // Each day remembers what it has shown, so Shuffle there moves on too.
  const redo = safe(async (i, fresh) => {
    t.shown ||= {}; const list = fresh ? [] : [...(t.shown[i] || []), ...(t.looks[i] ? [t.looks[i].ids] : [])], was = t.looks[i]?.ids.join(), r = replanDay(S.items, t, i, list);
    if (!fresh && r.look?.ids.join() === was) toast(BAGS[t.bag]?.[1] < Infinity ? 'No other outfit fits this bag for that day.' : 'No other outfit suits that day.');
    t.shown[i] = r.again ? [] : list.slice(-60); t.looks[i] = r.look; await saveTrip(t); again();
  });
  main.querySelectorAll('[data-docc]').forEach(s => s.onchange = () => { t.occs[+s.dataset.docc] = s.value; redo(+s.dataset.docc, true); });
  main.querySelectorAll('[data-dsh]').forEach(b => b.onclick = () => { const i = +b.dataset.dsh; t.seeds[i]++; redo(i); });
  $('#bags').onclick = safe(async e => { const b = e.target.closest('.chip'); if (!b || b.dataset.bag === t.bag) return; t.bag = b.dataset.bag; mem.set('bag', t.bag); t.looks = planTrip(S.items, t.days, t.occs, t.bag); t.shown = {}; t.by = 'mac'; const ids = new Set(t.looks.flatMap(l => l?.ids || [])); t.packed = t.packed.filter(k => k.startsWith('x-') || ids.has(k)); await saveTrip(t); again(); toast(`Planned again for a ${BAGS[t.bag][0].toLowerCase()}`); });
  main.querySelectorAll('[data-pack]').forEach(c => c.onchange = safe(async () => { t.packed = t.packed.filter(k => k !== c.dataset.pack).concat(c.checked ? c.dataset.pack : []); await saveTrip(t); }));
}

async function backup() {
  const st = await api('state'), files = [{ name: 'wardrobe.json', data: new TextEncoder().encode(JSON.stringify({ items: st.items, wears: st.wears, trips: st.trips }, null, 1)) }];
  for (const i of st.items) if (i.image) { const r = await fetch(i.image); if (!r.ok) throw Error('A photo could not be read, so no backup was made: ' + i.name); files.push({ name: i.image.slice(1), data: new Uint8Array(await r.arrayBuffer()) }); }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(zip(files)), download: `skyrobe-${today()}.zip` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}

// ---------- events ----------
const here = b => { const c = b.closest('[data-tday]'); return c ? tripLook(S.trips.find(t => t.id === S.trip), +c.dataset.tday) : todayLook(); };
const confirmSheet = (title, text, label, fn) => { open(`${head(title)}<p>${text}</p><div class="acts"><button class="btn" id="yes">${label}</button><button class="btn alt" data-close>Keep</button></div>`); $('#yes').onclick = safe(async () => { await fn(); close(); draw(); }); };
document.addEventListener('click', safe(async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, has = k => k in d;
  if (b.id === 'add' || has('add')) $('#files').click();
  else if (has('place')) placeSheet();
  else if (has('retry')) { S.err = ''; drawToday(); refresh(); }
  else if (has('gps')) { mem.set('place', null); S.place = null; go(); }
  else if (has('sky')) { const p = $('#phase').value; close(); previewSky(d.sky, p); }
  else if (has('occ')) { S.occ = d.occ; S.past = []; if (S.occ !== 'special') mem.set('occ', S.occ); S.must = null; restyle(); drawToday(); await askClaude(); drawToday(); }
  else if (has('shuffle')) { const was = S.looks[S.pick].ids.join(); shuffle(); restyle(); if (S.looks[0]?.ids.join() === was && S.looks[1]) S.looks.push(S.looks.shift()); drawToday(); }
  else if (has('free')) { S.must = null; S.past = []; restyle(); drawToday(); }
  else if (has('pick')) { S.pick = +d.pick; drawToday(); $('.panel').scrollIntoView({ block: 'nearest' }); }
  else if (has('swap')) swapSheet(d.swap, here(b));
  else if (has('undo')) {
    const at = here(b), o = at.L.orig;
    if (at.over?.(o.ids)) return toast(`The original no longer fits your ${at.bag}.`);
    await at.keep(o); toast('Back to the original outfit');
  }
  else if (has('around')) { const i = I(d.around); if (i.laundry) return toast('That piece is in the laundry.'); if (!S.live) return toast('Waiting for the weather. Try again in a moment.'); S.must = i; S.past = []; restyle(); close(); if (route() === 'today') drawToday(); else location.hash = 'today'; scrollTo(0, 0); }
  else if (has('wear')) { const w = { id: today(), date: today(), items: S.looks[S.pick].ids }; await api('wears/' + w.id, 'PUT', w); S.wears = S.wears.filter(x => x.id !== w.id).concat(w); drawToday(); toast('Logged. Tomorrow will avoid repeating these.'); }
  else if (has('cat')) { S.cat = d.cat; $('.tabs').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#cells').innerHTML = cells(); b.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  else if (has('item')) form(I(d.item), false);
  else if (has('del')) { const i = I(d.del); confirmSheet('Delete this piece?', `${esc(i.name)} and its photo will be removed for good.`, 'Delete', async () => { await api('items/' + i.id, 'DELETE'); S.items = S.items.filter(x => x !== i); restyle(); }); }
  else if (has('clear')) confirmSheet('Remove the samples?', 'Every sample piece goes, along with any trips planned with them. Clothes you added stay.', 'Remove samples', async () => { await api('clear-samples', 'POST', {}); Object.assign(S, await api('state')); S.trip = null; restyle(); });
  else if (has('backup')) { b.disabled = true; b.textContent = 'Collecting your photos'; try { await backup(); } finally { b.disabled = false; b.textContent = 'Download a backup'; } }
  else if (has('trip')) { S.trip = d.trip; drawTrips(); scrollTo(0, 0); }
  else if (has('back')) { S.trip = null; drawTrips(); }
  else if (has('deltrip')) confirmSheet('Delete this trip?', 'The outfits and packing list will be removed. Your clothes stay.', 'Delete trip', async () => { await api('trips/' + S.trip, 'DELETE'); S.trips = S.trips.filter(t => t.id !== S.trip); S.trip = null; });
}));
document.addEventListener('submit', safe(async e => { if (e.target.id !== 'askf') return; e.preventDefault(); S.note = $('#note').value.trim(); const o = occasionFrom(S.note); if (o) S.occ = o; S.must = null; S.past = []; mem.set('mine', null); S.shuffle++; restyle(); if (S.ai && !S.sky) return askClaude(true); S.msg = o ? `Dressed for ${OCC[o][0].toLowerCase()}. Connect Claude for more specific requests.` : S.note ? 'Without Claude, the stylist only understands plans such as work, dinner, gym or coffee.' : ''; drawToday(); }));
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; $('#cells').innerHTML = cells(); } });
document.addEventListener('change', e => { const t = e.target; if (t.id === 'sort') { S.sort = t.value; $('#cells').innerHTML = cells(); } if (t.id === 'unit') { fmt.unit = t.value; mem.set('unit', t.value); const by = S.by; if (by === 'mac') S.looks = S.looks.map(l => ({ ids: l.ids, ...explain(l.ids.map(I), S.w, S.occ) })); draw(); } if (t.id === 'season-pick') { mem.set('season', t.value); tint(); } if (t.id === 'cur') { mem.set('cur', t.value); draw(); } });
$('#files').addEventListener('change', safe(async e => { queue = [...e.target.files]; e.target.value = ''; await next(); }));

const route = () => ['collection', 'trips'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
function draw() { const r = route(); document.body.className = r === 'today' ? 'home' : ''; tint(); runSky(r === 'today'); runSeason(r !== 'today'); document.querySelectorAll('nav a').forEach(a => a.hash === '#' + r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); ({ today: drawToday, collection: drawCollection, trips: drawTrips })[r](); }
addEventListener('hashchange', () => { close(); draw(); scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.at && Date.now() - S.at > 18e5 && !S.sky && !sheet.open) refresh(); });
fmt.unit = mem.get('unit') || 'C';
draw();
try { Object.assign(S, await api('state')); draw(); refresh(); } catch (e) { S.err = e.message; draw(); }
