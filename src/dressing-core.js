// Seasonal dressing, the pure rules (docs/specs/play-mobile-v3.md, Part
// `dress`): which set is on by the scene date, which prop by its `when`,
// when the lights are on, where a prop stands, which sites draw near the
// walker, and the content rules of data/dressing.json. No three.js, no DOM:
// node tests it (scripts/dressing.test.mjs) and scripts/check-play3.mjs runs
// dressingErrors. The cortejo functions join in Phase 8.
import { listAt, stampAt, stampNum, dateNum } from './calendar-core.js';
import { SACRED_M, PICK_M, PERSON_M, planeM } from './festas-core.js'; // 60 m, the religious rule
import { KINDS } from './dressing-kit-kinds.js';

export const SITE_NEAR_M = 350, SITE_FAR_M = 450, SWAP_M = 60, QUIET_M = 40, POOL = 24, POOL_LITE = 12;
const ANCHOR_M = 200; // rule 4: a site stands within 200 m of its anchor
const ROUTE_STEP_M = 5, ROUTE_MIN_M = 60, ROUTE_MAX_M = 400;
const M_LAT = 110574, M_LON = 111320; // geo.js, festas-core.js planeM

// ---------------------------------------------------------------- the day
// All day arithmetic goes through addDays (month, year and leap ends); never ymd ± n.
export function addDays(ymd, n) {
  const d = new Date(Date.UTC(Math.floor(ymd / 10000), (Math.floor(ymd / 100) % 100) - 1, (ymd % 100) + n));
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}
const utcOf = (ymd) => Date.UTC(Math.floor(ymd / 10000), (Math.floor(ymd / 100) % 100) - 1, ymd % 100);
const FULL_RE = /^\d{4}-\d{2}-\d{2}$/, REL_RE = /^(start|end)(?:([+-])(\d{1,3}))?$/;
const isFullDate = (d) => typeof d === 'string' && FULL_RE.test(d);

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
// does a `when.day` value parse (rule 6); an entry is not needed for that
const DAY_PROBE = { start: '2000-01-10', end: '2000-01-20', peak: { from: '2000-01-12T00:00', to: '2000-01-13T00:00' } };
const dayParses = (day) => (isRange(day) ? !!daySpan(day.from, DAY_PROBE) && !!daySpan(day.to, DAY_PROBE) && !['all', 'peak'].includes(day.from) && !['all', 'peak'].includes(day.to) : !!daySpan(day, DAY_PROBE));
const dayHasFullDate = (day) => (isRange(day) ? isFullDate(day.from) || isFullDate(day.to) : isFullDate(day));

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
function hourOf(s) {
  const m = typeof s === 'string' ? /^(\d{2}):(\d{2})$/.exec(s) : null;
  return m && +m[1] <= 23 && +m[2] <= 59 ? +m[1] + +m[2] / 60 : NaN;
}
// The hour test of `when` and `lights`: `from` inclusive, `to` exclusive;
// `to` <= `from` wraps past midnight. { on, wrapped }: wrapped when the hour
// lies in the part after midnight, which belongs to the night before.
function hoursOn(from, to, hour) {
  if (from == null && to == null) return { on: true, wrapped: false };
  const f = from == null ? 0 : hourOf(from), t = to == null ? 24 : hourOf(to);
  if (Number.isNaN(f) || Number.isNaN(t)) return { on: false, wrapped: false };
  if (t > f) return { on: hour >= f && hour < t, wrapped: false };
  return { on: hour >= f || hour < t, wrapped: hour < t };
}

// Is a prop, cortejo or sky row on at the scene clock. No `when`: every day
// of the window, all hours. The order: the hours, then the day (the day
// before for the hours after midnight of a wrapped span; `peak` is tested on
// the real stamp and is never shifted).
export function whenOn(when, entry, ymd, hour) {
  if (!when) return true;
  const h = hoursOn(when.from, when.to, hour);
  if (!h.on) return false;
  return dayOn(when.day ?? 'all', entry, h.wrapped ? addDays(ymd, -1) : ymd, stampAt(ymd, hour));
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

// ---------------------------------------------------------------- places
// A prop's [lat, lon]: (dx, dz) metres in the site frame (+z along
// heading_deg, +x to its right), on the plane of planeM with lat0 fixed
export function propAt(site, prop, lat0) {
  const h = ((site.heading_deg || 0) * Math.PI) / 180;
  const dx = prop.dx || 0, dz = prop.dz || 0;
  const east = dz * Math.sin(h) + dx * Math.cos(h), north = dz * Math.cos(h) - dx * Math.sin(h);
  return [site.at[0] + north / M_LAT, site.at[1] + east / (Math.cos((lat0 * Math.PI) / 180) * M_LON)];
}

// The sites to draw. sites: [{ site, xm, zm }] (metres on the scene plane),
// posM: { x, z } the walker in the same metres, shownIds: the ids drawn now.
// A site joins within SITE_NEAR_M, nearest first, at most `max`. A shown site
// stays while it is within SITE_FAR_M, unless the cap is full and a site that
// is not shown is nearer by SWAP_M: then the farthest shown site leaves.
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

// ---------------------------------------------------------------- content
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isLL = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n)) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
const MMDD_RE = /^(\d{2})-(\d{2})$/;
const validMmdd = (s) => { const m = typeof s === 'string' ? MMDD_RE.exec(s) : null; return !!m && Number.isFinite(dateNum(`2024-${s}`)); };

// points every ROUTE_STEP_M along a route of [lat, lon], and its length
function routeSamples(route, lat0) {
  const out = [route[0]];
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i], len = planeM(a, b, lat0);
    for (let d = ROUTE_STEP_M; d < len; d += ROUTE_STEP_M) out.push([a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len]);
    out.push(b);
    total += len;
  }
  return { pts: out, total };
}

// The content rules of data/dressing.json (the spec's rules 1-11), as a list
// of messages. ctx: { calendarIds: Set, landmarks: [{ id, lat, lon, category }],
// avoid: [[lat, lon]], glossaryIds: Set | null, today: 'YYYY-MM-DD', lat0 }.
export function dressingErrors(doc, ctx = {}) {
  const errors = [];
  const err = (m) => errors.push(m);
  if (!isObj(doc) || doc.v !== 1) return ['[1] dressing.json: v must be 1'];
  const sources = Array.isArray(doc.sources) ? doc.sources : [];
  const points = Array.isArray(doc.points) ? doc.points : [];
  const sets = Array.isArray(doc.sets) ? doc.sets : [];
  const landmarks = new Map((ctx.landmarks || []).map((l) => [l.id, l]));
  const pointOf = new Map(points.map((p) => [p?.id, p]));
  const sourceOf = new Map(sources.map((s) => [s?.id, s]));
  const today = dateNum(ctx.today);
  const lat0 = ctx.lat0 ?? 0;
  // a source that backs a claim: status V, read on or before today
  const vSource = (id) => {
    const s = sourceOf.get(id);
    return !!s && s.status === 'V' && Number.isFinite(dateNum(s.read_on)) && (!Number.isFinite(today) || dateNum(s.read_on) <= today);
  };
  // rule 1: ids unique across sources, points, sets, sites, cortejos and sky
  const seen = new Set();
  const uniq = (id, what) => {
    if (typeof id !== 'string' || !id) return err(`[1] ${what}: no id`);
    if (seen.has(id)) err(`[1] id "${id}" is used twice (${what})`);
    seen.add(id);
  };
  for (const s of sources) uniq(s?.id, 'source');
  for (const p of points) {
    uniq(p?.id, 'point');
    // rule 3: every point has id, name, at and osm
    if (!p?.name || !isLL(p?.at) || typeof p?.osm !== 'string' || !p.osm) err(`[3] point ${p?.id}: needs name, at [lat, lon] and osm`);
  }
  const placeAt = (id) => (landmarks.has(id) ? [landmarks.get(id).lat, landmarks.get(id).lon] : pointOf.get(id)?.at ?? null);
  const sacred = [...landmarks.values()].filter((l) => l.category === 'religious');
  const avoid = ctx.avoid || [];
  // rule 6: the `when` of a prop, cortejo or sky row
  const checkWhen = (row, where) => {
    const w = row.when;
    if (w == null) return;
    if (!isObj(w)) return err(`[6] ${where}: when must be an object`);
    if (w.day != null && !dayParses(w.day)) err(`[6] ${where}: when.day does not parse (${JSON.stringify(w.day)})`);
    for (const k of ['from', 'to']) if (w[k] != null && Number.isNaN(hourOf(w[k]))) err(`[6] ${where}: when.${k} must be HH:MM (${w[k]})`);
    if (w.day != null && dayHasFullDate(w.day) && (!Number.isInteger(row.year) || !row.source)) err(`[6] ${where}: a full date in when.day needs year and source`);
  };
  // rule 9: far enough from the religious landmarks and the avoid points
  const tooNear = (ll, okIds) => {
    for (const l of sacred) if (!okIds.has(l.id) && planeM(ll, [l.lat, l.lon], lat0) < SACRED_M) return `${l.id} (${Math.round(planeM(ll, [l.lat, l.lon], lat0))} m)`;
    for (const a of avoid) if (isLL(a) && planeM(ll, a, lat0) < SACRED_M) return `an avoid point (${Math.round(planeM(ll, a, lat0))} m)`;
    return null;
  };
  const solids = []; // every solid prop of every set: { id, ll, extent }
  for (const set of sets) {
    const sid = set?.id;
    uniq(sid, 'set');
    if (!isObj(set)) continue;
    // rule 2
    if (ctx.calendarIds && !ctx.calendarIds.has(set.calendar_id)) err(`[2] set ${sid}: calendar_id "${set.calendar_id}" is not in the calendar`);
    if (!validMmdd(set.usual_from)) err(`[2] set ${sid}: usual_from must be MM-DD (${set.usual_from})`);
    if (set.lights != null && (!isObj(set.lights) || Number.isNaN(hourOf(set.lights.from)) || Number.isNaN(hourOf(set.lights.to)))) err(`[6] set ${sid}: lights needs from and to as HH:MM`);
    const sites = Array.isArray(set.sites) ? set.sites : [];
    const cortejos = Array.isArray(set.cortejos) ? set.cortejos : [];
    const sky = Array.isArray(set.sky) ? set.sky : [];
    let plain = false; // a claim:false prop
    for (const site of sites) {
      uniq(site?.id, `site of ${sid}`);
      if (!isObj(site)) continue;
      const where = `site ${site.id}`;
      const anchor = placeAt(site.anchor);
      // rule 3 and rule 4
      if (!anchor) err(`[3] ${where}: anchor "${site.anchor}" is no landmark and no point`);
      if (!isLL(site.at)) { err(`[4] ${where}: at must be [lat, lon]`); continue; }
      if (anchor && planeM(site.at, anchor, lat0) > ANCHOR_M) err(`[4] ${where}: at is ${Math.round(planeM(site.at, anchor, lat0))} m from its anchor (limit ${ANCHOR_M} m)`);
      if (typeof site.heading_deg !== 'number') err(`[4] ${where}: heading_deg must be a number`);
      const okIds = new Set();
      for (const n of site.near_ok || []) {
        if (landmarks.has(n?.landmark) && vSource(n?.source)) okIds.add(n.landmark);
        else err(`[9] ${where}: near_ok needs a landmark id and a V source`);
      }
      if (!Array.isArray(site.props) || !site.props.length) err(`[4] ${where}: no props`);
      (site.props || []).forEach((prop, i) => {
        const pw = `${where} prop ${i} (${prop?.kind})`;
        if (!isObj(prop)) return err(`[11] ${pw}: not an object`);
        // rule 11
        if (!KINDS.includes(prop.kind)) err(`[11] ${pw}: kind is not in KINDS`);
        for (const k of ['dx', 'dz', 'ry']) if (typeof prop[k] !== 'number' || !Number.isFinite(prop[k])) err(`[11] ${pw}: ${k} must be a number`);
        if (prop.solid_r != null && !(prop.solid_r > 0)) err(`[11] ${pw}: solid_r must be over 0`);
        // rule 15: one blocker shape
        if (prop.solid_r != null && prop.solid_wd != null) err(`[15] ${pw}: at most one of solid_r and solid_wd`);
        if (prop.solid_wd != null && !(Array.isArray(prop.solid_wd) && prop.solid_wd.length === 2 && prop.solid_wd.every((n) => typeof n === 'number' && n > 0))) err(`[11] ${pw}: solid_wd must be [w, d] over 0`);
        const ll = isLL(site.at) && typeof prop.dx === 'number' && typeof prop.dz === 'number' ? propAt(site, prop, lat0) : null;
        // rule 12: on_way, the centre within 3 m of that way
        if (prop.on_way != null) {
          const way = ctx.ways?.[prop.on_way];
          if (!Array.isArray(way) || way.length < 2) err(`[12] ${pw}: way "${prop.on_way}" is not in ctx.ways`);
          else if (ll && distToLine(ll, way, lat0) > WAY_M) err(`[12] ${pw}: centre is ${distToLine(ll, way, lat0).toFixed(1)} m from way ${prop.on_way} (limit ${WAY_M} m)`);
        }
        const extent = prop.solid_r > 0 ? prop.solid_r : Array.isArray(prop.solid_wd) ? Math.hypot(prop.solid_wd[0], prop.solid_wd[1]) / 2 : 0;
        if (extent > 0 && ll) solids.push({ id: `${site.id} ${prop.kind}`, ll, extent });
        // rule 5
        if (prop.claim === true) {
          if (!vSource(prop.source)) err(`[5] ${pw}: claim needs a source with status V, read on or before today`);
        } else if (prop.claim === false) plain = true;
        else err(`[5] ${pw}: claim must be true or false`);
        checkWhen(prop, pw);
        // rule 7
        if (prop.word != null && ctx.glossaryIds && !ctx.glossaryIds.has(prop.word)) err(`[7] ${pw}: word "${prop.word}" is not in the glossary`);
        // rule 8: a quiet set gives no item
        if (set.quiet && prop.item != null) err(`[8] ${pw}: a quiet set gives no item`);
        // rule 9
        if (!set.quiet && prop.claim === true && typeof prop.dx === 'number' && typeof prop.dz === 'number') {
          const near = tooNear(propAt(site, prop, lat0), okIds);
          if (near) err(`[9] ${pw}: under ${SACRED_M} m from ${near}`);
        }
      });
    }
    // rule 5: plain decoration rests on the set's street source
    if (plain && !vSource(set.sources_for_streets)) err(`[5] set ${sid}: claim:false props need sources_for_streets, a V source`);
    // rule 8
    if (set.quiet) {
      if (sky.length) err(`[8] set ${sid}: a quiet set has no sky`);
      if (set.lights != null) err(`[8] set ${sid}: a quiet set has no lights`);
    }
    for (const c of cortejos) {
      uniq(c?.id, `cortejo of ${sid}`);
      if (!isObj(c)) continue;
      const where = `cortejo ${c.id}`;
      if (set.quiet && c.sound !== false) err(`[8] ${where}: a quiet set needs sound: false`);
      if (c.claim === true && !vSource(c.source)) err(`[5] ${where}: claim needs a source with status V, read on or before today`);
      checkWhen(c, where);
      const roles = Array.isArray(c.roles) ? c.roles : [];
      // rule 10
      const n = roles.reduce((a, r) => a + (r?.n || 0), 0), nl = roles.reduce((a, r) => a + (r?.n_lite || 0), 0);
      if (!roles.length || n > POOL || nl > POOL_LITE) err(`[10] ${where}: roles sum to ${n} (limit ${POOL}) and ${nl} lite (limit ${POOL_LITE})`);
      // rule 11: a role prop is a kit kind
      for (const r of roles) if (r?.prop != null && !KINDS.includes(r.prop)) err(`[11] ${where}: role prop "${r.prop}" is not in KINDS`);
      if (!Array.isArray(c.route) || c.route.length < 2 || !c.route.every(isLL)) { err(`[10] ${where}: route must be two or more [lat, lon] points`); continue; }
      const { pts, total } = routeSamples(c.route, lat0);
      if (total < ROUTE_MIN_M || total > ROUTE_MAX_M) err(`[10] ${where}: route is ${Math.round(total)} m (want ${ROUTE_MIN_M} to ${ROUTE_MAX_M} m)`);
      // rule 9
      if (!set.quiet) {
        const near = pts.map((p) => tooNear(p, new Set())).find(Boolean);
        if (near) err(`[9] ${where}: the route passes under ${SACRED_M} m from ${near}`);
      }
    }
    for (const s of sky) {
      uniq(s?.id, `sky of ${sid}`);
      if (!isObj(s)) continue;
      // rule 3
      if (!placeAt(s.at)) err(`[3] sky ${s.id}: at "${s.at}" is no landmark and no point`);
      checkWhen(s, `sky ${s.id}`);
      if (!vSource(s.source)) err(`[5] sky ${s.id}: needs a source with status V, read on or before today`);
    }
  }
  // rule 13: a probe pose keeps the prop's extent + 1 m from every solid prop
  for (const [pid, pose] of Object.entries(ctx.poses || {})) {
    for (const s of solids) {
      const [sx, sz] = llToM(s.ll, lat0, ctx.lon0 ?? 0);
      const d = Math.hypot(pose.x - sx, pose.z - sz);
      if (d < s.extent + 1) err(`[13] pose ${pid} is ${d.toFixed(1)} m from ${s.id} (needs ${(s.extent + 1).toFixed(1)} m)`);
    }
  }
  // rule 14: a solid prop keeps PICK_M + extent from a festas find, PERSON_M from a mission person
  for (const s of solids) {
    for (const f of ctx.finds || []) if (isLL(f) && planeM(s.ll, f, lat0) < PICK_M + s.extent) err(`[14] ${s.id}: ${planeM(s.ll, f, lat0).toFixed(1)} m from a festas find (needs ${(PICK_M + s.extent).toFixed(1)} m)`);
    for (const p of ctx.people || []) if (isLL(p) && planeM(s.ll, p, lat0) < PERSON_M) err(`[14] ${s.id}: ${planeM(s.ll, p, lat0).toFixed(1)} m from a mission person (needs ${PERSON_M} m)`);
  }
  return errors;
}

// ---- plane geometry for rules 12 and 13
const WAY_M = 3;
// [lat, lon] -> [x east, z south] metres on the plane of geo.js (planeM), from
// the origin [lat0, lon0]; a pose of ctx.poses is in the same metres. Without
// a lon0 the origin is lon 0 (rule 12 needs only differences).
const llToM = (p, lat0, lon0 = 0) => [(p[1] - lon0) * Math.cos((lat0 * Math.PI) / 180) * M_LON, -(p[0] - lat0) * M_LAT];
// distance in metres from a point to a polyline of [lat, lon]
function distToLine(p, line, lat0) {
  const [px, pz] = llToM(p, lat0);
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = llToM(line[i - 1], lat0), [bx, bz] = llToM(line[i], lat0);
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0;
    best = Math.min(best, Math.hypot(px - (ax + t * dx), pz - (az + t * dz)));
  }
  return best;
}

// The one warn rule (D19): a set warns when today is 60 days or less before
// its next usual_from and the calendar has no dated row of that year for its
// calendar_id; a quiet set with hours_basis also warns until a dated row's
// programme year is the basis year. ctx: { today, calendarYears: Map(id ->
// Set of years with dates) }.
export function dressingWarnings(doc, ctx = {}) {
  const out = [];
  const today = dateNum(ctx.today);
  if (!Number.isFinite(today) || !ctx.calendarYears) return out;
  const y = Math.floor(today / 10000);
  for (const set of doc?.sets || []) {
    if (!validMmdd(set?.usual_from)) continue;
    let from = dateNum(`${y}-${set.usual_from}`), year = y;
    if (!Number.isFinite(from) || from < today) { year = y + 1; from = dateNum(`${year}-${set.usual_from}`); }
    if (!Number.isFinite(from)) continue;
    const days = Math.round((utcOf(from) - utcOf(today)) / 86400000);
    const years = ctx.calendarYears.get(set.calendar_id) || new Set();
    if (days <= 60 && !years.has(year)) out.push(`set ${set.id}: ${days} day(s) to its usual start (${set.usual_from}) and the calendar has no dated ${year} row for ${set.calendar_id}; the dressing will not show`);
    if (set.quiet && set.hours_basis) {
      const basis = +(/\d{4}/.exec(set.hours_basis)?.[0] ?? NaN);
      const later = [...years].filter((yr) => yr !== basis && yr >= y);
      if (later.length) out.push(`set ${set.id}: the hours repeat the ${set.hours_basis} for ${later.sort().join(', ')}; read that year's programme`);
    }
  }
  return out;
}
