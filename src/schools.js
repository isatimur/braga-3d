// The grounds of the schools: data/schools.json from scripts/fetch-schools.mjs
// (OSM amenity=school | college | kindergarten sites of the core and what lies
// inside them). The school buildings themselves are in the city fabric
// (buildings.js, kind 'school', facades.js STYLE.SCHOOL).
//
// Drawn here, all in one merged mesh in the landmarks' material:
//   - the schoolyard: the site paved in light concrete, less the gardens,
//     woods and fields of nature.json, the buildings and the landmarks;
//   - the pitches (leisure=pitch) in their surface colour (turf, painted
//     court, tartan), with white lines, goals, hoops or a net post pair on
//     their rectangle; playgrounds in rubber;
//   - the covered yards (building=roof): a thin roof on steel posts;
//   - the fences (barrier=fence): posts and three rails.
// Not for a site inside a landmark (the model draws its own grounds) nor for
// a university campus (gardens and car parks, not a schoolyard).
// Kit (models/kit.js) works in metres: plan x, z = world / S; the result is
// scaled by S. The mesh is drawn by cells (cell-runs.js) and hidden when the
// orbit camera stands farther than FAR.
// Returns { group, mesh, stats, updateCells(camera), setViewDistance(d) }.
import * as THREE from 'three';
import { S } from './geo.js';
import { Kit, MAT } from './models/kit.js';
import { drapePoly, ribbon } from './models/drape.js';
import { bbox } from './models/geom.js';
import { createCellCuller } from './cell-runs.js';

const FAR = 2400; // world units of camera distance (~10 km); farther: hidden
const NEAR_FAR = 400; // world units: drawn ahead of the walker
const YARD_LIFT = 0.1; // metres over the drawn ground
const PITCH_LIFT = 0.16;
const LINE_LIFT = 0.24;
const YARD_MAX_M2 = 60000; // a bigger site is a campus with parks, not a yard
const NATURE_HOLES = new Set(['grass', 'park', 'garden', 'forest', 'scrub', 'farmland', 'orchard', 'vineyard', 'water']);

// colours as seen from above on the aerial imagery, kept a little dull: the
// sun lights them like the street paving
const YARD = 0x928e86; // concrete and asphalt, worn
const TURF = 0x40693a;
const COURT = [0x3b5f80, 0x3e6650, 0x8a4a3c]; // painted courts: blue, green, red
const TARTAN = 0x8e4b3b;
const RUBBER = [0x8e4d3c, 0x4f6f43, 0x445f80];
const FENCE = 0x4f6b55; // painted steel, dark green
const STEEL = 0x9aa0a3;
const CANOPY = 0xc9ccc9;

function hash(i) {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const idNum = (id) => parseInt(String(id).slice(1), 10) || 0;

function pointIn(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const areaOf = (p) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) a += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
  return a / 2;
};
const overlaps = (a, b) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.z0 <= b.z1 && b.z0 <= a.z1;

// The smallest rectangle round a polygon, its sides along one of the
// polygon's edges: { cx, cz, ux, uz (long axis), hl, hw, fill }.
export function minRect(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const ux = (b[0] - a[0]) / L;
    const uz = (b[1] - a[1]) / L;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of pts) {
      const u = x * ux + z * uz;
      const v = -x * uz + z * ux;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const A = (u1 - u0) * (v1 - v0);
    if (!best || A < best.A) best = { A, ux, uz, u0, u1, v0, v1 };
  }
  if (!best) return null;
  let { ux, uz, u0, u1, v0, v1 } = best;
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2;
  const cx = um * ux - vm * uz;
  const cz = um * uz + vm * ux;
  let hl = (u1 - u0) / 2;
  let hw = (v1 - v0) / 2;
  if (hw > hl) {
    [hl, hw] = [hw, hl];
    [ux, uz] = [-uz, ux];
  }
  return { cx, cz, ux, uz, hl, hw, fill: Math.abs(areaOf(pts)) / Math.max(1e-6, best.A) };
}

// The colour of a pitch from its sport and surface tags.
export function pitchColor(p) {
  const s = (p.surf || '').toLowerCase();
  const sport = (p.sport || '').toLowerCase();
  if (p.k === 'playground') return RUBBER[Math.floor(hash(idNum(p.id)) * RUBBER.length)];
  if (p.k === 'track' || /tartan|rubber/.test(s)) return TARTAN;
  if (/grass|artificial_turf|turf/.test(s)) return TURF;
  if (/asphalt|concrete|paved|acrylic|hard/.test(s)) return COURT[Math.floor(hash(idNum(p.id)) * COURT.length)];
  if (sport === 'soccer') return TURF;
  return COURT[Math.floor(hash(idNum(p.id)) * COURT.length)];
}

// Lines, goals, hoops or a net on a pitch's rectangle (metres, plan frame).
function pitchKit(k, R, p, ground) {
  const sport = (p.sport || 'multi').toLowerCase();
  const at = (u, v) => [R.cx + R.ux * u - R.uz * v, R.cz + R.uz * u + R.ux * v];
  const y = (x, z) => ground(x, z);
  const lw = 0.1;
  const inset = 0.6;
  const hl = R.hl - inset;
  const hw = R.hw - inset;
  if (hl < 4 || hw < 2.5) return;
  const loop = [at(-hl, -hw), at(hl, -hw), at(hl, hw), at(-hl, hw), at(-hl, -hw)];
  ribbon(k, loop, lw, ground, LINE_LIFT, 'white', { step: 6, mat: MAT.flat });
  ribbon(k, [at(0, -hw), at(0, hw)], lw, ground, LINE_LIFT, 'white', { step: 6, mat: MAT.flat });
  const r = Math.min(3, hw * 0.3);
  const circle = [];
  for (let i = 0; i <= 16; i++) circle.push(at(Math.cos((i / 16) * Math.PI * 2) * r, Math.sin((i / 16) * Math.PI * 2) * r));
  ribbon(k, circle, lw, ground, LINE_LIFT, 'white', { step: 2, mat: MAT.flat });
  if (sport === 'basketball') {
    for (const s of [-1, 1]) {
      const [bx, bz] = at(s * (hl + 0.4), 0);
      const g = y(bx, bz);
      k.box(0.14, 3.4, 0.14, STEEL, bx, g, bz);
      const [hx, hz] = at(s * (hl - 0.4), 0);
      k.box(0.1, 1.05, 1.8, 'white', hx, g + 2.9, hz, { ry: Math.atan2(-R.uz, R.ux) });
      k.segment([bx, g + 3.3, bz], [hx, g + 3.3, hz], 0.08, 0.08, STEEL);
    }
  } else if (sport === 'volleyball' || sport === 'tennis') {
    const [ax, az] = at(0, -hw - 0.5);
    const [bx, bz] = at(0, hw + 0.5);
    const ga = y(ax, az);
    const gb = y(bx, bz);
    k.box(0.1, 2.45, 0.1, STEEL, ax, ga, az);
    k.box(0.1, 2.45, 0.1, STEEL, bx, gb, bz);
    k.segment([ax, ga + 2.2, az], [bx, gb + 2.2, bz], 0.03, 0.9, 'white');
  } else {
    // futsal goals (3 x 2 m), the common school pitch; small courts get
    // smaller ones
    const gw = Math.min(1.5, hw * 0.3);
    const gh = Math.min(2, gw * 1.35);
    for (const s of [-1, 1]) {
      const [p0x, p0z] = at(s * hl, -gw);
      const [p1x, p1z] = at(s * hl, gw);
      const g0 = y(p0x, p0z);
      const g1 = y(p1x, p1z);
      k.box(0.09, gh, 0.09, 'white', p0x, g0, p0z);
      k.box(0.09, gh, 0.09, 'white', p1x, g1, p1z);
      k.segment([p0x, g0 + gh, p0z], [p1x, g1 + gh, p1z], 0.09, 0.09, 'white');
      // the net's frame at the back, low
      const [q0x, q0z] = at(s * (hl + 0.9), -gw);
      const [q1x, q1z] = at(s * (hl + 0.9), gw);
      k.segment([q0x, g0 + 0.05, q0z], [q1x, g1 + 0.05, q1z], 0.05, 0.05, STEEL);
      k.segment([p0x, g0 + gh, p0z], [q0x, g0 + 0.05, q0z], 0.04, 0.04, STEEL);
      k.segment([p1x, g1 + gh, p1z], [q1x, g1 + 0.05, q1z], 0.04, 0.04, STEEL);
    }
  }
}

// A covered yard: a thin roof on steel posts round its outline.
function canopy(k, pts, h, ground) {
  let top = -Infinity;
  for (const [x, z] of pts) top = Math.max(top, ground(x, z));
  top += h;
  k.prism(pts, top - 0.22, 0.22, CANOPY, { mat: MAT.metal });
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = Math.max(1, Math.round(L / 6));
    for (let j = 0; j < m; j++) {
      const x = a[0] + ((b[0] - a[0]) * j) / m;
      const z = a[1] + ((b[1] - a[1]) * j) / m;
      const g = ground(x, z);
      k.box(0.16, top - g - 0.2, 0.16, STEEL, x, g, z);
    }
  }
}

// A fence: posts every 2.5 m, a rail on top, one in the middle, one low.
// lite (phones): two rails and a post every 5 m instead of three and 2.5 m
function fence(k, line, h, ground, lite = false) {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.2) continue;
    const ga = ground(a[0], a[1]);
    const gb = ground(b[0], b[1]);
    for (const f of lite ? [0.12, 0.97] : [0.12, 0.5, 0.97]) k.segment([a[0], ga + h * f, a[1]], [b[0], gb + h * f, b[1]], 0.05, 0.05, FENCE, { ext: 0.05 });
    const m = Math.max(1, Math.round(L / (lite ? 5 : 2.5)));
    for (let j = i === 1 ? 0 : 1; j <= m; j++) {
      const x = a[0] + ((b[0] - a[0]) * j) / m;
      const z = a[1] + ((b[1] - a[1]) * j) / m;
      k.box(0.06, h, 0.06, FENCE, x, ground(x, z), z);
    }
  }
}

// doc: schools.json; nature: nature.json (optional); holes: world polygons
// [{x, z}] the yard leaves out (buildings, landmark outlines).
// lite (phones): yard and pitch cells twice as wide, lighter fences
export function* buildSchools(doc, { project, heightAt, material, nature = null, holes = [], lite = false }) {
  const group = new THREE.Group();
  group.name = 'schools';
  const stats = { sites: 0, yards: 0, pitches: 0, play: 0, roofs: 0, fences: 0, triangles: 0 };
  const none = { group, mesh: null, stats, updateCells() {}, setViewDistance() {} };
  if (!doc?.sites?.length || !material) return none;
  const M = (la, lo) => {
    const p = project(la, lo);
    return [p.x / S, p.z / S];
  };
  const ground = (x, z) => heightAt(x * S, z * S) / S;
  const k = new Kit(7);

  // the sites drawn, and what the yard leaves out near each
  const sites = doc.sites.map((s) => {
    const pts = s.r.map(([la, lo]) => M(la, lo));
    return { ...s, pts, box: bbox(pts), area: Math.abs(areaOf(pts)) };
  });
  const holeList = [];
  for (const h of holes) if (h?.length > 2) holeList.push(h.map((p) => [p.x / S, p.z / S]));
  for (const a of nature?.areas || []) {
    if (!NATURE_HOLES.has(a.k) || !a.r?.[0]?.length) continue;
    const h = a.r[0].map(([la, lo]) => M(la, lo));
    h.green = true;
    holeList.push(h);
  }
  const pitchPts = (doc.pitches || []).filter((p) => p.r).map((p) => ({ ...p, pts: p.r.map(([la, lo]) => M(la, lo)) }));
  for (const p of pitchPts) holeList.push(p.pts);
  const holeBoxes = holeList.map((h) => ({ h, b: bbox(h) }));
  const drawn = sites.map((s) => !s.lm && s.a !== 'university');

  for (const [i, s] of sites.entries()) {
    yield;
    if (!drawn[i]) continue;
    stats.sites++;
    if (s.area > YARD_MAX_M2) continue;
    const near = holeBoxes.filter((h) => overlaps(h.b, s.box)).map((h) => h.h);
    // finer cells where a green area cuts the yard (its edge steps less)
    const green = near.some((h) => h.green);
    drapePoly(k, s.pts, ground, YARD_LIFT, YARD, { cell: (green ? 4 : 8) * (lite ? 2 : 1), holes: near, mat: MAT.smooth, jit: 0.06 });
    stats.yards++;
  }
  for (const p of pitchPts) {
    yield;
    if (!drawn[p.s] || p.pts.length < 3) continue;
    drapePoly(k, p.pts, ground, PITCH_LIFT, pitchColor(p), { cell: lite ? 16 : 8, mat: p.k === 'playground' ? MAT.smooth : MAT.flat, jit: 0.02 });
    if (p.k === 'pitch') {
      const R = minRect(p.pts);
      if (R && R.fill > 0.8) pitchKit(k, R, p, ground);
      stats.pitches++;
    } else stats.play++;
  }
  // a track mapped as its line: four 1.22 m lanes in tartan, white lane lines
  for (const p of doc.pitches || []) {
    if (p.r || !p.l || !drawn[p.s]) continue;
    const line = p.l.map(([la, lo]) => M(la, lo));
    ribbon(k, line, 4.9, ground, PITCH_LIFT, TARTAN, { step: 4, mat: MAT.flat });
    for (const off of [-1.22, 0, 1.22]) {
      const a = line[0];
      const b = line.at(-1);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / L;
      const nz = (b[0] - a[0]) / L;
      ribbon(k, line.map(([x, z]) => [x + nx * off, z + nz * off]), 0.06, ground, LINE_LIFT, 'white', { step: 4, mat: MAT.flat });
    }
    stats.pitches++;
  }
  for (const r of doc.roofs || []) {
    if (!drawn[r.s]) continue;
    canopy(k, r.r.map(([la, lo]) => M(la, lo)), r.h, ground);
    stats.roofs++;
  }
  for (const f of doc.fences || []) {
    yield;
    if (!drawn[f.s]) continue;
    fence(k, f.l.map(([la, lo]) => M(la, lo)), f.h, ground, lite);
    stats.fences++;
  }
  if (!k.parts.length) return none;
  const g = k.build();
  g.scale(S, S, S);
  const n = g.attributes.position.count;
  g.setAttribute('aLid', new THREE.BufferAttribute(new Float32Array(n).fill(-1), 1));
  const idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'schools';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  stats.triangles = n / 3;
  const culler = createCellCuller();
  culler.add(mesh, { cell: 125, maxRuns: 2, min: 1000 });
  const view = new THREE.PerspectiveCamera();
  let far = false;
  let dist = 0;
  return {
    group,
    mesh,
    stats,
    updateCells(camera) {
      if (far) return;
      view.fov = camera.fov;
      view.aspect = camera.aspect;
      view.near = camera.near;
      view.far = Math.min(camera.far, NEAR_FAR + 1.5 * dist);
      // the walk's view offset (HUD v2 sheets, walk.setViewInset) culls too
      if (camera.view?.enabled) view.view = { ...camera.view };
      else view.view = null;
      view.updateProjectionMatrix();
      view.matrixWorld.copy(camera.matrixWorld);
      view.matrixWorldInverse.copy(camera.matrixWorldInverse);
      culler.update(view, null);
    },
    setViewDistance(d) {
      dist = d;
      far = d > FAR;
      group.visible = !far;
    },
    get cells() {
      return culler.stats;
    },
  };
}
