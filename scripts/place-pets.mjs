// Phase 6 pet placement (docs/specs/play-mobile-v3-phase-6.md, Placement).
//
//   node scripts/place-pets.mjs            compute the 20 final points from SEEDS, print the
//                                          table, write docs/evidence/play-mobile-v3/phase-6-placement.json
//   node scripts/place-pets.mjs --check    read data/pets.json, run rules P1-P9 on every `at`,
//                                          print the failures, exit 1 on any (no file is written)
//
// This script writes the evidence file only. It never writes data/pets.json: the builder copies `at`
// and `yaw_deg` from the evidence into data/pets.json, and scripts/pets.test.mjs pins the two equal.
//
// The module is also the library of rules E6 and E7 of petsErrors: scripts/check-play3.mjs
// imports { loadWorld, residentErrors } and never re-implements a distance. Pure node: no three.js, no DOM.
//
// Geometry. Metres on the scene plane around the origin of data/roads.json (x east, z south),
// the projection of src/geo.js. A resident is a HOME CIRCLE: the centre `at` and the radius
// `home_m` (a pet that ambles reaches every point of it). Every rule below tests the WHOLE
// circle, exactly: a clearance is the distance from the centre to the thing, minus the radius.
// Phase 6 pets do not move; the circle is the contract of Phase 7, which lets a pet amble inside it.
//
// What this is not: it is a geometry proxy for walk.free, standAt().roofed and the drawn road.
// It reads the same files the scene reads, but it does not run the scene. Gate 4 of the spec
// asserts walk.free, roofed and the y of every resident in a browser.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CLASS, footWidthM } from '../src/road-network.js';
import { propAt } from '../src/dressing-core.js';
import { PEOPLE } from '../src/street-missions-data.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));

// ------------------------------------------------------------------ the rules (metres)
export const RULES = {
  BODY_M: 0.5,          // P1  every sample is at least this far from a solid outline (walk BODY 0.3 m + the pet)
  ROAD_M: 1.0,          // P2  every sample is at least drawn half width + this from a carriageway centreline
  PERSON_M: 12,         // P3  circle edge to a mission person
  FIND_M: 6,            // P4  circle edge to a festas find
  DRESS_GAP_M: 1.5,     // P5  circle edge to the extent of every solid prop of every set, on or off
  PET_GAP_M: 4,         // P6  edge to edge between two home circles
  START_M: 3,           // P7  circle edge to the walk start
  AREA_M: 900,          // P8  centre + radius inside this distance of ms_centre (lane radius of the phone tier is 1 000 m)
  STREET_M: 10,         // P9  the centre is at most this far from a foot, pedestrian or car-free street line
};

// Solids that the script cannot see but a browser run found (Gate 4 of the spec). An entry is a square
// or a circle that joins the solid outlines before any rule runs, so the search moves the pet and
// `--check` and check-play3 fail a pet inside it. Add an entry, rerun the script, commit the evidence
// and data/pets.json together. Shape: { id, at: [lat, lon], half: metres } (square) or { id, at, r: metres }
// (circle), plus `why`. Today it holds the squares of the browser scan below.
// Found in the browser (Gate 4 step 3): standAt().roofed is true under tree canopies, arcades and porches, and
// walk.free is false at parts of the Theatro Circo; the script cannot see either. The cells come from a 1 m scan
// around the seeds of Farrusco, Bolacha, Lua, Pipoca and Salsicha; the squares over-cover them (an over-cover only
// removes candidate points). Rows: [lat, lon, half in metres].
const BROWSER_CELLS = [
  [41.550924, -8.426422, 8.5], [41.550924, -8.426218, 8.5], [41.550924, -8.426014, 8.5], [41.55077, -8.426014, 8.5], [41.550617, -8.426014, 8.5],
  [41.551539, -8.423769, 8.5], [41.551539, -8.423565, 8.5], [41.551385, -8.423565, 8.5], [41.551385, -8.423361, 8.5], [41.551232, -8.423361, 8.5],
  [41.551693, -8.420504, 8.5], [41.550852, -8.426158, 5.5], [41.550752, -8.426158, 5.5], [41.551648, -8.423781, 5.5], [41.551648, -8.423649, 5.5],
  [41.551449, -8.423649, 5.5], [41.551349, -8.423649, 5.5], [41.551449, -8.423517, 5.5], [41.551349, -8.423517, 5.5], [41.55125, -8.423517, 5.5],
  [41.551648, -8.423121, 5.5], [41.551548, -8.423121, 5.5], [41.551747, -8.421008, 5.5], [41.551747, -8.420876, 5.5], [41.551747, -8.420744, 5.5],
  [41.551747, -8.420612, 5.5], [41.551747, -8.42048, 5.5], [41.551349, -8.420348, 5.5], [41.551648, -8.420084, 5.5], [41.551349, -8.420084, 5.5],
  [41.551648, -8.419952, 5.5], [41.550707, -8.426086, 3.5], [41.550644, -8.426086, 3.5], [41.551467, -8.423733, 3.5], [41.551277, -8.423565, 3.5],
  [41.551467, -8.423481, 3.5], [41.551593, -8.422977, 3.5], [41.549251, -8.422809, 3.5], [41.551593, -8.421044, 3.5], [41.551403, -8.42096, 3.5],
  [41.55172, -8.420372, 3.5], [41.55172, -8.420288, 3.5], [41.551657, -8.420288, 3.5], [41.55134, -8.420204, 3.5], [41.55172, -8.420036, 3.5],
  [41.551403, -8.420036, 3.5], [41.551403, -8.419952, 3.5], [41.550671, -8.426122, 2.5], [41.55144, -8.423721, 2.5], [41.55162, -8.423181, 2.5],
  [41.551575, -8.423181, 2.5], [41.549224, -8.422761, 2.5], [41.551575, -8.42102, 2.5], [41.551394, -8.42102, 2.5], [41.551575, -8.42096, 2.5],
  [41.551349, -8.42048, 2.5], [41.551711, -8.42024, 2.5], [41.551666, -8.42024, 2.5], [41.551394, -8.42024, 2.5], [41.551349, -8.42024, 2.5],
  [41.551711, -8.42012, 2.5], [41.551711, -8.42, 2.5], [41.551349, -8.42, 2.5], [41.550626, -8.426278, 1.5], [41.550544, -8.426242, 1.5],
  [41.550571, -8.426206, 1.5], [41.550571, -8.426134, 1.5], [41.550626, -8.425594, 1.5], [41.550626, -8.425558, 1.5], [41.550626, -8.425522, 1.5],
  [41.551385, -8.422929, 1.5], [41.549242, -8.422749, 1.5], [41.549432, -8.422677, 1.5], [41.549405, -8.422677, 1.5], [41.549432, -8.422641, 1.5],
  [41.549405, -8.422641, 1.5], [41.54954, -8.422389, 1.5], [41.549757, -8.422281, 1.5], [41.551412, -8.42102, 1.5], [41.551602, -8.420984, 1.5],
  [41.551358, -8.420516, 1.5], [41.551358, -8.420444, 1.5], [41.551684, -8.420408, 1.5], [41.551684, -8.420372, 1.5], [41.551385, -8.420192, 1.5],
  [41.551711, -8.419976, 1.5], [41.551358, -8.419976, 1.5], [41.550716, -8.426338, 0.5], [41.550707, -8.42635, 0.5], [41.550626, -8.425834, 0.5],
  [41.550562, -8.42623, 0.5], [41.550562, -8.42617, 0.5], [41.550562, -8.426158, 0.5], [41.550553, -8.426266, 0.5], [41.550553, -8.426218, 0.5],
  [41.551638, -8.423541, 0.5], [41.551629, -8.423445, 0.5], [41.55162, -8.423445, 0.5], [41.551494, -8.423145, 0.5], [41.551494, -8.423037, 0.5],
  [41.551485, -8.423385, 0.5], [41.55143, -8.423253, 0.5], [41.55143, -8.423241, 0.5], [41.551421, -8.423241, 0.5], [41.551295, -8.423145, 0.5],
  [41.551295, -8.423037, 0.5], [41.55125, -8.423217, 0.5], [41.551241, -8.423217, 0.5], [41.551114, -8.423145, 0.5], [41.551087, -8.423121, 0.5],
  [41.551042, -8.423241, 0.5], [41.550987, -8.422917, 0.5], [41.550978, -8.423697, 0.5], [41.551846, -8.420756, 0.5], [41.551846, -8.420132, 0.5],
  [41.551729, -8.420204, 0.5], [41.551711, -8.419952, 0.5], [41.551702, -8.419952, 0.5], [41.551684, -8.420348, 0.5], [41.551376, -8.420864, 0.5],
  [41.551376, -8.420852, 0.5], [41.551367, -8.419952, 0.5], [41.551358, -8.419952, 0.5], [41.551349, -8.420624, 0.5], [41.551349, -8.420612, 0.5],
  [41.551349, -8.4206, 0.5], [41.551349, -8.420588, 0.5], [41.55143, -8.421008, 0.5], [41.549739, -8.422281, 0.5], [41.549558, -8.422365, 0.5],
  [41.549558, -8.422353, 0.5], [41.549549, -8.422365, 0.5], [41.54954, -8.422233, 0.5], [41.549531, -8.422425, 0.5], [41.549531, -8.422413, 0.5],
  [41.549522, -8.422449, 0.5], [41.549513, -8.422473, 0.5], [41.549504, -8.422497, 0.5], [41.549495, -8.422521, 0.5], [41.549423, -8.422617, 0.5],
  [41.54926, -8.422761, 0.5], [41.549224, -8.423085, 0.5], [41.549215, -8.422809, 0.5],
];
export const EXTRA_SOLIDS = BROWSER_CELLS.map(([la, lo, half], i) => ({ id: `browser-${i + 1}`, at: [la, lo], half, why: 'roofed or blocked in the browser, not seen by the script' }));

// ------------------------------------------------------------------ geometry
const LAT0 = 41.5503, LON0 = -8.42; // data/roads.json origin
const KX = Math.cos((LAT0 * Math.PI) / 180) * 111320;
export const toM = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * 110574];
export const toLL = (x, z) => [LAT0 - z / 110574, LON0 + x / KX];

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  let t = L2 ? ((px - ax) * dx + (pz - az) * dz) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}
function inPoly(P, x, z) {
  let inside = false;
  for (let i = 0, j = P.n - 1; i < P.n; j = i++) {
    const ax = P.x[i], az = P.z[i], bx = P.x[j], bz = P.z[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
const polyOf = (pts, id) => {
  const x = pts.map((p) => p[0]), z = pts.map((p) => p[1]);
  return { id, n: pts.length, x, z, x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) };
};
function polyDist(P, x, z) {
  if (inPoly(P, x, z)) return 0;
  let d = Infinity;
  for (let i = 0, j = P.n - 1; i < P.n; j = i++) d = Math.min(d, segDist(x, z, P.x[i], P.z[i], P.x[j], P.z[j]));
  return d;
}

const CELL = 40;
class Grid {
  constructor() { this.m = new Map(); }
  add(item, x0, x1, z0, z1) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = i * 100003 + j;
        (this.m.get(k) || this.m.set(k, []).get(k)).push(item);
      }
    }
  }
  near(x, z, r) {
    const out = new Set();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const it of this.m.get(i * 100003 + j) || []) out.add(it);
    }
    return out;
  }
}

// ------------------------------------------------------------------ the world
export function loadWorld() {
  const cityDoc = readJson('cities/braga.json');
  const [mla, mlo] = cityDoc.ms_centre;
  const msC = toM(mla, mlo);
  const near = (x, z, r = 1400) => Math.hypot(x - msC[0], z - msC[1]) < r;
  const solids = new Grid(); // outlines the walker cannot enter
  const solidSrc = {};
  let nSolid = 0;
  const addSolid = (pts, src) => {
    if (pts.length < 3) return;
    const P = polyOf(pts, src);
    if (!near((P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2, 1600)) return;
    solids.add(P, P.x0 - 1, P.x1 + 1, P.z0 - 1, P.z1 + 1);
    solidSrc[src] = (solidSrc[src] || 0) + 1;
    nSolid++;
  };
  for (const f of ['buildings.json', 'buildings-ms.json', 'buildings-traced.json']) {
    for (const b of readJson(`data/${f}`).buildings) addSolid(b.p.map((q) => toM(q[0], q[1])), f);
  }
  // landmark outlines: an open landmark (square, avenue, garden, park) is walkable, its pools are not;
  // every other outline is solid. The Arco da Porta Nova is solid whole for a pet (the passage is roofed).
  const OPEN = new Set(cityDoc.walk_open_landmarks || []);
  const fp = readJson('data/footprints.json');
  for (const [id, f] of Object.entries(fp)) {
    if (OPEN.has(id)) {
      for (const p of f.parts || []) if (p.tag === 'water' && p.pts?.length > 2) addSolid(p.pts.map((q) => toM(q[0], q[1])), 'landmark-pool');
    } else if (f.outline?.length > 2) addSolid(f.outline.map((q) => toM(q[0], q[1])), 'landmark-outline');
  }
  // free-standing walls: a thin rectangle round each segment (src/walls.js)
  const W = readJson('data/walls.json');
  const o6 = [Math.round(W.origin.lat * 1e6), Math.round(W.origin.lon * 1e6)];
  for (const rec of W.walls) {
    const half = rec[2] / 10 / 2;
    let x = 0, y = 0;
    const P = [];
    for (let i = 3; i + 1 < rec.length; i += 2) { x += rec[i]; y += rec[i + 1]; P.push(toM((o6[0] + y) / 1e6, (o6[1] + x) / 1e6)); }
    for (let s = 1; s < P.length; s++) {
      const [ax, az] = P[s - 1], [bx, bz] = P[s], L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-6) continue;
      const nx = (bz - az) / L, nz = -(bx - ax) / L;
      addSolid([[ax + nx * half, az + nz * half], [bx + nx * half, bz + nz * half], [bx - nx * half, bz - nz * half], [ax - nx * half, az - nz * half]], 'wall');
    }
  }
  // structures: a square of the item's radius (src/structures.js)
  const ST = readJson('data/structures.json');
  const s6 = [Math.round(ST.origin.lat * 1e6), Math.round(ST.origin.lon * 1e6)];
  for (const [, dlat, dlon, , d10] of ST.items) {
    const [px, pz] = toM((s6[0] + dlat) / 1e6, (s6[1] + dlon) / 1e6), r = Math.max(d10 / 20, 0.3);
    addSolid([[px - r, pz - r], [px + r, pz - r], [px + r, pz + r], [px - r, pz + r]], 'structure');
  }
  // monuments (Fonte do Pelicano): basin circle 4.55 m with four 1.4 m lobes, 6.5 m covers it
  for (const m of cityDoc.monuments || []) {
    const [cx, cz] = toM(m.lat, m.lon);
    addSolid(Array.from({ length: 16 }, (_, i) => [cx + 6.5 * Math.cos((i / 16) * 2 * Math.PI), cz + 6.5 * Math.sin((i / 16) * 2 * Math.PI)]), 'monument');
  }
  // open water
  for (const a of readJson('data/nature.json').areas) {
    if (a.k !== 'water') continue;
    for (const ring of a.r.slice(0, 1)) addSolid(ring.map((q) => toM(q[0], q[1])), 'water');
  }
  // passages through houses: roofed ground, a corridor of the drawn width + 1 m
  const pass = readJson('data/passages.json').passages;
  for (const p of pass) {
    for (let i = 1; i < p.p.length; i++) {
      const [ax, az] = toM(p.p[i - 1][0], p.p[i - 1][1]), [bx, bz] = toM(p.p[i][0], p.p[i][1]);
      const L = Math.hypot(bx - ax, bz - az) || 1, h = (p.w || 3) / 2 + 1, nx = ((bz - az) / L) * h, nz = (-(bx - ax) / L) * h;
      addSolid([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]], 'passage');
    }
  }

  // street furniture the walker cannot pass (walk.js SOLID: a small square about each post, bench and tree).
  // Only the OSM points of data/streetscape.json are known here; the furniture that streetscape.js adds
  // at run time (square benches, lanterns every 20 m, café tables) is not, and Gate 4 checks it in a browser.
  const SS = readJson('data/streetscape.json');
  const FURN = [['trees', 0.3], ['lamps', 0.2], ['bollards', 0.15], ['benches', 0.45]];
  for (const [key, half] of FURN) {
    for (const q of SS[key]) {
      const [px, pz] = toM(q[0], q[1]);
      if (near(px, pz, 1300)) addSolid([[px - half, pz - half], [px + half, pz - half], [px + half, pz + half], [px - half, pz + half]], `furniture-${key}`);
    }
  }
  for (const row of SS.rows) {
    for (const q of row) {
      const [px, pz] = toM(q[0], q[1]);
      if (near(px, pz, 1300)) addSolid([[px - 0.3, pz - 0.3], [px + 0.3, pz - 0.3], [px + 0.3, pz + 0.3], [px - 0.3, pz + 0.3]], 'furniture-rows');
    }
  }

  for (const e of EXTRA_SOLIDS) {
    const [ex, ez] = toM(e.at[0], e.at[1]);
    if (e.half) addSolid([[ex - e.half, ez - e.half], [ex + e.half, ez - e.half], [ex + e.half, ez + e.half], [ex - e.half, ez + e.half]], 'extra');
    else addSolid(Array.from({ length: 16 }, (_, i) => [ex + e.r * Math.cos((i / 16) * 2 * Math.PI), ez + e.r * Math.sin((i / 16) * 2 * Math.PI)]), 'extra');
  }

  // roads: carriageways (with the drawn half width) and street lines (foot, pedestrian, car-free)
  const carFree = (cityDoc.traffic?.car_free || []).map(([la, lo, r]) => ({ c: toM(la, lo), r }));
  const inCarFree = (x, z) => carFree.some((q) => Math.hypot(x - q.c[0], z - q.c[1]) < q.r);
  const car = new Grid(), line = new Grid();
  const roads = readJson('data/roads.json');
  const wayId = new Map();
  let nCar = 0, nLine = 0;
  for (const f of roads.features) {
    if (f.kind === 'water' || f.kind === 'rail' || !Array.isArray(f.pts) || f.pts.length < 2 || f.t?.tu) continue;
    const t = f.t || {};
    const cls = CLASS[t.hw] || (f.kind === 'foot' ? CLASS.path : f.kind === 'minor' ? CLASS.residential : f.kind === 'secondary' ? CLASS.secondary : CLASS.primary);
    // the drawn width: the same arithmetic as road-network.js build()
    const ow = t.ow || 0;
    let total = t.ln || (ow ? cls.oneWay : cls.lanes);
    if (ow !== 1 && ow !== -1 && (t.lf || t.lb)) {
      const fwd = t.lf || Math.max(1, total - (t.lb || 0));
      total = fwd + (t.lb || Math.max(1, total - fwd));
    }
    let widthM = total * cls.laneM + cls.extraM;
    if (t.hw === 'pedestrian') widthM = 6;
    if (f.kind === 'foot') widthM = t.br ? (t.hw === 'steps' ? 2 : 3) : footWidthM(t);
    const P = f.pts.map((q) => toM(q[0], q[1]));
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i];
      if (!near((ax + bx) / 2, (az + bz) / 2, 1500)) continue;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const seg = { ax, az, bx, bz, half: widthM / 2, hw: t.hw || '', kind: f.kind, osm: f.osm };
      const box = [Math.min(ax, bx) - 12, Math.max(ax, bx) + 12, Math.min(az, bz) - 12, Math.max(az, bz) + 12];
      const isCar = (f.kind === 'primary' || f.kind === 'secondary' || f.kind === 'minor') && !cls.noCar && t.hw !== 'pedestrian' && t.hw !== 'living_street' && !inCarFree(mx, mz);
      if (isCar) { car.add(seg, ...box); nCar++; }
      // a street line a pet may stand by: a footway, path, steps (not service ways), a pedestrian way, or any way in a car-free zone
      if ((f.kind === 'foot' && t.hw !== 'service') || t.hw === 'pedestrian' || t.hw === 'living_street' || (f.kind === 'minor' && inCarFree(mx, mz))) { line.add(seg, ...box); nLine++; }
    }
    wayId.set(f.osm, widthM);
  }

  // dressing: every solid prop of every set, on or off (the extent as src/dressing-check.js: r, or half the diagonal)
  const dress = readJson('data/dressing.json');
  const props = [];
  for (const set of dress.sets || []) {
    for (const site of set.sites || []) {
      for (const p of site.props || []) {
        const ext = p.solid_r > 0 ? p.solid_r : Array.isArray(p.solid_wd) ? Math.hypot(p.solid_wd[0], p.solid_wd[1]) / 2 : 0;
        if (ext > 0) props.push({ id: `${site.id} ${p.kind}`, at: toM(...propAt(site, p, LAT0)), ext });
        // a two-anchor row (rule 19) is a second solid at B
        if (ext > 0 && p.dx2 != null) props.push({ id: `${site.id} ${p.kind} anchor B`, at: toM(...propAt(site, { dx: p.dx2, dz: p.dz2 }, LAT0)), ext });
      }
    }
  }
  const finds = [];
  for (const set of readJson('data/festas.json').sets || []) for (const f of set.finds || []) finds.push({ id: f.id, at: toM(f.at[0], f.at[1]) });
  const people = PEOPLE.map((p) => ({ id: p.id, at: toM(p.at[0], p.at[1]) }));
  const walkStart = toM(...cityDoc.walk_districts[0].start);
  // anchors: landmarks, dressing points, pois
  const anchors = {};
  for (const l of readJson('data/landmarks.json')) anchors[l.id] = toM(l.lat, l.lon);
  for (const p of dress.points || []) anchors[p.id] = toM(p.at[0], p.at[1]);
  for (const p of readJson('data/pois.json').pois) anchors[p.id] = toM(p.lat, p.lon);
  return { msC, near, solids, car, line, props, finds, people, walkStart, anchors, counts: { solids: nSolid, solidSrc, carSegs: nCar, lineSegs: nLine, props: props.length, finds: finds.length, people: people.length } };
}

// ------------------------------------------------------------------ the rules on one circle
// Edge clearances of a circle (centre x, z; radius r): the distance from the centre to the thing,
// minus r. Exact, no sampling: a circle is convex, so a pet that walks a chord of it never leaves it,
// and a wall 0.3 m thick cannot slip between sample points.
function minSolid(W, x, z, r, cap = 3) {
  let d = cap + r;
  for (const P of W.solids.near(x, z, cap + r)) {
    if (x < P.x0 - cap - r || x > P.x1 + cap + r || z < P.z0 - cap - r || z > P.z1 + cap + r) continue;
    d = Math.min(d, polyDist(P, x, z));
    if (d === 0) break;
  }
  return d - r;
}
function minRoad(W, x, z, r, cap = 8) {
  let d = cap + r;
  for (const s of W.car.near(x, z, cap + r + 8)) d = Math.min(d, segDist(x, z, s.ax, s.az, s.bx, s.bz) - s.half);
  return d - r;
}
function nearestLine(W, x, z, cap = 40) {
  let best = { d: cap, s: null, px: 0, pz: 0 };
  for (const s of W.line.near(x, z, cap)) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz;
    let t = L2 ? ((x - s.ax) * dx + (z - s.az) * dz) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = s.ax + t * dx, pz = s.az + t * dz, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, s, px, pz };
  }
  return best;
}
const ptDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Every clearance of one circle, as edge distances (metres). `others`: [{ id, x, z, r }].
export function measure(W, c, others = []) {
  const m = { solid: Infinity, road: Infinity, person: Infinity, find: Infinity, prop: Infinity, pet: Infinity, start: Infinity };
  m.solid = minSolid(W, c.x, c.z, c.r);
  m.road = minRoad(W, c.x, c.z, c.r);
  for (const p of W.people) m.person = Math.min(m.person, ptDist([c.x, c.z], p.at) - c.r);
  for (const f of W.finds) m.find = Math.min(m.find, ptDist([c.x, c.z], f.at) - c.r);
  for (const p of W.props) m.prop = Math.min(m.prop, ptDist([c.x, c.z], p.at) - c.r - p.ext);
  for (const o of others) m.pet = Math.min(m.pet, ptDist([c.x, c.z], [o.x, o.z]) - c.r - o.r);
  m.start = ptDist([c.x, c.z], W.walkStart) - c.r;
  m.area = ptDist([c.x, c.z], W.msC) + c.r;
  m.street = nearestLine(W, c.x, c.z).d;
  return m;
}
// the failed rules of a measurement
export function failures(m) {
  const f = [];
  if (m.solid < RULES.BODY_M) f.push(`P1 solid ${m.solid.toFixed(2)} m < ${RULES.BODY_M}`);
  if (m.road < RULES.ROAD_M) f.push(`P2 carriageway ${m.road.toFixed(2)} m < ${RULES.ROAD_M}`);
  if (m.person < RULES.PERSON_M) f.push(`P3 person ${m.person.toFixed(1)} m < ${RULES.PERSON_M}`);
  if (m.find < RULES.FIND_M) f.push(`P4 find ${m.find.toFixed(1)} m < ${RULES.FIND_M}`);
  if (m.prop < RULES.DRESS_GAP_M) f.push(`P5 prop ${m.prop.toFixed(1)} m < ${RULES.DRESS_GAP_M}`);
  if (m.pet < RULES.PET_GAP_M) f.push(`P6 pet ${m.pet.toFixed(1)} m < ${RULES.PET_GAP_M}`);
  if (m.start < RULES.START_M) f.push(`P7 start ${m.start.toFixed(1)} m < ${RULES.START_M}`);
  if (m.area > RULES.AREA_M) f.push(`P8 area ${m.area.toFixed(0)} m > ${RULES.AREA_M}`);
  if (m.street > RULES.STREET_M) f.push(`P9 street ${m.street.toFixed(1)} m > ${RULES.STREET_M}`);
  return f;
}

// ------------------------------------------------------------------ yaw
// face the nearest street line point
export function yawToward(W, x, z) {
  const n = nearestLine(W, x, z, 60);
  if (!n.s) return 0;
  const dx = n.px - x, dz = n.pz - z;
  if (Math.hypot(dx, dz) < 0.3) { // standing on the line: face along the street
    const ang = Math.atan2(n.s.bx - n.s.ax, -(n.s.bz - n.s.az));
    return Math.round(((ang * 180) / Math.PI + 360) % 360);
  }
  return Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360);
}

// ------------------------------------------------------------------ the seeds
// id, anchor id, metres east (dx) and SOUTH (dz; a negative dz is north), home_m, zone id
// The anchors Bom Jesus, Sameiro and Parque da Ponte lie 1 120 m to 4 900 m from ms_centre, outside the
// 1 000 m lane radius of the phone tier, so their five residents move into the centre (spec, Placement).
// Lua (a cat) no longer perches on an OSM bench: on the phone tier streetscape.js draws no bench (its KEEP set is
// tall, lantern, table, umbrella), so a cat on a bench would sit on nothing. She sits on the ground by the avenue.
export const SEEDS = [
  ['tareco', 'arco-porta-nova', 8, 3, 1.5, 'arco'],
  ['mimi', 'arco-porta-nova', 91, 14, 1.0, 'dds'],
  ['farrusco', 'rua-do-souto', -45, 0, 3, 'souto'],
  ['nata', 'rua-do-souto', 35, 0, 1.0, 'souto'],
  ['riscas', 'se-braga', 0, -25, 2, 'se'],
  ['pantufa', 'santa-barbara', -2.9, -3.6, 1, 'santa-barbara'],
  ['bolacha', 'n1250319473', 0, 8, 3, 'republica'],
  ['lua', 'avenida-central', 34, -1, 1.0, 'avenida'],
  ['tigre', 'campo-da-vinha', 15, 10, 3, 'vinha'],
  ['mel', 'torre-menagem', 10, 30, 2, 'torre'],
  ['piloto', 'n1242340936', -10, 6, 3, 'souto'],
  ['bolinha', 'arco-porta-nova', -6, -8, 2, 'arco'],
  ['fiel', 'se-braga', -25, 0, 2, 'se'],
  ['estrela', 'santa-barbara', -4.3, 5, 1, 'santa-barbara'],
  ['pipoca', 'avenida-central', 18, -12, 5, 'avenida'],
  ['bobi', 'praca-republica', -12, 14, 2, 'republica'],
  ['faisca', 'praca-municipal', -20, -12, 5, 'municipio'],
  ['salsicha', 'theatro-circo', -10, 14, 3, 'theatro-circo'],
  ['max', 'santa-cruz', -8, -22, 3, 'santa-cruz'],
  ['trovao', 'coimbras', 12, 18, 2, 'coimbras'],
];

// ------------------------------------------------------------------ compute
const R1 = (n) => Math.round(n * 10) / 10;
export function placeAll(W, seeds = SEEDS) {
  const placed = [];
  for (const [id, anchor, dx, dz, home, zone] of seeds) {
    const a = W.anchors[anchor];
    if (!a) throw new Error(`${id}: anchor ${anchor} not found`);
    const sx = a[0] + dx, sz = a[1] + dz;
    const r = home;
    const others = placed.filter((p) => !p.failed).map((p) => ({ id: p.id, x: p.x, z: p.z, r: p.r }));
    let best = null;
    const consider = (x0, z0) => {
      // test the point the data will hold: lat and lon rounded to 6 places (0.1 m), converted back
      const [la, lo] = toLL(x0, z0);
      const [x, z] = toM(Math.round(la * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6);
      const m = measure(W, { x, z, r }, others);
      if (failures(m).length) return;
      const cost = Math.hypot(x - sx, z - sz) + 0.5 * Math.max(0, m.street - 4);
      if (!best || cost < best.cost - 1e-9) best = { x, z, cost, m };
    };
    for (let ox = -45; ox <= 45; ox += 1) {
      for (let oz = -45; oz <= 45; oz += 1) {
        if (Math.hypot(ox, oz) > 45) continue;
        consider(Math.round(sx + ox), Math.round(sz + oz));
      }
    }
    if (!best) { placed.push({ id, anchor, dx, dz, failed: true, r, zone }); continue; }
    const yaw = yawToward(W, best.x, best.z);
    const [lat, lon] = toLL(best.x, best.z);
    placed.push({
      id, zone, anchor, dx, dz, home_m: home, r, x: best.x, z: best.z,
      at: [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6], yaw_deg: yaw,
      moved_m: R1(Math.hypot(best.x - sx, best.z - sz)), m: best.m,
    });
  }
  return placed;
}

// Every clearance of every resident of a residents array (`at: [lat, lon]`, `home_m`), each against ALL the others.
// This is the table the spec prints; `m.pet` here is the full-set value, not the placement-time one.
export function recheck(W, residents) {
  const circ = residents.map((p) => {
    const [x, z] = toM(p.at[0], p.at[1]);
    return { id: p.id, x, z, r: p.home_m };
  });
  return circ.map((c) => ({ id: c.id, m: measure(W, c, circ.filter((o) => o.id !== c.id)) }));
}

// the rules on a residents array of data/pets.json; [] when all pass
export function residentErrors(W, residents) {
  const errs = [];
  for (const { id, m } of recheck(W, residents)) for (const f of failures(m)) errs.push(`${id}: ${f}`);
  return errs;
}

// ------------------------------------------------------------------ main
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const W = loadWorld();
  console.log(`world: ${JSON.stringify(W.counts)}`);
  if (process.argv.includes('--check')) {
    const doc = readJson('data/pets.json');
    const errs = residentErrors(W, doc.residents);
    for (const e of errs) console.error(`ERROR pets placement: ${e}`);
    console.log(errs.length ? `FAIL ${errs.length} placement error(s)` : `ok  ${doc.residents.length} residents pass P1-P9`);
    process.exit(errs.length ? 1 : 0);
  }
  const placed = placeAll(W);
  const f = (v, w = 6) => (Number.isFinite(v) ? R1(v).toFixed(1) : '-').padStart(w);
  const cols = (m) => `${f(m.solid)}${f(m.road)}${f(m.person)}${f(m.find)}${f(m.prop)}${f(m.pet)}${f(m.start)}${f(m.area, 7)}${f(m.street, 7)}`;
  console.log('table 1: the final points; clearances at placement time (each pet against the pets placed before it only)');
  console.log('id         zone           x_m     z_m    lat        lon         yaw home  moved  solid road  person find  prop   pet    start  area street');
  for (const p of placed) {
    if (p.failed) { console.log(`${p.id.padEnd(10)} FAILED (anchor ${p.anchor} ${p.dx},${p.dz}): no feasible point within 45 m`); continue; }
    console.log(`${p.id.padEnd(10)} ${p.zone.padEnd(13)} ${f(p.x, 7)} ${f(p.z, 7)}  ${p.at[0].toFixed(6)} ${p.at[1].toFixed(6)} ${String(p.yaw_deg).padStart(4)} ${f(p.home_m, 4)} ${f(p.moved_m, 6)}${cols(p.m)}`);
  }
  const failed = placed.filter((p) => p.failed);
  // the final cross-check: the same rules on the finished set, each pet against ALL the others (the table of the spec)
  const asDoc = placed.filter((p) => !p.failed).map((p) => ({ id: p.id, at: p.at, home_m: p.home_m }));
  const re = recheck(W, asDoc);
  console.log('');
  console.log('table 2: the recheck of the finished set (each pet against all the others); this is the clearance table of the spec');
  console.log('id         solid road  person find  prop   pet    start  area street');
  for (const { id, m } of re) console.log(`${id.padEnd(10)} ${cols(m)}`);
  const errs = residentErrors(W, asDoc);
  for (const e of errs) console.error(`ERROR recheck: ${e}`);
  // crowd lanes follow the street lines: a pet whose centre lies within 1 m of one is walked through by the crowd (spec, risk)
  const onLane = re.filter(({ m }) => m.street <= 1.0).map(({ id }) => id);
  console.log(`${placed.length - failed.length} of ${placed.length} placed; recheck of the finished set: ${errs.length} error(s); ${onLane.length} of ${re.length} within 1.0 m of a street line: ${onLane.join(' ')}`);
  const out = resolve(ROOT, 'docs/evidence/play-mobile-v3/phase-6-placement.json');
  mkdirSync(dirname(out), { recursive: true });
  // floats rounded to 3 places, so a rerun on another platform leaves the file unchanged
  // (`at` keeps its 6 places: it is the data)
  const R3 = (n) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null);
  const slim = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, R3(v)]));
  writeFileSync(out, JSON.stringify({
    about: 'node scripts/place-pets.mjs; rules in RULES; metres on the scene plane, x east, z south; edge distances; `residents[].m` is the placement-time clearance, `recheck[].m` the full-set one',
    rules: RULES, world: W.counts,
    residents: placed.map((p) => (p.m ? { ...p, x: R3(p.x), z: R3(p.z), m: slim(p.m) } : p)), failed: failed.map((p) => p.id),
    recheck: re.map(({ id, m }) => ({ id, m: slim(m) })), recheck_errors: errs, lane_within_1m: onLane,
  }, null, 1) + '\n');
  console.log(`wrote ${out.slice(ROOT.length + 1)}`);
  process.exit(failed.length || errs.length ? 1 : 0);
}
