import * as THREE from 'three';
import { MAT } from './kit.js';
import { TAU, facesUp, offset } from './geom.js';
import { archCurve } from './se-parts.js';
import { SHIELD, addTriangles } from './stonework.js';
import { largoDoPaco } from './castelos.js';
import { paco } from './paco.js';
import { ARCADE, BEDS, BENCHES, COURT_BUSH, FOUNTAIN, LEVELLED, LOWER, NORTH_LAWN, PALETTES, ROSE_BAYS, ROUND, SOIL, STEPS, TOPIARY, UPPER, WALL_Z, WAVE_COUNT, gardenLevel, mixOf, patchesOf } from './garden-plan.js';

const EARTH = 0xc2a47a;
const PAVING = 0xb5ac9d;
const GRAVEL = 0xc4b79c;
const MOSSY = 0x7a756a;
const BOX = 0x46652f;
const YEW = 0x35522c;
const GOLDEN = 0xb5a736;
const SMOOTH = { mat: MAT.smooth };
const EVERGREEN = { mat: MAT.smooth };
const ASHLAR = { mat: MAT.ashlar };
const DEEP = -0.8;

function hedge(k, points, y, { h = 0.36, t = 0.36, closed = true } = {}) {
  const last = closed ? points.length : points.length - 1;
  for (let i = 0; i < last; i++) k.wallLine(points[i], points[(i + 1) % points.length], h, t, BOX, y, { ext: t * 0.8, ...EVERGREEN });
}

function hedgeRing(k, x, y, z, r, { arc = TAU, from = 0 } = {}) {
  const ring = new THREE.TorusGeometry(r, 0.19, 5, Math.max(8, Math.round(arc * r * 1.6)), arc);
  ring.rotateX(Math.PI / 2);
  k.add(ring, BOX, { x, y: y + 0.2, z, ry: from, ...EVERGREEN });
}

function patch(k, quads, y, color) {
  const positions = [];
  const triangle = (a, b, c) => {
    const [p, q] = facesUp(a, b, c) ? [b, c] : [c, b];
    for (const [x, z] of [a, p, q]) positions.push(x, y, z);
  };
  for (const [a, b, c, d] of quads) {
    triangle(a, b, c);
    triangle(a, c, d);
  }
  addTriangles(k, positions, color, EVERGREEN);
}

const PATCH_LIFT = 0.2;

function flowerBed(k, bed) {
  const { y } = bed;
  const colors = mixOf(bed).map((name) => PALETTES.spring[name]);
  const patches = patchesOf(bed);
  if (bed.kind === 'round') {
    const [x, z] = bed.at;
    k.cyl(bed.r, bed.r, 0.12, 24, SOIL, x, y, z, SMOOTH);
    patches.forEach(({ disc: [outer] }, i) => k.cyl(outer, outer, 0.1 + i * 0.03, 22, colors[i], x, y + 0.1, z, EVERGREEN));
    hedgeRing(k, x, y, z, bed.r - 0.1);
    lampPost(k, x, y, z);
    return;
  }
  k.prism(offset(bed.points, -0.1), y, 0.12, SOIL, SMOOTH);
  patches.forEach(({ quads }, i) => patch(k, quads, y + PATCH_LIFT, colors[i]));
  hedge(k, offset(bed.points, -0.18), y);
}

function lampPost(k, x, y, z) {
  k.cyl(0.05, 0.08, 3.5, 6, 'iron', x, y, z);
  k.cyl(0.42, 0.3, 0.07, 14, 'graniteLight', x, y + 3.62, z, SMOOTH);
  k.sphere(0.17, 0xf2d9a4, x, y + 3.55, z, { seg: 10, rings: 6, emit: 0.96 });
}

const TOPIARIES = {
  stack(k, x, y, z) {
    k.cyl(0.42, 0.46, 0.75, 12, YEW, x, y, z, EVERGREEN);
    k.sphere(0.44, YEW, x, y + 1.05, z, { seg: 12, rings: 8, ...EVERGREEN });
    k.sphere(0.27, GOLDEN, x, y + 1.6, z, { seg: 10, rings: 7, ...EVERGREEN });
  },
  ball(k, x, y, z) {
    k.cyl(0.36, 0.4, 0.5, 12, YEW, x, y, z, EVERGREEN);
    k.sphere(0.46, YEW, x, y + 0.85, z, { seg: 12, rings: 8, ...EVERGREEN });
  },
  drum(k, x, y, z) {
    k.cyl(0.42, 0.5, 1.05, 12, YEW, x, y, z, EVERGREEN);
    k.dome(0.42, YEW, x, y + 1.05, z, { seg: 12, rings: 4, sy: 0.4, ...EVERGREEN });
  },
};

function parterre(k, outline) {
  k.prism(outline, DEEP, UPPER - DEEP, EARTH, SMOOTH);
  for (const bed of BEDS) flowerBed(k, bed);
  for (const { at: [x, z], shape } of TOPIARY) TOPIARIES[shape](k, x, UPPER, z);
  for (const { at: [x, z], along: [ax, az], cubes } of BENCHES) {
    const ry = Math.atan2(-az, ax);
    k.box(2.3, 0.12, 0.55, 'graniteLight', x, UPPER + 0.36, z, { ry, ...SMOOTH });
    for (const end of [-0.8, 0.8]) k.box(0.22, 0.38, 0.42, 'granite', x + ax * end, UPPER, z + az * end, { ry });
    for (const [cx, cz] of cubes) k.box(0.72, 0.74, 0.72, GOLDEN, cx, UPPER, cz, { ry, bevel: 0.08, ...EVERGREEN });
  }
}

const BASIN = { r: 1.48, top: 0.86, rim: 1.5 };
const SKIRT = 3.55;
const RISERS = 4;

function fountainSteps(k, x, z) {
  const corner = (i, r) => {
    const angle = ((i + 0.5) / 8) * TAU;
    return [x + Math.cos(angle) * r, z + Math.sin(angle) * r];
  };
  const inner = 2;
  for (let side = 0; side < 8; side++) {
    if (side % 2) {
      const [a, b, c, d] = [corner(side - 1, SKIRT), corner(side, SKIRT), corner(side, inner), corner(side - 1, inner)];
      const [low, high] = [UPPER + 0.12, UPPER + BASIN.top];
      const slope = [[a, low], [b, low], [c, high], [a, low], [c, high], [d, high]].flatMap(([[px, pz], y]) => [px, y, pz]);
      const facingUp = facesUp(a, b, c) ? slope : [0, 2, 1, 3, 5, 4].flatMap((i) => slope.slice(i * 3, i * 3 + 3));
      addTriangles(k, facingUp, 0x7c8c78, EVERGREEN);
      k.carving('silverPlants', { corners: [[a, low], [b, low], [c, high], [d, high]].map(([[px, pz], y]) => [px, y, pz]) });
      k.prism([a, b, c, d], UPPER - 0.1, 0.22, 'granite');
      for (const [from, to] of [[d, a], [c, b]]) k.segment([from[0], high - 0.02, from[1]], [to[0], low + 0.02, to[1]], 0.24, 0.24, 'granite', { ext: 0.1 });
      continue;
    }
    for (let step = 0; step < RISERS; step++) {
      const outer = inner + ((SKIRT - inner) * (RISERS - step)) / RISERS;
      k.prism([corner(side - 1, outer), corner(side, outer), corner(side, inner - 0.3), corner(side - 1, inner - 0.3)], UPPER - 0.05, (BASIN.top * (step + 1)) / RISERS + 0.05, 'granite');
    }
  }
}

const STILL_WATER = 0x4d5f55;
const SAINT = 0xc4a873;

function saintBarbara(k, x, y, z) {
  k.statue(1.35, SAINT, x, y, z, { pose: 'hold', seg: 9 });
  k.box(0.2, 0.34, 0.2, SAINT, x - 0.22, y + 0.72, z + 0.16, SMOOTH);
  for (const [dx, dz] of [[-0.07, -0.07], [0.07, -0.07], [0.07, 0.07], [-0.07, 0.07]]) k.box(0.05, 0.07, 0.05, SAINT, x - 0.22 + dx, y + 1.06, z + 0.16 + dz, SMOOTH);
  k.segment([x + 0.2, y + 0.5, z + 0.12], [x + 0.26, y + 1.15, z + 0.02], 0.05, 0.09, SAINT, SMOOTH);
}

function fountain(k) {
  const [x, z] = FOUNTAIN;
  const octagon = (r) => Array.from({ length: 8 }, (_, i) => [x + Math.cos(((i + 0.5) / 8) * TAU) * r, z + Math.sin(((i + 0.5) / 8) * TAU) * r]);
  fountainSteps(k, x, z);
  k.prism(octagon(2.02), UPPER, BASIN.top, 'granite');
  k.prism(octagon(BASIN.r), UPPER + BASIN.top, BASIN.rim - BASIN.top, 'graniteDark', { holes: [octagon(BASIN.r - 0.18)] });
  const water = UPPER + BASIN.rim - 0.16;
  k.prism(octagon(BASIN.r - 0.18), water - 0.1, 0.1, STILL_WATER, { emit: 0.05, mat: MAT.water });
  k.lathe([[0.42, 0], [0.42, 0.1], [0.3, 0.16], [0.27, 0.75], [0.33, 0.8], [0.4, 1], [0.72, 1.12], [0.8, 1.34], [0.72, 1.36], [0.68, 1.26], [0.2, 1.24], [0.19, 1.5], [0.24, 1.52], [0.24, 1.75], [0.17, 1.78], [0.17, 1.95], [0.25, 2.02], [0.25, 2.1], [0, 2.1]], 16, 'granite', x, water, z, SMOOTH);
  k.cyl(0.7, 0.7, 0.05, 16, STILL_WATER, x, water + 1.24, z, { emit: 0.05, mat: MAT.water });
  k.push({ x, y: water, z });
  k.carving('fountainMasks', { y: 1.63, r: 0.25, spoutY: 1.22, spoutR: 0.8 });
  k.pop();
  k.marker('fountain', x, water, z, { kind: 'tiered', r: BASIN.r - 0.18, upper: water + 1.29, upperR: 0.7, nozzle: 1.32 });
  saintBarbara(k, x, water + 2.1, z);
}

function retainingWall(k) {
  const [from, to] = [-22.6, 22.6];
  const face = WALL_Z - 0.22;
  for (const [a, b] of [[from, STEPS.x0], [STEPS.x1, to]]) {
    k.box(b - a, UPPER + 0.28 - DEEP, 0.45, 'graniteDark', (a + b) / 2, DEEP, face, ASHLAR);
    k.box(b - a, 0.12, 0.58, 'granite', (a + b) / 2, UPPER + 0.28, face, SMOOTH);
  }
  k.box(STEPS.x1 - STEPS.x0, UPPER - DEEP, 0.5, 'granite', (STEPS.x0 + STEPS.x1) / 2, DEEP, WALL_Z + 0.2, SMOOTH);
  k.push({ x: (STEPS.x0 + STEPS.x1) / 2, y: LOWER, z: WALL_Z - STEPS.run / 2, ry: Math.PI });
  k.stairs(STEPS.x1 - STEPS.x0, STEPS.run, UPPER - LOWER, STEPS.count, 'granite', 0, 0, 0, { below: 0.5 });
  k.pop();
}

const LAWN_EDGE = -36.4;
const PATH_EDGE = -39.2;
const COURT_EDGE = [[-22.5, PATH_EDGE], [22.5, PATH_EDGE], [22.5, -57], [15.2, -57.2], [7.3, -56.4], [7.5, -52.3], [2.1, -52], [0.1, -70], [-22.7, -68.4]];

function lowerStrip(k) {
  const across = (z0, z1) => [[-22.5, z0], [22.5, z0], [22.5, z1], [-22.5, z1]];
  k.prism(across(LAWN_EDGE - 1.3, WALL_Z - 0.2), DEEP, LOWER - DEEP, 'grass');
  k.prism(across(PATH_EDGE, LAWN_EDGE - 1.3), DEEP, LOWER + 0.02 - DEEP, GRAVEL, SMOOTH);
  k.prism(COURT_EDGE, DEEP, LOWER - DEEP, PAVING, ASHLAR);
  k.box(41.5, 0.14, 1.1, SOIL, -1, LOWER, LAWN_EDGE - 0.6, SMOOTH);
  hedge(k, [[-21.8, LAWN_EDGE - 1.15], [19.8, LAWN_EDGE - 1.15]], LOWER, { closed: false });
  for (const x of ROSE_BAYS.path) roseBay(k, x, LAWN_EDGE - 0.1, 0);
  for (const x of ROSE_BAYS.wall) roseBay(k, x, WALL_Z - 0.6, Math.PI);
  k.prism(offset(NORTH_LAWN, -0.2), LOWER, 0.07, 'grass');
  hedge(k, NORTH_LAWN, LOWER);
  hedge(k, offset(NORTH_LAWN, -1.3), LOWER, { h: 0.28, t: 0.28 });
  TOPIARIES.stack(k, COURT_BUSH[0], LOWER, COURT_BUSH[1]);
  k.sphere(0.95, YEW, COURT_BUSH[0], LOWER + 0.8, COURT_BUSH[1], { seg: 12, rings: 8, ...EVERGREEN });
}

function roseBay(k, x, z, turn) {
  k.push({ x, y: LOWER, z, ry: turn });
  k.cyl(ROSE_BAYS.r, ROSE_BAYS.r, 0.13, 12, SOIL, 0, 0, 0, { t0: -Math.PI / 2, tl: Math.PI, ...SMOOTH });
  hedgeRing(k, 0, 0, 0, ROSE_BAYS.r, { arc: Math.PI, from: Math.PI });
  k.carving('roses', { seed: Math.round(x * 10), r: ROSE_BAYS.r - 0.3 });
  k.pop();
}

function pointedArch(k, from, to) {
  const { pier, thick, spring, crown } = ARCADE;
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const pitch = Math.hypot(dx, dz);
  const width = pitch - pier;
  const pointed = 0.25 + ((crown - spring) / width) ** 2;
  const inner = archCurve(0, spring, width, { pointed, steps: 12 });
  const outer = archCurve(0, spring, width, { pointed, grow: 0.5, steps: 12 }).map(([x, y], i) => [x, y + 0.06 * Math.sin(i * 2.3 + pitch)]);
  const ring = new THREE.Shape([...outer, ...[...inner].reverse()].map(([x, y]) => new THREE.Vector2(x, y)));
  k.push({ x: (from[0] + to[0]) / 2, y: LOWER, z: (from[1] + to[1]) / 2, ry: Math.atan2(-dz, dx) });
  k.extrude(ring, thick, MOSSY, 0, 0, 0, ASHLAR);
  k.carving('moss', { inner, outer, thick, seed: Math.round(pitch * 100) });
  k.pop();
}

function arcade(k, line) {
  const { pier, thick, spring } = ARCADE;
  line.forEach(([x, z], i) => {
    k.box(pier, spring + 0.8, thick + 0.1, MOSSY, x, LOWER - 0.8, z, ASHLAR);
    k.box(pier + 0.24, 0.2, thick + 0.34, 'granite', x, LOWER + spring - 0.2, z, SMOOTH);
    k.box(pier * 0.8, 0.5 + 0.25 * Math.sin(i * 2.4), thick * 0.9, MOSSY, x, LOWER + spring, z, ASHLAR);
    if (i) pointedArch(k, line[i - 1], [x, z]);
  });
  const [x, z] = line.at(-1);
  k.box(0.6, 1.9, 0.55, MOSSY, x - 2, LOWER, z + 0.3, ASHLAR);
}

const LOOSE = [
  [-15, 0.9, 0.5], [-13.4, 0.5, 0.35], [-11.6, 0.8, 0.8], [-9.4, 0.7, 0.4], [-7.6, 0.6, 0.9], [-5.8, 1, 0.45], [-4, 0.5, 0.6], [-2.2, 0.9, 0.35], [-0.6, 0.55, 0.7],
  [5.4, 0.9, 0.5], [7, 0.6, 0.4], [8.6, 0.8, 0.65], [10.3, 1.1, 0.4], [12.4, 0.6, 0.55], [14.2, 0.9, 0.45], [16.1, 0.7, 0.6], [17.9, 1, 0.4],
];

function looseStones(k) {
  LOOSE.forEach(([x, w, h], i) => {
    k.box(w, h, 0.5, i % 3 ? MOSSY : 0x918b7d, x, LOWER, PATH_EDGE + 0.15, { ry: Math.sin(i * 5) * 0.3, ...SMOOTH });
    k.push({ x, y: LOWER, z: PATH_EDGE + 0.42, ry: Math.sin(i * 5) * 0.3 });
    k.carving('looseCarving', { w, h, kind: i % 4 });
    k.pop();
  });
  const slab = { x: 3.2, z: PATH_EDGE + 0.1, w: 1.15, h: 1.7 };
  k.box(slab.w, slab.h, 0.3, 0x9a9384, slab.x, LOWER, slab.z, SMOOTH);
  k.extrude(SHIELD, 0.08, 0xa8a08f, slab.x, LOWER + 0.95, slab.z + 0.18, { sx: 0.85, sy: 1, ...SMOOTH });
  k.push({ x: slab.x, y: LOWER, z: slab.z + 0.22 });
  k.carving('bishopArms', { y: 0.95, w: 0.85 });
  k.pop();
}

function sideHedges(k, outline) {
  const [eastEnd, bend, westEnd] = [outline[4], outline[6], outline[7]];
  for (const [from, to] of [[westEnd, bend], [bend, eastEnd]]) k.wallLine(from, to, 2.1, 0.9, YEW, UPPER, { ext: 0.3, ...EVERGREEN });
  k.wallLine([22, -25.6], [20.9, 27.6], 0.7, 0.6, BOX, UPPER, EVERGREEN);
  const street = outline.slice(0, 5);
  street.slice(1).forEach((to, i) => k.wallLine(street[i], to, UPPER + 0.06 - DEEP, 0.34, 'granite', DEEP, { ext: 0.15, ...SMOOTH }));
}

const HEDGES_PER_JOB = 4;

function santaBarbara(k, { footprint }) {
  const { outline } = footprint;
  k.begin('mask');
  parterre(k, outline);
  fountain(k);
  retainingWall(k);
  lowerStrip(k);
  arcade(k, footprint.part('ruins').pts);
  looseStones(k);
  sideHedges(k, outline);
  for (let wave = 0; wave < WAVE_COUNT; wave++) k.carving('flowers', { wave });
  for (let from = 0; from < BEDS.length; from += HEDGES_PER_JOB) k.carving('hedgeLeaves', { from, to: from + HEDGES_PER_JOB });
  k.carving('topiaryLeaves', {});
  paco(k, { footprint });
  k.end('mask');
  largoDoPaco(k, { footprint });
}
santaBarbara.metric = true;
santaBarbara.rule = {
  front: 77,
  snap: false,
  view: -0.1,
  elevation: 0.72,
  frame: { x0: -21, x1: 21, z0: -40, z1: 27, y0: 0 },
  extent: [/Antigo Paço/, 'ruins'],
  pad: { box: LEVELLED, margin: 0, fall: 5, level: gardenLevel },
  solidSides: [
    { points: [[-22.6, WALL_Z - 0.22], [STEPS.x0, WALL_Z - 0.22]], widthM: 0.4 },
    { points: [[-22.6, -29], [-20.2, 13], [-19.7, 24]], widthM: 0.8 },
    ...[[2, -41], [-2.4, -40.6], [-7.2, -40.4], [-11.1, -40.1], [-15.8, -39.8]].map(([x, z]) => ({ points: [[x - 0.35, z], [x + 0.35, z]], widthM: 0.6 })),
    { points: [[2.7, PATH_EDGE + 0.1], [3.7, PATH_EDGE + 0.1]], widthM: 0.3 },
    { points: [[STEPS.x1 + 0.1, WALL_Z - STEPS.run], [STEPS.x1 + 0.1, WALL_Z - 0.22], [22.6, WALL_Z - 0.22]], widthM: 0.2 },
    ...[...TOPIARY.map(({ at }) => at), COURT_BUSH].map(([x, z]) => ({ points: [[x - 0.25, z], [x + 0.25, z]], widthM: 0.5 })),
  ],
  note: `front 77 unsnapped (garden west edge faces 257); two levels ${UPPER} and ${LOWER} m over the base; beds after the drone photos of 27 April 2019 (Joseolgon, CC BY-SA 4.0); round beds ${ROUND.r} m; heights of the palace are photo estimates`,
};

export default { 'santa-barbara': santaBarbara };
