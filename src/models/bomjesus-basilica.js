import { corniceProfile, MAT } from './kit.js';
import { win, pediment, segPediment, bell } from './parts.js';
import { farArchedWindow, farArms, farFinial, farStatue, farUrn } from './far-shapes.js';
import { clean } from './geom.js';
import { polyCornice } from './metric.js';

const G = 'granite';
const GL = 'graniteLight';
const TAU = Math.PI * 2;
const FACES = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

const SILL = 1.3;
const LEFT = -12.4;
const RIGHT = 11.6;
const TOWER_W = 5.9;
const CROSSING_Z = -3;
const CHAPEL_X = 12.2;
const FIRST_CORNICE = 9.8;
const BALCONY_FLOOR = 10;
const LANTERN_R = 7.1;

const EVANGELIST_POSES = ['hold', 'raise', 'hold', 'hold'];

function carved(k, kind, data, x, y, z) {
  k.push({ x, y, z });
  k.carving(kind, data);
  k.pop();
}

function latticeWindow(k, x, y, w, h, z, o) {
  win(k, x, y, w, h, z, o);
  carved(k, 'glazing', { w, h, arch: o.arch }, x, y, z + 0.07);
}

function octagonRing(k, r, fromY, height, draw) {
  for (let side = 0; side < 8; side++) {
    const middle = ((side + 0.5) / 8) * TAU;
    k.push({ x: Math.sin(middle) * r * Math.cos(Math.PI / 8), y: fromY, z: Math.cos(middle) * r * Math.cos(Math.PI / 8), ry: middle });
    draw(side, height);
    k.pop();
  }
}

function lantern(k, { base, eaves, apex, finial }) {
  const drum = eaves - base;
  k.push({ z: CROSSING_Z });
  k.cyl(LANTERN_R, LANTERN_R, drum, 8, 'plaster', 0, base, 0);
  octagonRing(k, LANTERN_R, base, drum, (side, height) => {
    const edge = LANTERN_R * Math.sin(Math.PI / 8);
    k.box(0.7, height, 0.35, G, -edge + 0.1, 0, 0.05);
    k.box(0.7, height, 0.35, G, edge - 0.1, 0, 0.05);
    if (side % 2) latticeWindow(k, 0, height - 3.4, 1.5, 2.4, 0.05, { bw: 0.3, depth: 0.25, trim: G });
    else {
      k.cyl(0.95, 0.95, 0.3, 12, G, 0, height - 2.2, 0.1, { rx: Math.PI / 2, sz: 1.25 });
      k.cyl(0.65, 0.65, 0.34, 12, 'glass', 0, height - 2.2, 0.12, { rx: Math.PI / 2, sz: 1.3 });
    }
  });
  k.cyl(LANTERN_R + 0.55, LANTERN_R + 0.1, 0.55, 8, G, 0, eaves - 0.55, 0);
  k.cone(LANTERN_R + 0.6, apex - eaves, 8, 'terracotta', 0, eaves, 0);
  farFinial(k, { r: 1, h: finial - apex + 0.3 }, G, 0, apex - 0.3, 0);
  k.pop();
}

function transeptChapel(k, side, { eaves, top, finial }) {
  const plan = [[CHAPEL_X * side, 2.3], [15 * side, 2.3], [17 * side, 0], [17 * side, -6], [15 * side, -8.3], [CHAPEL_X * side, -8.3]];
  k.prism(plan, SILL, eaves - SILL, 'plaster');
  for (const [x, z] of plan.slice(1, 5)) k.box(0.7, eaves - SILL, 0.7, G, x, SILL, z);
  k.push({ x: 17 * side, ry: (side * Math.PI) / 2 });
  latticeWindow(k, side * 3, SILL + 2.6, 1.6, 3.4, 0, { arch: 'round', bw: 0.35, depth: 0.3, trim: G });
  k.pop();
  polyCornice(k, plan, eaves - 0.7, corniceProfile('classic', 0.6), G);
  k.dome(5.1, 'lead', CHAPEL_X * side, eaves, CROSSING_Z, { seg: 14, rings: 5, sy: (top - eaves) / 5.1, sx: 0.92 });
  farUrn(k, { r: 1.4, h: finial - top + 0.2 }, G, (CHAPEL_X + 0.7) * side, top - 0.2, CROSSING_Z);
}

function body(k, outline, { front, ridge, chapels }) {
  const eaves = ridge - 3.4;
  const centre = (LEFT + RIGHT) / 2;
  const nave = clean([[LEFT, -8.3], [RIGHT, -8.3], [RIGHT, front - TOWER_W], [LEFT, front - TOWER_W]]);
  const chancel = clean(outline.filter(([, z]) => z < -7.5));
  k.prism(outline, -3, 3 + SILL, G);
  k.prism(nave, SILL, eaves - SILL, 'plaster');
  k.prism(chancel, SILL, eaves - 2.2 - SILL, 'plaster');
  for (const [x, z] of [[LEFT, 2.6], [RIGHT, 2.6], [LEFT, -8.3], [RIGHT, -8.3], [-7, -24.8], [7, -24.8]]) k.box(0.9, eaves - 1, 0.9, G, x, SILL, z);
  polyCornice(k, nave, eaves - 0.7, corniceProfile('classic', 0.7), G);
  polyCornice(k, chancel, eaves - 2.8, corniceProfile('classic', 0.6), G);
  const length = front - TOWER_W + 8.3;
  k.gableRoof(RIGHT - LEFT - 1, length, ridge - eaves, 'terracotta', centre, eaves, -8.3 + length / 2, { over: 0.4 });
  k.hipRoof(14, 19, 2.6, 'terracotta', 0, eaves - 2.2, -17.5, { over: 0.4 });
  for (const side of [-1, 1]) {
    k.push({ x: side > 0 ? RIGHT : LEFT, ry: (side * Math.PI) / 2 });
    for (const z of [7.5, 15]) for (const [y, h] of [[4, 2.8], [11.4, 3.4]]) latticeWindow(k, -side * z, y, 1.7, h, 0, { bw: 0.35, depth: 0.3, trim: G });
    k.pop();
    transeptChapel(k, side, chapels);
  }
}

function centralBay(k, { front, upper, apex, crossTop }) {
  const width = RIGHT - LEFT - 2 * TOWER_W;
  const door = { x: 0, y: 0, w: 2.4, h: 5.6, pane: 'dark' };
  const windows = [
    { x: 0, y: BALCONY_FLOOR + 0.3 - SILL, w: 2.4, h: 4.6, arch: 'round', pane: 'glass', emit: 0.25 },
    { x: -3.9, y: BALCONY_FLOOR + 0.6 - SILL, w: 1.4, h: 2.9, pane: 'glass' },
    { x: 3.9, y: BALCONY_FLOOR + 0.6 - SILL, w: 1.4, h: 2.9, pane: 'glass' },
  ];
  const niches = [-3.9, 3.9].map((x) => ({ x, y: 2.7, w: 1.4, h: 2.7, arch: 'round', pane: GL }));
  const holes = [door, ...windows, ...niches];
  k.push({ x: (LEFT + RIGHT) / 2 });
  k.wall(width, upper - SILL, 1.2, 'plaster', holes, 0, SILL, front - 0.6, { inset: 0.8 });
  for (const hole of holes) k.surround({ ...hole, y: hole.y + SILL }, 0.32, 0.25, G, front);
  for (const { x, y, w, h, arch } of windows) carved(k, 'glazing', { w, h, arch }, x, y + SILL, front - 0.74);
  carved(k, 'tympanum', { w: width - 2, h: apex - upper - 0.8 }, 0, upper + 0.45, front + 0.32);
  k.box(2.4, 1.6, 0.12, 'maroon', 0, SILL + 4, front - 0.5);
  for (const [i, x] of [-3.9, 3.9].entries()) {
    k.box(1.9, 1.7, 0.4, G, x, SILL + 0.6, front + 0.1);
    pediment(k, 2.2, 0.5, 0.35, G, x, SILL + 5.85, front + 0.2, { frame: 0.16 });
    segPediment(k, 2.4, 0.4, 0.4, G, x, BALCONY_FLOOR + 4, front + 0.2);
    farStatue(k, 2, GL, x, SILL + 2.75, front - 0.2, { pose: i ? 'hold' : 'raise' });
  }
  for (const [i, x] of [-5.6, -2.35, 2.35, 5.6].entries()) {
    k.box(1.25, 1.25, 1.35, G, x, SILL, front + 0.6);
    k.column(6.2, 0.4, GL, x, SILL + 1.2, front + 0.6, { seg: 10, smooth: true });
    k.box(0.8, upper - BALCONY_FLOOR - 1.1, 0.4, G, x, BALCONY_FLOOR, front + 0.15);
    k.box(1.05, 0.5, 0.55, G, x, upper - 1.5, front + 0.2);
    carved(k, 'capital', { w: 0.95, tall: 0.6, color: G }, x, upper - 1.6, front + 0.45);
    k.box(0.9, 1.4, 0.9, G, x, BALCONY_FLOOR, front + 1.3);
    farStatue(k, 2.1, GL, x, BALCONY_FLOOR + 1.4, front + 1.3, { pose: EVANGELIST_POSES[i], holds: 'book' });
  }
  k.box(width + 0.6, 1.1, 1.7, G, 0, SILL + 7.4, front + 0.3);
  k.box(width + 1.4, 0.35, 2.4, G, 0, BALCONY_FLOOR - 0.35, front + 0.6);
  k.balustrade(width, 1.3, G, 0, BALCONY_FLOOR, front + 1.3, { cheap: true, d: 0.3, sp: 0.55 });
  k.box(width + 0.4, 0.7, 1.3, G, 0, upper - 1, front);
  k.box(width + 1.2, 0.35, 1.9, G, 0, upper - 0.3, front + 0.15);
  pediment(k, width + 0.5, apex - upper, 0.9, G, 0, upper + 0.2, front - 0.1, { frame: 0.4 });
  farArms(k, 1.5, 2.1, 0.5, G, 0, upper - 1.3, front + 0.9);
  k.box(0.9, 0.9, 0.9, G, 0, apex, front - 0.1);
  k.box(0.28, crossTop - apex - 0.9, 0.28, G, 0, apex + 0.9, front - 0.1);
  k.box(1.7, 0.28, 0.28, G, 0, crossTop - 1.2, front - 0.1);
  for (let step = 0; step < 6; step++) k.box(width + 3.4 - step * 0.7, SILL / 6, 3.6 - step * 0.5, G, 0, (step * SILL) / 6, front + 1.7 - step * 0.25);
  k.pop();
}

function towerCrown(k, from, top) {
  const stage = 3.4;
  const w = 3.9;
  k.box(w, stage, w, G, 0, from, 0);
  for (const ry of FACES) {
    k.push({ y: from, ry });
    segPediment(k, TOWER_W + 0.6, 0.75, 0.5, G, 0, 0, TOWER_W / 2);
    farArchedWindow(k, { w: 1, h: 1.7 }, G, 0, 1, w / 2);
    segPediment(k, 2.5, 0.45, 0.6, G, 0, 3, w / 2 - 0.1);
    k.pop();
  }
  for (const [x, z] of CORNERS) {
    k.push({ x: x * 2.05, z: z * 2.05, ry: Math.PI / 4 });
    k.box(0.95, stage, 0.95, G, 0, from, 0);
    k.box(1.4, 0.3, 1.4, G, 0, from + stage, 0);
    farFinial(k, { r: 0.95, h: 2 }, G, 0, from + stage + 0.3, 0);
    k.pop();
  }
  const dome = from + stage;
  k.lathe([[0, 0], [1, 0], [1.02, 0.12], [0.86, 0.42], [0.55, 0.68], [0.42, 0.86], [0.5, 0.92], [0.5, 1], [0, 1]], 10, G, 0, dome, 0, { sr: 1.95, sh: 2.9, smooth: true });
  farUrn(k, { r: 1.7, h: top - dome - 2.9, seg: 12 }, G, 0, dome + 2.9, 0);
}

function tower(k, x, { front, upper, belfryTop, top }) {
  const attic = 3;
  const belfry = upper + attic;
  const opening = { x: 0, y: 0.5, w: 2, h: 4.6, arch: 'round', pane: null };
  const height = belfryTop - 1 - belfry;
  k.push({ x, z: front - TOWER_W / 2 });
  k.box(TOWER_W + 0.5, SILL + 1.6, TOWER_W + 0.5, G, 0, 0, 0);
  k.box(TOWER_W, upper - SILL, TOWER_W, 'plaster', 0, SILL, 0);
  for (const [qx, qz] of CORNERS) k.box(1.1, upper - SILL, 1.1, G, qx * (TOWER_W / 2 - 0.42), SILL, qz * (TOWER_W / 2 - 0.42));
  k.box(TOWER_W + 0.4, 1.1, TOWER_W + 0.4, G, 0, SILL + 7.4, 0);
  k.corniceRing(TOWER_W + 0.2, TOWER_W + 0.2, corniceProfile('band', 0.6), G, 0, FIRST_CORNICE - 0.4, 0);
  latticeWindow(k, 0, SILL + 2.4, 1.35, 2.8, TOWER_W / 2, { bw: 0.3, depth: 0.25, trim: G, pane: 'glass', head: 'seg' });
  latticeWindow(k, 0, BALCONY_FLOOR + 1.4, 1.35, 2.7, TOWER_W / 2, { bw: 0.3, depth: 0.25, trim: G, pane: 'glass', head: 'flat' });
  k.balustrade(2.6, 1.1, G, 0, BALCONY_FLOOR, TOWER_W / 2 + 0.2, { cheap: true, d: 0.25, sp: 0.5 });
  k.cyl(0.85, 0.85, 0.3, 12, G, 0, SILL + 14.95, TOWER_W / 2 + 0.1, { rx: Math.PI / 2, smooth: true });
  k.cyl(0.55, 0.55, 0.12, 12, 'white', 0, SILL + 15.04, TOWER_W / 2 + 0.24, { rx: Math.PI / 2, smooth: true });
  k.box(TOWER_W + 0.2, 0.8, TOWER_W + 0.2, G, 0, upper - 1.1, 0);
  k.corniceRing(TOWER_W, TOWER_W, corniceProfile('classic', 0.6), G, 0, upper - 0.4, 0);
  k.box(TOWER_W, attic, TOWER_W, G, 0, upper, 0);
  k.box(3.4, 1.1, TOWER_W + 0.1, 'plaster', 0, upper + 1.3, 0, { mat: MAT.render });
  k.box(TOWER_W + 0.35, 0.3, TOWER_W + 0.35, G, 0, belfry - 0.3, 0);
  for (const ry of FACES) {
    k.push({ y: belfry, ry });
    k.wall(TOWER_W, height, 0.8, 'plaster', [opening], 0, 0, TOWER_W / 2 - 0.4);
    k.surround(opening, 0.45, 0.2, G, TOWER_W / 2);
    for (const side of [-1, 1]) {
      k.box(0.95, height, 0.35, G, side * (TOWER_W / 2 - 0.4), 0, TOWER_W / 2);
      k.box(1.15, 0.7, 0.5, GL, side * (TOWER_W / 2 - 0.4), height - 0.7, TOWER_W / 2 + 0.05);
      carved(k, 'capital', { w: 1, tall: 0.75, color: G }, side * (TOWER_W / 2 - 0.4), height - 0.72, TOWER_W / 2 + 0.3);
    }
    k.pop();
  }
  k.box(TOWER_W - 2.4, height, TOWER_W - 2.4, 'dark', 0, belfry, 0);
  k.box(1.9, 0.5, 0.35, 'maroon', 0, belfry + 3.2, TOWER_W / 2 - 0.55);
  bell(k, 1.5, 0, belfry + 1.7, TOWER_W / 2 - 0.55);
  k.box(TOWER_W + 0.25, 0.7, TOWER_W + 0.25, G, 0, belfryTop - 1, 0);
  k.corniceRing(TOWER_W + 0.1, TOWER_W + 0.1, corniceProfile('classic', 0.65), G, 0, belfryTop - 0.4, 0);
  towerCrown(k, belfryTop + 0.1, top);
  k.pop();
}

export function basilica(k, footprint, dims) {
  const above = dims.height_m;
  const front = footprint.box.z1;
  body(k, footprint.outline, {
    front,
    ridge: above.nave_ridge,
    chapels: { eaves: above.transept_chapel_eaves, top: above.transept_chapel_dome, finial: above.transept_chapel_finial },
  });
  lantern(k, { base: above.nave_ridge - 3.6, eaves: above.lantern_eaves, apex: above.lantern_apex, finial: above.lantern_finial });
  centralBay(k, { front, upper: above.upper_cornice, apex: above.facade_pediment, crossTop: above.facade_cross });
  for (const x of [LEFT + TOWER_W / 2, RIGHT - TOWER_W / 2]) tower(k, x, { front, upper: above.upper_cornice, belfryTop: above.belfry_cornice, top: above.towers });
}
