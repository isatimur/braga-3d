// Free-standing structures of the whole map (data/structures.json, from
// scripts/fetch-structures.mjs): radio masts, floodlight masts, antennas,
// chimneys, towers, water towers, storage tanks, silos, obelisks and
// memorials, as simple shapes on the drawn ground. One merged mesh in the
// landmarks' material (one draw call, about 15 k triangles for the whole
// map, so no cell culling); no shadow. The walker keeps out of their bases
// (polys). Returns { group, mesh, polys, stats }.
import * as THREE from 'three';
import { S } from './geo.js';

const MAT_FLAT = 0; // models/kit.js MAT
const MAT_ASHLAR = 1;
const MAT_SMOOTH = 8;
const MAT_METAL = 9;
const lin = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((c) => Math.pow(c / 255, 2.2));
const C = {
  steel: lin(0x8e949a),
  concrete: lin(0xb9b5ad),
  brick: lin(0x9c5a40),
  white: lin(0xd9d8d2),
  granite: lin(0x8f887a),
  bronze: lin(0x5b5644),
  lamp: lin(0xe8e4c8),
};

// a prism of n sides round (x, z): radius r0 at y0, r1 at y1; top cap when
// r1 > 0 and cap is set
export function prism(B, x, z, n, r0, r1, y0, y1, col, mat, cap = true, rot = Math.PI / 4) {
  const ring = (r, y) => Array.from({ length: n }, (_, k) => {
    const a = rot + (k / n) * Math.PI * 2;
    return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
  });
  const lo = ring(r0, y0);
  const hi = ring(r1, y1);
  const slope = (r0 - r1) / Math.max(1e-6, y1 - y0);
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    const am = rot + ((k + 0.5) / n) * Math.PI * 2;
    const nx = Math.cos(am), nz = Math.sin(am);
    const L = Math.hypot(1, slope);
    B.quad(lo[k2], lo[k], hi[k], hi[k2], [nx / L, slope / L, nz / L], col, mat);
  }
  if (cap && r1 > 0) {
    const v = B.pos.length / 3;
    for (const p of hi) B.vert(p, [0, 1, 0], col, mat);
    for (let k = 1; k < n - 1; k++) B.idx.push(v, v + k + 1, v + k);
  }
}

function builder() {
  const B = { pos: [], nor: [], col: [], uv: [], mat: [], idx: [] };
  B.vert = (p, n, c, m) => {
    B.pos.push(p[0], p[1], p[2]);
    B.nor.push(n[0], n[1], n[2]);
    B.col.push(c[0], c[1], c[2]);
    B.uv.push(p[0] / S, p[1] / S);
    B.mat.push(m);
  };
  // a quad a-b-c-d, counter-clockwise seen from its front, normal n
  B.quad = (a, b, c, d, n, col, m) => {
    const v = B.pos.length / 3;
    for (const p of [a, b, c, d]) B.vert(p, n, col, m);
    B.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  };
  return B;
}

// one structure of `kind` at (x, z) on ground g, height h and diameter d (world units)
export function structureGeometry(B, kind, x, z, g, h, d) {
  const r = d / 2;
  const y0 = g - 0.3 * S;
  switch (kind) {
    case 'mast':
      prism(B, x, z, 4, r, 0.18 * S, y0, g + h, C.steel, MAT_METAL);
      prism(B, x, z, 4, 0.5 * S, 0.5 * S, g + h * 0.82, g + h * 0.86, C.white, MAT_METAL);
      break;
    case 'floodlight':
      prism(B, x, z, 6, r, 0.16 * S, y0, g + h, C.steel, MAT_METAL);
      prism(B, x, z, 4, 1.6 * S, 1.6 * S, g + h - 0.2 * S, g + h + 1.0 * S, C.lamp, MAT_FLAT);
      break;
    case 'antenna':
      prism(B, x, z, 4, r, 0.06 * S, y0, g + h, C.steel, MAT_METAL);
      break;
    case 'chimney':
      prism(B, x, z, 8, r, r * 0.68, y0, g + h, C.brick, MAT_SMOOTH);
      prism(B, x, z, 8, r * 0.76, r * 0.76, g + h - 0.8 * S, g + h, C.concrete, MAT_SMOOTH);
      break;
    case 'tower':
      prism(B, x, z, 4, r, r * 0.9, y0, g + h * 0.84, C.concrete, MAT_SMOOTH);
      prism(B, x, z, 4, r * 1.35, r * 1.35, g + h * 0.84, g + h, C.white, MAT_SMOOTH);
      break;
    case 'water_tower':
      prism(B, x, z, 8, r * 0.32, r * 0.28, y0, g + h * 0.6, C.concrete, MAT_SMOOTH, false);
      prism(B, x, z, 12, r * 0.3, r, g + h * 0.55, g + h * 0.66, C.concrete, MAT_SMOOTH, false);
      prism(B, x, z, 12, r, r, g + h * 0.66, g + h * 0.92, C.white, MAT_SMOOTH, false);
      prism(B, x, z, 12, r, 0.05 * S, g + h * 0.92, g + h, C.concrete, MAT_SMOOTH, false);
      break;
    case 'storage_tank':
      prism(B, x, z, 16, r, r, y0, g + h, C.white, MAT_SMOOTH, false);
      prism(B, x, z, 16, r, r * 0.15, g + h, g + h + r * 0.12, C.white, MAT_SMOOTH);
      break;
    case 'silo':
      prism(B, x, z, 12, r, r, y0, g + h * 0.88, C.concrete, MAT_SMOOTH, false);
      prism(B, x, z, 12, r, 0.05 * S, g + h * 0.88, g + h, C.steel, MAT_METAL, false);
      break;
    case 'obelisk':
      prism(B, x, z, 4, r * 1.6, r * 1.6, y0, g + 0.8 * S, C.granite, MAT_ASHLAR);
      prism(B, x, z, 4, r, r * 0.55, g + 0.8 * S, g + h * 0.9, C.granite, MAT_ASHLAR, false);
      prism(B, x, z, 4, r * 0.55, 0.01 * S, g + h * 0.9, g + h, C.granite, MAT_ASHLAR, false);
      break;
    case 'cross':
      prism(B, x, z, 4, r, r * 0.9, y0, g + 1 * S, C.granite, MAT_ASHLAR);
      prism(B, x, z, 4, 0.16 * S, 0.14 * S, g + 1 * S, g + h, C.granite, MAT_ASHLAR);
      prism(B, x, z, 4, 0.12 * S, 0.12 * S, g + h - 0.9 * S, g + h - 0.6 * S, C.granite, MAT_ASHLAR, true, 0);
      break;
    default: {
      // memorial, monument: a granite plinth and a bronze figure or stele
      const ph = Math.min(1.4 * S, h * 0.4);
      prism(B, x, z, 4, r, r * 0.92, y0, g + ph, C.granite, MAT_ASHLAR);
      prism(B, x, z, 6, r * 0.32, r * 0.24, g + ph, g + h, C.bronze, MAT_METAL);
    }
  }
}

export function buildStructures(doc, { project, heightAt, material }) {
  const group = new THREE.Group();
  group.name = 'structures';
  const stats = { items: 0, triangles: 0, byKind: {} };
  const polys = [];
  if (!doc?.items?.length || !material) return { group, mesh: null, polys, stats };
  const B = builder();
  const o6 = [Math.round(doc.origin.lat * 1e6), Math.round(doc.origin.lon * 1e6)];
  for (const [k, dlat, dlon, h10, d10] of doc.items) {
    const kind = doc.kinds[k];
    const p = project((o6[0] + dlat) / 1e6, (o6[1] + dlon) / 1e6);
    const h = (h10 / 10) * S;
    const d = (d10 / 10) * S;
    // the base stands on its lowest ground
    const r = d / 2;
    const g = Math.min(heightAt(p.x, p.z), heightAt(p.x + r, p.z), heightAt(p.x - r, p.z), heightAt(p.x, p.z + r), heightAt(p.x, p.z - r));
    structureGeometry(B, kind, p.x, p.z, g, h, d);
    stats.items++;
    stats.byKind[kind] = (stats.byKind[kind] || 0) + 1;
    const pr = Math.max(r, 0.3 * S);
    polys.push([{ x: p.x - pr, z: p.z - pr }, { x: p.x + pr, z: p.z - pr }, { x: p.x + pr, z: p.z + pr }, { x: p.x - pr, z: p.z + pr }]);
  }
  const g = new THREE.BufferGeometry();
  const nv = B.pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(B.uv, 2));
  g.setAttribute('aMat', new THREE.Float32BufferAttribute(B.mat, 1));
  g.setAttribute('aEmit', new THREE.BufferAttribute(new Float32Array(nv), 1));
  g.setAttribute('aLid', new THREE.BufferAttribute(new Float32Array(nv).fill(-1), 1));
  g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(B.idx, 1) : new THREE.Uint16BufferAttribute(B.idx, 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'structures';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  stats.triangles = B.idx.length / 3;
  return { group, mesh, polys, stats };
}
