// Weather from Open-Meteo (no key needed). All temperatures are kept in °C.
async function ask(u, ms, init = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(u, { ...init, signal: c.signal }); if (!r.ok) throw Error('The weather service is not answering.'); return await r.json(); } finally { clearTimeout(t); }
}
// Straight from the browser first. If that stalls or something blocks it, the app's own server asks instead.
const get = async u => {
  try { return await ask(u, 7000); }
  catch (e) { if (!/^https:\/\/[a-z-]+\.open-meteo\.com\//.test(u)) throw e; return ask('/api/weather', 15000, { method: 'POST', body: JSON.stringify({ url: u }) }); }
};
const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };

export function kindOf(c) { return c >= 95 ? 'storm' : c >= 85 || (c >= 71 && c <= 77) ? 'snow' : c >= 51 ? 'rain' : c >= 45 ? 'fog' : c === 3 ? 'cloudy' : c === 2 ? 'partly' : 'clear'; }
const WORDS = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorms', 96: 'Thunderstorms with hail', 99: 'Thunderstorms with hail' };
export const wordsFor = c => WORDS[c] || 'Mixed weather';

export async function today({ lat, lon }) {
  const j = await get(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&timezone=auto&forecast_days=2&current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max`);
  const c = j.current, now = c.time.slice(0, 13), i0 = Math.max(0, j.hourly.time.findIndex(t => t.slice(0, 13) === now));
  const hours = j.hourly.time.map((t, i) => ({ t, h: +t.slice(11, 13), date: t.slice(0, 10), temp: j.hourly.temperature_2m[i], feels: j.hourly.apparent_temperature[i], rain: j.hourly.precipitation_probability[i] ?? 0, code: j.hourly.weather_code[i], isDay: j.hourly.is_day[i] }));
  // Dress for the rest of today, waking hours only
  let span = hours.filter((x, i) => i >= i0 && x.date === hours[i0].date && x.h >= 7 && x.h <= 22);
  if (!span.length) span = [hours[i0]];
  const mins = s => +s.slice(11, 13) * 60 + +s.slice(14, 16), m = mins(c.time), near = [j.daily.sunrise[0], j.daily.sunset[0]].some(s => Math.abs(mins(s) - m) < 45);
  const wettest = span.reduce((a, b) => b.rain > a.rain ? b : a);
  const wetCode = wettest.rain >= 50 ? Math.max(...span.map(x => x.code)) : c.weather_code;
  return { date: c.time.slice(0, 10), temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, wind: c.wind_speed_10m, code: c.weather_code, kind: kindOf(c.weather_code), dayKind: kindOf(wetCode), words: wordsFor(c.weather_code), hi: j.daily.temperature_2m_max[0], lo: j.daily.temperature_2m_min[0],
    uv: j.daily.uv_index_max[0] ?? 0, phase: near ? 'dusk' : c.is_day ? 'day' : 'night', rain: wettest.rain, rainAt: wettest.h, feelsLo: Math.min(...span.map(x => x.feels)), feelsHi: Math.max(...span.map(x => x.feels)), hours: hours.slice(i0, i0 + 12) };
}

export async function search(q) {
  const j = await get('https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=' + encodeURIComponent(q));
  return (j.results || []).map(r => ({ name: r.name, region: [r.admin1, r.country].filter(Boolean).join(', '), country: r.country_code, lat: r.latitude, lon: r.longitude }));
}
const gps = () => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), no, { timeout: 15000, maximumAge: 6e5 }) : no(Error('none')));
async function precise() {
  const p = await gps(); let n = {};
  try { n = await get(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${p.lat.toFixed(3)}&longitude=${p.lon.toFixed(3)}&localityLanguage=en`); } catch { /* the name is optional */ }
  return { ...p, name: n.city || n.locality || 'Your location', region: n.countryName || '', country: n.countryCode, how: 'precise' };
}
async function rough() {
  const j = await get('https://ipwho.is/'); if (!j.success) throw Error('Location lookup failed.');
  return { lat: j.latitude, lon: j.longitude, name: j.city, region: j.country, country: j.country_code, how: 'approximate' };
}
// Device location first. If it is refused, or nobody answers the prompt, use the network's
// approximate city and upgrade if the precise answer arrives later.
export async function locate(onBetter) {
  let done = false;
  const p = precise(), wait = new Promise((_, no) => setTimeout(() => no(Error('slow')), 5000));
  p.then(v => done && onBetter(v), () => {});
  try { return await Promise.race([p, wait]); } catch { const r = await rough(); done = true; return r; }
}

const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,wind_speed_10m_max';
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
export async function forTrip({ lat, lon }, from, to) {
  const here = `latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&timezone=auto`, out = [], limit = addDays(iso(new Date()), 14);
  if (from <= limit) {
    const j = await get(`https://api.open-meteo.com/v1/forecast?${here}&daily=${DAILY},precipitation_probability_max,uv_index_max&start_date=${from}&end_date=${to < limit ? to : limit}`), d = j.daily;
    d.time.forEach((date, i) => d.temperature_2m_max[i] != null && out.push(shape(date, d.weather_code[i], d.temperature_2m_max[i], d.temperature_2m_min[i], d.apparent_temperature_max[i], d.apparent_temperature_min[i], d.precipitation_probability_max[i] ?? 0, d.wind_speed_10m_max[i], d.uv_index_max[i] ?? 0, 'forecast')));
  }
  const rest = out.length ? addDays(out.at(-1).date, 1) : from;
  if (rest <= to) { // beyond the forecast: the same dates, averaged over the last three years
    const back = (s, n) => { const d = day(s); d.setDate(d.getDate() - 364 * n); return iso(d); };
    const safe = addDays(iso(new Date()), -7);
    const ns = [1, 2, 3, 4].filter(n => back(to, n) <= safe).slice(0, 3);
    const ys = await Promise.all(ns.map(n => get(`https://archive-api.open-meteo.com/v1/archive?${here}&daily=${DAILY},precipitation_sum&start_date=${back(rest, n)}&end_date=${back(to, n)}`)));
    for (let i = 0, date = rest; date <= to; i++, date = addDays(date, 1)) {
      // use a 3-day window so one odd day does not decide the outfit
      const at = k => ys.flatMap(y => [i - 1, i, i + 1].map(q => y.daily[k][q])).filter(v => v != null), wet = at('precipitation_sum'), hi = avg(at('temperature_2m_max'));
      const chance = Math.round(100 * wet.filter(v => v >= 1).length / wet.length);
      out.push(shape(date, chance >= 50 ? (hi < 1 ? 73 : 61) : chance >= 25 ? 3 : 2, hi, avg(at('temperature_2m_min')), avg(at('apparent_temperature_max')), avg(at('apparent_temperature_min')), chance, avg(at('wind_speed_10m_max')), 0, 'typical'));
    }
  }
  return out;
}
// Overnight lows do not matter for getting dressed, so daytime starts a third of the way up.
const shape = (date, code, hi, lo, fHi, fLo, rain, wind, uv, source) => ({ date, code, kind: kindOf(code), dayKind: kindOf(code), words: wordsFor(code), hi, lo, temp: hi, feelsHi: fHi, feelsLo: fLo + (fHi - fLo) * .35, rain, wind, uv, source });
