// How much of a building outline lies on a carriageway or a pedestrian area.
// Shared by the MS build (scripts/fetch-ms-buildings.mjs drops or clips what
// stands on a street) and scripts/check-roads.mjs (fails when a drawn
// building does). Node 22, no dependencies.
//
// A carriageway is a street way of data/roads.json (primary, secondary,
// minor) at the width the map draws it (src/road-network.js: lanes x lane
// width + shoulders; a pedestrian way 6 m), plus the ring's streets from the
// streamed tiles at the widths of src/tiles.js ROAD_WIDTHS. Bridges and
// tunnels are left out: a building may stand under a deck. A pedestrian area
// is an OSM pedestrian way or square drawn as an area (data/streetscape.json).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { toXY, dataPath } from './geo-lib.mjs';
import { CLASS } from '../src/road-network.js';
import { remainderRings } from './remainder.mjs';

const TILE_ROAD_W = { primary: 8, secondary: 5, minor: 3 };
const CELL = 50;

export function carriagewayWidth(f) {
  const t = f.t || {};
  const cls = CLASS[t.hw] || CLASS.residential;
  const ow = t.ow || 0;
  const total = t.ln || (ow ? cls.oneWay : cls.lanes);
  return t.hw === 'pedestrian' ? 6 : total * cls.laneM + cls.extraM;
}

function grid() {
  const cells = new Map();
  return {
    cells,
    add(item, x0, y0, x1, y1) {
      for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let y = Math.floor(y0 / CELL); y <= Math.floor(y1 / CELL); y++) {
        const k = `${x},${y}`;
        const a = cells.get(k);
        if (a) a.push(item);
        else cells.set(k, [item]);
      }
    },
    at: (x, y) => cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`),
  };
}

function decodeRoad(rec, t) {
  const pts = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < rec[4].length; i += 2) {
    x += rec[4][i];
    y += rec[4][i + 1];
    pts.push([(t.o[0] + y) / 1e5, (t.o[1] + x) / 1e5]);
  }
  return pts;
}

// -> { carriage(x, y) -> the street name/class hit or null, area(x, y) -> boolean, counts }
export function loadRoadMask({ rings = true } = {}) {
  const roads = grid();
  const areas = grid();
  const counts = { core: 0, ring: 0, areas: 0 };
  const addLine = (ll, half, label, foot = false) => {
    const xy = ll.map(toXY);
    for (let i = 1; i < xy.length; i++) {
      const s = { a: xy[i - 1], b: xy[i], half, label, foot };
      roads.add(s, Math.min(s.a[0], s.b[0]) - half, Math.min(s.a[1], s.b[1]) - half, Math.max(s.a[0], s.b[0]) + half, Math.max(s.a[1], s.b[1]) + half);
    }
  };
  const roadsFile = dataPath('roads.json');
  for (const f of existsSync(roadsFile) ? JSON.parse(readFileSync(roadsFile, 'utf8')).features : []) {
    if (f.kind !== 'primary' && f.kind !== 'secondary' && f.kind !== 'minor') continue;
    const t = f.t || {};
    if (t.br || t.tu || t.ly > 0) continue;
    addLine(f.pts, carriagewayWidth(f) / 2, t.name || t.hw || f.kind, t.hw === 'pedestrian');
    counts.core++;
  }
  const dir = dataPath('tiles');
  if (rings && existsSync(join(dir, 'index.json'))) {
    const kinds = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).kinds.r;
    for (const f of readdirSync(dir)) {
      if (!/^\d+_\d+\.json$/.test(f)) continue;
      const tile = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      for (const rec of tile.r || []) {
        const w = TILE_ROAD_W[kinds[rec[0]]];
        if (!w || !Array.isArray(rec[4]) || rec[2] & 12 || rec[3] > 0) continue; // bridge 4, tunnel 8, layer
        addLine(decodeRoad(rec, tile), w / 2, kinds[rec[0]]);
        counts.ring++;
      }
    }
  }
  const st = dataPath('streetscape.json');
  if (existsSync(st)) {
    for (const a of JSON.parse(readFileSync(st, 'utf8')).areas || []) {
      if (!Array.isArray(a.r) || a.r.length < 3) continue;
      const xy = a.r.map(toXY);
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const [x, y] of xy) (x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y));
      areas.add({ xy, x0, y0, x1, y1 }, x0, y0, x1, y1);
      counts.areas++;
    }
  }
  const dist = (x, y, s) => {
    const dx = s.b[0] - s.a[0];
    const dy = s.b[1] - s.a[1];
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / l2));
    return Math.hypot(x - (s.a[0] + t * dx), y - (s.a[1] + t * dy));
  };
  const inPoly = (x, y, xy) => {
    let c = false;
    for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
      const [ax, ay] = xy[i];
      const [bx, by] = xy[j];
      if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) c = !c;
    }
    return c;
  };
  const cellsIn = (g, x0, y0, x1, y1) => {
    const seen = new Set();
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let y = Math.floor(y0 / CELL); y <= Math.floor(y1 / CELL); y++) for (const s of g.cells.get(`${x},${y}`) || []) seen.add(s);
    return [...seen];
  };
  return {
    counts,
    // The corridors in a box as polygons (metres): a quad per street segment
    // and an octagon on each of its ends (so a bend leaves no gap), plus the
    // pedestrian areas. For remainderRings(), which cuts them out of an outline.
    blockers(x0, y0, x1, y1) {
      const out = [];
      for (const s of cellsIn(roads, x0, y0, x1, y1)) {
        const dx = s.b[0] - s.a[0];
        const dy = s.b[1] - s.a[1];
        const l = Math.hypot(dx, dy) || 1;
        const nx = (-dy / l) * s.half;
        const ny = (dx / l) * s.half;
        out.push([[s.a[0] + nx, s.a[1] + ny], [s.b[0] + nx, s.b[1] + ny], [s.b[0] - nx, s.b[1] - ny], [s.a[0] - nx, s.a[1] - ny]]);
        for (const p of [s.a, s.b]) out.push(Array.from({ length: 8 }, (_, k) => [p[0] + s.half * Math.cos((k * Math.PI) / 4), p[1] + s.half * Math.sin((k * Math.PI) / 4)]));
      }
      for (const a of cellsIn(areas, x0, y0, x1, y1)) out.push(a.xy);
      return out;
    },
    // vehicleOnly: a pedestrian way (highway=pedestrian) is no carriageway (the seasonal dressing may stand on it)
    carriage(x, y, vehicleOnly = false) {
      for (const s of roads.at(x, y) || []) if (!(vehicleOnly && s.foot) && dist(x, y, s) <= s.half) return s;
      return null;
    },
    area(x, y) {
      for (const a of areas.at(x, y) || []) if (x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1 && inPoly(x, y, a.xy)) return true;
      return false;
    },
  };
}

// Samples of a ring (metres) on a `step` lattice: { area, road, ped, street }
// area m2 of the ring, road m2 on a carriageway, ped m2 on a pedestrian area
// (not counted twice), street the label of the street it covers most.
export function overlapOf(mask, xy, step = 1, { vehicleOnly = false } = {}) {
  const n = xy.length;
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [x, y] of xy) (x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y));
  let tot = 0;
  let road = 0;
  let ped = 0;
  const by = new Map();
  for (let y = Math.ceil(y0 / step) * step + step / 2; y <= y1; y += step) {
    const xs = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = xy[i];
      const [bx, bY] = xy[j];
      if (ay > y !== bY > y) xs.push(ax + ((y - ay) / (bY - ay)) * (bx - ax));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k] / step) * step + step / 2; x <= xs[k + 1]; x += step) {
        tot++;
        const s = mask.carriage(x, y, vehicleOnly);
        if (s) {
          road++;
          by.set(s.label, (by.get(s.label) || 0) + 1);
        } else if (mask.area(x, y)) ped++;
      }
    }
  }
  const q = step * step;
  const street = [...by.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  return { area: tot * q, road: road * q, ped: ped * q, street };
}

// The rule (one place, so the build and the check agree): a building is "on
// the street" when a carriageway takes at least 15 m2 and 15 % of it, or at
// least 60 m2. A pedestrian area counts the same for a building that is not
// OSM (an OSM building may stand in a square: a kiosk, a pavilion).
export const ON_STREET = { minM2: 15, share: 0.15, bigM2: 60 };

// The outline without its street: null when it is not on one (keep it), else
// the rings (metres) that stand clear of every carriageway and pedestrian
// area, with 0.5 m of kerb; [] when nothing is left. Pieces under `minArea`
// or narrower than 3 m go. Pure given the mask.
export function clipOutOfStreets(mask, xy, { minArea = 30 } = {}) {
  if (!onStreet(overlapOf(mask, xy))) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of xy) (x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y));
  const blockers = mask.blockers(x0 - 4, y0 - 4, x1 + 4, y1 + 4);
  return remainderRings(xy, blockers, { cell: 0.5, margin: 0.5, open: 1.5, minArea, tol: 0.8, snap: 1 });
}
export function onStreet(o, { osm = false } = {}) {
  const m2 = o.road + (osm ? 0 : o.ped);
  return m2 >= ON_STREET.bigM2 || (m2 >= ON_STREET.minM2 && m2 >= ON_STREET.share * o.area);
}
