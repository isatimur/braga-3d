import * as THREE from 'three';
import { MAT, corniceProfile } from './kit.js';
import { farStatue } from './far-shapes.js';
import { pediment, segPediment, cartouche } from './parts.js';
import { AXIS, GRILLE, PALE, QUARTERS, STATUE, TRIM, WARM, WEST, TILE, archBand, archPane, archedWall, barredWindow, slit } from './se-parts.js';

const FRONT = 34.7;
const DEPTH = FRONT - WEST;
const TERRACE = 8.6;
const HALF_PORCH = 10.1;
const POINTED = 1.15;
const PORCH_ARCHES = [
  { x: -6.55, w: 3, h: 6.8, pointed: POINTED },
  { x: 0, w: 6.2, h: 7.1, pointed: 0 },
  { x: 6.65, w: 3, h: 6.8, pointed: POINTED },
];
const BUTTRESSES = [-9.6, -4.35, 4.35, 9.6];
const PORCH_STATUES = [
  [-8.75, 'hold', 'book'],
  [-5.3, 'raise', null],
  [-3.4, 'hold', 'book'],
  [3.4, 'hold', 'sceptre'],
  [5.3, 'raise', null],
  [8.8, 'hold', 'sceptre'],
];
const SILL = 1.4;

const TOWER = { w: 6.4, d: 6, body: 18.6, belfry: 24.1, rail: 25, hub: 27.7, tip: 30.9, vane: 31.7 };
const RIB = [[3.75, 0], [3.9, 1], [3.45, 1.95], [2.7, 2], [1.6, 2.55], [0.4, 3.35], [0.4, 2.85], [1.6, 2.05], [2.5, 1.5], [2.95, 1.42], [3.2, 0.95], [3.15, 0]];

const shapeOf = (points) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

function railing(k, length, h, count, x, y, z) {
  k.box(length, h * 0.14, 0.34, TRIM, x, y, z);
  k.box(length, h * 0.16, 0.38, TRIM, x, y + h * 0.84, z);
  for (let i = 0; i < count; i++) k.box(0.13, h * 0.7, 0.13, TRIM, x - length / 2 + ((i + 0.5) * length) / count, y + h * 0.14, z);
  k.push({ x, y: y + h * 0.14, z });
  k.carving('balusters', { length, h: h * 0.7, count });
  k.pop();
}

function ironScreen(k, { x, w, top, crest }, z) {
  const bars = Math.round(w / 0.42);
  for (let i = 0; i <= bars; i++) k.box(0.05, top - SILL, 0.05, GRILLE, x - w / 2 + (i * w) / bars, SILL, z);
  k.box(w, 0.34, 0.06, GRILLE, x, top - 0.34, z);
  k.push({ x, y: top, z });
  k.carving('ironCrest', { w, h: crest });
  k.pop();
}

function porchArch(k, arch, z) {
  archBand(k, arch, 0.28, 0.5, PALE, z - 0.3);
  archBand(k, { ...arch, w: arch.w + 0.56, h: arch.h + 0.28 }, 0.3, 0.3, TRIM, z + 0.02);
  k.push({ z: z - 0.3 });
  k.carving('lace', arch);
  k.pop();
}

function porchStatue(k, x, z, pose, holds) {
  k.lathe([[0, 0], [0.12, 0.1], [0.42, 0.7], [0.46, 1], [0, 1]], 6, PALE, x, 6.2, z + 0.28, { sh: 0.62, flat: true, mat: MAT.smooth });
  farStatue(k, 1.7, STATUE, x, 6.82, z + 0.3, { pose, holds });
  k.lathe([[0, 0], [0.42, 0], [0.46, 0.42], [0.3, 0.5], [0.12, 0.8], [0, 1]], 6, PALE, x, 8.55, z + 0.3, { sh: 1.15, flat: true, mat: MAT.smooth });
  k.push({ x, y: 8.55, z: z + 0.3 });
  k.carving('canopy', { r: 0.46, h: 1.15 });
  k.pop();
}

function westPortal(k) {
  const z = WEST;
  archBand(k, { w: 4.3, h: 6.1 }, 0.5, 0.35, TRIM, z + 0.17);
  archBand(k, { w: 3.5, h: 5.7 }, 0.35, 0.22, PALE, z + 0.11);
  archPane(k, { w: 2.6, h: 4.7 }, 'wood', z + 0.05);
  archBand(k, { w: 2.6, h: 4.7 }, 0.3, 0.2, TRIM, z + 0.1);
  k.push({ z: z + 0.1 });
  k.carving('doorPanels', { w: 2.6, h: 3.4 });
  k.pop();
}

function porch(k) {
  k.push({ x: AXIS });
  archedWall(k, { x0: -HALF_PORCH, x1: HALF_PORCH, height: TERRACE - 0.4, thick: 0.8, openings: PORCH_ARCHES }, WARM, FRONT);
  for (const arch of PORCH_ARCHES) porchArch(k, arch, FRONT + 0.1);
  for (const x of BUTTRESSES) {
    k.box(1.3, 0.7, 1.7, TRIM, x, 0, FRONT + 0.1);
    k.box(0.95, 4.6, 1.4, WARM, x, 0.7, FRONT + 0.1);
    k.box(0.8, 3, 1.1, WARM, x, 5.3, FRONT + 0.1);
    k.box(1.05, 0.25, 1.5, TRIM, x, 5.1, FRONT + 0.1);
    k.box(0.45, 2, 0.45, TRIM, x, TERRACE, FRONT + 0.2);
    k.cone(0.34, 0.7, 4, TRIM, x, TERRACE + 1.9, FRONT + 0.2);
    k.push({ x, y: TERRACE, z: FRONT + 0.2 });
    k.carving('gothicPinnacle', { h: 2.7, w: 0.45 });
    k.pop();
  }
  for (const [x, pose, holds] of PORCH_STATUES) porchStatue(k, x, FRONT, pose, holds);
  k.lathe([[0, 0], [0.4, 0.7], [0.42, 1], [0, 1]], 6, PALE, 0, 7.2, FRONT + 0.4, { sh: 0.4, flat: true });
  farStatue(k, 1.45, PALE, 0, 7.6, FRONT + 0.4, { pose: 'hold', holds: 'sceptre' });

  k.box(HALF_PORCH * 2, 0.4, DEPTH, TRIM, 0, TERRACE - 0.4, FRONT - DEPTH / 2);
  k.cornice(HALF_PORCH * 2 + 0.3, corniceProfile('band', 0.35), TRIM, 0, TERRACE - 0.4, FRONT);
  k.box(HALF_PORCH * 2 - 1, 0.12, DEPTH - 0.4, PALE, 0, 0, FRONT - DEPTH / 2, { mat: MAT.smooth });
  for (const y of [TERRACE + 0.12, TERRACE + 1.02]) k.box(HALF_PORCH * 2 - 0.4, 0.06, 0.06, GRILLE, 0, y, FRONT - 0.2);
  for (let i = 0; i <= 44; i++) k.box(0.04, 0.95, 0.04, GRILLE, (i / 44 - 0.5) * (HALF_PORCH * 2 - 0.4), TERRACE + 0.08, FRONT - 0.2);

  const screenZ = FRONT - 0.45;
  for (const arch of [PORCH_ARCHES[0], PORCH_ARCHES[2]]) {
    railing(k, arch.w, SILL, 7, arch.x, 0, screenZ);
    ironScreen(k, { x: arch.x, w: arch.w, top: 4, crest: 1 }, screenZ);
  }
  for (const side of [-1, 1]) {
    railing(k, 1.55, SILL, 4, side * 2.32, 0, screenZ);
    ironScreen(k, { x: side * 2.32, w: 1.55, top: 4, crest: 1.1 }, screenZ);
    k.box(0.12, 5.2, 0.12, GRILLE, side * 1.55, 0, screenZ);
  }
  k.box(3.2, 0.36, 0.08, GRILLE, 0, 4.85, screenZ);
  k.push({ y: 5.2, z: screenZ });
  k.carving('gateCrest', { w: 3.2, h: 1.5 });
  k.pop();
  westPortal(k);
  k.pop();

  k.push({ x: AXIS + HALF_PORCH, z: FRONT - DEPTH / 2, ry: Math.PI / 2 });
  const side = { x: 0, w: 2.2, h: 6.3, pointed: POINTED };
  archedWall(k, { x0: -DEPTH / 2, x1: DEPTH / 2, height: TERRACE - 0.4, thick: 0.7, openings: [side] }, WARM, 0);
  porchArch(k, side, 0.1);
  railing(k, side.w, SILL, 5, 0, 0, -0.35);
  ironScreen(k, { x: 0, w: side.w, top: 4, crest: 1 }, -0.35);
  k.pop();
  k.box(0.7, TERRACE - 0.4, DEPTH, WARM, AXIS - HALF_PORCH + 0.35, 0, FRONT - DEPTH / 2);
}

function hungBell(k, x, y, z, size) {
  k.lathe([[0, 0], [0.5, 0], [0.45, 0.12], [0.33, 0.5], [0.29, 0.84], [0.12, 1], [0, 1]], 9, 0x71877f, x, y, z, { sr: size, sh: size, smooth: true, mat: MAT.metal });
  k.box(size * 0.95, size * 0.24, size * 0.3, 0x8d5a48, x, y + size * 1.02, z);
  k.box(size * 0.52, size * 0.78, size * 0.22, 0x8d5a48, x, y + size * 1.24, z);
  k.push({ x, y, z });
  k.carving('bellYoke', { size });
  k.pop();
}

function belfryFace(k, half, count) {
  const wide = count === 1 ? 1.7 : 1.15;
  const openings = Array.from({ length: count }, (_, i) => ({ x: (i - (count - 1) / 2) * 1.95, y: 0.6, w: wide, h: 3.5, arch: 'round', pane: null }));
  const height = TOWER.belfry - TOWER.body - 0.9;
  k.wall(TOWER.w, height, 0.7, WARM, openings, 0, 0, half - 0.35);
  for (const opening of openings) {
    k.surround(opening, 0.17, 0.12, TRIM, half);
    hungBell(k, opening.x, 1.05, half - 0.75, count === 1 ? 1.5 : 0.98);
  }
}

function belfry(k, bells) {
  const { w, d, body, belfry: top } = TOWER;
  const height = top - body - 0.9;
  for (const turn of QUARTERS) {
    const sideways = Math.abs(Math.sin(turn)) > 0.5;
    k.push({ y: body, ry: turn, sx: sideways ? d / w - 0.01 : 1 });
    belfryFace(k, (sideways ? w : d) / 2, turn === 0 ? bells : 2);
    k.pop();
  }
  k.box(w - 2.6, height, d - 2.6, 'dark', 0, body, 0);
  k.box(w - 0.2, 0.3, d - 0.2, TRIM, 0, body + height, 0);
}

function crown(k, frontDial) {
  const { w, d, belfry: top, rail, hub, tip, vane } = TOWER;
  k.hipRoof(w - 1, d - 1, 1.5, TILE, 0, top + 0.1, 0, { over: 0 });
  for (const turn of QUARTERS) {
    const sideways = Math.abs(Math.sin(turn)) > 0.5;
    const half = (sideways ? w : d) / 2 - 0.25;
    const length = (sideways ? d : w) - 1.4;
    k.push({ y: top, ry: turn });
    railing(k, length, rail - top, 9, 0, 0, half);
    k.cyl(0.62, 0.62, 0.42, 12, TRIM, 0, 0.55, half, { rx: Math.PI / 2, mat: MAT.smooth });
    k.box(1.3, 0.35, 0.42, TRIM, 0, 0, half);
    k.lathe([[0, 0], [0.3, 0], [0.42, 0.7], [0.25, 1], [0, 1]], 6, TRIM, 0, 1.32, half, { sh: 0.75, sz: 0.4, flat: true, mat: MAT.smooth });
    k.push({ y: 0.76, z: half + 0.21 });
    k.carving('dialFrame', { r: 0.62 });
    if (turn === 0) k.carving(frontDial, { r: 0.62 });
    k.pop();
    k.pop();
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const [x, z] = [sx * (w / 2 - 0.4), sz * (d / 2 - 0.4)];
      k.box(0.82, rail - top + 0.1, 0.82, TRIM, x, top, z);
      k.cone(0.4, 1.75, 4, TRIM, x, rail + 0.1, z, { ry: Math.PI / 4 });
      k.sphere(0.13, TRIM, x, rail + 1.9, z, { seg: 5, rings: 3, flat: true });
    }
  }
  for (let i = 0; i < 4; i++) {
    k.push({ y: rail - 0.55, ry: Math.PI / 4 + (i * Math.PI) / 2 });
    k.extrude(shapeOf(RIB), 0.46, TRIM, 0, 0, 0, { mat: MAT.smooth });
    k.push({ x: 3.2, y: 1.45 });
    k.carving('ribScroll', { r: 0.5 });
    k.pop();
    k.pop();
  }
  k.box(1, 0.9, 1, TRIM, 0, hub - 0.4, 0);
  k.box(1.25, 0.18, 1.25, TRIM, 0, hub + 0.5, 0);
  k.frustum(0.75, 0.75, 0.5, 0.5, 0.8, TRIM, 0, hub + 0.68, 0);
  k.box(0.85, 0.14, 0.85, TRIM, 0, hub + 1.48, 0);
  k.cone(0.42, tip - hub - 1.6, 4, TRIM, 0, hub + 1.6, 0, { ry: Math.PI / 4 });
  k.box(0.05, vane - tip + 0.2, 0.05, 0xc8543c, 0, tip - 0.2, 0);
}

const VANES = {
  north: (k) => {
    for (const [y, half] of [[0.32, 0.2], [0.52, 0.13]]) k.box(half * 2, 0.05, 0.05, 0xc8543c, 0, TOWER.tip + y, 0);
    k.box(0.4, 0.2, 0.04, 0xc8543c, 0.22, TOWER.tip + 0.02, 0);
  },
  south: (k) => {
    k.box(1, 0.05, 0.05, 0xc8543c, 0, TOWER.tip + 0.3, 0);
    k.cone(0.12, 0.26, 4, 0xc8543c, -0.5, TOWER.tip + 0.32, 0, { rz: Math.PI / 2 });
    k.box(0.3, 0.4, 0.04, 0xc8543c, 0.2, TOWER.tip + 0.22, 0);
  },
};

function terraceDoor(k, z) {
  k.surround({ x: 0, y: TERRACE, w: 1.25, h: 2.1 }, 0.3, 0.2, TRIM, z);
  k.box(1.25, 2.1, 0.08, 'wood', 0, TERRACE, z);
  k.box(2.5, 0.25, 0.4, TRIM, 0, TERRACE + 2.4, z + 0.2);
  for (const side of [-1, 1]) k.segment([side * 1.3, TERRACE + 2.75, z + 0.2], [side * 0.42, TERRACE + 3.2, z + 0.2], 0.36, 0.2, TRIM);
  k.sphere(0.4, PALE, 0, TERRACE + 3.4, z + 0.3, { seg: 8, rings: 6, mat: MAT.smooth });
  k.push({ y: TERRACE + 3.4, z: z + 0.3 });
  k.carving('armillary', { r: 0.42 });
  k.pop();
}

function tower(k, side) {
  const { w, d, body } = TOWER;
  const north = side < 0;
  k.push({ x: AXIS + side * (9.65 - w / 2), z: WEST - d / 2 });
  k.box(w, body, d, WARM, 0, 0, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.8, body - TERRACE, 0.8, WARM, sx * (w / 2 - 0.32), TERRACE, sz * (d / 2 - 0.32));
  k.corniceRing(w, d, corniceProfile('band', 0.4), TRIM, 0, TERRACE - 0.5, 0);
  k.corniceRing(w, d, corniceProfile('classic', 0.55), TRIM, 0, body - 0.35, 0);
  terraceDoor(k, d / 2);
  barredWindow(k, { x: 0, y: 14.7, w: 1.25, h: 1.7 }, d / 2);
  pediment(k, 2.5, 0.75, 0.4, TRIM, 0, 17, d / 2 + 0.2, { frame: 0.16 });
  if (!north) {
    k.push({ ry: Math.PI / 2 });
    slit(k, 0.35, 2.6, 0.26, 1.8, w / 2);
    k.surround({ x: 0, y: 9.4, w: 1.15, h: 1.6 }, 0.2, 0.14, TRIM, w / 2);
    k.box(1.15, 1.6, 0.08, 0x8a4a3a, 0, 9.4, w / 2);
    k.box(2, 0.28, 0.4, TRIM, 0, 11.5, w / 2 + 0.2);
    for (const x of [-d / 2 + 0.5, d / 2 - 0.5]) k.box(1, TERRACE - 0.5, 0.5, WARM, x, 0, w / 2 + 0.05);
    k.box(d + 0.3, 1.3, 0.4, TRIM, 0, 0, w / 2 + 0.05);
    k.pop();
  }
  belfry(k, north ? 2 : 1);
  k.corniceRing(w, d, corniceProfile('classic', 0.75), TRIM, 0, TOWER.belfry - 0.9, 0);
  crown(k, north ? 'stoneDial' : 'sundial');
  VANES[north ? 'north' : 'south'](k);
  k.pop();
}

function madonnaFrame(k) {
  const y = TOWER.body;
  const z = WEST - 0.5;
  k.wall(3.7, 3.9, 0.9, WARM, [{ x: 0, y: 0.7, w: 1.05, h: 2.5, arch: 'round', pane: 'graniteDark', inset: 0.6 }], 0, y, z - 0.45);
  k.surround({ x: 0, y: y + 0.7, w: 1.05, h: 2.5, arch: 'round' }, 0.16, 0.12, PALE, z);
  farStatue(k, 1.85, PALE, 0, y + 0.75, z - 0.1, { pose: 'hold', holds: 'child' });
  for (const side of [-1, 1]) {
    k.box(0.5, 3.9, 0.24, TRIM, side * 1.6, y, z + 0.1);
    k.lathe([[0, 0], [0.62, 0], [0.5, 0.35], [0.2, 0.6], [0.26, 0.9], [0, 1]], 6, TRIM, side * 2.15, y, z - 0.4, { sh: 1.3, sz: 0.6, flat: true, mat: MAT.smooth });
    k.extrude(shapeOf([[side * 2.35, 0], [side * 2.2, 0.75], [side * 1.55, 1.35], [side * 1.05, 1.45], [side * 1.15, 0.8], [side * 1.25, 0]]), 1, TRIM, 0, y + 4.1, z - 0.4, { mat: MAT.smooth });
  }
  k.box(4.5, 0.32, 1.4, TRIM, 0, y + 3.85, z - 0.35);
  k.extrude(shapeOf([[-1.1, 0], [1.1, 0], [0.35, 0.65], [0.28, 1.2], [-0.28, 1.2], [-0.35, 0.65]]), 0.7, TRIM, 0, y + 4.15, z - 0.4, { mat: MAT.smooth });
  k.sphere(0.44, TRIM, 0, y + 5.75, z - 0.4, { seg: 9, rings: 6 });
  k.box(0.17, 2.6, 0.17, TRIM, 0, y + 6.1, z - 0.4);
  k.box(1.35, 0.17, 0.17, TRIM, 0, y + 7.5, z - 0.4);
  k.box(0.9, 0.17, 0.17, TRIM, 0, y + 8.05, z - 0.4);
}

function centre(k) {
  const wide = 19.3 - TOWER.w * 2;
  k.push({ x: AXIS });
  k.box(wide + 0.1, TOWER.body, TOWER.d - 0.2, WARM, 0, 0, WEST - TOWER.d / 2 - 0.1);
  k.cornice(wide, corniceProfile('classic', 0.55), TRIM, 0, TOWER.body - 0.35, WEST - 0.2);
  for (const side of [-1, 1]) {
    barredWindow(k, { x: side * 1.7, y: 10, w: 1.3, h: 3 }, WEST - 0.2);
    segPediment(k, 2.6, 0.42, 0.45, TRIM, side * 1.7, 13.6, WEST);
    k.box(2.8, 0.2, 0.5, TRIM, side * 1.7, 13.4, WEST);
  }
  cartouche(k, 1.7, 2.7, 0.3, PALE, 0, 14.5, WEST - 0.05, { scrolls: false });
  k.push({ y: 14.5, z: WEST });
  k.carving('bishopArms', { w: 1.7, h: 2.7 });
  k.pop();
  madonnaFrame(k);
  k.pop();
}

export function westFront(k) {
  porch(k);
  tower(k, -1);
  tower(k, 1);
  centre(k);
}
