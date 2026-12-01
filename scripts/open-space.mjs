// Is an outline drawn where OpenStreetMap maps open ground? Shared by the MS
// build (scripts/fetch-ms-buildings.mjs drops an ML outline that stands on a
// park, a garden, grass, water or a square, or that a footway crosses) and
// scripts/audit-osm.mjs (reports the same test over every drawn outline).
// Node 22, no dependencies.
//
// Open ground comes from three drawn data sets, so the rule is reproducible
// from the repo:
//   data/nature.json       parks, gardens, grass, water, woods ... of the core (with holes)
//   data/tiles/*.json  a   the same kinds for the ring (areas of 200 m² and more)
//   data/streetscape.json  pedestrian areas and squares (the core)
// A footway is a data/roads.json way of kind "foot" (footway, path, cycleway,
// steps, track) of the core; the ring tiles carry no footways. A tunnel or
// a building passage is no crossing, a bridge neither, a service way
// (parking aisle, drive) neither: a carport really covers a drive.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { toXY, dataPath } from './geo-lib.mjs';

// the kinds of data/nature.json and the tile areas, first match wins
export const KIND_ORDER = ['pedestrian', 'water', 'park', 'garden', 'grass', 'orchard', 'vineyard', 'scrub', 'forest', 'farmland'];
// Kinds where a house stands in the open countryside and OSM rarely maps it
// (farm, wood, scrub, orchard, vineyard) are no proof of a false positive.
export const HARD_KINDS = ['pedestrian', 'water', 'park', 'garden', 'grass'];
export const FOOT_HW = new Set(['footway', 'path', 'cycleway', 'steps', 'track']);
export const FOOT_DEPTH_M = 1.5; // a footway counts when it runs this far inside the outline
export const FOOT_MIN_M = 3; // ... for this length (a metre-wide strip 1.5 m in)

// The build rule (scripts/fetch-ms-buildings.mjs), from the audit of the drawn
// ML outlines (docs/evidence/osm-audit/): a small outline mostly on open
// ground, or a smaller one with a footway through it, is a false positive.
// Larger ones stay and the audit lists them: a hall in a park or a block with
// an alley is often real.
export const OPEN_GROUND_SHARE = 0.5; // of the outline's area on a HARD_KINDS ground
export const OPEN_GROUND_MAX_M2 = 200;
export const FOOT_CROSS_MAX_M2 = 150;
// 'open' | 'foot' | null for a test() result g of an outline of `area` m²
export function groundVerdict(g, area) {
  if (area <= OPEN_GROUND_MAX_M2 && g.open >= OPEN_GROUND_SHARE) return 'open';
  if (area <= FOOT_CROSS_MAX_M2 && g.footM >= FOOT_MIN_M) return 'foot';
  return null;
}

const CELL = 100;
const grid = () => {
  const cells = new Map();
  return {
    add(item, b) {
      for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.y0 / CELL); j <= Math.floor(b.y1 / CELL); j++) {
        const k = i * 100003 + j;
        const a = cells.get(k);
        if (a) a.push(item);
        else cells.set(k, [item]);
      }
    },
    query(b) {
      const out = new Set();
      for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.y0 / CELL); j <= Math.floor(b.y1 / CELL); j++) for (const it of cells.get(i * 100003 + j) || []) if (it.box.x0 <= b.x1 && it.box.x1 >= b.x0 && it.box.y0 <= b.y1 && it.box.y1 >= b.y0) out.add(it);
      return [...out];
    },
  };
};

const boxOf = (xy) => {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of xy) (x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y));
  return { x0, y0, x1, y1 };
};
export function inPoly(x, y, xy) {
  let c = false;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const [ax, ay] = xy[i];
    const [bx, by] = xy[j];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) c = !c;
  }
  return c;
}
function distToEdges(x, y, xy) {
  let best = Infinity;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const [ax, ay] = xy[j];
    const [bx, by] = xy[i];
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}
// up to ~200 points on a grid inside the ring (the centroid when it is thin)
export function samplePoints(xy, box = boxOf(xy)) {
  const step = Math.max(0.5, Math.sqrt(((box.x1 - box.x0) * (box.y1 - box.y0)) / 200));
  const out = [];
  for (let x = box.x0 + step / 2; x < box.x1; x += step) for (let y = box.y0 + step / 2; y < box.y1; y += step) if (inPoly(x, y, xy)) out.push(x, y);
  if (!out.length) out.push(xy.reduce((s, p) => s + p[0], 0) / xy.length, xy.reduce((s, p) => s + p[1], 0) / xy.length);
  return out;
}

function decodeRing(t, ring) {
  const out = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < ring.length; i += 2) {
    x += ring[i];
    y += ring[i + 1];
    out.push([(t.o[0] + y) / 1e5, (t.o[1] + x) / 1e5]);
  }
  return out;
}

// -> { areas, foot, counts, byKind(x, y) -> the kind of the open ground at a point or null,
//      test(xy, box?) -> { n, share: { kind: 0..1 }, open: 0..1, footM, foot: { hw: m }, grassFootM } }
export function loadOpenSpace() {
  const areas = grid();
  const foot = grid();
  const counts = { areas: 0, ringAreas: 0, pedestrian: 0, foot: 0 };
  const addArea = (k, rings, src) => {
    if (!KIND_ORDER.includes(k) || !rings.length || rings[0].length < 3) return;
    const xy = rings[0].map(toXY);
    const holes = rings.slice(1).filter((r) => r.length >= 3).map((r) => r.map(toXY));
    const A = { k, xy, holes, box: boxOf(xy), rank: KIND_ORDER.indexOf(k), src };
    areas.add(A, A.box);
    counts.areas++;
    if (src === 'tile') counts.ringAreas++;
  };
  const nat = dataPath('nature.json');
  if (existsSync(nat)) for (const a of JSON.parse(readFileSync(nat, 'utf8')).areas || []) addArea(a.k, Array.isArray(a.r?.[0]?.[0]) ? a.r : [a.r], 'nature');
  const st = dataPath('streetscape.json');
  if (existsSync(st)) {
    for (const a of JSON.parse(readFileSync(st, 'utf8')).areas || []) {
      if (!Array.isArray(a.r) || a.r.length < 3) continue;
      addArea('pedestrian', [a.r], 'streetscape'); // pedestrian and square areas alike
      counts.pedestrian++;
    }
  }
  const dir = dataPath('tiles');
  if (existsSync(join(dir, 'index.json'))) {
    const kinds = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).kinds?.a || [];
    for (const f of readdirSync(dir)) {
      if (!/^\d+_\d+\.json$/.test(f)) continue;
      const t = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      for (const rec of t.a || []) addArea(kinds[rec[0]], rec.slice(1).map((r) => decodeRing(t, r)), 'tile');
    }
  }
  const roads = dataPath('roads.json');
  if (existsSync(roads)) {
    for (const f of JSON.parse(readFileSync(roads, 'utf8')).features || []) {
      if (f.kind !== 'foot') continue;
      const t = f.t || {};
      const hw = t.hw || '';
      if (t.tu || t.br || t.ly > 0) continue;
      const xy = f.pts.map(toXY);
      const S = { xy, box: boxOf(xy), hw, sf: t.sf || '', sub: t.sub || '', id: f.osm || '', counted: FOOT_HW.has(hw) };
      foot.add(S, { x0: S.box.x0 - 1, y0: S.box.y0 - 1, x1: S.box.x1 + 1, y1: S.box.y1 + 1 });
      counts.foot++;
    }
  }

  const kindAt = (x, y, near) => {
    let best = null;
    for (const A of near) {
      if (best && A.rank >= best.rank) continue;
      if (x < A.box.x0 || x > A.box.x1 || y < A.box.y0 || y > A.box.y1 || !inPoly(x, y, A.xy)) continue;
      if (A.holes.some((h) => inPoly(x, y, h))) continue;
      best = A;
    }
    return best ? best.k : null;
  };
  return {
    counts,
    kindAt: (x, y) => kindAt(x, y, areas.query({ x0: x, y0: y, x1: x, y1: y })),
    // xy: ring in metres; pts: its sample points (optional, see samplePoints)
    test(xy, box = boxOf(xy), pts = samplePoints(xy, box)) {
      const near = areas.query(box);
      const share = {};
      const n = pts.length / 2;
      let hard = 0;
      for (let i = 0; i < pts.length; i += 2) {
        const k = kindAt(pts[i], pts[i + 1], near);
        if (!k) continue;
        share[k] = (share[k] || 0) + 1 / n;
        if (HARD_KINDS.includes(k)) hard++;
      }
      // footways that run through the middle of the outline
      const footHw = {};
      let footM = 0;
      let grassFootM = 0;
      for (const S of foot.query(box)) {
        let len = 0;
        for (let i = 1; i < S.xy.length; i++) {
          const [ax, ay] = S.xy[i - 1];
          const [bx, by] = S.xy[i];
          const l = Math.hypot(bx - ax, by - ay);
          const m = Math.max(1, Math.ceil(l / 0.5));
          for (let s = 0; s < m; s++) {
            const x = ax + ((bx - ax) * (s + 0.5)) / m;
            const y = ay + ((by - ay) * (s + 0.5)) / m;
            if (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1 || !inPoly(x, y, xy)) continue;
            if (distToEdges(x, y, xy) >= FOOT_DEPTH_M) len += l / m;
          }
        }
        if (len <= 0) continue;
        footHw[S.hw] = (footHw[S.hw] || 0) + len;
        if (S.counted) {
          footM += len;
          if (S.sf === 'grass') grassFootM += len;
        }
      }
      return { n, share, open: hard / n, footM, foot: footHw, grassFootM };
    },
  };
}
