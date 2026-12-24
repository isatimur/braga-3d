// Seasonal dressing, the pure rules (docs/specs/play-mobile-v3.md, Part
// `dress`): which set is on by the scene date, which prop by its `when`,
// when the lights are on, where a prop stands, and which sites draw near the
// walker. No three.js, no DOM, and calendar-core.js is the only import, so the
// lazy chunk stays small. The content rules (dressingErrors) live in the
// node-only src/dressing-check.js. The cortejo functions join in Phase 8.
import { listAt, stampAt, stampNum, dateNum } from './calendar-core.js';

export const SITE_NEAR_M = 350, SITE_FAR_M = 450, SWAP_M = 60, QUIET_M = 40, POOL = 24, POOL_LITE = 12;
export const M_LAT = 110574, M_LON = 111320; // geo.js, festas-core.js planeM (geo.js keeps them private)

// ---------------------------------------------------------------- the day
// All day arithmetic goes through addDays (month, year and leap ends); never ymd ± n.
export function addDays(ymd, n) {
  const d = new Date(Date.UTC(Math.floor(ymd / 10000), (Math.floor(ymd / 100) % 100) - 1, (ymd % 100) + n));
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}
export const utcOf = (ymd) => Date.UTC(Math.floor(ymd / 10000), (Math.floor(ymd / 100) % 100) - 1, ymd % 100);
const FULL_RE = /^\d{4}-\d{2}-\d{2}$/, REL_RE = /^(start|end)(?:([+-])(\d{1,3}))?$/;
export const isFullDate = (d) => typeof d === 'string' && FULL_RE.test(d);

// A single-day form as the days it covers, [from, to] (yyyymmdd), or null
// when the form does not parse or the entry lacks the date it names. `all`
// is every day. `peak` is no day form (it is an instant test, dayOn); it
// parses (rule 6) and covers nothing here.
function daySpan(form, entry) {
  if (form === 'all') return [0, 99999999];
  if (form === 'peak') return [0, -1];
  if (isFullDate(form)) {
    const n = dateNum(form);
    return Number.isFinite(n) ? [n, n] : null;
  }
  const m = typeof form === 'string' ? REL_RE.exec(form) : null;
  if (!m || (m[2] && (m[1] === 'start') !== (m[2] === '+'))) return null; // start+N and end-N only
  const base = dateNum(m[1] === 'start' ? entry?.start : entry?.end);
  if (!Number.isFinite(base)) return null;
  const n = addDays(base, m[2] ? (m[2] === '+' ? 1 : -1) * +m[3] : 0);
  return [n, n];
}
const isRange = (day) => !!day && typeof day === 'object' && !Array.isArray(day);
// does a `when.day` value parse (rule 6, in dressing-check.js); an entry is not needed for that
const DAY_PROBE = { start: '2000-01-10', end: '2000-01-20', peak: { from: '2000-01-12T00:00', to: '2000-01-13T00:00' } };
export const dayParses = (day) => (isRange(day) ? !!daySpan(day.from, DAY_PROBE) && !!daySpan(day.to, DAY_PROBE) && !['all', 'peak'].includes(day.from) && !['all', 'peak'].includes(day.to) : !!daySpan(day, DAY_PROBE));
export const dayHasFullDate = (day) => (isRange(day) ? isFullDate(day.from) || isFullDate(day.to) : isFullDate(day));

// Is the day `ymd` inside `day`: a single-day form (all, peak, start,
// start+N, end, end-N, YYYY-MM-DD) or a range { from, to } of two such forms,
// both ends inclusive. A form that does not parse is off. `peak` is an
// instant test on the real scene stamp (stampAt(sceneYmd, hour)) against
// [peak.from, peak.to), the test of crowdAt; `peak: null` is false; the
// midnight wrap never shifts it (whenOn passes the stamp of the scene clock).
export function dayOn(day, entry, ymd, stamp) {
  if (day == null) return true;
  if (day === 'peak') {
    const a = stampNum(entry?.peak?.from), b = stampNum(entry?.peak?.to);
    return Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(stamp) && a <= stamp && stamp < b;
  }
  const a = daySpan(isRange(day) ? day.from : day, entry), b = isRange(day) ? daySpan(day.to, entry) : a;
  return !!a && !!b && a[0] <= ymd && ymd <= b[1];
}

// 'HH:MM' -> the fractional hour, or NaN
export function hourOf(s) {
  const m = typeof s === 'string' ? /^(\d{2}):(\d{2})$/.exec(s) : null;
  return m && +m[1] <= 23 && +m[2] <= 59 ? +m[1] + +m[2] / 60 : NaN;
}
// The hour test of `when` and `lights`: `from` inclusive, `to` exclusive;
// `to` <= `from` wraps past midnight. 0: off, 1: on, 2: on in the part after
// midnight of a wrapped span, which belongs to the night before.
function hoursOn(from, to, hour) {
  if (from == null && to == null) return 1;
  const f = from == null ? 0 : hourOf(from), t = to == null ? 24 : hourOf(to);
  if (Number.isNaN(f) || Number.isNaN(t)) return 0;
  if (t > f) return hour >= f && hour < t ? 1 : 0;
  return hour < t ? 2 : hour >= f ? 1 : 0;
}

// Is a prop, cortejo or sky row on at the scene clock. No `when`: every day
// of the window, all hours. The order: the hours, then the day (the day
// before for the hours after midnight of a wrapped span; `peak` is tested on
// the real stamp and is never shifted).
export function whenOn(when, entry, ymd, hour) {
  if (!when) return true;
  const h = hoursOn(when.from, when.to, hour);
  return h > 0 && dayOn(when.day ?? 'all', entry, h > 1 ? addDays(ymd, -1) : ymd, stampAt(ymd, hour));
}

// A prop with a `year` belongs to the entry of that year (a fact of one programme)
export const propOn = (prop, entry, ymd, hour) => (prop.year == null || prop.year === entry?.year) && whenOn(prop.when, entry, ymd, hour);

// Are the bulbs of a set on (D26): the hours of `lights` on the evenings of
// the window; the part after midnight belongs to the evening before, so
// 1 December 00:00-08:00 is dark. False when `lights` is absent.
export function lightsOn(lights, entry, ymd, hour) {
  return !!lights && whenOn({ day: { from: 'start', to: 'end' }, from: lights.from, to: lights.to }, entry, ymd, hour);
}

// The indices of the props of a site whose `year` and `when` hold (no `when`: on)
export function onProps(site, entry, ymd, hour) {
  const out = [];
  (site?.props || []).forEach((p, i) => { if (propOn(p, entry, ymd, hour)) out.push(i); });
  return out;
}

// ---------------------------------------------------------------- the sets
// The sets that are on at a scene date: [{ set, entry }] in doc order. A set
// is on when its calendar_id has a current entry (listAt); a year without a
// dated row shows nothing (D19).
export function setsAt(doc, entries, ymd) {
  const current = listAt(entries, ymd).current;
  const out = [];
  for (const set of doc?.sets || []) {
    const entry = current.find((e) => e.id === set.calendar_id);
    if (entry) out.push({ set, entry });
  }
  return out;
}

export const litStalls = (sets, ymd, hour) => sets.flatMap(({ set, entry }) => (lightsOn(set.lights, entry, ymd, hour)
  ? (set.sites || []).flatMap((site) => onProps(site, entry, ymd, hour).map((i) => ({ site, prop: site.props[i] })).filter(({ prop }) => prop.kind === 'banca'))
  : []));

// ---------------------------------------------------------------- places
// A prop's [lat, lon]: (dx, dz) metres in the site frame (+z along
// heading_deg, +x to its right), on the plane of planeM with lat0 fixed
export function propAt(site, prop, lat0) {
  const h = ((site.heading_deg || 0) * Math.PI) / 180;
  const dx = prop.dx || 0, dz = prop.dz || 0;
  const east = dz * Math.sin(h) + dx * Math.cos(h), north = dz * Math.cos(h) - dx * Math.sin(h);
  return [site.at[0] + north / M_LAT, site.at[1] + east / (Math.cos((lat0 * Math.PI) / 180) * M_LON)];
}

// The ground points of a prop in the site frame: A, and B when the row has dx2
// (a two-anchor prop, rule 19). Each is { dx, dz }.
export function anchorsOf(prop) {
  const out = [{ dx: prop.dx || 0, dz: prop.dz || 0 }];
  if (prop.dx2 != null) out.push({ dx: prop.dx2, dz: prop.dz2 || 0 });
  return out;
}

// The points where a prop's base meets the ground: its centre and eight round
// its blocker outline. shape: { x, z, r } or { x, z, w, d, ry } as walk.addBlocker
// reads it (the walk-collide.js frame: local x along w, local z along d, ry the
// three.js turn about y). A prop with no shape has only its centre. Scene units.
export function footprintPoints(shape, at) {
  if (!shape) return [[at.x, at.z]];
  const pts = [[shape.x, shape.z]];
  if (shape.r != null) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI;
      pts.push([shape.x + Math.cos(a) * shape.r, shape.z + Math.sin(a) * shape.r]);
    }
    return pts;
  }
  const c = Math.cos(shape.ry || 0), s = Math.sin(shape.ry || 0);
  for (const [u, v] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) {
    const lx = (u * shape.w) / 2, lz = (v * shape.d) / 2;
    pts.push([shape.x + lx * c + lz * s, shape.z - lx * s + lz * c]);
  }
  return pts;
}

// One level base for a prop that stands on ground that is not level. ys: the
// ground height under each footprint point (scene units). The base stands at
// the highest point, so no ground pokes through it, and its skirt reaches the
// lowest point, so nothing hangs in the air. Returns { top, dropM }: the base
// height (scene units) and the extra skirt depth (metres, S = scene units per metre).
export function levelBase(ys, S) {
  const top = Math.max(...ys), low = Math.min(...ys);
  return { top, dropM: (top - low) / S };
}

// The sites to draw. sites: [{ site, xm, zm }] (metres on the scene plane),
// posM: { x, z } the walker in the same metres, shownIds: the ids drawn now.
// 1. Sort by distance d, nearest first; a tie keeps the input order.
// 2. keep = the shown sites with d <= SITE_FAR_M, nearest first, cut to max.
// 3. For each site not shown, nearest first, with d <= SITE_NEAR_M: add it
//    while keep has room; else it replaces the farthest kept site when
//    d + SWAP_M <= that site's d.
// 4. Return the sites of keep, nearest first.
export function sitesNear(sites, posM, shownIds = [], { max = 2 } = {}) {
  const shown = new Set(shownIds);
  const all = (sites || []).map((s) => ({ s, d: Math.hypot(s.xm - posM.x, s.zm - posM.z) })).sort((a, b) => a.d - b.d);
  const keep = all.filter((x) => shown.has(x.s.site.id) && x.d <= SITE_FAR_M).slice(0, max);
  for (const x of all) {
    if (shown.has(x.s.site.id) || x.d > SITE_NEAR_M) continue;
    if (keep.length < max) keep.push(x);
    else {
      const far = keep.reduce((a, b) => (b.d > a.d ? b : a));
      if (x.d + SWAP_M <= far.d) keep[keep.indexOf(far)] = x;
    }
  }
  return keep.sort((a, b) => a.d - b.d).map((x) => x.s.site);
}
