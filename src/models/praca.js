import * as THREE from 'three';
import { MAT } from './kit.js';
import { bbox, centroid, offset } from './geom.js';
import { arcada } from './arcada.js';
import { squareLamp } from './square-lamp.js';
import { ARCADA, NOZZLE_RINGS, PARASOLS, STREET, TERRACE, TERRACE_Z, WHALE } from './praca-plan.js';

const TAU = Math.PI * 2;
const PAVING = 0xb8b0a4;
const POOL = 0x7fc4b8;
const SPRAY = 0xe6f0f4;
const SMOOTH = { mat: MAT.smooth };

function cafeSet(k, x, z, chairs, turn, color) {
  k.cyl(0.36, 0.36, 0.04, 8, 0x8e8577, x, 0.72, z, SMOOTH);
  k.cyl(0.03, 0.03, 0.72, 3, 'iron', x, 0, z);
  for (let i = 0; i < chairs; i++) {
    const angle = turn + (i / chairs) * TAU;
    k.push({ x: x + Math.cos(angle) * 0.66, z: z + Math.sin(angle) * 0.66, ry: Math.atan2(Math.cos(angle), Math.sin(angle)) });
    k.box(0.4, 0.05, 0.4, color, 0, 0.44, 0);
    k.box(0.4, 0.42, 0.04, color, 0, 0.49, 0.2);
    for (const side of [-0.17, 0.17]) k.box(0.03, 0.44, 0.36, 'iron', side, 0, 0);
    k.pop();
  }
}

function squareParasol(k, x, z, r, color) {
  k.cyl(0.05, 0.05, 3, 5, 'steel', x, 0, z);
  k.box(0.7, 0.12, 0.7, 'graniteGrey', x, 0, z, SMOOTH);
  k.frustum(r * 2, r * 2, 0.1, 0.1, r * 0.36, color, x, 2.45, z, SMOOTH);
  k.box(r * 2, 0.16, r * 2, color, x, 2.3, z, SMOOTH);
}

function terraces(k) {
  k.push({ y: STREET });
  for (const { xs, r, color } of Object.values(PARASOLS)) {
    xs.forEach((x, i) => {
      squareParasol(k, x, TERRACE_Z, r, color);
      for (const side of [-1, 1]) cafeSet(k, x + side * r * 0.5, TERRACE_Z + 0.4, 3, i * 0.7 + side, 0x5a3230);
    });
  }
  for (const { centre, count } of [{ centre: ARCADA.centres.south, count: 4 }, { centre: ARCADA.centres.north, count: 3 }]) {
    for (let i = 0; i < count; i++) cafeSet(k, centre + (i - (count - 1) / 2) * ARCADA.pitch * 2, ARCADA.front - 2.2, 2, 0, 0x5a3230);
  }
  k.pop();
}

function whale(k, y) {
  const [x, z] = WHALE.at;
  k.push({ x, y, z, ry: WHALE.turn });
  const geometry = new THREE.SphereGeometry(1, 20, 14);
  const at = geometry.attributes.position;
  const shades = [];
  const box = (value, power) => Math.sign(value) * Math.abs(value) ** power;
  for (let i = 0; i < at.count; i++) {
    const [px, py, pz] = [at.getX(i), at.getY(i), at.getZ(i)];
    const taper = 1 - 0.24 * Math.max(0, px);
    at.setXYZ(i, box(px, 0.68) * 0.98, 0.8 + box(py, 0.66) * 0.82 * taper, box(pz, 0.72) * 0.74 * taper);
  }
  geometry.computeVertexNormals();
  const vein = (height, along) => (Math.sin(height * 21 + Math.sin(along * 3.1) * 0.9) > 0.72 ? 0.72 : 1);
  const loose = geometry.toNonIndexed();
  for (let i = 0; i < loose.attributes.position.count; i++) shades.push(vein(loose.attributes.position.getY(i), loose.attributes.position.getX(i)));
  k.add(loose, 0xeee7dd, { ...SMOOTH, shades });
  k.segment([0.7, 0.72, 0], [1.55, 1.12, 0], 0.5, 0.42, 0xeee7dd, { round: true, seg: 10, ...SMOOTH });
  for (const side of [-1, 1]) k.add(new THREE.SphereGeometry(1, 12, 8).scale(0.62, 0.2, 0.36), 0xeee7dd, { x: 1.78, y: 1.22, z: side * 0.3, ry: side * -0.62, rz: 0.12, ...SMOOTH });
  k.pop();
}

function fountain(k, outline) {
  const [x, z] = centroid(outline);
  const radius = bbox(outline).w / 2;
  const round = Array.from({ length: 48 }, (_, i) => [x + Math.cos((i / 48) * TAU) * radius, z + Math.sin((i / 48) * TAU) * radius]);
  const inner = offset(round, -0.55);
  const rim = STREET + 0.75;
  const water = rim - 0.14;
  k.prism(round, -0.3, rim + 0.18, 'graniteGrey', { holes: [inner], ...SMOOTH });
  k.prism(offset(round, 0.07), rim - 0.12, 0.12, 'graniteLight', { holes: [offset(inner, -0.03)], ...SMOOTH });
  k.prism(inner, -0.3, water + 0.3, POOL, { mat: MAT.water, emit: 0.1 });
  for (const ring of NOZZLE_RINGS) {
    for (let i = 0; i < ring.n; i++) {
      const angle = (i / ring.n) * TAU;
      k.cone(0.06, 0.24, 5, 'iron', x + Math.cos(angle) * ring.r, water - 0.04, z + Math.sin(angle) * ring.r);
    }
  }
  const [wall] = NOZZLE_RINGS;
  for (let i = 0; i < wall.n; i++) {
    const angle = (i / wall.n) * TAU;
    const at = (reach, up) => [x + Math.cos(angle) * reach, water + up, z + Math.sin(angle) * reach];
    k.segment(at(wall.r, 0.15), at(wall.r - 0.35, 1.45), 0.09, 0.09, SPRAY, { emit: 0.5, mat: MAT.water });
    k.segment(at(wall.r - 0.35, 1.45), at(wall.r - 1.15, 1.5), 0.05, 0.05, SPRAY, { emit: 0.45, mat: MAT.water });
  }
  whale(k, water - 0.12);
  k.marker('fountain', x, water, z, { kind: 'jet', r: +radius.toFixed(2), nozzle: 0.14 });
  return { x, z, radius };
}

function lamps(k, { x, z, radius }) {
  k.push({ y: STREET });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TAU + 0.45;
    squareLamp(k, x + Math.cos(angle) * (radius + 3), 0, z + Math.sin(angle) * (radius + 3));
  }
  for (const [lx, lz] of [[56.5, -66], [61, -58.6], [-8, -72], [-14, -84]]) squareLamp(k, lx, 0, lz);
  k.pop();
}

function praca(k, { footprint }) {
  const { outline } = footprint;
  k.prism(outline, -0.6, 0.66, PAVING, { mat: MAT.ashlar });
  k.prism(offset(outline, 0.25), -0.6, 0.72, 'graniteGrey', { holes: [outline] });
  k.begin('mask');
  arcada(k, footprint.part('Arcada').pts);
  k.end('mask');
  terraces(k);
  lamps(k, fountain(k, footprint.part(/Chafariz/).pts));
}
praca.metric = true;
praca.rule = {
  snapTo: 'Arcada',
  base: { part: /Chafariz/, stat: 'mean' },
  extent: [/Arcada/],
  frame: { parts: [/Arcada/, /Chafariz/], margin: 6 },
  view: 0,
  terraces: [TERRACE],
  note: 'front snapped to the Arcada (56 deg); the square outline is paved, the Arcada and fountain stand on their OSM parts; heights scaled from a 2026 photo by the 2.9 m bay',
};

export default { 'praca-republica': praca };
