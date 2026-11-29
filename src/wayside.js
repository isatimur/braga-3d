// The wayside crosses (cruzeiros) and shrines (alminhas) of the core:
// data/churches.json `wayside` from scripts/fetch-churches.mjs (OSM
// historic=wayside_cross | wayside_shrine, points and small outlines).
//   - a cruzeiro: three granite steps, a pedestal, a tall shaft and a
//     Latin cross (the Minho type, about 5 m);
//   - an alminha: a granite niche on a plinth, its painted panel dark under
//     a small pediment, a cross on top (about 2 m).
// One merged mesh in the landmarks' material (granite detail), no shadows,
// drawn within VIEW of the camera's focus. Kit (models/kit.js) works in
// metres; the mesh is scaled by S.
// Returns { group, mesh, stats, setViewDistance(d) }.
import * as THREE from 'three';
import { S } from './geo.js';
import { Kit, MAT } from './models/kit.js';

const FAR = 1600; // world units of camera distance (~6 km); farther: hidden

function hash(i) {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function cruzeiro(k) {
  k.box(2.1, 0.3, 2.1, 'graniteDark', 0, -0.4);
  k.box(2.1, 0.3, 2.1, 'granite', 0, -0.1);
  k.box(1.55, 0.3, 1.55, 'granite', 0, 0.2);
  k.box(1.0, 0.3, 1.0, 'granite', 0, 0.5);
  k.box(0.62, 0.9, 0.62, 'graniteLight', 0, 0.8);
  k.box(0.72, 0.12, 0.72, 'granite', 0, 1.7);
  k.cyl(0.15, 0.18, 2.6, 8, 'granite', 0, 1.82);
  k.box(0.3, 0.16, 0.3, 'granite', 0, 4.42);
  // the cross
  k.box(0.17, 0.95, 0.17, 'graniteLight', 0, 4.58);
  k.box(0.72, 0.16, 0.17, 'graniteLight', 0, 5.08);
}

function alminha(k) {
  k.box(1.2, 0.45, 0.6, 'graniteDark', 0, -0.25);
  k.box(1.0, 1.35, 0.45, 'granite', 0, 0.2);
  // the niche: the dark painted panel, behind a granite frame
  k.box(0.66, 0.78, 0.04, 'dark', 0, 0.48, 0.21, { mat: MAT.flat });
  k.box(0.08, 0.86, 0.06, 'graniteLight', -0.37, 0.44, 0.21);
  k.box(0.08, 0.86, 0.06, 'graniteLight', 0.37, 0.44, 0.21);
  k.box(0.82, 0.08, 0.06, 'graniteLight', 0, 1.28, 0.21);
  // the pediment and the cross
  k.box(1.15, 0.14, 0.55, 'granite', 0, 1.55);
  k.box(0.75, 0.14, 0.5, 'granite', 0, 1.69);
  k.box(0.35, 0.12, 0.45, 'granite', 0, 1.83);
  k.box(0.09, 0.5, 0.09, 'graniteLight', 0, 1.95);
  k.box(0.32, 0.09, 0.09, 'graniteLight', 0, 2.24);
}

export function buildWayside(doc, { project, heightAt, material }) {
  const group = new THREE.Group();
  group.name = 'wayside';
  const stats = { cross: 0, shrine: 0, triangles: 0 };
  const none = { group, mesh: null, stats, setViewDistance() {} };
  const list = doc?.wayside;
  if (!list?.length || !material) return none;
  const k = new Kit(11);
  for (const w of list) {
    const c = project(w.ll[0], w.ll[1]);
    const y = heightAt(c.x, c.z) / S;
    const n = parseInt(String(w.id).slice(1), 10) || 0;
    k.push({ x: c.x / S, y, z: c.z / S, ry: hash(n) * Math.PI * 2 });
    if (w.t === 'cross') {
      cruzeiro(k);
      stats.cross++;
    } else {
      alminha(k);
      stats.shrine++;
    }
    k.pop();
  }
  const g = k.build();
  g.scale(S, S, S);
  const cnt = g.attributes.position.count;
  g.setAttribute('aLid', new THREE.BufferAttribute(new Float32Array(cnt).fill(-1), 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'wayside';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  group.add(mesh);
  stats.triangles = cnt / 3;
  return {
    group,
    mesh,
    stats,
    setViewDistance(d) {
      group.visible = d <= FAR;
    },
  };
}
