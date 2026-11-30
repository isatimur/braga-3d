// The content rules of data/dressing.json (docs/specs/play-mobile-v3.md, Part
// `dress`, rules 1-15), the one warn rule (D19) and the hours_basis notice.
// Node only: scripts/check-play3.mjs and scripts/dressing.test.mjs import this
// file; the browser never requests it, so festas-core stays out of the
// dressing chunk (Chunk budgets).
import { dateNum } from './calendar-core.js';
import { SACRED_M, PICK_M, PERSON_M, planeM } from './festas-core.js'; // 60 m, the religious rule
import { KINDS } from './dressing-kit-kinds.js';
import { POOL, POOL_LITE, M_LAT, M_LON, propAt, dayParses, dayHasFullDate, hourOf, utcOf } from './dressing-core.js';

const ANCHOR_M = 200; // rule 4: a site stands within 200 m of its anchor
const ROUTE_STEP_M = 5, ROUTE_MIN_M = 60, ROUTE_MAX_M = 400;
const WAY_M = 3; // rule 12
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

// The content rules of data/dressing.json as a list of messages. ctx:
// { calendarIds: Set, landmarks: [{ id, lat, lon, category }], avoid: [[lat, lon]],
// ways, poses, finds, people, today: 'YYYY-MM-DD', lat0, lon0 }.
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
  const hasQuote = (s) => typeof s?.quote === 'string' && s.quote.trim() !== '';
  // a source that backs a claim: status V, a non-empty quote, read on or before today
  const vSource = (id) => {
    const s = sourceOf.get(id);
    return !!s && s.status === 'V' && hasQuote(s) && Number.isFinite(dateNum(s.read_on)) && (!Number.isFinite(today) || dateNum(s.read_on) <= today);
  };
  // rule 1: ids unique across sources, points, sets, sites, cortejos and sky
  const seen = new Set();
  const uniq = (id, what) => {
    if (typeof id !== 'string' || !id) return err(`[1] ${what}: no id`);
    if (seen.has(id)) err(`[1] id "${id}" is used twice (${what})`);
    seen.add(id);
  };
  for (const s of sources) {
    uniq(s?.id, 'source');
    // rule 5: every source row has a non-empty quote and a read_on
    if (!hasQuote(s)) err(`[5] source ${s?.id}: quote is empty`);
    if (!Number.isFinite(dateNum(s?.read_on))) err(`[5] source ${s?.id}: read_on must be a date`);
  }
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
        // rule 7: no `word` on a prop; a glossary entry reaches a prop by its kind (Part `words`)
        if ('word' in prop) err(`[7] ${pw}: a prop has no word field (the binding is by kind)`);
        // rule 8: a quiet set gives no item
        if (set.quiet && prop.item != null) err(`[8] ${pw}: a quiet set gives no item`);
        // rule 9
        if (!set.quiet && prop.claim === true && typeof prop.dx === 'number' && typeof prop.dz === 'number') {
          const near = tooNear(propAt(site, prop, lat0), okIds);
          if (near) err(`[9] ${pw}: under ${SACRED_M} m from ${near}`);
        }
      });
    }
    // rule 5: plain decoration rests on the set's street source (it backs the festival, never the look of a street)
    if (plain && !vSource(set.sources_for_streets)) err(`[5] set ${sid}: claim:false props need sources_for_streets, a V source with a non-empty quote`);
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

// The next date on or after `today` that has the set's usual_from: { days, year },
// or null. days is 0 when today is that date.
function nextUsual(set, today) {
  if (!validMmdd(set?.usual_from) || !Number.isFinite(today)) return null;
  const y = Math.floor(today / 10000);
  let year = y, from = dateNum(`${y}-${set.usual_from}`);
  if (!Number.isFinite(from) || from < today) { year = y + 1; from = dateNum(`${year}-${set.usual_from}`); }
  if (!Number.isFinite(from)) return null;
  return { year, days: Math.round((utcOf(from) - utcOf(today)) / 86400000) };
}

// The one warn rule (D19). A set warns when n <= 60, n the days from today to
// the next usual_from, and the calendar has no row of that year for its
// calendar_id with start and end dates (a computed row has dates and counts).
// ctx: { today, calendarYears: Map(id -> Set of years with a start and an end) }.
export function dressingWarnings(doc, ctx = {}) {
  const out = [];
  const today = dateNum(ctx.today);
  if (!Number.isFinite(today) || !ctx.calendarYears) return out;
  for (const set of doc?.sets || []) {
    const u = nextUsual(set, today);
    if (!u) continue;
    const years = ctx.calendarYears.get(set.calendar_id) || new Set();
    if (u.days <= 60 && !years.has(u.year)) out.push(`set ${set.id}: ${u.days} day(s) to its usual start (${set.usual_from}) and the calendar has no dated ${u.year} row for ${set.calendar_id}; the dressing will not show`);
  }
  return out;
}

// The hours_basis notice: never a warn, never fails --strict. A quiet set whose
// hours_basis is "<Y0> programme" repeats the hours of year Y0; within the same
// 60-day window as the warn, and when the next start year Y differs from Y0, it
// gives one line. It ignores the calendar row's status.
export function dressingNotices(doc, ctx = {}) {
  const out = [];
  const today = dateNum(ctx.today);
  for (const set of doc?.sets || []) {
    if (!set?.quiet || !set.hours_basis) continue;
    const u = nextUsual(set, today);
    const y0 = +(/\d{4}/.exec(set.hours_basis)?.[0] ?? NaN);
    if (u && u.days <= 60 && Number.isFinite(y0) && u.year !== y0) out.push(`${set.id} hours repeat the ${y0} programme; no programme of ${u.year} read`);
  }
  return out;
}
