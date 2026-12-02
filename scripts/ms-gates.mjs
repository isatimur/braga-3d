// Pure helpers for the OSM buildings v1 spec (docs/specs/osm-buildings-v1.md):
// S1 exclusion list, S3 gap classes and per-ring landmark shapes.
// No I/O, no imports from the engine: `toXY` comes in as an argument.
import { createHash } from 'node:crypto';
import { ringArea, minAreaRect, toXY } from './geo-lib.mjs';
import { inPoly } from './open-space.mjs';

export const q5 = (v) => Math.round(v * 1e5);

// A ring is ll = [[lat, lon], ...], open, 5 decimals.
export const outlineKey = (ll) => ll.map(([la, lo]) => `${q5(la)},${q5(lo)}`).join(';');
export const outlineId = (ll) => createHash('sha1').update(outlineKey(ll)).digest('hex').slice(0, 12);

// round to 5 decimals, drop a closing duplicate and equal neighbours
export function normRing(p) {
  let ll = (p || []).map(([la, lo]) => [Math.round(la * 1e5) / 1e5, Math.round(lo * 1e5) / 1e5]);
  ll = ll.filter((q, i) => {
    const n = ll[(i + 1) % ll.length];
    return q[0] !== n[0] || q[1] !== n[1];
  });
  return ll;
}

export const tracedKeys = (doc) => new Set((doc.buildings || []).map((b) => outlineKey(normRing(b.p))));

// t.o = [lat0, lon0] in 1e-5 deg, rec = [h * 10, kind, ...deltas]
export function decodeTile(t) {
  const out = [];
  for (const rec of t.b) {
    const pts = [];
    let x = 0;
    let y = 0;
    for (let i = 2; i + 1 < rec.length; i += 2) {
      x += rec[i];
      y += rec[i + 1];
      pts.push([(t.o[0] + y) / 1e5, (t.o[1] + x) / 1e5]);
    }
    if (pts.length >= 3) out.push({ p: pts, h: rec[0] / 10 });
  }
  return out;
}

const ENTRY_KEYS = ['report', 'reason', 'added', 'ring'];
export function checkExclusions(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('entry -: the file must be an object');
  const extra = Object.keys(doc).filter((k) => k !== 'v' && k !== 'entries');
  if (doc.v !== 1 || extra.length || !Array.isArray(doc.entries)) throw new Error('entry -: the file must be { v: 1, entries: [] }');
  doc.entries.forEach((e, i) => {
    const bad = (what) => {
      throw new Error(`entry ${i}: ${what}`);
    };
    if (!e || typeof e !== 'object' || Array.isArray(e)) bad('not an object');
    for (const k of Object.keys(e)) if (!ENTRY_KEYS.includes(k)) bad(`extra key "${k}"`);
    if (!Number.isInteger(e.report) || e.report < 1) bad('report must be an integer >= 1');
    if (typeof e.reason !== 'string' || e.reason.length < 1 || e.reason.length > 80) bad('reason must be 1 to 80 characters');
    if (/http/i.test(e.reason) || e.reason.includes('@')) bad('reason must have no "http" and no "@"');
    if (typeof e.added !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.added) || Number.isNaN(Date.parse(e.added)) || new Date(e.added).toISOString().slice(0, 10) !== e.added) bad('added must be YYYY-MM-DD');
    if (!Array.isArray(e.ring) || e.ring.length < 3) bad('ring needs at least 3 points');
    for (const q of e.ring) {
      if (!Array.isArray(q) || q.length !== 2 || !q.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.round(v * 1e5) / 1e5 === v)) bad('ring points must be [lat, lon] with at most 5 decimals');
    }
  });
  return doc.entries;
}

export function makeExclusions(entries) {
  const byKey = new Map();
  const duplicate = [];
  const hits = entries.map(() => 0);
  entries.forEach((e, i) => {
    const k = outlineKey(e.ring);
    if (byKey.has(k)) duplicate.push({ i, report: e.report });
    else byKey.set(k, i);
  });
  return {
    isExcluded(ll) {
      const i = byKey.get(outlineKey(ll));
      if (i === undefined) return null;
      hits[i]++;
      return entries[i];
    },
    duplicate,
    stale: () => entries.map((e, i) => ({ i, report: e.report })).filter((x) => !hits[x.i]),
  };
}

// Places that must keep their key and do not. prev, next: [{ key }]; order: stableOrder result.
export function placeViolations(prev, next, order) {
  const count = (list) => {
    const m = new Map();
    for (const r of list) m.set(r.key, (m.get(r.key) || 0) + 1);
    return m;
  };
  const prevN = count(prev);
  const nextN = count(next);
  // per key: the old places that do not hold it now. A key that occurs fewer
  // times in `next` may lose that many places (the last ones); the rest are violations.
  const lost = new Map();
  prev.forEach((p, i) => {
    if (i < order.length && next[order[i]].key === p.key) return;
    const a = lost.get(p.key);
    if (a) a.push(i);
    else lost.set(p.key, [i]);
  });
  const lim = Math.min(prev.length, order.length);
  const out = [];
  for (const [k, places] of lost) {
    const allowed = prevN.get(k) - Math.min(prevN.get(k), nextN.get(k) || 0);
    for (const i of places.slice(0, places.length - allowed)) if (i < lim) out.push(i);
  }
  return out.sort((a, b) => a - b);
}

// ---- S3: audit classes and per-ring landmark shapes ----
export const TINY_M2 = 12;

// c = [lat, lon]; ctx.grid = { s, w, n, e } (half-open: the MS build drops x >= nx)
export function classifyGap({ id, c, area }, ctx) {
  const g = ctx.grid;
  if (c[0] < g.s || c[0] >= g.n || c[1] < g.w || c[1] >= g.e) return 'outsideGrid';
  if (ctx.wayside.has(id)) return 'wayside';
  if (ctx.roofs.has(id)) return 'schoolRoof';
  if (area < TINY_M2) return 'tooSmall';
  return 'real';
}

// ---- S2 tree-crown gate (docs/specs/osm-buildings-v1.md, Section 10) ----
// One fixed rule; this table is the only place with the numbers.
export const CROWN = {
  maxAreaM2: 150, maxDiameterM: 14, minC: 0.85, maxR: 0.88, maxE: 1.3, minVertices: 6, minIsoM: 20,
};

// ll: open ring [[lat, lon], ...]. C = Polsby-Popper, R = A / minimum rectangle, E = long / short, D = long side.
export function shapeMetrics(ll) {
  const A = Math.abs(ringArea(ll));
  const xy = ll.map(toXY);
  let L = 0;
  for (let i = 0; i < xy.length; i++) L += Math.hypot(xy[(i + 1) % xy.length][0] - xy[i][0], xy[(i + 1) % xy.length][1] - xy[i][1]);
  const { long, short } = minAreaRect(ll);
  return {
    A, L, C: L ? (4 * Math.PI * A) / (L * L) : 0, R: long * short ? A / (long * short) : 0,
    E: short ? long / short : Infinity, D: long, V: ll.length,
  };
}

function distPointEdges(p, xy) {
  let best = Infinity;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const [ax, ay] = xy[j];
    const [bx, by] = xy[i];
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2));
    best = Math.min(best, Math.hypot(p[0] - (ax + t * dx), p[1] - (ay + t * dy)));
  }
  return best;
}

// Smallest distance (m) from the outline to a neighbour polygon; 0 when a vertex of one lies in the other.
export function isoDistance(xy, neighbours) {
  let best = Infinity;
  for (const n of neighbours) {
    const nx = n.xy;
    if (xy.some(([x, y]) => inPoly(x, y, nx)) || nx.some(([x, y]) => inPoly(x, y, xy))) return 0;
    for (const p of xy) best = Math.min(best, distPointEdges(p, nx));
    for (const p of nx) best = Math.min(best, distPointEdges(p, xy));
  }
  return best;
}

export function crownCheck(ll, neighbours) {
  const m = shapeMetrics(ll);
  if (m.A > CROWN.maxAreaM2) return { flagged: false, m, iso: undefined };
  const shape = m.D <= CROWN.maxDiameterM && m.C >= CROWN.minC && m.R <= CROWN.maxR && m.E <= CROWN.maxE && m.V >= CROWN.minVertices;
  if (!shape) return { flagged: false, m, iso: undefined };
  const iso = isoDistance(ll.map(toXY), neighbours);
  return { flagged: iso > CROWN.minIsoM, m, iso };
}

// footprints = data/footprints.json; id -> shapes (xy[][]) or null (drop the id whole)
export function idShapes(footprints, toXY) {
  const map = new Map();
  for (const v of Object.values(footprints)) {
    if (!v || typeof v !== 'object' || !v.osm_ids?.length) continue;
    const shapes = [];
    if (Array.isArray(v.outline) && v.outline.length >= 3) shapes.push(v.outline.map(toXY));
    for (const part of v.parts || []) if (Array.isArray(part.pts) && part.pts.length >= 3 && part.closed !== false) shapes.push(part.pts.map(toXY));
    for (const id of v.osm_ids) {
      if (!shapes.length) map.set(id, null);
      else if (map.get(id) === null) continue;
      else map.set(id, [...(map.get(id) || []), ...shapes]);
    }
  }
  return map;
}
