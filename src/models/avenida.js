import * as THREE from 'three';
import { LAMP_EMIT, MAT } from './kit.js';
import { bbox, centroid, inside, offset } from './geom.js';
import { cutAcross } from './cut-across.js';
import { cafe } from './avenida-cafe.js';
import { coreto } from './coreto.js';
import { SPECIES, plantShrub, plantTree } from './park-trees.js';
import { squareLamp } from './square-lamp.js';
import {
  ARMS, armPaving, BANDSTAND, BASINS, BED, BENCHES, CAFE, SEAT_WALL, EAST_SQUARES, FLOWERBEDS, GARDEN_LAMPS, LAWN_Y, MEMORIAL_SLAB, PAPAL, PAVING_Y, PLAYGROUND, SHRUBS, TREES, WALK_LAMPS,
} from './avenida-plan.js';

const TAU = Math.PI * 2;
const TURF = 0x5f7a3c;
const PINK_GRANITE = 0xa08f82;
const POOL = 0x6f9a98;
const SMOOTH = { mat: MAT.smooth };
const MASONRY = { mat: MAT.ashlar };

const rectangle = ({ x0, x1, z0, z1 }) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const closed = (points) => [...points, points[0]];

function kerb(k, points) {
  k.prism(offset(points, 0.3), -0.4, 1.06, 'granite', { holes: [points] });
}

const liesIn = (ring, polygon) => inside(ring, ...centroid(polygon));

function lawnsBetweenArms(outline) {
  return ARMS.reduce((lawns, arm) => {
    const crossed = lawns.find((ring) => liesIn(ring, armPaving(arm)));
    const beyond = [arm.west, arm.east].map((side) => cutAcross(crossed, side).find((ring) => !liesIn(ring, armPaving(arm))));
    return [...lawns.filter((ring) => ring !== crossed), ...beyond];
  }, [outline]);
}

function lawns(k, outline) {
  const cuts = [...EAST_SQUARES, ...Object.values(BASINS).map(rectangle)];
  for (const lawn of lawnsBetweenArms(outline)) {
    k.prism(lawn, -0.5, LAWN_Y + 0.5, TURF, { mat: MAT.leaf, holes: cuts.filter((cut) => liesIn(lawn, cut)) });
    k.prism(offset(lawn, 0.35), -0.5, 1, 'granite', { holes: [lawn] });
  }
  EAST_SQUARES.forEach((cut) => kerb(k, cut));
  k.prism(BED, -0.5, LAWN_Y + 0.62, TURF, { mat: MAT.leaf });
  const { x, z0, z1, h } = SEAT_WALL;
  k.box(0.45, h + PAVING_Y, z1 - z0, 'graniteLight', x, 0, (z0 + z1) / 2, SMOOTH);
}

function basin(k, area) {
  const { x0, x1, z0, z1, walk } = area;
  const ring = rectangle(area);
  const inner = offset(ring, -0.45);
  k.prism(ring, -0.4, PAVING_Y + 0.55, 'graniteGrey', { holes: [inner], ...SMOOTH });
  k.prism(inner, -0.4, 0.62, POOL, { mat: MAT.water, emit: 0.1 });
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const railX = walk === 'north' ? x1 - 0.2 : x0 + 0.2;
  const [from, to] = [z0 + 0.3, z1 - 0.3];
  const top = PAVING_Y + 0.15;
  for (const y of [0.35, 0.95]) k.segment([railX, top + y, from], [railX, top + y, to], 0.05, 0.05, 'iron');
  for (let i = 0; i <= 12; i++) k.box(0.05, 1, 0.05, 'iron', railX, top, from + ((to - from) * i) / 12);
  const spokes = 6;
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * TAU;
    const tip = [cx + Math.cos(angle) * 2.9, 0.27, cz + Math.sin(angle) * 2.9];
    k.segment([cx, 0.27, cz], tip, 0.12, 0.12, 'iron', { round: true, seg: 5 });
    k.cyl(0.05, 0.09, 0.3, 6, 'iron', tip[0], 0.2, tip[2]);
    k.marker('fountain', tip[0], 0.45, tip[2], { kind: 'jet', r: 0.4, own: true, h: 1.5 });
  }
  k.marker('fountain', cx, 0.45, cz, { kind: 'jet', r: 1.4, own: true, h: 2.6 });
}

function spike(k, { base, tip: [tx, tz], h }) {
  const positions = [];
  base.forEach(([ax, az], i) => {
    const [bx, bz] = base[(i + 1) % base.length];
    positions.push(ax, 0, az, bx, 0, bz, tx, h, tz);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  k.add(geometry, PINK_GRANITE, { flat: true, ...MASONRY });
}

function papalMonument(k) {
  k.push({ x: PAPAL.at[0], y: LAWN_Y - 0.1, z: PAPAL.at[1] });
  for (const one of PAPAL.spikes) spike(k, one);
  k.cyl(0.32, 0.32, 6.2, 14, PINK_GRANITE, 0, 0, -0.45, SMOOTH);
  k.pop();
  PAPAL.wall.slice(1).forEach((to, i) => k.wallLine(PAPAL.wall[i], to, 1.35 - i * 0.25, 0.4, PINK_GRANITE, 0, { ext: 0.2, ...MASONRY }));
  k.wallLine(...PAPAL.farWall, 0.95, 0.4, PINK_GRANITE, 0, MASONRY);
  const [x, z] = PAPAL.disc;
  k.cyl(0.62, 0.66, 0.62, 28, PINK_GRANITE, x, 0, z, SMOOTH);
  k.push({ x, y: 0.62, z });
  k.carving('papalDisc', { r: 0.62, onPhones: true });
  k.pop();
}

function robyBrothers(k) {
  k.box(3.2, 0.5, 1.6, 'graniteGrey', 0, 0, 0, SMOOTH);
  k.box(1.9, 3.1, 0.55, 'graniteLight', 0, 0.5, -0.1, SMOOTH);
  k.frustum(0.62, 0.12, 0.62, 0.12, 0.5, 'granite', 0, 2.6, 0.2, SMOOTH);
  for (const x of [-0.45, 0.45]) k.cyl(0.32, 0.32, 0.07, 16, 'bronze', x, 1.66, 0.2, { rx: Math.PI / 2 });
  k.box(1.3, 0.4, 0.05, 'bronze', 0, 0.95, 0.2);
}

function greatWar(k) {
  k.box(3.6, 0.3, 3.6, 'granite', 0, 0, 0, SMOOTH);
  k.box(2.4, 0.35, 2.4, 'graniteLight', 0, 0.3, 0, SMOOTH);
  k.frustum(1.7, 1.7, 1.35, 1.35, 1.5, 'graniteLight', 0, 0.65, 0, SMOOTH);
  k.box(1.6, 0.16, 1.6, 'granite', 0, 2.15, 0, SMOOTH);
  k.lathe([[0.42, 0], [0.42, 0.15], [0.33, 0.3], [0.28, 2.9], [0.44, 3.1], [0.44, 3.25], [0, 3.25]], 14, 'graniteLight', 0, 2.3, 0, SMOOTH);
  k.sphere(0.34, 'graniteLight', 0, 5.88, 0, { seg: 12, rings: 8, ...SMOOTH });
  k.box(0.12, 0.7, 0.12, 'graniteLight', 0, 6.15, 0, SMOOTH);
  k.box(0.5, 0.12, 0.12, 'graniteLight', 0, 6.45, 0, SMOOTH);
  k.box(0.9, 0.6, 0.05, 'bronze', 0, 1.1, 0.83);
}

function writerBust(k) {
  k.box(0.7, 1.35, 0.6, 'graniteLight', 0, 0, 0, SMOOTH);
  k.lathe([[0.27, 0], [0.24, 0.16], [0.08, 0.27], [0.08, 0.36], [0.15, 0.45], [0.14, 0.62], [0, 0.7]], 10, 'bronze', 0, 1.35, 0);
}

const MONUMENTS = [
  { name: /Roby/, draw: robyBrothers, turn: Math.PI },
  { name: /Grande Guerra/, draw: greatWar, turn: Math.PI },
  { name: /Ondina/, draw: writerBust, turn: 0 },
];

function memorialSlab(k) {
  const { x0, x1, z0, z1, h } = MEMORIAL_SLAB;
  k.box(x1 - x0, h, z1 - z0, 'graniteGrey', (x0 + x1) / 2, PAVING_Y, (z0 + z1) / 2, SMOOTH);
  k.box(1.6, 0.03, 0.9, 'graniteLight', (x0 + x1) / 2, PAVING_Y + h, (z0 + z1) / 2, SMOOTH);
}

function playground(k) {
  const top = LAWN_Y + 0.1;
  k.prism(PLAYGROUND, 0, top, 0x8f4038, SMOOTH);
  const patch = (cx, cz, r, color) => k.cyl(r, r, 0.05, 14, color, cx, top - 0.02, cz, { sz: 0.8, ...SMOOTH });
  patch(-8.6, -77, 2.2, 0x6d9068);
  patch(-14.6, -81, 3, 0xc98a3c);
  patch(-8.4, -84.6, 2.6, 0x6d9068);
  const corners = closed(PLAYGROUND);
  corners.slice(1).forEach((to, i) => {
    const from = corners[i];
    for (const y of [0.45, 0.95]) k.segment([from[0], top + y, from[1]], [to[0], top + y, to[1]], 0.05, 0.05, 'white', SMOOTH);
    for (let n = 0; n < 6; n++) k.box(0.07, 1, 0.07, 'white', from[0] + ((to[0] - from[0]) * n) / 6, top, from[1] + ((to[1] - from[1]) * n) / 6, SMOOTH);
  });
  for (const z of [-82.4, -79.6]) {
    for (const lean of [-0.8, 0.8]) k.segment([-14.6 + lean, top, z], [-14.6, top + 2.3, z], 0.09, 0.09, 0xd9b23c, SMOOTH);
  }
  k.segment([-14.6, top + 2.3, -82.4], [-14.6, top + 2.3, -79.6], 0.09, 0.09, 0xd9b23c, SMOOTH);
  for (const z of [-81.6, -80.4]) {
    k.box(0.02, 1.8, 0.02, 'iron', -14.6, top + 0.5, z);
    k.box(0.22, 0.05, 0.46, 'iron', -14.6, top + 0.48, z);
  }
}

function bench(k, [x, z, side]) {
  k.push({ x, y: PAVING_Y, z, ry: (side * Math.PI) / 2 });
  for (const bx of [-0.75, 0.75]) k.box(0.07, 0.42, 0.42, 'iron', bx, 0, 0);
  for (const bz of [-0.17, 0, 0.17]) k.box(1.9, 0.05, 0.13, 0x7a4a34, 0, 0.42, bz, SMOOTH);
  for (const by of [0.6, 0.78]) k.box(1.9, 0.12, 0.05, 0x7a4a34, 0, by, -0.24, SMOOTH);
  k.pop();
}

function globeLamp(k, [x, z]) {
  k.box(0.5, 0.75, 0.5, 'graniteGrey', x, 0, z, SMOOTH);
  for (const side of [-0.14, 0.14]) k.box(0.07, 3.6, 0.07, 'steel', x + side, 0.7, z);
  k.sphere(0.26, 0xffcf85, x, 4.5, z, { seg: 10, rings: 7, emit: LAMP_EMIT });
}

function flowerbed(k, { at: [x, z], r, color }) {
  k.cyl(r, r * 1.05, 0.26, 16, color, x, LAWN_Y - 0.1, z, { mat: MAT.smooth });
}

function eastPool(k, footprint) {
  const water = footprint.part('water');
  if (!water) return;
  const [cx, cz] = centroid(water.pts);
  const r = bbox(water.pts).w / 2;
  const ring = (radius) => Array.from({ length: 24 }, (_, i) => [cx + Math.cos((i / 24) * TAU) * radius, cz + Math.sin((i / 24) * TAU) * radius]);
  const grounds = ring(r + 0.4).map(([x, z]) => footprint.drawn(x, z));
  const foot = Math.min(...grounds) - 0.6;
  const rim = Math.max(...grounds) + 0.75;
  k.prism(ring(r + 0.35), foot, rim - foot, 'granite', { holes: [ring(r)] });
  k.prism(ring(r), foot, rim - 0.13 - foot, 'water', { emit: 0.3 });
  k.cyl(0.1, 0.14, 0.22, 8, 'bronze', cx, rim - 0.15, cz);
  k.marker('fountain', cx, rim - 0.05, cz, { kind: 'jet', r: +r.toFixed(2), nozzle: 0.02 });
}

function avenida(k, { footprint }) {
  k.begin('mask');
  lawns(k, footprint.outline);
  k.end('mask');
  Object.values(BASINS).forEach((area) => basin(k, area));
  for (const tree of TREES) {
    plantTree(k, tree, LAWN_Y);
    if (SPECIES[tree.kind]) k.carving('crown', { tree, y: LAWN_Y });
  }
  SHRUBS.forEach((shrub) => plantShrub(k, shrub, LAWN_Y - 0.15));
  for (const bed of FLOWERBEDS) {
    flowerbed(k, bed);
    k.carving('lawnFlowers', { ...bed, y: LAWN_Y + 0.2 });
  }
  cafe(k);
  WALK_LAMPS.forEach(([x, z]) => squareLamp(k, x, PAVING_Y - 0.1, z));
  GARDEN_LAMPS.forEach((at) => globeLamp(k, at));
  BENCHES.forEach((seat) => bench(k, seat));
  papalMonument(k);
  memorialSlab(k);
  playground(k);
  for (const { name, pts: [[x, z]] } of footprint.partsOf('monument')) {
    const monument = MONUMENTS.find((one) => one.name.test(name ?? ''));
    if (!monument) continue;
    k.push({ x, y: LAWN_Y - 0.1, z, ry: monument.turn });
    monument.draw(k);
    k.pop();
  }
  const [cx, cz] = centroid(footprint.part(/Coreto/).pts);
  k.push({ x: cx, z: cz });
  coreto(k);
  k.pop();
  eastPool(k, footprint);
}
avenida.metric = true;

const post = (x, z, widthM) => ({ points: [[x - widthM / 2, z], [x + widthM / 2, z]], widthM });
const TREE_POST_M = { cedar: 5 };
const ring = ([cx, cz], r, from = 0, to = TAU, steps = 12) => Array.from({ length: steps + 1 }, (_, i) => {
  const angle = from + ((to - from) * i) / steps;
  return [cx + Math.sin(angle) * r, cz + Math.cos(angle) * r];
});

avenida.rule = {
  base: { part: 'garden', stat: 'mean' },
  pad: { parts: ['garden'], margin: 3.3 },
  paved: [...ARMS.map(armPaving), ...EAST_SQUARES],
  enclave: ring(BANDSTAND.at, 25),
  solidSides: [
    ...PAPAL.spikes.map(({ base }) => ({ points: closed(base).map(([x, z]) => [x + PAPAL.at[0], z + PAPAL.at[1]]), widthM: 0.2 })),
    { points: PAPAL.wall, widthM: 0.4 },
    { points: PAPAL.farWall, widthM: 0.4 },
    { points: closed(CAFE.outline), widthM: 0.4 },
    { points: [[SEAT_WALL.x, SEAT_WALL.z0], [SEAT_WALL.x, SEAT_WALL.z1]], widthM: 0.45 },
    { points: ring(BANDSTAND.at, BANDSTAND.podium + 0.25, BANDSTAND.stairTurn + 0.32, BANDSTAND.stairTurn + TAU - 0.32), widthM: 0.3 },
    ...Object.values(BASINS).map((area) => ({ points: closed(rectangle(area)), widthM: 0.4 })),
    ...TREES.map(({ kind, x, z }) => post(x, z, TREE_POST_M[kind] ?? 0.5)),
    ...SHRUBS.map(([x, z, r]) => post(x, z, r * 1.5)),
    ...WALK_LAMPS.map(([x, z]) => post(x, z, 0.5)),
    ...GARDEN_LAMPS.map(([x, z]) => post(x, z, 0.5)),
  ],
  note: 'linear garden, no front: +z along the 87 deg axis; lawns on the OSM outline; trees, lamps, benches and the 1987 monument read from two 2018 drone photos rectified on the OSM plan; base at the garden mean so the west end meets the Praça',
};

export default { 'avenida-central': avenida };
