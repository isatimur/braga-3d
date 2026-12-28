// The free-standing walls of the core (garden and quinta walls, the city
// wall, retaining walls): data/walls.json from scripts/fetch-walls.mjs, OSM
// barrier=wall | city_wall | retaining_wall outside the landmark models.
//
// One merged mesh in the landmarks' stone material (granite ashlar, or lime
// render for brick and concrete walls), drawn by cells (cell-runs.js) so only
// the walls in view cost triangles. Each run of a wall is cut into pieces of
// at most PIECE_M, every corner on the drawn ground (heightAt), so a wall
// climbs a slope with the street. Its foot goes SKIRT below the ground.
// From far away (camera distance > FAR) a 1.6 m wall is under a pixel: the
// layer hides itself; closer, only the cells within NEAR_FAR (plus 1.5 x
// the orbit distance) of the camera draw.
// Returns { group, mesh, polys, stats, updateCells(camera, shadowCamera),
// setViewDistance(d) }; polys: one thin rectangle per wall segment (world
// units), for the walker's collider and the crowd. The stone rims of the
// basins (basins.js) join the same mesh; a basin is solid as a whole.
import * as THREE from 'three';
import { S } from './geo.js';
import { createCellCuller } from './cell-runs.js';
import { outsideStrips } from './wall-cuts.js';

const PIECE_M = 8;
const SKIRT = 0.15; // world units below the lower ground of the two faces
const FAR = 900; // world units of camera distance; farther: hidden
const NEAR_FAR = 150; // world units (600 m): walls drawn ahead of the walker
const MAT_ASHLAR = 1; // models/kit.js MAT
const MAT_RENDER = 3;
const lin = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((c) => Math.pow(c / 255, 2.2));
const GRANITE = [lin(0x8f887a), lin(0x7d786e), lin(0x9a9282)];
const RENDER = [lin(0xcfc8b8), lin(0xc2baa8)];

function hash(i) {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// walls.json record -> [[lat, lon], ...]
function decode(rec, o6) {
  const pts = [];
  let x = 0;
  let y = 0;
  for (let i = 3; i + 1 < rec.length; i += 2) {
    x += rec[i];
    y += rec[i + 1];
    pts.push([(o6[0] + y) / 1e6, (o6[1] + x) / 1e6]);
  }
  return pts;
}

// pieceM: the length of one wall piece (it follows the ground piece by piece).
// Phones take 16 m: half the vertices of a city's walls, about 45 MB of GPU
// memory and as much JS heap, for a wall that is a little less exact on a slope.
export function buildWalls(doc, { project, heightAt, material, render = null, pieceM = PIECE_M, rims = [], ownGround = [] }) {
  const group = new THREE.Group();
  group.name = 'walls';
  const stats = { walls: 0, pieces: 0, triangles: 0, km: 0 };
  const polys = [];
  const records = doc?.walls ?? [];
  if (!(records.length || rims.length) || !material) return { group, mesh: null, polys, stats, updateCells() {}, setViewDistance() {} };
  const o6 = records.length ? [Math.round(doc.origin.lat * 1e6), Math.round(doc.origin.lon * 1e6)] : null;
  let pos = [];
  let nor = [];
  let col = [];
  let uv = [];
  let mat = [];
  let idx = [];
  // a flat quad a-b-c-d (counter-clockwise seen from its front), normal n
  const quad = (a, b, c, d, n, cl, m, ua, ub, va, vb) => {
    const i = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) {
      nor.push(...n);
      col.push(...cl);
      mat.push(m);
    }
    uv.push(ua, va, ub, va, ub, vb, ua, vb);
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const runs = records.flatMap((rec, wi) => {
    const line = decode(rec, o6).map(([la, lo]) => project(la, lo));
    return line.length < 2 ? [] : outsideStrips(line, ownGround).map((P) => ({ rec, wi, P }));
  });
  runs.forEach(({ rec, wi, P }) => {
    const kind = doc.kinds[rec[0]];
    const hM = rec[1] / 10;
    const half = (rec[2] / 10 / 2) * S;
    const brick = kind === 'wall' && hash(wi * 7 + 3) < 0.22; // some walls are rendered and whitewashed
    const m = brick ? MAT_RENDER : MAT_ASHLAR;
    const tone = brick ? RENDER[Math.floor(hash(wi) * RENDER.length)] : GRANITE[Math.floor(hash(wi) * GRANITE.length)];
    const k = 0.9 + 0.2 * hash(wi * 13 + 1);
    const cl = tone.map((c) => c * k);
    stats.walls++;
    let along = 0;
    for (let s = 1; s < P.length; s++) {
      const a = P[s - 1];
      const b = P[s];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      if (L < 1e-6) continue;
      const ux = (b.x - a.x) / L;
      const uz = (b.z - a.z) / L;
      const nx = uz; // left of travel (x east, z south)
      const nz = -ux;
      // the collider: a thin rectangle round the segment
      polys.push([
        { x: a.x + nx * half, z: a.z + nz * half },
        { x: b.x + nx * half, z: b.z + nz * half },
        { x: b.x - nx * half, z: b.z - nz * half },
        { x: a.x - nx * half, z: a.z - nz * half },
      ]);
      const n = Math.max(1, Math.ceil(L / S / pieceM));
      const H = hM * S;
      // corner rows along the segment: left foot, right foot, top
      const row = [];
      for (let i = 0; i <= n; i++) {
        const x = a.x + ((b.x - a.x) * i) / n;
        const z = a.z + ((b.z - a.z) * i) / n;
        const gl = heightAt(x + nx * half, z + nz * half);
        const gr = heightAt(x - nx * half, z - nz * half);
        const gc = heightAt(x, z);
        row.push({ x, z, foot: Math.min(gl, gr) - SKIRT, top: Math.max(gc, gl, gr) + H, s: along + ((L / S) * i) / n });
      }
      for (let i = 0; i < n; i++) {
        const p = row[i];
        const q = row[i + 1];
        const L0 = [p.x + nx * half, p.z + nz * half];
        const L1 = [q.x + nx * half, q.z + nz * half];
        const R0 = [p.x - nx * half, p.z - nz * half];
        const R1 = [q.x - nx * half, q.z - nz * half];
        // left face (normal +n), right face (normal -n), top
        quad([L1[0], q.foot, L1[1]], [L0[0], p.foot, L0[1]], [L0[0], p.top, L0[1]], [L1[0], q.top, L1[1]], [nx, 0, nz], cl, m, q.s, p.s, 0, hM);
        quad([R0[0], p.foot, R0[1]], [R1[0], q.foot, R1[1]], [R1[0], q.top, R1[1]], [R0[0], p.top, R0[1]], [-nx, 0, -nz], cl, m, p.s, q.s, 0, hM);
        quad([L0[0], p.top, L0[1]], [R0[0], p.top, R0[1]], [R1[0], q.top, R1[1]], [L1[0], q.top, L1[1]], [0, 1, 0], cl.map((c) => c * 1.05), m, 0, (2 * half) / S, p.s, q.s);
        stats.pieces++;
      }
      // end caps at the two ends of the run
      if (s === 1) {
        const p = row[0];
        quad([p.x + nx * half, p.foot, p.z + nz * half], [p.x - nx * half, p.foot, p.z - nz * half], [p.x - nx * half, p.top, p.z - nz * half], [p.x + nx * half, p.top, p.z + nz * half], [-ux, 0, -uz], cl, m, 0, (2 * half) / S, 0, hM);
      }
      if (s === P.length - 1) {
        const p = row[n];
        quad([p.x - nx * half, p.foot, p.z - nz * half], [p.x + nx * half, p.foot, p.z + nz * half], [p.x + nx * half, p.top, p.z + nz * half], [p.x - nx * half, p.top, p.z - nz * half], [ux, 0, uz], cl, m, 0, (2 * half) / S, 0, hM);
      }
      along += L / S;
      stats.km += L / S / 1000;
    }
  });
  rims.forEach(({ ring, top, widthM }, ri) => {
    const half = (widthM / 2) * S;
    const cl = GRANITE[ri % GRANITE.length];
    polys.push(ring);
    ring.forEach((from, i) => {
      const to = ring[(i + 1) % ring.length];
      const L = Math.hypot(to.x - from.x, to.z - from.z);
      if (L < 1e-6) return;
      const ux = (to.x - from.x) / L, uz = (to.z - from.z) / L;
      const nx = uz * half, nz = -ux * half;
      const a = { x: from.x - ux * half, z: from.z - uz * half }, b = { x: to.x + ux * half, z: to.z + uz * half };
      const foot = Math.min(heightAt(from.x, from.z), heightAt(to.x, to.z)) - SKIRT;
      const [L0, L1, R1, R0] = [[a.x + nx, a.z + nz], [b.x + nx, b.z + nz], [b.x - nx, b.z - nz], [a.x - nx, a.z - nz]];
      const longM = L / S, highM = (top - foot) / S;
      polys.push([L0, L1, R1, R0].map(([x, z]) => ({ x, z })));
      quad([L1[0], foot, L1[1]], [L0[0], foot, L0[1]], [L0[0], top, L0[1]], [L1[0], top, L1[1]], [uz, 0, -ux], cl, MAT_ASHLAR, longM, 0, 0, highM);
      quad([R0[0], foot, R0[1]], [R1[0], foot, R1[1]], [R1[0], top, R1[1]], [R0[0], top, R0[1]], [-uz, 0, ux], cl, MAT_ASHLAR, 0, longM, 0, highM);
      quad([L0[0], foot, L0[1]], [R0[0], foot, R0[1]], [R0[0], top, R0[1]], [L0[0], top, L0[1]], [-ux, 0, -uz], cl, MAT_ASHLAR, 0, widthM, 0, highM);
      quad([R1[0], foot, R1[1]], [L1[0], foot, L1[1]], [L1[0], top, L1[1]], [R1[0], top, R1[1]], [ux, 0, uz], cl, MAT_ASHLAR, 0, widthM, 0, highM);
      quad([L0[0], top, L0[1]], [R0[0], top, R0[1]], [R1[0], top, R1[1]], [L1[0], top, L1[1]], [0, 1, 0], cl, MAT_ASHLAR, 0, widthM, 0, longM);
    });
  });
  const g = new THREE.BufferGeometry();
  const nv = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aMat', new THREE.Float32BufferAttribute(mat, 1));
  g.setAttribute('aEmit', new THREE.BufferAttribute(new Float32Array(nv), 1));
  g.setAttribute('aLid', new THREE.BufferAttribute(new Float32Array(nv).fill(-1), 1));
  g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'walls';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  stats.triangles = idx.length / 3;
  stats.km = +stats.km.toFixed(1);
  // the arrays are copied into the geometry; the closures below must not keep them
  pos = nor = col = uv = mat = idx = null;
  const culler = createCellCuller();
  culler.add(mesh, { cell: 125, maxRuns: 3, min: 1000 });
  // the cells are tested against a copy of the view camera whose far plane
  // ends where a wall is still a few pixels: NEAR_FAR from the walker, more
  // the farther the orbit camera stands from its target
  const view = new THREE.PerspectiveCamera();
  let far = false;
  let dist = 0;
  return {
    group,
    mesh,
    polys,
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
