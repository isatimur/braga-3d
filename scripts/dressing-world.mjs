// The world that rules 16-18 of src/dressing-check.js test a solid prop
// against. Everything is in metres on the plane of the app (src/geo.js
// project: x east, y north, 110574 m per degree of latitude), the plane the
// dressing places its props on.
//   carriageways  scripts/road-overlap.mjs, the mask the building checks use
//                 (it works on scripts/geo-lib.mjs toXY, so a ring is turned
//                 into [lat, lon] and from there into that frame)
//   trees         every trunk the landmark models draw (their builders run as
//                 in the app, src/fit.js; a spy on Kit.cyl records each
//                 'trunk' cylinder), plus data/streetscape.json trees and rows
//                 (the source of the street trees of src/streetscape.js)
//   outlines      data/buildings.json, data/buildings-ms.json, the solid
//                 parts of data/footprints.json, the monuments of
//                 cities/braga.json (fountain, church front) and data/walls.json
// The scattered trees of parks and woods (src/nature.js, drawn at run time
// from a seed) are in no file and are not tested here.
// Node 22; three.js comes from node_modules.
import { readFileSync, existsSync } from 'node:fs';
import { toXY as toRoadXY, dataPath, ORIGIN, CITY } from './geo-lib.mjs';
import { loadRoadMask, overlapOf } from './road-overlap.mjs';
import { createProjection } from '../src/geo.js';
import { fitLandmark, setDims } from '../src/fit.js';
import { loadCityModels, buildMonument } from '../src/models.js';
import { Kit } from '../src/models/kit.js';
import { GREEN_KINDS } from '../src/dressing-check.js';

const TREE_ROW_STEP_M = 7;
const SOLID_PARTS = new Set(['church', 'building', 'tower', 'gate', 'ruins', 'stand', 'monument', 'funicular', 'water']);
const M_LAT = 110574, M_LON = 111320;
const KX = Math.cos((ORIGIN.lat * Math.PI) / 180) * M_LON;
const read = (f) => (existsSync(dataPath(f)) ? JSON.parse(readFileSync(dataPath(f), 'utf8')) : null);

// [lat, lon] -> [x east, y north] metres on the plane of the app, and back
export const toPlane = ([lat, lon]) => [(lon - ORIGIN.lon) * KX, (lat - ORIGIN.lat) * M_LAT];
export const fromPlane = ([x, y]) => [ORIGIN.lat + y / M_LAT, ORIGIN.lon + x / KX];

// every tree trunk the landmark models draw: [[x, y]] metres on the plane
async function modelTrunks() {
  const landmarks = read('landmarks.json'), roads = read('roads.json'), footprints = read('footprints.json'), terrain = read('terrain.json');
  if (!landmarks || !roads || !footprints || !terrain) return [];
  setDims(read('dimensions.json') || {});
  await loadCityModels(CITY.id);
  const proj = createProjection(roads.origin, roads.bbox, landmarks, terrain);
  const out = [];
  let local = null; // the trunks of the landmark being built, in its local metres
  const cyl = Kit.prototype.cyl;
  Kit.prototype.cyl = function spy(rTop, rBot, h, seg, color, x = 0, y = 0, z = 0, o = {}) {
    if (color === 'trunk' && local) {
      const e = this.top().elements; // column-major 4x4: the local point (x, y, z) on the model plane
      local.push([e[0] * x + e[4] * y + e[8] * z + e[12], e[2] * x + e[6] * y + e[10] * z + e[14]]);
    }
    return cyl.call(this, rTop, rBot, h, seg, color, x, y, z, o);
  };
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const l of landmarks) {
      local = [];
      const f = fitLandmark(l, { project: proj.project, rawAt: proj.terrain.rawAt, footprints });
      for (const [x, z] of local) {
        const [wx, wz] = f.frame.toWorldM(x, z); // metres: x east, z south
        out.push([wx, -wz]);
      }
      local = null;
    }
  } finally {
    Kit.prototype.cyl = cyl;
    console.warn = warn;
  }
  return out;
}

export async function loadDressingWorld() {
  const mask = loadRoadMask();
  const ss = read('streetscape.json') || {};
  const trees = (ss.trees || []).map(toPlane);
  for (const row of ss.rows || []) {
    const pts = row.map(toPlane);
    for (let i = 0; i < pts.length - 1; i++) {
      const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) || 1;
      for (let s = 0; s < L; s += TREE_ROW_STEP_M) trees.push([pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * s) / L, pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * s) / L]);
    }
  }
  trees.push(...(await modelTrunks()));
  const polys = [];
  (read('buildings.json')?.buildings || []).forEach((b, i) => polys.push({ id: `osm#${i}`, xy: b.p.map(toPlane) }));
  (read('buildings-ms.json')?.buildings || []).forEach((b, i) => polys.push({ id: `ms#${i}`, xy: b.p.map(toPlane) }));
  // a landmark outline of a square, avenue or garden is open ground, so only its solid parts count
  for (const [id, f] of Object.entries(read('footprints.json') || {})) {
    if (Array.isArray(f.parts) && f.parts.length) {
      f.parts.forEach((p, i) => { if (SOLID_PARTS.has(p.tag) && p.pts?.length >= 3) polys.push({ id: `landmark ${id} ${p.tag}#${i}`, xy: p.pts.map(toPlane) }); });
    } else if (Array.isArray(f.outline) && f.outline.length >= 3) polys.push({ id: `landmark ${id}`, xy: f.outline.map(toPlane) });
  }
  // the small modelled monuments (cities/braga.json monuments: the Fonte do Pelicano, São Vicente) by their plans
  for (const m of CITY.monuments || []) {
    const b = buildMonument(m.model || m.id);
    if (!b || b.outline.length < 3) continue;
    const c = toPlane([m.lat, m.lon]);
    polys.push({ id: `monument ${m.id}`, xy: b.outline.map(([x, z]) => [c[0] + x, c[1] - z]) }); // model +x east, +z south
  }
  // the walls (data/walls.json): a thin rectangle round every segment, as src/walls.js draws them
  const walls = read('walls.json');
  if (walls?.walls?.length) {
    const o6 = [Math.round(walls.origin.lat * 1e6), Math.round(walls.origin.lon * 1e6)];
    walls.walls.forEach((rec, wi) => {
      const half = rec[2] / 10 / 2;
      const pts = [];
      let x = 0, y = 0;
      for (let i = 3; i + 1 < rec.length; i += 2) { x += rec[i]; y += rec[i + 1]; pts.push(toPlane([(o6[0] + y) / 1e6, (o6[1] + x) / 1e6])); }
      for (let s = 1; s < pts.length; s++) {
        const a = pts[s - 1], b = pts[s], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 1e-6) continue;
        const nx = -(b[1] - a[1]) / L * half, ny = (b[0] - a[0]) / L * half;
        polys.push({ id: `wall#${wi}`, xy: [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]] });
      }
    });
  }
  // rule 20: the OSM grass, garden, park and flowerbed areas of data/nature.json (one polygon per ring, `area` its id)
  const green = [];
  (read('nature.json')?.areas || []).forEach((a, ai) => {
    if (!GREEN_KINDS.includes(a.k)) return;
    for (const ring of a.r || []) {
      const xy = ring.map(toPlane);
      const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
      green.push({ area: ai, id: a.id, kind: a.k, xy, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
    }
  });
  return { toXY: toPlane, green, overlap: (ring) => overlapOf(mask, ring.map((p) => toRoadXY(fromPlane(p))), 1, { vehicleOnly: true }), trees, polys, mask };
}
