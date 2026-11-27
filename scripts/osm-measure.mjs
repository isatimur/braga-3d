// Pure math for scripts/check-osm.mjs: polyline length clipped to a box,
// point-to-polyline distance, samples along a line, a quantile, and the
// length-weighted coverage table. Points are [x, y] in metres (x east,
// y north). No I/O, no dependencies; scripts/osm-measure.test.mjs tests it.

// Liang-Barsky: the part of segment a-b inside box { x0, y0, x1, y1 }, or null.
export function clipSegment(a, b, box) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let t0 = 0, t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [a[0] - box.x0, box.x1 - a[0], a[1] - box.y0, box.y1 - a[1]];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return null;
      continue;
    }
    const t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
    else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}

// The pieces of a polyline inside the box, as a list of segments.
export function clipLine(pts, box) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const s = clipSegment(pts[i - 1], pts[i], box);
    if (s && (s[0][0] !== s[1][0] || s[0][1] !== s[1][1])) out.push(s);
  }
  return out;
}

export const segLength = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const lengthIn = (pts, box) => clipLine(pts, box).reduce((s, g) => s + segLength(g), 0);

// Distance from point p to segment a-b.
export function pointSegDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

// Distance from p to the nearest of several polylines.
export function distToLines(p, lines) {
  let best = Infinity;
  for (const pts of lines) for (let i = 1; i < pts.length; i++) best = Math.min(best, pointSegDist(p, pts[i - 1], pts[i]));
  return best;
}

// Points along segments, every `step` metres, both ends of each segment included.
export function samples(segs, step) {
  const out = [];
  for (const [a, b] of segs) {
    const n = Math.max(1, Math.ceil(segLength([a, b]) / step));
    for (let k = 0; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

// Quantile q in [0, 1] with linear interpolation; null for an empty list.
export function quantile(values, q) {
  if (!values.length) return null;
  const v = values.slice().sort((x, y) => x - y);
  const i = (v.length - 1) * q;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
}

// The coverage table. osm and drawn: [{ cls, id, len }] (metres inside the
// area); dist: [{ cls, d }] point distances. Per class: OSM length, drawn
// length, drawn / OSM, the OSM length whose way id is drawn / OSM length,
// and p95 / max distance. Sorted by OSM length, largest first; a row
// 'all' sums every class.
export function coverageTable(osm, drawn, dist) {
  const rows = new Map();
  const row = (cls) => {
    if (!rows.has(cls)) rows.set(cls, { cls, osmM: 0, drawnM: 0, idM: 0, d: [] });
    return rows.get(cls);
  };
  const drawnIds = new Set(drawn.map((f) => f.id));
  for (const w of osm) {
    for (const r of [row(w.cls), row('all')]) {
      r.osmM += w.len;
      if (drawnIds.has(w.id)) r.idM += w.len;
    }
  }
  for (const f of drawn) for (const r of [row(f.cls), row('all')]) r.drawnM += f.len;
  for (const s of dist) for (const r of [row(s.cls), row('all')]) r.d.push(s.d);
  const ratio = (a, b) => (b > 0 ? a / b : null);
  return [...rows.values()]
    .map((r) => ({
      cls: r.cls,
      osmM: r.osmM,
      drawnM: r.drawnM,
      cover: ratio(r.drawnM, r.osmM),
      byId: ratio(r.idM, r.osmM),
      p95: quantile(r.d, 0.95),
      max: r.d.length ? r.d.reduce((m, x) => (x > m ? x : m), -Infinity) : null,
      n: r.d.length,
    }))
    .sort((a, b) => (a.cls === 'all') - (b.cls === 'all') || b.osmM - a.osmM || a.cls.localeCompare(b.cls));
}
