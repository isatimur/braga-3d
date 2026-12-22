// The content rules of data/dressing.json (docs/specs/play-mobile-v3.md, Part
// `dress`, rules 1-20), the one warn rule (D19) and the hours_basis notice.
// Node only: scripts/check-play3.mjs and scripts/dressing.test.mjs import this
// file; the browser never requests it, so festas-core stays out of the
// dressing chunk (Chunk budgets).
import { dateNum } from './calendar-core.js';
import { SACRED_M, PICK_M, PERSON_M, planeM } from './festas-core.js'; // 60 m, the religious rule
import { KINDS, TWO_ANCHOR } from './dressing-kit-kinds.js';
import { POOL, POOL_LITE, M_LAT, M_LON, propAt, anchorsOf, dayParses, dayHasFullDate, hourOf, utcOf } from './dressing-core.js';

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

// ------------------------------------------------------------ placement rules
// Rules 16-18: a solid prop stands on a paved, free spot. A solid prop is one
// with solid_r or solid_wd (tree, stalls, house, carousel, wheel, rink, table).
//   16  no part of the footprint lies on a carriageway
//   17  no street tree trunk within the footprint plus TREE_GAP_M
//   18  the footprint overlaps no building or landmark outline
// world: { toXY([lat, lon]) -> [x east, y north] metres, overlap(ring) ->
// { road, street } (m2 on a carriageway; scripts/road-overlap.mjs overlapOf),
// trees: [[x, y]], polys: [{ id, xy: [[x, y]] }] }. The world is built by
// scripts/dressing-world.mjs; src stays free of node imports.
export const TREE_GAP_M = 0.5;
const ROAD_MIN_M2 = 1; // one sampled cell of the 1 m lattice

// A prop shape on the plane in metres: a circle { cx, cy, r } or a rectangle
// { cx, cy, hw, hd, ux, uy, vx, vy } (u the local x, v the local z, both unit)
export function propShape(site, prop, lat0, toXY, anchor = prop) {
  const [cx, cy] = toXY(propAt(site, anchor, lat0));
  if (prop.solid_r > 0) return { cx, cy, r: prop.solid_r };
  if (!Array.isArray(prop.solid_wd)) return null;
  const b = (((site.heading_deg || 0) + (prop.ry || 0)) * Math.PI) / 180;
  return { cx, cy, hw: prop.solid_wd[0] / 2, hd: prop.solid_wd[1] / 2, ux: Math.cos(b), uy: -Math.sin(b), vx: Math.sin(b), vy: Math.cos(b) };
}
// one shape per anchor: A, then B for a two-anchor row (rule 19); [] for a prop with no solid shape
export function propShapes(site, prop, lat0, toXY) {
  return anchorsOf(prop).map((a) => propShape(site, prop, lat0, toXY, a)).filter(Boolean);
}
// the outline as a ring of points (metres)
export function shapeRing(s) {
  if (s.r != null) return Array.from({ length: 24 }, (_, k) => [s.cx + s.r * Math.cos((k * Math.PI) / 12), s.cy + s.r * Math.sin((k * Math.PI) / 12)]);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => [s.cx + a * s.hw * s.ux + c * s.hd * s.vx, s.cy + a * s.hw * s.uy + c * s.hd * s.vy]);
}
// distance from a point to the shape (0 inside)
export function distToShape(s, [x, y]) {
  if (s.r != null) return Math.max(0, Math.hypot(x - s.cx, y - s.cy) - s.r);
  const px = x - s.cx, py = y - s.cy;
  const u = Math.abs(px * s.ux + py * s.uy) - s.hw, v = Math.abs(px * s.vx + py * s.vy) - s.hd;
  return Math.hypot(Math.max(0, u), Math.max(0, v));
}
const inRing = ([x, y], xy) => {
  let c = false;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const [ax, ay] = xy[i], [bx, by] = xy[j];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) c = !c;
  }
  return c;
};
const segDist = ([x, y], [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
};
// does a polygon overlap the shape: a vertex of one inside the other, or an edge of the polygon crossing it
export function polyHitsShape(s, xy) {
  const ring = shapeRing(s);
  if (xy.some((p) => distToShape(s, p) === 0)) return true;
  if (ring.some((p) => inRing(p, xy))) return true;
  if (inRing([s.cx, s.cy], xy)) return true;
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i], b = xy[(i + 1) % xy.length];
    for (let k = 0; k <= 8; k++) if (distToShape(s, [a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8]) === 0) return true;
  }
  return false;
}

// Rule 20: a large solid prop does not stand on an OSM grass, garden, park or
// flowerbed area (data/nature.json areas). The real carousel, wheel, rink and
// stage stand on paving. world.green: [{ id, xy: [[x, y]] }] (one polygon per
// ring; a ring of an area with holes counts by even-odd, so a hole is open).
export const GREEN_KINDS = ['grass', 'garden', 'park', 'flowerbed'];
export const LARGE_KINDS = ['carrossel', 'roda-gigante', 'pista-gelo', 'palco-arvore', 'bolo-rei-gigante', 'casa-pai-natal', 'portico-mercado'];
// green_ok (a reason) waives the rule on a claim:true row of a large kind, and on a
// claim:false row of these three kinds only: the real nativity scene, Pai Natal
// house and reindeer stand in the garden (Natal v2c, owner default).
export const GREEN_OK_FALSE_KINDS = ['presepio', 'casa-pai-natal', 'rena'];
export const greenWaived = (prop) => typeof prop.green_ok === 'string' && !!prop.green_ok.trim()
  && (prop.claim === true ? LARGE_KINDS.includes(prop.kind) : prop.claim === false && GREEN_OK_FALSE_KINDS.includes(prop.kind));
// rule 18 waiver: only the tree and its stage may stand over a fountain basin
export const OVER_FOUNTAIN_KINDS = ['arvore-natal', 'palco-arvore'];
export const overFountainOk = (prop) => typeof prop.over_fountain === 'string' && !!prop.over_fountain.trim() && OVER_FOUNTAIN_KINDS.includes(prop.kind);
export const GREEN_MAX = 0.1; // the footprint share on green ground
export const MARKET_GREEN_MAX = { banca: GREEN_MAX, festao: 0, 'tunel-luz': 0 };
export const greenLimit = (kind) => MARKET_GREEN_MAX[kind] ?? (LARGE_KINDS.includes(kind) ? GREEN_MAX : 1);
const GREEN_STEP_M = 0.5;
// the share (0 to 1) of a footprint lying on green ground, by a 0.5 m lattice
export function greenShare(shape, green) {
  const ring = shapeRing(shape);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const near = (green || []).filter((g) => g.box ? !(g.box[2] < x0 || g.box[0] > x1 || g.box[3] < y0 || g.box[1] > y1) : true);
  if (!near.length) return 0;
  let n = 0, hit = 0;
  for (let x = x0 + GREEN_STEP_M / 2; x < x1; x += GREEN_STEP_M) {
    for (let y = y0 + GREEN_STEP_M / 2; y < y1; y += GREEN_STEP_M) {
      if (distToShape(shape, [x, y]) > 0) continue;
      n++;
      // even-odd over the rings of one area (a ring with no `area` is its own area)
      const byArea = new Map();
      near.forEach((g, k) => { if (inRing([x, y], g.xy)) { const a = g.area ?? `r${k}`; byArea.set(a, !byArea.get(a)); } });
      if ([...byArea.values()].some(Boolean)) hit++;
    }
  }
  return n ? hit / n : 0;
}

// the placement violations of every solid prop: [{ id, rule, reason }]
export function placementViolations(doc, world, lat0) {
  const out = [];
  for (const set of doc?.sets || []) {
    for (const site of set?.sites || []) {
      if (!isLL(site?.at)) continue;
      (site.props || []).forEach((prop, i) => {
        if (!isObj(prop) || typeof prop.dx !== 'number' || typeof prop.dz !== 'number') return;
        propShapes(site, prop, lat0, world.toXY).forEach((shape, n) => {
          const id = `${site.id} prop ${i} (${prop.kind})${n ? ' anchor B' : ''}`;
          const o = world.overlap(shapeRing(shape));
          if (o.road >= ROAD_MIN_M2) out.push({ id, rule: 16, reason: `${Math.round(o.road)} m2 of the footprint on a carriageway${o.street ? ` (${o.street})` : ''}` });
          const t = (world.trees || []).filter((p) => distToShape(shape, p) <= TREE_GAP_M).length;
          if (t) out.push({ id, rule: 17, reason: `${t} tree trunk(s) within the footprint plus ${TREE_GAP_M} m` });
          // over_fountain (a reason) waives the water part of a landmark outline: the stage and tree stand over the Praça fountain (owner ask of 2026-12-02)
          const b = (world.polys || []).filter((q) => polyHitsShape(shape, q.xy)).map((q) => q.id).filter((q) => !(overFountainOk(prop) && / water#\d+$/.test(q)));
          if (b.length) out.push({ id, rule: 18, reason: `overlaps ${b.length} building or landmark outline(s): ${b.slice(0, 3).join(', ')}` });
          // a claim:true row names a real thing at a real place; a non-empty green_ok says why it stays on green ground
          const limit = greenLimit(prop.kind);
          if (limit < 1 && world.green?.length && !greenWaived(prop)) {
            const g = greenShare(shape, world.green);
            if (g > limit) out.push({ id, rule: 20, reason: `${Math.round(g * 100)} % of the footprint on an OSM grass, garden or park area (limit ${limit * 100} %)` });
          }
        });
      });
    }
  }
  return out;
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
        if (extent > 0 && ll) {
          solids.push({ id: `${site.id} ${prop.kind}`, ll, extent });
          // a second anchor is a second solid (rules 13 and 14; 16-18 read propShapes)
          if (typeof prop.dx2 === 'number' && typeof prop.dz2 === 'number') solids.push({ id: `${site.id} ${prop.kind} anchor B`, ll: propAt(site, { dx: prop.dx2, dz: prop.dz2 }, lat0), extent });
        }
        // rule 19: dx2 and dz2 stand on festao and portico-mercado only; ry is 0; A to B is 4 to 20 m
        if (prop.dx2 != null || prop.dz2 != null) {
          if (!TWO_ANCHOR.includes(prop.kind)) err(`[19] ${pw}: dx2 and dz2 are for ${TWO_ANCHOR.join(' and ')} only`);
          else if (!Number.isFinite(prop.dx2) || !Number.isFinite(prop.dz2)) err(`[19] ${pw}: dx2 and dz2 must both be numbers`);
          else {
            if (prop.ry !== 0) err(`[19] ${pw}: a two-anchor prop has ry 0`);
            const len = Math.hypot(prop.dx2 - prop.dx, prop.dz2 - prop.dz);
            if (!(len >= 4 && len <= 20)) err(`[19] ${pw}: the span A-B is ${len.toFixed(1)} m (want 4 to 20 m)`);
          }
        }
        // rule 19: coat is "white" or "brown", on rena only
        if (prop.coat != null && (prop.kind !== 'rena' || !['white', 'brown'].includes(prop.coat))) err(`[19] ${pw}: coat is "white" or "brown" and only on rena`);
        // rule 20: green_ok (a reason) is for a claim:true row of a large kind, or a claim:false row of GREEN_OK_FALSE_KINDS
        if (prop.green_ok != null && !greenWaived(prop)) err(`[20] ${pw}: green_ok is a reason string on a claim:true row of ${LARGE_KINDS.join(', ')}, or on a claim:false row of ${GREEN_OK_FALSE_KINDS.join(', ')}`);
        // rule 18: over_fountain (a reason) is for the tree and its stage only
        if (prop.over_fountain != null && !overFountainOk(prop)) err(`[18] ${pw}: over_fountain is a reason string on ${OVER_FOUNTAIN_KINDS.join(' and ')} only`);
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
  // rules 16-18: only when the caller gives a world (node scripts load it)
  if (ctx.world) for (const v of placementViolations(doc, ctx.world, lat0)) err(`[${v.rule}] ${v.id}: ${v.reason}`);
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
