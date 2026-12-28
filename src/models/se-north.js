import { MAT, corniceProfile, PROFILES } from './kit.js';
import { bbox, centroid, clean, edges, offset } from './geom.js';
import { polyCornice, polyWindows } from './metric.js';
import { PALE, TILE, TRIM, WARM, archBand, archPane, archWindow, corbels, gableWall, stoneCross } from './se-parts.js';

const CLOISTER = { wall: 6.2, rail: 7.1 };

function cloister(k, garden, range) {
  const green = clean(garden.pts);
  const walk = offset(green, 0.1);
  k.prism(range, -0.5, CLOISTER.wall + 0.5, 'plaster', { holes: [walk] });
  k.prism(offset(range, -0.4), CLOISTER.wall, 0.12, 0xb98e78, { holes: [offset(green, 0.4)], mat: MAT.smooth });
  k.prism(green, -0.2, 0.32, 'grass');
  for (const edge of edges(green)) {
    k.push({ x: edge.mx, z: edge.mz, ry: edge.ry + Math.PI });
    for (let bay = -1; bay <= 1; bay++) {
      const opening = { x: (bay * edge.len) / 3, y: 0.3, w: 2.5, h: 4.3 };
      archWindow(k, opening, TRIM, 0.02, { band: 0.25, depth: 0.16 });
      k.push({ x: opening.x, y: opening.y, z: 0.12 });
      k.carving('glazing', { w: opening.w, h: opening.h });
      k.pop();
    }
    for (let pier = -1.5; pier <= 1.5; pier++) k.box(0.5, CLOISTER.wall - 0.4, 0.2, TRIM, (pier * edge.len) / 3.05, 0, 0.08);
    k.box(edge.len, 0.4, 0.45, TRIM, 0, CLOISTER.wall - 0.4, 0.1);
    k.box(edge.len, 0.14, 0.24, TRIM, 0, CLOISTER.rail - 0.14, 0);
    for (let i = 0; i < 14; i++) k.box(0.13, CLOISTER.rail - CLOISTER.wall, 0.13, TRIM, ((i + 0.5) / 14 - 0.5) * edge.len, CLOISTER.wall, 0);
    k.pop();
  }
  const [x, z] = centroid(green);
  for (let step = 0; step < 3; step++) k.box(4.2 - step * 0.9, 0.2, 4.2 - step * 0.9, TRIM, x, 0.1 + step * 0.2, z);
  k.lathe(PROFILES.basin, 12, TRIM, x, 0.7, z, { sr: 1.1, sh: 1.1, smooth: true });
  k.cyl(0.95, 0.95, 0.06, 12, 'water', x, 1.68, z);
  k.marker('fountain', x, 1.8, z, { kind: 'basin', name: 'cloister', r: 1 });
  for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) k.sphere(0.8, 'hedge', x + dx, 0.6, z + dz, { seg: 7, rings: 5, mat: MAT.leaf });
}

function kingsChapel(k) {
  const [x0, x1] = [-12.6, -4.4];
  const plan = [[x0, 0.3], [x0, -10.6], [x0 + 2.2, -13.9], [x1, -13.9], [x1, 0.3]];
  const eaves = 9.4;
  k.prism(plan, -0.5, eaves + 0.5, WARM);
  polyCornice(k, plan, eaves - 0.4, corniceProfile('band', 0.4), TRIM);
  k.hipRoof(x1 - x0, 14.2, 2, TILE, (x0 + x1) / 2, eaves, -6.8, { over: 0.35 });
  for (const z of [0, -5.2, -10.4]) {
    k.box(1.6, 4.6, 0.9, WARM, x0, 0, z);
    k.box(1.1, 3.4, 0.8, WARM, x0, 4.6, z);
  }
  k.push({ x: x0, ry: -Math.PI / 2 });
  for (const z of [-2.6, -7.8]) {
    archWindow(k, { x: z, y: 3, w: 1.4, h: 4.8, pointed: 1 }, TRIM, 0);
    k.push({ x: z, y: 3, z: 0.12 });
    k.carving('lancetTracery', { w: 1.4, h: 4.8 });
    k.pop();
  }
  k.pop();
}

function gabledChapel(k, pts, { eaves, rise, door, corbelled }) {
  const { x0, x1, z0, z1 } = bbox(pts);
  const [x, wide, long] = [(x0 + x1) / 2, x1 - x0, z1 - z0];
  k.box(wide, eaves + 0.5, long, WARM, x, -0.5, (z0 + z1) / 2);
  k.gableRoof(wide, long - 0.4, rise, TILE, x, eaves, (z0 + z1) / 2, { over: 0.3, overEnd: 0 });
  for (const [z, turn] of [[z1, 0], [z0, Math.PI]]) {
    k.push({ x, z, ry: turn });
    gableWall(k, wide, eaves, rise + 0.6, 0.7, WARM, 0.1);
    stoneCross(k, 0, eaves + rise + 0.7, -0.25, 1.5);
    k.pop();
  }
  k.push({ x, z: z1 + 0.1 });
  k.box(wide, 0.28, 0.24, TRIM, 0, eaves - 1, 0.05);
  k.box(wide, 0.16, 0.18, TRIM, 0, 3.5, 0.05);
  k.box(wide + 0.1, 1.1, 0.25, TRIM, 0, 0, 0.05);
  archWindow(k, { x: 0.3, y: eaves - 0.6, w: 0.75, h: 2.1, pointed: 0.7 }, TRIM, 0, { band: 0.3 });
  for (const [grow, z] of [[0, 0.1], [0.55, 0.2], [1.1, 0.3]]) archBand(k, { w: door + grow, h: 4.5 + grow / 2, pointed: 0.75 }, 0.28, 0.24, grow === 0.55 ? PALE : TRIM, z);
  archPane(k, { w: door, h: 4.5, pointed: 0.75 }, 'wood', 0.06);
  k.push({ z: 0.12 });
  k.carving('doorPanels', { w: door, h: 3.4 });
  k.pop();
  for (const u of [-0.42, -0.02, 0.3]) k.box(0.4, 0.4, 0.5, TRIM, u * wide, eaves - 2.1, 0.2);
  k.pop();
  if (!corbelled) return;
  k.push({ x: x0, z: (z0 + z1) / 2, ry: -Math.PI / 2 });
  corbels(k, long, eaves - 0.3, 0);
  merlons(k, long, 11, eaves, 0.15);
  k.pop();
}

function merlons(k, length, count, y, z) {
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * length;
    k.box(0.4, 0.85, 0.4, WARM, x, y, z - 0.2);
    k.cone(0.29, 0.5, 4, WARM, x, y + 0.85, z - 0.2, { ry: Math.PI / 4 });
  }
}

function gloryTower(k, part) {
  const { x0, x1, z0, z1 } = bbox(part.pts);
  const height = 11.8;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  k.box(x1 - x0, height + 0.5, z1 - z0, WARM, x, -0.5, z);
  k.box(x1 - x0 + 0.4, 1.2, z1 - z0 + 0.4, TRIM, x, 0, z);
  k.hipRoof(x1 - x0 - 1.2, z1 - z0 - 1.2, 1.6, TILE, x, height, z, { over: 0 });
  for (const [turn, along, reach] of [[0, x1 - x0, z1 - z0], [Math.PI, x1 - x0, z1 - z0], [Math.PI / 2, z1 - z0, x1 - x0], [-Math.PI / 2, z1 - z0, x1 - x0]]) {
    k.push({ x, z, ry: turn });
    merlons(k, along, Math.abs(Math.sin(turn)) > 0.5 ? 5 : 7, height, reach / 2);
    archWindow(k, { x: 0, y: 7.4, w: 0.35, h: 1.4, steps: 6 }, TRIM, reach / 2, { band: 0.12, depth: 0.08 });
    k.box(0.32, 1.5, 0.1, 'dark', -0.1, 4.2, reach / 2);
    k.pop();
  }
}

const RANGE_WINGS = [
  { x0: -30, x1: -4.8, z0: 26.4, z1: 41.2 },
  { x0: -50, x1: -35.5, z0: 14.8, z1: 41.4 },
  { x0: -36, x1: -29.5, z0: 28, z1: 41.3 },
];

function chapterHouse(k, part) {
  const plan = clean(part.pts);
  const h = 10.4;
  k.prism(plan, -1, h + 1, 'plaster');
  k.prism(offset(plan, 0.12), -1, 1.9, TRIM);
  for (const [x, z] of plan) k.box(1, h, 1, TRIM, x, 0, z);
  polyCornice(k, plan, h - 0.6, corniceProfile('eave', 0.6), TRIM);
  polyWindows(k, plan, { storeys: [1.4, 4.4, 7.4], bay: 4.6, w: 1.1, h: 1.7, win: { trim: TRIM, bw: 0.22, depth: 0.16, pane: 'dark' } });
  for (const { x0, x1, z0, z1 } of RANGE_WINGS) k.hipRoof(x1 - x0, z1 - z0, 3, TILE, (x0 + x1) / 2, h, (z0 + z1) / 2, { over: 0.5 });
}

export function northSide(k, footprint) {
  const garden = footprint.part('garden');
  if (garden) cloister(k, garden, [[-27.4, 25.9], [-4.4, 25.2], [-4.4, 5.6], [-28, 6.5]]);
  kingsChapel(k);
}

export function northChapels(k, footprint) {
  const pity = footprint.part(/Piedade/);
  const gerald = footprint.part(/Geraldo/);
  const glory = footprint.part(/Nicolau/);
  const turret = footprint.part('tower');
  const house = footprint.parts.find((part) => part.tag === 'church' && !part.name && part.pts.length > 8);
  if (pity) {
    const plan = clean(pity.pts);
    const { x0, x1, z0, z1 } = bbox(plan);
    k.prism(plan, -0.5, 7, WARM);
    polyCornice(k, plan, 6.1, corniceProfile('band', 0.4), TRIM);
    k.hipRoof(x1 - x0 - 0.3, z1 - z0 - 0.3, 2, TILE, (x0 + x1) / 2, 6.5, (z0 + z1) / 2, { over: 0.4 });
  }
  if (gerald) gabledChapel(k, clean(gerald.pts), { eaves: 9.8, rise: 3.8, door: 2, corbelled: false });
  if (glory) gabledChapel(k, clean(glory.pts), { eaves: 9.4, rise: 3.2, door: 1.7, corbelled: true });
  if (turret) gloryTower(k, turret);
  if (house) chapterHouse(k, house);
}
