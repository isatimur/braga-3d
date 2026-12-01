// Phase 6 pet placement (docs/specs/play-mobile-v3-phase-6.md, Placement).
//
//   node scripts/place-pets.mjs            compute the 20 final points from SEEDS, print the
//                                          table, write docs/evidence/play-mobile-v3/phase-6-placement.json
//   node scripts/place-pets.mjs --check    read data/pets.json, run rules P1-P10 on every `at`,
//                                          print the failures, exit 1 on any (no file is written)
//
// The module is also the library of rules E6-E8 and E11 of petsErrors: scripts/check-play3.mjs
// imports { loadWorld, residentErrors } and never re-implements a distance. Pure node: no three.js, no DOM.
//
// Geometry. Metres on the scene plane around the origin of data/roads.json (x east, z south),
// the projection of src/geo.js. A resident is a HOME CIRCLE: the centre `at` and the radius
// `home_m` (a pet that ambles reaches every point of it). Every rule below tests the WHOLE
// circle, exactly: a clearance is the distance from the centre to the thing, minus the radius.
// A perched pet (perch_m > 0) never ambles: its circle is the 0.4 m of its seat.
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
  PERCH_BENCH_M: 0.4,   // P10 a perched pet sits on an OSM bench: the seat top is 0.40 m (streetscape.js bench())
  PERCH_R: 0.4,         // the circle of a perched pet
};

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
      }
    }
  }
  const finds = [];
  for (const set of readJson('data/festas.json').sets || []) for (const f of set.finds || []) finds.push({ id: f.id, at: toM(f.at[0], f.at[1]) });
  const people = PEOPLE.map((p) => ({ id: p.id, at: toM(p.at[0], p.at[1]) }));
  const walkStart = toM(...cityDoc.walk_districts[0].start);
  // benches: OSM points, direction q[2] = degrees from north the sitter looks (src/streetscape.js)
  const benches = readJson('data/streetscape.json').benches.map((q, i) => ({ i, at: toM(q[0], q[1]), dir: q.length > 2 ? q[2] : null })).filter((b) => near(b.at[0], b.at[1], 1100));
  // anchors: landmarks, dressing points, pois
  const anchors = {};
  for (const l of readJson('data/landmarks.json')) anchors[l.id] = toM(l.lat, l.lon);
  for (const p of dress.points || []) anchors[p.id] = toM(p.at[0], p.at[1]);
  for (const p of readJson('data/pois.json').pois) anchors[p.id] = toM(p.lat, p.lon);
  return { msC, near, solids, car, line, props, finds, people, walkStart, benches, anchors, counts: { solids: nSolid, solidSrc, carSegs: nCar, lineSegs: nLine, benches: benches.length, props: props.length, finds: finds.length, people: people.length } };
}

// ------------------------------------------------------------------ the rules on one circle
// Edge clearances of a circle (centre x, z; radius r): the distance from the centre to the thing,
// minus r. Exact, no sampling: a circle is convex, so a pet that walks a chord of it never leaves it,
// and a wall 0.3 m thick cannot slip between sample points.
function minSolid(W, x, z, r, cap = 3, skipBenches = false) {
  let d = cap + r;
  for (const P of W.solids.near(x, z, cap + r)) {
    if (x < P.x0 - cap - r || x > P.x1 + cap + r || z < P.z0 - cap - r || z > P.z1 + cap + r) continue;
    if (skipBenches && P.id === 'furniture-benches') continue; // a perched pet sits on one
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
export function failures(m, perched) {
  const f = [];
  if (!perched && m.solid < RULES.BODY_M) f.push(`P1 solid ${m.solid.toFixed(2)} m < ${RULES.BODY_M}`);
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
// face the nearest street line point; a bench gives its own direction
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
// id, anchor id, metres east (dx) and SOUTH (dz; a negative dz is north), home_m, perch 'bench' or 0, zone id
// The anchors Bom Jesus, Sameiro and Parque da Ponte lie 1 120 m to 4 900 m from ms_centre, outside the
// 1 000 m lane radius of the phone tier, so their five residents move into the centre (spec, Placement).
export const SEEDS = [
  ['tareco', 'arco-porta-nova', 8, 3, 1.5, 0, 'arco'],
  ['mimi', 'arco-porta-nova', 91, 14, 1.0, 0, 'dds'],
  ['farrusco', 'rua-do-souto', -45, 0, 3, 0, 'souto'],
  ['nata', 'rua-do-souto', 35, 0, 1.0, 0, 'souto'],
  ['riscas', 'se-braga', 0, -25, 2, 0, 'se'],
  ['pantufa', 'santa-barbara', -12, -10, 2, 0, 'santa-barbara'],
  ['bolacha', 'n1250319473', 0, 8, 3, 0, 'republica'],
  ['lua', 'avenida-central', 34, -1, 1.0, 'bench', 'avenida'],
  ['tigre', 'campo-da-vinha', 15, 10, 3, 0, 'vinha'],
  ['mel', 'torre-menagem', 10, 30, 2, 0, 'torre'],
  ['piloto', 'n1242340936', -10, 6, 3, 0, 'souto'],
  ['bolinha', 'arco-porta-nova', -6, -8, 2, 0, 'arco'],
  ['fiel', 'se-braga', -25, 0, 2, 0, 'se'],
  ['estrela', 'santa-barbara', 12, 12, 3, 0, 'santa-barbara'],
  ['pipoca', 'avenida-central', 18, -12, 5, 0, 'avenida'],
  ['bobi', 'praca-republica', -12, 14, 2, 0, 'republica'],
  ['faisca', 'praca-municipal', -20, -12, 5, 0, 'municipio'],
  ['salsicha', 'theatro-circo', -10, 14, 3, 0, 'theatro-circo'],
  ['max', 'santa-cruz', -8, -22, 3, 0, 'santa-cruz'],
  ['trovao', 'coimbras', 12, 18, 2, 0, 'coimbras'],
];

// ------------------------------------------------------------------ compute
const R1 = (n) => Math.round(n * 10) / 10;
export function placeAll(W, seeds = SEEDS) {
  const placed = [];
  for (const [id, anchor, dx, dz, home, perch, zone] of seeds) {
    const a = W.anchors[anchor];
    if (!a) throw new Error(`${id}: anchor ${anchor} not found`);
    const sx = a[0] + dx, sz = a[1] + dz;
    const perched = !!perch;
    const r = perched ? RULES.PERCH_R : home;
    const others = placed.filter((p) => !p.failed).map((p) => ({ id: p.id, x: p.x, z: p.z, r: p.r }));
    let best = null;
    const consider = (x0, z0, extra = {}) => {
      // test the point the data will hold: lat and lon rounded to 6 places (0.1 m), converted back
      const [la, lo] = toLL(x0, z0);
      const [x, z] = toM(Math.round(la * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6);
      const m = measure(W, { x, z, r }, others);
      if (failures(m, perched).length) return;
      const cost = Math.hypot(x - sx, z - sz) + 0.5 * Math.max(0, m.street - 4);
      if (!best || cost < best.cost - 1e-9) best = { x, z, cost, m, ...extra };
    };
    if (perched) {
      for (const b of W.benches) {
        if (Math.hypot(b.at[0] - sx, b.at[1] - sz) > 60 || minSolid(W, b.at[0], b.at[1], 0, 0.1, true) <= 0) continue;
        consider(b.at[0], b.at[1], { bench: b });
      }
    } else {
      for (let ox = -45; ox <= 45; ox += 1) {
        for (let oz = -45; oz <= 45; oz += 1) {
          if (Math.hypot(ox, oz) > 45) continue;
          consider(Math.round(sx + ox), Math.round(sz + oz));
        }
      }
    }
    if (!best) { placed.push({ id, anchor, dx, dz, failed: true, r, zone }); continue; }
    const yaw = perched && best.bench?.dir != null ? Math.round(best.bench.dir) % 360 : yawToward(W, best.x, best.z);
    const [lat, lon] = toLL(best.x, best.z);
    placed.push({
      id, zone, anchor, dx, dz, home_m: home, r, x: best.x, z: best.z,
      at: [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6], yaw_deg: yaw,
      perch_m: perched ? RULES.PERCH_BENCH_M : 0,
      support: perched ? { kind: 'osm-bench', index: best.bench.i, at: [R1(best.bench.at[0]), R1(best.bench.at[1])], dir: best.bench.dir } : null,
      moved_m: R1(Math.hypot(best.x - sx, best.z - sz)), m: best.m,
    });
  }
  return placed;
}

// the rules on a residents array of data/pets.json (`at: [lat, lon]`, `home_m`, `perch_m`); [] when all pass
export function residentErrors(W, residents) {
  const errs = [];
  const circ = residents.map((p) => {
    const [x, z] = toM(p.at[0], p.at[1]);
    return { id: p.id, x, z, r: p.perch_m > 0 ? RULES.PERCH_R : p.home_m, perched: p.perch_m > 0, perch: p.perch_m };
  });
  for (const c of circ) {
    const m = measure(W, c, circ.filter((o) => o.id !== c.id));
    for (const f of failures(m, c.perched)) errs.push(`${c.id}: ${f}`);
    if (c.perched) {
      const b = W.benches.find((bb) => Math.hypot(bb.at[0] - c.x, bb.at[1] - c.z) < 0.3);
      if (!b) errs.push(`${c.id}: P10 no OSM bench within 0.3 m of a perched pet`);
      else if (Math.abs(c.perch - RULES.PERCH_BENCH_M) > 0.02) errs.push(`${c.id}: P10 perch_m ${c.perch} is not the bench seat ${RULES.PERCH_BENCH_M}`);
    }
  }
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
    console.log(errs.length ? `FAIL ${errs.length} placement error(s)` : `ok  ${doc.residents.length} residents pass P1-P10`);
    process.exit(errs.length ? 1 : 0);
  }
  const placed = placeAll(W);
  const hdr = 'id         zone           x_m     z_m    lat        lon         yaw perch home  moved  solid road  person find  prop   pet    start  area street';
  console.log(hdr);
  for (const p of placed) {
    if (p.failed) { console.log(`${p.id.padEnd(10)} FAILED (anchor ${p.anchor} ${p.dx},${p.dz}): no feasible point within 45 m`); continue; }
    const m = p.m, f = (v, w = 6) => (Number.isFinite(v) ? R1(v).toFixed(1) : '-').padStart(w);
    console.log(`${p.id.padEnd(10)} ${p.zone.padEnd(13)} ${f(p.x, 7)} ${f(p.z, 7)}  ${p.at[0].toFixed(6)} ${p.at[1].toFixed(6)} ${String(p.yaw_deg).padStart(4)} ${f(p.perch_m, 5)} ${f(p.home_m, 4)} ${f(p.moved_m, 6)}${f(m.solid)}${f(m.road)}${f(m.person)}${f(m.find)}${f(m.prop)}${f(m.pet)}${f(m.start)}${f(m.area, 7)}${f(m.street, 7)}`);
  }
  const failed = placed.filter((p) => p.failed);
  // the final cross-check: the same rules on the finished set, each pet against all the others
  const asDoc = placed.filter((p) => !p.failed).map((p) => ({ id: p.id, at: p.at, home_m: p.home_m, perch_m: p.perch_m }));
  const errs = residentErrors(W, asDoc);
  for (const e of errs) console.error(`ERROR recheck: ${e}`);
  console.log(`${placed.length - failed.length} of ${placed.length} placed; recheck of the finished set: ${errs.length} error(s)`);
  const out = resolve(ROOT, 'docs/evidence/play-mobile-v3/phase-6-placement.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ about: 'node scripts/place-pets.mjs; rules in RULES; metres on the scene plane, x east, z south; edge distances', rules: RULES, world: W.counts, residents: placed, failed: failed.map((p) => p.id), recheck_errors: errs }, null, 1) + '\n');
  console.log(`wrote ${out}`);
  process.exit(failed.length || errs.length ? 1 : 0);
}
