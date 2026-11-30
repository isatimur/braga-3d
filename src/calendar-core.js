// The calendar of traditions and events (data/calendar.json), pure: no
// imports at all, no three, no import.meta, no DOM, so node imports it
// (scripts/calendar.test.mjs, scripts/check-calendar.mjs, festas-core.js).
//
// Every comparison is an integer in Lisbon wall time: a date is yyyymmdd,
// an instant yyyymmddhhmm. A window [from, to) holds a stamp when
// from <= stamp < to. Day steps use Date.UTC; no time-zone arithmetic here.
//
//   crowdAt(entries, ymd, hour)   -> 'festival-night' | null
//   listAt(entries, ymd)          -> { current, upcoming, toVerify }
//   calendarErrors(doc, ctx)      -> [string]  (the schema; empty when valid)
//   freshnessWarnings(doc, today) -> [string]  (dates to re-check soon)

// copies of SEASONS (src/seasons.js) and TIMES (src/scene.js); a unit test
// keeps them equal to the source text, as node cannot import either module
export const SEASON_KEYS = ['spring', 'summer', 'fall', 'winter'];
export const TIME_KEYS = ['morning', 'day', 'sunset', 'night'];
export const STATUSES = ['verified', 'press', 'computed', 'to-verify'];

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const STAMP_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function validYmd(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
// 'YYYY-MM-DD' -> yyyymmdd, or NaN when it is not a real date
export function dateNum(s) {
  const m = typeof s === 'string' ? DATE_RE.exec(s) : null;
  if (!m || !validYmd(+m[1], +m[2], +m[3])) return NaN;
  return +m[1] * 10000 + +m[2] * 100 + +m[3];
}
// 'YYYY-MM-DDTHH:MM' -> yyyymmddhhmm, or NaN
export function stampNum(s) {
  const m = typeof s === 'string' ? STAMP_RE.exec(s) : null;
  if (!m || !validYmd(+m[1], +m[2], +m[3]) || +m[4] > 23 || +m[5] > 59) return NaN;
  return (+m[1] * 10000 + +m[2] * 100 + +m[3]) * 10000 + +m[4] * 100 + +m[5];
}
// a scene date and a fractional hour -> yyyymmddhhmm (23.999 is 23:59)
export function stampAt(ymd, hour) {
  const hh = Math.floor(hour);
  const mm = Math.min(59, Math.floor((hour - hh) * 60));
  return ymd * 10000 + hh * 100 + mm;
}
const dayUTC = (n) => Date.UTC(Math.floor(n / 10000), (Math.floor(n / 100) % 100) - 1, n % 100);
const yearOf = (n) => Math.floor(n / 10000);

// 'festival-night' when the peak of any entry holds the stamp, else null
export function crowdAt(entries, ymd, hour) {
  if (!Array.isArray(entries) || !entries.length) return null;
  const at = stampAt(ymd, hour);
  for (const e of entries) {
    if (!e?.peak) continue;
    if (stampNum(e.peak.from) <= at && at < stampNum(e.peak.to)) return 'festival-night';
  }
  return null;
}

// The list rule: one row per id. An entry of any year that runs today
// (current); else, among the entries of this year and the next, the dated
// one with the earliest start after today (upcoming); else, among the same
// two years, the to-verify entry with the earliest year (toVerify). An id
// with only ended entries has no row.
export function listAt(entries, ymd) {
  const current = [], upcoming = [], toVerify = [];
  if (!Array.isArray(entries)) return { current, upcoming, toVerify };
  const y = yearOf(ymd);
  const ids = [...new Set(entries.map((e) => e.id))];
  for (const id of ids) {
    const mine = entries.filter((e) => e.id === id);
    const dated = mine.filter((e) => e.start && e.end);
    const now = dated.filter((e) => dateNum(e.start) <= ymd && ymd <= dateNum(e.end)).sort((a, b) => dateNum(a.start) - dateNum(b.start))[0];
    if (now) { current.push(now); continue; }
    const near = mine.filter((e) => e.year === y || e.year === y + 1);
    const next = near.filter((e) => e.start && dateNum(e.start) > ymd).sort((a, b) => dateNum(a.start) - dateNum(b.start))[0];
    if (next) { upcoming.push(next); continue; }
    const tv = near.filter((e) => e.status === 'to-verify').sort((a, b) => a.year - b.year)[0];
    if (tv) toVerify.push(tv);
  }
  const byStart = (a, b) => dateNum(a.start) - dateNum(b.start);
  current.sort(byStart);
  upcoming.sort(byStart);
  toVerify.sort((a, b) => a.year - b.year || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { current, upcoming, toVerify };
}

// metres between two [lat, lon] points (haversine, R = 6371000 m)
export function haversine(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

const ENTRY_KEYS = new Set(['id', 'year', 'name', 'blurb', 'status', 'start', 'end', 'peak', 'place', 'visit', 'source_url', 'source_note', 'verified_on']);
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const nonEmpty = (s) => typeof s === 'string' && s.trim().length > 0;

// The schema of data/calendar.json (docs/specs/calendar.md section 1).
// ctx = { city, landmarks: Map<id, {lat, lon}>, bbox: {s, w, n, e}, seasons, times, today: 'YYYY-MM-DD' }
// Unknown entry keys are errors; a missing peak or place.at counts as null.
export function calendarErrors(doc, ctx) {
  const errs = [];
  if (!doc || typeof doc !== 'object') return ['the file is not a JSON object'];
  if (doc.city !== ctx.city) errs.push(`city is ${JSON.stringify(doc.city)}, expected ${JSON.stringify(ctx.city)}`);
  if (!Array.isArray(doc.entries)) return [...errs, 'entries is not an array'];
  const today = dateNum(ctx.today);
  const seen = new Set();
  doc.entries.forEach((e, i) => {
    const tag = `entries[${i}] ${e?.id ?? '?'} ${e?.year ?? '?'}`;
    const err = (msg) => errs.push(`${tag}: ${msg}`);
    if (!e || typeof e !== 'object') return err('not an object');
    for (const k of Object.keys(e)) if (!ENTRY_KEYS.has(k)) err(`unknown key "${k}"`);
    if (typeof e.id !== 'string' || !KEBAB.test(e.id)) err('id is not kebab case');
    if (!Number.isInteger(e.year)) err('year is not an integer');
    const key = `${e.id}/${e.year}`;
    if (seen.has(key)) err('duplicate (id, year)');
    seen.add(key);
    for (const f of ['name', 'blurb']) {
      const t = e[f];
      if (!t || typeof t !== 'object') { err(`${f} is missing`); continue; }
      for (const l of ['pt', 'en', 'ru']) if (!nonEmpty(t[l])) err(`${f}.${l} is empty`);
      if (typeof t.reviewed !== 'boolean') err(`${f}.reviewed is not a boolean`);
    }
    if (!STATUSES.includes(e.status)) err(`status ${JSON.stringify(e.status)} is not one of ${STATUSES.join(', ')}`);
    const start = dateNum(e.start), end = dateNum(e.end);
    if (e.status === 'to-verify') {
      if (e.start !== null || e.end !== null) err('a to-verify entry has start and end null');
      if (e.visit !== null) err('a to-verify entry has visit null');
    } else {
      if (Number.isNaN(start)) err('start is not a valid YYYY-MM-DD');
      if (Number.isNaN(end)) err('end is not a valid YYYY-MM-DD');
      if (start > end) err('start is after end');
      if (!Number.isNaN(start) && yearOf(start) !== e.year) err('start is not in year');
    }
    const peak = e.peak ?? null;
    if (peak !== null) {
      const from = stampNum(peak.from), to = stampNum(peak.to);
      if (Number.isNaN(from) || Number.isNaN(to)) err('peak from / to is not a valid YYYY-MM-DDTHH:MM');
      else {
        if (!(from < to)) err('peak from is not before to');
        if (Math.floor(from / 1e8) !== e.year) err('peak from is not in year');
      }
      if (!nonEmpty(peak.basis)) err('peak basis is empty');
    }
    const pl = e.place;
    if (!pl || typeof pl !== 'object') err('place is missing');
    else {
      const lm = ctx.landmarks.get(pl.landmark);
      if (!lm) err(`place.landmark ${JSON.stringify(pl.landmark)} is not in the landmarks file`);
      else {
        const b = ctx.bbox;
        if (!(lm.lat >= b.s && lm.lat <= b.n && lm.lon >= b.w && lm.lon <= b.e)) err('the landmark lies outside core_bbox');
        if (pl.at != null) {
          const ok = Array.isArray(pl.at) && pl.at.length === 2 && pl.at.every(Number.isFinite);
          if (!ok) err('place.at is not [lat, lon]');
          else if (haversine(pl.at, [lm.lat, lm.lon]) > 300) err(`place.at is ${Math.round(haversine(pl.at, [lm.lat, lm.lon]))} m from the landmark (max 300)`);
        }
      }
      if (!(Number.isFinite(pl.heading_deg) && pl.heading_deg >= 0 && pl.heading_deg < 360)) err('place.heading_deg is not in 0..360');
    }
    if (e.status !== 'to-verify') {
      const v = e.visit;
      if (!v || typeof v !== 'object') err('visit is missing');
      else {
        const at = stampNum(v.at);
        if (Number.isNaN(at)) err('visit.at is not a valid YYYY-MM-DDTHH:MM');
        else if (!(Math.floor(at / 10000) >= start && Math.floor(at / 10000) <= end)) err('visit.at is outside start..end');
        if (!ctx.seasons.includes(v.season)) err(`visit.season ${JSON.stringify(v.season)} is not a season`);
        if (!ctx.times.includes(v.time)) err(`visit.time ${JSON.stringify(v.time)} is not a time`);
      }
    }
    if (typeof e.source_url !== 'string' || !e.source_url.startsWith('https://')) err('source_url does not start with https://');
    if (!nonEmpty(e.source_note)) err('source_note is empty');
    const vo = dateNum(e.verified_on);
    if (Number.isNaN(vo)) err('verified_on is not a valid YYYY-MM-DD');
    else if (vo > today) err(`verified_on ${e.verified_on} is after today (${ctx.today})`);
  });
  return errs;
}

// One freshness rule (section 6): for each id and for this year and next,
// warn when the expected start is 0..60 days away and the entry is missing,
// or is not verified and was last checked more than 30 days ago.
export function freshnessWarnings(doc, today) {
  const out = [];
  const entries = Array.isArray(doc?.entries) ? doc.entries : [];
  const t = dateNum(today);
  if (Number.isNaN(t)) return [`today ${JSON.stringify(today)} is not a valid date`];
  const ty = yearOf(t);
  const days = (a, b) => Math.round((dayUTC(b) - dayUTC(a)) / 86400000);
  for (const id of [...new Set(entries.map((e) => e.id))]) {
    for (const y of [ty, ty + 1]) {
      const e = entries.find((x) => x.id === id && x.year === y);
      let expected = e?.start ? dateNum(e.start) : NaN;
      let from = e;
      if (Number.isNaN(expected)) {
        const prev = entries.filter((x) => x.id === id && x.year < y && x.start).sort((a, b) => b.year - a.year)[0];
        if (!prev) continue;
        const p = dateNum(prev.start);
        let md = p % 10000;
        if (md === 229) md = 228;
        expected = y * 10000 + md;
        from = from ?? prev;
      }
      const n = days(t, expected);
      if (n < 0 || n > 60) continue;
      const url = (e ?? from)?.source_url ?? '';
      if (!e) out.push(`${id} ${y}: no entry; last year's dates put it in ${n} days (${url})`);
      else if (e.status !== 'verified' && days(dateNum(e.verified_on), t) > 30) {
        out.push(`${id} ${y}: ${e.status}, starts in ${n} days, last checked ${e.verified_on}; re-check ${url}`);
      }
    }
  }
  return out;
}
