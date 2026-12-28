import * as THREE from 'three';
import { mulberry32 } from './kit.js';
import { WEATHER_UNIFORMS } from '../scene.js';
import { DETAIL, addTriangles, courseStones, leadPanes, pushStone } from './stonework.js';
import { facesUp, offset } from './geom.js';
import { BEDS, BENCHES, PALETTES, TOPIARY, UPPER, mixOf, patchesOf, plantsOf } from './garden-plan.js';
import { PACO_FACES, holesOf } from './paco.js';

const PLANT_M = 0.44;
const SOIL_TOP = 0.12;
const HEADS = 4;
const PETALS = 5;
const LEAF_GREENS = [0x5c7038, 0x6d7f45, 0x4f6334];

export function seasonNow({ x: spring, y: summer, z: autumn, w: winter } = WEATHER_UNIFORMS.seasonW.value) {
  const weights = { spring, summer, autumn, winter };
  return Object.keys(weights).reduce((best, name) => (weights[name] > weights[best] ? name : best), 'spring');
}

function heapOf(heaps, color) {
  if (!heaps.has(color)) heaps.set(color, { positions: [], shades: [] });
  return heaps.get(color);
}

function clump(heaps, { x, y, z, tall, color, rnd, head = 0.16 }) {
  const leaves = heapOf(heaps, LEAF_GREENS[Math.floor(rnd() * LEAF_GREENS.length)]);
  const turn = rnd() * Math.PI * 2;
  for (let i = 0; i < 3; i++) {
    const angle = turn + (i / 3) * Math.PI * 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const reach = 0.13 + rnd() * 0.1;
    leaves.positions.push(x - s * 0.09, y, z + c * 0.09, x + s * 0.09, y, z - c * 0.09, x + c * reach, y + tall * 0.95, z + s * reach);
    leaves.shades.push(0.6, 0.6, 1.1);
  }
  const petals = heapOf(heaps, color);
  for (let i = 0; i < HEADS; i++) {
    const angle = turn + ((i + rnd() * 0.6) / HEADS) * Math.PI * 2;
    const out = 0.05 + rnd() * 0.14;
    const [cx, cz] = [x + Math.cos(angle) * out, z + Math.sin(angle) * out];
    const cy = y + tall * (0.86 + rnd() * 0.28);
    const radius = head * (0.42 + rnd() * 0.2);
    const light = 0.86 + rnd() * 0.26;
    const petal = (n) => {
      const at = turn + (n / PETALS) * Math.PI * 2;
      return [cx + Math.cos(at) * radius, cy - radius * (0.25 + 0.4 * Math.cos(at - angle)), cz + Math.sin(at) * radius];
    };
    for (let n = 0; n < PETALS; n++) {
      petals.positions.push(cx, cy + radius * 0.3, cz, ...petal(n + 1), ...petal(n));
      petals.shades.push(light * 1.12, light * 0.72, light * 0.72);
    }
  }
}

function leaf(heap, [x, y, z], [nx, ny, nz], size, rnd) {
  const spin = rnd() * Math.PI * 2;
  const flat = Math.hypot(nx, nz);
  const across = flat > 0.1 ? [-nz / flat, 0, nx / flat] : [1, 0, 0];
  const up = [ny * across[2], nz * across[0] - nx * across[2], -ny * across[0]];
  const corner = (turn, reach, lift) => {
    const [c, s] = [Math.cos(spin + turn) * reach, Math.sin(spin + turn) * reach];
    return [x + across[0] * c + up[0] * s + nx * lift, y + across[1] * c + up[1] * s + ny * lift, z + across[2] * c + up[2] * s + nz * lift];
  };
  const [a, b, c] = [corner(0, size, size * 0.7), corner(2.3, size * 0.7, 0), corner(-2.3, size * 0.7, 0)];
  const facing = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
  const facingY = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
  const facingZ = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const outward = facing * nx + facingY * ny + facingZ * nz > 0;
  heap.positions.push(...a, ...(outward ? [...b, ...c] : [...c, ...b]));
  const light = 0.75 + rnd() * 0.5;
  heap.shades.push(light * 1.15, light * 0.8, light * 0.8);
}

const HEDGE_LEAVES_PER_M = 26;
const HEDGE = { half: 0.18, h: 0.36 };
const HEDGE_GREENS = [0x557a35, 0x456a2b, 0x67893f];

function hedgeRun(heaps, [ax, az], [bx, bz], y, rnd) {
  const length = Math.hypot(bx - ax, bz - az);
  const [nx, nz] = [-(bz - az) / length, (bx - ax) / length];
  for (let i = 0; i < length * HEDGE_LEAVES_PER_M; i++) {
    const t = rnd();
    const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
    const heap = heapOf(heaps, HEDGE_GREENS[Math.floor(rnd() * HEDGE_GREENS.length)]);
    if (rnd() < 0.5) {
      const out = (rnd() * 2 - 1) * HEDGE.half;
      leaf(heap, [x + nx * out, y + HEDGE.h, z + nz * out], [0, 1, 0], 0.06, rnd);
      continue;
    }
    const side = rnd() < 0.5 ? -1 : 1;
    leaf(heap, [x + nx * HEDGE.half * side, y + 0.05 + rnd() * (HEDGE.h - 0.05), z + nz * HEDGE.half * side], [nx * side, 0, nz * side], 0.06, rnd);
  }
}

function hedgeLeaves(kit, { from, to }) {
  const heaps = new Map();
  for (const bed of BEDS.slice(from, to)) {
    const rnd = mulberry32(bed.index * 53 + 29);
    const line = bed.at
      ? Array.from({ length: 24 }, (_, i) => [bed.at[0] + Math.cos((i / 24) * Math.PI * 2) * (bed.r - 0.1), bed.at[1] + Math.sin((i / 24) * Math.PI * 2) * (bed.r - 0.1)])
      : offset(bed.points, -0.18);
    line.forEach((point, i) => hedgeRun(heaps, point, line[(i + 1) % line.length], bed.y, rnd));
  }
  plantOut(kit, heaps);
}

const YEW_GREENS = [0x456638, 0x3b5a30, 0x527443];
const GOLD_GREENS = [0xc9bb45, 0xb0a236, 0xd6c95c];

function ballLeaves(heaps, [x, y, z], r, colors, rnd) {
  for (let i = 0; i < r * r * 700; i++) {
    const ny = rnd() * 1.7 - 0.7;
    const turn = rnd() * Math.PI * 2;
    const flat = Math.sqrt(1 - ny * ny);
    const normal = [Math.cos(turn) * flat, ny, Math.sin(turn) * flat];
    leaf(heapOf(heaps, colors[Math.floor(rnd() * colors.length)]), [x + normal[0] * r, y + normal[1] * r, z + normal[2] * r], normal, 0.06, rnd);
  }
}

function drumLeaves(heaps, [x, y, z], r, h, colors, rnd) {
  for (let i = 0; i < r * h * 420; i++) {
    const turn = rnd() * Math.PI * 2;
    const normal = [Math.cos(turn), 0, Math.sin(turn)];
    leaf(heapOf(heaps, colors[Math.floor(rnd() * colors.length)]), [x + normal[0] * r, y + rnd() * h, z + normal[2] * r], normal, 0.06, rnd);
  }
}

const TOPIARY_LEAVES = {
  stack(heaps, x, y, z, rnd) {
    drumLeaves(heaps, [x, y, z], 0.45, 0.75, YEW_GREENS, rnd);
    ballLeaves(heaps, [x, y + 1.05, z], 0.44, YEW_GREENS, rnd);
    ballLeaves(heaps, [x, y + 1.6, z], 0.27, GOLD_GREENS, rnd);
  },
  ball(heaps, x, y, z, rnd) {
    drumLeaves(heaps, [x, y, z], 0.39, 0.5, YEW_GREENS, rnd);
    ballLeaves(heaps, [x, y + 0.85, z], 0.46, YEW_GREENS, rnd);
  },
  drum(heaps, x, y, z, rnd) {
    drumLeaves(heaps, [x, y, z], 0.47, 1.05, YEW_GREENS, rnd);
    ballLeaves(heaps, [x, y + 0.95, z], 0.36, YEW_GREENS, rnd);
  },
};

const CUBE = { half: 0.36, h: 0.74 };

function cubeLeaves(heaps, x, y, z, rnd) {
  for (let i = 0; i < 130; i++) {
    const [a, b] = [(rnd() * 2 - 1) * CUBE.half, rnd()];
    const heap = heapOf(heaps, GOLD_GREENS[Math.floor(rnd() * GOLD_GREENS.length)]);
    const face = Math.floor(rnd() * 5);
    if (face === 4) {
      leaf(heap, [x + a, y + CUBE.h, z + (b * 2 - 1) * CUBE.half], [0, 1, 0], 0.07, rnd);
      continue;
    }
    const normal = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]][face];
    leaf(heap, [x + (normal[0] ? normal[0] * CUBE.half : a), y + b * CUBE.h, z + (normal[2] ? normal[2] * CUBE.half : a)], normal, 0.07, rnd);
  }
}

function topiaryLeaves(kit) {
  const rnd = mulberry32(61);
  const heaps = new Map();
  for (const { at: [x, z], shape } of TOPIARY) TOPIARY_LEAVES[shape](heaps, x, UPPER, z, rnd);
  for (const { cubes } of BENCHES) for (const [x, z] of cubes) cubeLeaves(heaps, x, UPPER, z, rnd);
  plantOut(kit, heaps);
}

const SILVER = [0x9aa894, 0x86967f, 0xafb8a4];

function silverPlants(kit, { corners: [a, b, c, d] }) {
  const rnd = mulberry32(Math.round(Math.abs(a[0] * 100 + a[2] * 10)));
  const heaps = new Map();
  for (let i = 0; i < 420; i++) {
    const [s, t] = [rnd(), 0.06 + rnd() * 0.9];
    const at = [0, 1, 2].map((axis) => (a[axis] + (b[axis] - a[axis]) * s) * (1 - t) + (d[axis] + (c[axis] - d[axis]) * s) * t);
    leaf(heapOf(heaps, SILVER[Math.floor(rnd() * SILVER.length)]), at, [0, 1, 0], 0.09, rnd);
  }
  plantOut(kit, heaps);
}

function plantOut(kit, heaps) {
  for (const [color, { positions, shades }] of heaps) addTriangles(kit, positions, color, { shades });
}

const TALL = { round: [0.24, 0.32], wedge: [0.26, 0.34, 0.42], strip: [0.24, 0.36, 0.3], border: [0.42, 0.34, 0.4], court: [0.42, 0.34, 0.42] };

const UNDERGROWTH = 0.24;
const ROUND_SIDES = 24;
const FOLIAGE = new THREE.Color(0x3f5227);

function undergrowth(heaps, bed, colors) {
  patchesOf(bed).forEach(({ quads, disc }, band) => {
    const heap = heapOf(heaps, new THREE.Color(colors[band]).lerp(FOLIAGE, 0.5).getHex());
    const y = bed.y + UNDERGROWTH + (disc ? band * 0.03 : 0);
    const triangle = (a, b, c) => {
      for (const [x, z] of facesUp(a, b, c) ? [a, b, c] : [a, c, b]) heap.positions.push(x, y, z);
      heap.shades.push(0.75, 0.75, 0.75);
    };
    if (disc) {
      const rim = (i) => [bed.at[0] + Math.cos((i / ROUND_SIDES) * Math.PI * 2) * disc[0], bed.at[1] + Math.sin((i / ROUND_SIDES) * Math.PI * 2) * disc[0]];
      for (let i = 0; i < ROUND_SIDES; i++) triangle(bed.at, rim(i), rim(i + 1));
      return;
    }
    for (const [a, b, c, d] of quads) {
      triangle(a, b, c);
      triangle(a, c, d);
    }
  });
}

function flowers(kit, { wave }) {
  const beds = BEDS.filter((bed) => bed.wave === wave);
  const palette = PALETTES[seasonNow()];
  const heaps = new Map();
  const ground = new Map();
  for (const bed of beds) {
    const rnd = mulberry32(bed.index * 131 + 17);
    const colors = mixOf(bed).map((name) => palette[name]);
    undergrowth(ground, bed, colors);
    for (const { x, z, band } of plantsOf(bed, PLANT_M)) {
      clump(heaps, { x, y: bed.y + SOIL_TOP, z, tall: TALL[bed.kind][band] * (0.85 + rnd() * 0.3), color: colors[band], rnd });
    }
  }
  plantOut(kit, ground);
  kit.piece('flowers', { wave, base: beds[0].y + SOIL_TOP });
  plantOut(kit, heaps);
  kit.endPiece();
}

const ROSES = [0xb3283a, 0xd8667f, 0xe0b04a, 0xe9e2d2];

function roses(kit, { seed, r }) {
  const rnd = mulberry32(Math.abs(seed) + 3);
  const heaps = new Map();
  for (let i = 0; i < 26; i++) {
    const angle = rnd() * Math.PI;
    const out = Math.sqrt(rnd()) * r;
    clump(heaps, { x: Math.cos(angle) * out, y: SOIL_TOP, z: Math.sin(angle) * out, tall: 0.45 + rnd() * 0.3, color: ROSES[Math.floor(rnd() * ROSES.length)], rnd, head: 0.13 });
  }
  plantOut(kit, heaps);
}

const MOSS = [0x6c7344, 0x59633a, 0x7f7c4a];
const LICHEN = 0x9a9482;

function moss(kit, { inner, outer, thick, seed }) {
  const rnd = mulberry32(seed);
  const stones = { positions: [], shades: [] };
  const face = thick / 2 + 0.035;
  for (let i = 1; i < outer.length; i++) {
    const corners = [inner[i - 1], inner[i], outer[i], outer[i - 1]];
    const [mx, my] = [0, 1].map((axis) => corners.reduce((sum, corner) => sum + corner[axis] / 4, 0));
    const [a, b, c, d] = corners.map(([x, y]) => [mx + (x - mx) * 0.93, my + (y - my) * 0.93]);
    const shade = 0.78 + rnd() * 0.36;
    for (const [side, order] of [[face, [a, c, b, a, d, c]], [-face, [a, b, c, a, c, d]]]) {
      for (const [x, y] of order) stones.positions.push(x, y, side);
      for (let v = 0; v < 6; v++) stones.shades.push(shade);
    }
  }
  addTriangles(kit, stones.positions, LICHEN, { shades: stones.shades });
  for (let i = 0; i < 20; i++) {
    const [x, y] = outer[Math.floor(rnd() * outer.length)];
    const size = 0.07 + rnd() * 0.1;
    kit.ico(size, 0, MOSS[Math.floor(rnd() * MOSS.length)], x + (rnd() - 0.5) * 0.3, y + size * 0.1, (rnd() - 0.5) * thick, { ...DETAIL, sy: 0.55, ry: rnd() * 6 });
  }
}

const CARVED = 0x9d9685;
const MOTIFS = [
  function volute(kit, w, h) {
    const size = Math.min(w, h) * 0.3;
    for (const [side, y] of [[-1, 0.62], [1, 0.34]]) {
      for (const share of [1, 0.55]) kit.add(new THREE.TorusGeometry(size * share, 0.03, 5, 14), CARVED, { ...DETAIL, x: side * w * 0.18, y: h * y, z: 0.02 });
    }
  },
  function mouldings(kit, w, h) {
    for (const [y, out] of [[0.15, 0.05], [0.4, 0.1], [0.66, 0.15]]) kit.box(w * 0.96, h * 0.1, out, CARVED, 0, h * y, 0, DETAIL);
  },
  function rosette(kit, w, h) {
    const size = Math.min(w, h) * 0.34;
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      kit.sphere(size * 0.36, CARVED, Math.cos(angle) * size * 0.65, h / 2 + Math.sin(angle) * size * 0.65, 0, { ...DETAIL, seg: 6, rings: 4, sz: 0.5 });
    }
    kit.sphere(size * 0.3, CARVED, 0, h / 2, 0.03, { ...DETAIL, seg: 7, rings: 5 });
  },
  function foliage(kit, w, h) {
    for (let i = 0; i < 5; i++) kit.sphere(h * 0.2, CARVED, (i / 4 - 0.5) * w * 0.7, h * (0.45 + 0.3 * Math.sin((i / 4) * Math.PI)), 0, { ...DETAIL, seg: 6, rings: 5, sy: 1.5, sz: 0.55, rz: (0.5 - i / 4) * 1.4 });
  },
];

function looseCarving(kit, { w, h, kind }) {
  MOTIFS[kind](kit, w, h);
}

function bishopArms(kit, { y, w }) {
  const relief = 0xb7af9d;
  kit.box(w * 0.07, w * 0.72, 0.04, relief, 0, y - w * 0.36, 0, DETAIL);
  kit.box(w * 0.62, w * 0.07, 0.04, relief, 0, y + w * 0.04, 0, DETAIL);
  kit.sphere(w * 0.17, relief, 0, y + w * 0.66, 0, { ...DETAIL, seg: 9, rings: 5, sy: 0.6, sz: 0.4 });
  kit.box(w * 0.8, 0.03, 0.09, relief, 0, y + w * 0.6, 0, DETAIL);
  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row++) kit.sphere(0.028, relief, side * w * (0.56 + 0.05 * (row % 2)), y + w * (0.4 - row * 0.2), 0, { ...DETAIL, seg: 5, rings: 4 });
  }
}

function fountainMasks(kit, { y, r, spoutY, spoutR }) {
  const stone = 0xa39a86;
  for (let i = 0; i < 4; i++) {
    kit.push({ ry: (i / 4) * Math.PI * 2 + Math.PI / 4 });
    kit.sphere(0.1, stone, 0, y, r, { ...DETAIL, seg: 8, rings: 6, sy: 1.2, sz: 0.6 });
    for (const side of [-1, 1]) kit.sphere(0.018, 0x4a453c, side * 0.04, y + 0.03, r + 0.055, { ...DETAIL, seg: 5, rings: 4 });
    kit.box(0.06, 0.02, 0.02, 0x4a453c, 0, y - 0.06, r + 0.045, DETAIL);
    kit.cyl(0.022, 0.022, 0.16, 6, 'iron', 0, spoutY, spoutR, { rx: Math.PI / 2 });
    kit.pop();
  }
}

const PACO_STONES = [0xc3b196, 0xb5a288, 0xcbb99d, 0xb9a99a, 0xa99a86, 0xc6ad92];
const COURSE_M = 0.44;
const FOOT = -0.6;
const CUSHION_SHARE = 0.06;
const CORNER = 0.03;

function stonesOfFace(index) {
  const face = PACO_FACES[index];
  const rnd = mulberry32(index * 97 + 11);
  const top = face.top - 0.92;
  const string = face.string ? [{ u: 0, half: face.half + 1, y0: face.string - 0.02, y1: face.string + 0.22 }] : [];
  const stones = courseStones({ from: CORNER - face.half, to: face.half - CORNER, y0: FOOT, y1: top, courses: Math.round((top - FOOT) / COURSE_M), holes: [...holesOf(face), ...string], rnd, wide: [0.5, 1.05] });
  return stones.map((stone) => {
    const cushion = rnd() < CUSHION_SHARE && stone.w > 0.45;
    const damp = 0.76 + 0.24 * Math.min(1, Math.max(0, stone.y) / 2.2);
    return { stone, cushion, shade: damp * (0.88 + rnd() * 0.22), cut: cushion ? { proud: 0.13, chamfer: 0.12 } : { proud: 0.035 + rnd() * 0.02 } };
  });
}

function layStones(kit, stones) {
  const tones = PACO_STONES.map(() => ({ positions: [], shades: [] }));
  for (const { stone, shade, cut } of stones) pushStone(tones[Math.floor(stone.tone * tones.length)], stone, shade, cut);
  tones.forEach(({ positions, shades }, i) => positions.length && addTriangles(kit, positions, PACO_STONES[i], { shades }));
}

function pacoStones(kit, { face }) {
  layStones(kit, stonesOfFace(face).filter(({ cushion }) => !cushion));
}

function cushionStones(kit, { face }) {
  layStones(kit, stonesOfFace(face).filter(({ cushion }) => cushion));
}

const BALL_PITCH = 0.55;

function stringBalls(kit, { half, y }) {
  const count = Math.floor((half * 2) / BALL_PITCH);
  for (let i = 0; i < count; i++) kit.sphere(0.075, 0xa79c88, ((i + 0.5) / count - 0.5) * half * 2, y, 0.08, { ...DETAIL, seg: 6, rings: 4 });
}

export const carvers = { flowers, hedgeLeaves, topiaryLeaves, silverPlants, roses, moss, looseCarving, bishopArms, fountainMasks, pacoStones, cushionStones, stringBalls, leadPanes };
