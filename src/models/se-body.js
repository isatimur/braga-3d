import { MAT, corniceProfile } from './kit.js';
import { farStatue } from './far-shapes.js';
import { edges, offset } from './geom.js';
import { onEdge, polyCornice } from './metric.js';
import { AISLE, AXIS, NAVE, PALE, QUARTERS, STATUE, TILE, TRIM, WARM, archBand, archPane, archWindow, barredWindow, corbels, flameFinial, gableWall, lantern, leanTo, slit, stoneCross } from './se-parts.js';

const TRANSEPT = { z0: -21.8, z1: -14.6, north: -11.7, south: 16.6, eaves: 13, rise: 2.6 };
const SOUTH_BAYS = [17.2, 10.8];
const SUN_DOOR = { z: 20.7, w: 1.75, h: 4.6 };
const SACRISTY = { x0: 15, x1: 27.4, z0: -13.9, z1: 5.7, eaves: 8.8, rise: 3 };
const APSE = [[AXIS - 5, -21.8], [AXIS - 5, -31.4], [AXIS - 3.1, -34.5], [AXIS + 3.1, -34.5], [AXIS + 5, -31.4], [AXIS + 5, -21.8]];
const APSE_LEVELS = { base: 4.3, sill: 7.8, wall: 14.2, roof: 15.3, rail: 17.1 };

function nave(k) {
  const { x0, x1, z0, z1, eaves, ridge } = NAVE;
  const length = z1 - z0;
  const middle = (z0 + z1) / 2;
  k.box(x1 - x0, eaves, length, WARM, AXIS, 0, middle);
  k.gableRoof(x1 - x0, length, ridge - eaves, TILE, AXIS, eaves, middle, { over: 0.45, overEnd: 0 });
  for (const side of [-1, 1]) {
    const wall = side < 0 ? AISLE.north : AISLE.south;
    const inner = AXIS + side * 4;
    k.box(Math.abs(wall - inner), AISLE.eaves, length, WARM, (wall + inner) / 2, 0, middle);
    leanTo(k, side < 0
      ? { along: length, x0: wall, x1: inner, y0: AISLE.eaves, y1: AISLE.top, z: middle }
      : { along: length, x0: inner, x1: wall, y0: AISLE.top, y1: AISLE.eaves, z: middle });
    k.push({ x: inner, z: middle, ry: (side * Math.PI) / 2 });
    corbels(k, length, eaves - 0.3, 0);
    for (let bay = 0; bay < 6; bay++) {
      const u = side * (length / 2 - 0.6 - (bay + 0.5) * 6.3);
      archWindow(k, { x: u, y: AISLE.top + 0.25, w: 0.42, h: 1.15, steps: 6 }, TRIM, 0, { band: 0.14, depth: 0.12 });
      k.cyl(0.2, 0.2, eaves - AISLE.top - 0.2, 7, TRIM, u + 3.15, AISLE.top, 0.12);
    }
    k.pop();
  }
}

function sunDoor(k) {
  const orders = [[1.75, 0, 0.1], [2.5, 0.35, 0.2], [3.3, 0.7, 0.32]];
  k.push({ x: AISLE.south, z: SUN_DOOR.z, ry: Math.PI / 2 });
  k.box(6.2, 7.2, 0.4, WARM, 0, 0, 0.1);
  for (const [w, grow, z] of orders) archBand(k, { w, h: SUN_DOOR.h + grow + w / 2 - 0.85 }, 0.36, 0.3, grow === 0.35 ? WARM : TRIM, z + 0.35);
  archPane(k, { w: 1.75, h: SUN_DOOR.h }, TRIM, 0.36, { mat: MAT.smooth });
  k.box(1.5, 3.55, 0.1, 'wood', 0, 0.2, 0.36);
  k.push({ z: 0.42 });
  k.carving('sunDoor', { w: SUN_DOOR.w, h: SUN_DOOR.h });
  k.pop();
  k.box(4.4, 0.18, 1.5, TRIM, 0, 0, 1);
  k.box(3.8, 0.18, 1, TRIM, 0, 0.18, 0.8);
  for (let i = 0; i <= 12; i++) k.box(0.035, 1.7, 0.035, 'iron', (i / 12 - 0.5) * 3.8, 0.36, 1.2);
  k.box(3.8, 0.06, 0.06, 'iron', 0, 2, 1.2);
  k.pop();
}

function southAisle(k) {
  k.push({ x: AISLE.south, z: (NAVE.z1 + SACRISTY.z1) / 2, ry: Math.PI / 2 });
  corbels(k, NAVE.z1 - SACRISTY.z1, AISLE.eaves - 0.3, 0);
  k.pop();
  for (const z of SOUTH_BAYS) {
    k.box(1.3, 5.2, 1.1, WARM, AISLE.south, 0, z);
    k.box(0.8, 3.5, 1, WARM, AISLE.south, 5.2, z);
    k.box(1.6, 1.2, 1.3, TRIM, AISLE.south, 0, z);
  }
  k.push({ x: AISLE.south, ry: Math.PI / 2 });
  for (const z of [14, 8.2]) slit(k, -z, 4.9, 0.2, 1.9, 0);
  for (const z of [22.6, 18.6]) slit(k, -z, 7.7, 0.12, 0.7, 0);
  k.pop();
  sunDoor(k);
}

function sacristyObelisk(k, x, z) {
  k.box(1.1, 0.9, 1.1, TRIM, x, SACRISTY.eaves, z);
  for (let step = 0; step < 3; step++) {
    const w = 0.85 - step * 0.2;
    const y = SACRISTY.eaves + 0.9 + step * 0.75;
    k.frustum(w, w, w * 0.75, w * 0.75, 0.6, TRIM, x, y, z);
    k.box(w, 0.15, w, TRIM, x, y + 0.6, z);
  }
  k.sphere(0.2, TRIM, x, SACRISTY.eaves + 3.3, z, { seg: 6, rings: 4 });
}

function sacristy(k) {
  const { x0, x1, z0, z1, eaves, rise } = SACRISTY;
  const wide = x1 - x0;
  const long = z1 - z0;
  const middle = (z0 + z1) / 2;
  const recess = { x: -0.2, y: 3.1, w: 12.4, h: 3.5 };
  k.box(wide - 1.2, eaves, long, WARM, (x0 + x1 - 1.2) / 2, 0, middle);
  k.push({ x: x1, z: middle, ry: Math.PI / 2 });
  k.wall(long, eaves, 1.2, WARM, [{ ...recess, pane: null }], 0, 0, -0.6);
  for (let i = 0; i < 4; i++) {
    const x = recess.x - recess.w / 2 + (i + 0.5) * (recess.w / 4);
    if (i) k.frustum(0.9, 1.2, 0.9, 1.2, recess.h, WARM, x - recess.w / 8, recess.y, -0.6);
    barredWindow(k, { x, y: recess.y + 0.5, w: 1.5, h: 2.4 }, -1.18);
  }
  k.surround(recess, 0.28, 0.12, TRIM, 0);
  k.box(long + 0.6, 1, 0.35, TRIM, 0, 0, 0.12);
  k.cornice(long + 0.3, corniceProfile('base', 0.35), TRIM, 0, 1.6, 0);
  k.cornice(long + 0.6, corniceProfile('classic', 0.5), TRIM, 0, eaves - 0.4, 0);
  for (const side of [-1, 1]) k.box(1.4, eaves, 0.2, WARM, side * (long / 2 - 0.7), 0, 0.08);
  k.pop();
  k.gableRoof(wide, long - 0.8, rise, TILE, (x0 + x1) / 2, eaves, middle, { over: 0.3, overEnd: 0 });
  for (const [z, turn] of [[z1, 0], [z0, Math.PI]]) {
    k.push({ x: (x0 + x1) / 2, z, ry: turn });
    gableWall(k, wide, eaves, rise + 0.4, 0.6, WARM, 0.05);
    k.box(wide + 0.4, 1, 0.4, TRIM, 0, 0, 0.1);
    if (!turn) {
      k.cyl(0.62, 0.62, 0.2, 14, TRIM, 0, 8.4, 0.1, { rx: Math.PI / 2, sx: 1.5 });
      k.cyl(0.42, 0.42, 0.26, 14, 'dark', 0, 8.4, 0.12, { rx: Math.PI / 2, sx: 1.6 });
    }
    k.pop();
    for (const x of [x0 + 0.7, x1 - 0.7]) sacristyObelisk(k, x, z - Math.sign(z - middle) * 0.6);
  }
}

function transept(k) {
  const { z0, z1, north, south, eaves, rise } = TRANSEPT;
  const depth = z1 - z0;
  const z = (z0 + z1) / 2;
  k.box(south - north, eaves, depth, WARM, (north + south) / 2, 0, z);
  k.gableRoof(depth, south - north, rise, TILE, (north + south) / 2, eaves, z, { ry: Math.PI / 2, over: 0.35, overEnd: 0 });
  for (const [x, turn] of [[south, Math.PI / 2], [north, -Math.PI / 2]]) {
    k.push({ x, z, ry: turn });
    gableWall(k, depth, eaves, rise + 0.7, 0.7, WARM, 0.1);
    stoneCross(k, 0, eaves + rise + 0.8, -0.25);
    archWindow(k, { x: 0, y: 8.8, w: 1, h: 2.6 }, TRIM, 0.1);
    k.pop();
    for (const end of [z0 + 0.5, z1 - 0.5]) flameFinial(k, 1.9, x - Math.sign(x - AXIS) * 0.4, eaves, end);
  }
}

function clippedPinnacle(k, x, z, y, h) {
  k.box(0.75, h * 0.42, 0.75, TRIM, x, y, z, { ry: Math.PI / 4 });
  k.lathe([[0, 0], [0.62, 0], [0.4, 0.2], [0.52, 0.3], [0.26, 0.55], [0.34, 0.64], [0, 1]], 5, TRIM, x, y + h * 0.42, z, { sh: h * 0.58, flat: true, mat: MAT.smooth });
  k.push({ x, y, z });
  k.carving('leafPinnacle', { h });
  k.pop();
}

function apseFace(k, edge, middle) {
  const { sill, wall, roof, rail } = APSE_LEVELS;
  onEdge(k, edge);
  const wide = middle ? 1.9 : 1.3;
  archWindow(k, { x: 0, y: sill + 0.7, w: wide, h: 5, pointed: 1 }, PALE, 0, { band: 0.32, depth: 0.28, pane: 'glass' });
  k.push({ y: sill + 0.7, z: 0.1 });
  k.carving('leadedGlass', { w: wide, h: 5 });
  k.pop();
  k.box(edge.len, 0.3, 0.22, TRIM, 0, roof, -0.1);
  k.box(edge.len, 0.2, 0.26, TRIM, 0, rail - 0.35, -0.1);
  const posts = Math.max(2, Math.round(edge.len / 0.9));
  for (let i = 0; i < posts; i++) k.box(0.16, rail - roof, 0.14, TRIM, (i + 0.5 - posts / 2) * (edge.len / posts), roof, -0.1);
  k.push({ y: roof + 0.3, z: -0.1 });
  k.carving('stoneLace', { w: edge.len - 0.5, h: rail - roof - 0.65 });
  k.pop();
  k.push({ y: wall, z: 0 });
  k.carving('leafFrieze', { w: edge.len });
  k.pop();
  k.pop();
}

function nursingMadonna(k) {
  const y = APSE_LEVELS.base;
  k.push({ x: AXIS, z: -34.75, ry: Math.PI });
  k.lathe([[0, 0], [0.2, 0.1], [0.42, 0.85], [0.45, 1], [0, 1]], 6, PALE, 0, y + 0.1, 0.2, { sh: 0.7, flat: true, mat: MAT.smooth });
  farStatue(k, 1.5, STATUE, 0, y + 0.8, 0.3, { pose: 'hold', holds: 'child' });
  k.lathe([[0, 0], [0.4, 0], [0.42, 0.25], [0.2, 0.32], [0.16, 0.6], [0, 1]], 6, STATUE, 0, y + 2.4, 0.26, { sh: 1.5, flat: true, mat: MAT.smooth });
  k.push({ y: y + 2.4, z: 0.26 });
  k.carving('canopy', { r: 0.42, h: 1.5 });
  k.pop();
  for (const side of [-1, 1]) {
    k.box(1.1, 1.2, 0.14, TRIM, side * 1.6, y + 0.8, 0.05);
    k.push({ x: side * 1.6, y: y + 0.45, z: 0.1 });
    k.carving(side < 0 ? 'royalArms' : 'sousaArms', { w: 1.15, h: 1.65 });
    k.pop();
  }
  k.pop();
}

function apse(k) {
  const { base, sill, wall, roof } = APSE_LEVELS;
  k.prism(offset(APSE, 0.45), -0.5, 1.7, TRIM);
  k.prism(offset(APSE, 0.25), 0, base, WARM);
  k.prism(APSE, 0, roof, WARM);
  for (const y of [base - 0.15, sill]) polyCornice(k, APSE, y, corniceProfile('band', 0.45), TRIM, { minLen: 1 });
  polyCornice(k, APSE, wall, corniceProfile('classic', 0.75), TRIM);
  polyCornice(k, APSE, wall - 0.6, corniceProfile('band', 0.4), PALE);
  k.prism(offset(APSE, -0.6), roof, 0.9, TILE);
  k.gableRoof(8, 9.5, 2, TILE, AXIS, roof + 0.4, -27, { over: 0.2 });
  const faces = edges(APSE).filter((edge) => edge.nz < 0.5);
  for (const edge of faces) if (edge.mz < -24) apseFace(k, edge, edge.nz < -0.9);
  for (const [x, z] of APSE.slice(1, 5)) {
    clippedPinnacle(k, x, z, roof - 0.2, 4.4);
    if (z < -32) continue;
    const px = x + Math.sign(x - AXIS) * 1.6;
    k.box(1, sill, 1, WARM, px, 0, z);
    k.box(0.7, wall - sill, 0.7, TRIM, px, sill, z);
    k.segment([px, wall - 0.8, z], [x, wall + 0.6, z], 0.35, 0.45, TRIM);
    k.segment([px, 9.6, z], [x, 11, z], 0.3, 0.35, TRIM);
    clippedPinnacle(k, px, z, wall, 3.8);
  }
  nursingMadonna(k);
}

const HEAD_CHAPELS = [
  { x0: -11.6, x1: AXIS - 5, z0: -30.2, z1: -21.8, h: 8, rise: 2.4 },
  { x0: AXIS + 5, x1: 16.2, z0: -31, z1: -21.8, h: 8, rise: 2.2 },
  { x0: 16.2, x1: 26.4, z0: -30.4, z1: -13.9, h: 8, rise: 2.6 },
];

function headChapels(k) {
  for (const { x0, x1, z0, z1, h, rise } of HEAD_CHAPELS) {
    const box = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]];
    const at = [(x0 + x1) / 2, (z0 + z1) / 2];
    k.prism(box, -0.5, h + 0.5, WARM);
    polyCornice(k, box, h - 0.4, corniceProfile('eave', 0.4), TRIM);
    k.hipRoof(x1 - x0, z1 - z0, rise, TILE, at[0], h, at[1], { over: 0.4 });
    k.push({ x: at[0], z: z0, ry: Math.PI });
    for (const y of [2.2, 5.6]) barredWindow(k, { x: 0, y, w: 1.1, h: 1.3 }, 0);
    k.pop();
  }
  k.push({ x: HEAD_CHAPELS[2].x1, ry: Math.PI / 2 });
  for (const z of [-18, -22, -26]) for (const y of [2.2, 5.6]) barredWindow(k, { x: -z, y, w: 1.1, h: 1.3 }, 0);
  k.pop();
}

export function churchBody(k) {
  nave(k);
  southAisle(k);
  sacristy(k);
  transept(k);
  apse(k);
  headChapels(k);
  lantern(k, { x: AXIS, z: 17, w: 8.2, d: 7, base: 10, eaves: 17, rise: 2.8, rounds: [{ turn: 0, r: 0.8, y: 15.3 }, { turn: Math.PI, r: 0.8, y: 15.3 }] });
  lantern(k, { x: AXIS, z: -18.2, w: 8.4, d: 8.2, base: 10, eaves: 18, rise: 3.5, rounds: QUARTERS.map((turn) => ({ turn, r: 1.25, y: 16.2 })) });
}
