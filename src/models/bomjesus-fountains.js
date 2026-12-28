import * as THREE from 'three';
import { MAT } from './kit.js';
import { segPediment } from './parts.js';
import { farArms, farBasin, farStatue, farUrn } from './far-shapes.js';

const G = 'granite';
const GG = 'graniteGrey';
const GL = 'graniteLight';
const TAU = Math.PI * 2;
const PANEL_W = 2.8;
const SPRAY = { emit: 0.2, mat: MAT.smooth };
const SPRAY_COLOR = 0xc9dde4;

const JETS = {
  sight: [[-0.085, 0.045], [0.085, 0.045]],
  hearing: [[-0.26, 0], [0.26, 0]],
  smell: [[0, -0.06]],
  taste: [[0, -0.12]],
  touch: [[0.02, -0.5]],
  chagas: [[-0.3, 0.25], [0.3, 0.25], [0, 0], [-0.3, -0.25], [0.3, -0.25]],
  faith: [[-0.42, 0.35], [0.42, 0.35], [0, -0.45]],
  hope: [[0, -0.45]],
  charity: [[0, -0.2]],
};

const ALLEGORIES = {
  sight: { pose: 'hold', holds: 'book' },
  hearing: { pose: 'hold', holds: 'harp' },
  smell: { pose: 'raise', holds: 'palm' },
  taste: { pose: 'hold', holds: 'chalice' },
  touch: { pose: 'hold', holds: 'sceptre' },
  faith: { pose: 'raise', holds: 'chalice' },
  hope: { pose: 'down', holds: 'anchor' },
  charity: { pose: 'down', holds: 'children' },
};

const NICHES = {
  faith(k, y) {
    k.box(0.16, 1.75, 0.16, 'graniteWarm', 0, y - 0.95, 0.3);
    k.box(1.05, 0.16, 0.16, 'graniteWarm', 0, y + 0.3, 0.3);
  },
  hope(k, y) {
    k.lathe([[0, 0], [0.5, 0.1], [0.85, 0.5], [0.8, 0.52], [0, 0.45]], 8, 'graniteWarm', 0, y - 0.35, 0.3, { sz: 0.45 });
    k.box(0.7, 0.35, 0.3, 'graniteWarm', 0, y + 0.08, 0.3);
    k.gableRoof(0.8, 0.4, 0.22, 'graniteWarm', 0, y + 0.43, 0.3);
  },
  charity(k, y) {
    for (const side of [-1, 1]) farStatue(k, 1.05, GL, side * 0.38, y - 0.95, 0.35, { pose: 'pray', ry: -side * 0.6 });
    farBasin(k, { r: 0.28, h: 0.25 }, GL, 0, y - 0.2, 0.42);
  },
};

function jet(k, from, to) {
  const top = [(from[0] + to[0]) / 2, from[1] + 0.05, (from[2] + to[2]) / 2 + 0.15];
  k.segment(from, top, 0.05, 0.05, SPRAY_COLOR, SPRAY);
  k.segment(top, to, 0.05, 0.05, SPRAY_COLOR, SPRAY);
}

export function stairFountain(k, y, z, h, theme) {
  const body = h * 0.86;
  const maskY = h * 0.5;
  const basinY = 0.75;
  const basinZ = 1.35;
  k.push({ y, z });
  if (NICHES[theme]) {
    k.gate(PANEL_W, body, 0.6, [{ x: 0, w: 1.6, h: body * 0.86 }], G, 0, 0, 0.3);
    k.box(1.7, body * 0.9, 0.06, GG, 0, 0, 0.04);
    NICHES[theme](k, maskY);
  } else {
    k.box(PANEL_W, body, 0.5, GG, 0, 0, 0.25);
    k.sphere(0.27, GG, 0, maskY, 0.55, { seg: 6, rings: 4, sz: 0.45, sy: 1.2, flat: true, mat: MAT.smooth });
  }
  for (const side of [-1, 1]) {
    const edge = side * (PANEL_W / 2 - 0.18);
    k.box(0.36, body, 0.3, GG, edge, 0, 0.6);
    k.segment([edge, body - 0.5, 0.75], [side * (PANEL_W / 2 - 0.05), body, 0.95], 0.34, 0.3, GG);
  }
  k.box(PANEL_W + 0.4, 0.28, 0.9, GG, 0, body, 0.35);
  k.frustum(1.1, 0.8, 0.7, 0.6, 0.5, GG, 0, body + 0.28, 0.45, { noBottom: true });
  if (theme === 'chagas') {
    farArms(k, 1.5, 1.9, 0.3, GG, 0, maskY - 0.85, 0.6);
    k.box(0.2, 1.7, 0.2, GG, 0, body + 0.78, 0.45);
    k.box(1, 0.2, 0.2, GG, 0, body + 1.75, 0.45);
  } else {
    farStatue(k, 1.8, GL, 0, body + 0.78, 0.45, ALLEGORIES[theme]);
    if (!NICHES[theme]) k.carving('senseFountain', { sense: theme, maskAt: [0, maskY, 0.55] });
  }
  const spoutZ = NICHES[theme] ? 0.4 : 0.76;
  for (const [dx, dy] of JETS[theme]) jet(k, [dx, maskY + dy, spoutZ], [dx * 0.6, basinY + 0.1, basinZ - 0.2]);
  farBasin(k, { r: 1.05, h: 0.85, seg: 12, squash: 0.75 }, GG, 0, 0, basinZ);
  k.cyl(0.95, 0.95, 0.08, 8, 'water', 0, basinY, basinZ, { sz: 0.72 });
  k.marker('fountain', 0, basinY + 0.05, basinZ, { kind: 'stair', sense: theme, jets: JETS[theme].length, r: 0.9 });
  k.pop();
}

const ring = (r, count, squash = 1) => Array.from({ length: count }, (_, i) => [Math.cos((i / count) * TAU) * r, Math.sin((i / count) * TAU) * r * squash]);

export function serpentFountain(k, x, y, z) {
  const height = 5;
  const radius = 0.34;
  const coils = 9;
  const shaft = [[0, 0.3], [radius * 1.5, 0.3], [radius * 1.2, 0.55]];
  for (let coil = 0; coil < coils; coil++) {
    const t = coil / coils;
    const at = 0.6 + t * (height - 1.4);
    const thin = 1.12 - t * 0.27;
    shaft.push([radius * thin, at], [radius * thin * 1.34, at + 0.16]);
  }
  shaft.push([radius * 0.8, height - 0.8], [radius * 1.15, height - 0.62], [radius * 0.5, height - 0.2], [radius * 0.55, height], [0, height]);
  k.push({ x, y, z });
  k.prism(ring(1.25, 14), -0.4, 0.95, GG, { holes: [ring(0.95, 14)] });
  k.prism(ring(0.95, 14), -0.4, 0.72, 'water', { mat: MAT.water });
  k.lathe(shaft, 6, GG, 0, 0, 0, { smooth: true, mat: MAT.smooth });
  k.segment([0, height - 0.45, 0.3], [0, height - 0.85, 0.5], 0.05, 0.05, SPRAY_COLOR, SPRAY);
  k.carving('serpent', { height, radius });
  k.marker('fountain', 0, 0.35, 0, { kind: 'stair', sense: 'serpent', jets: 1, r: 0.9 });
  k.pop();
}

export function pelicanFountain(k, y, z) {
  const bowls = [{ r: 1.75, y: 1.75 }, { r: 1.15, y: 3.15 }, { r: 0.62, y: 4.2 }];
  k.push({ y, z });
  k.gate(6.6, 6.5, 1.5, [{ x: 0, w: 4.4, h: 5.9 }], G, 0, 0, 0.6);
  k.box(4.5, 5.95, 0.1, GG, 0, 0, 0.02);
  k.surround({ x: 0, y: 0, w: 4.4, h: 5.9, arch: 'round' }, 0.4, 0.2, GL, 1.35);
  for (const side of [-1, 1]) {
    k.box(0.9, 6.5, 0.4, G, side * 2.95, 0, 1.4);
    farUrn(k, { r: 1.4, h: 1.4 }, G, side * 3, 6.9, 0.9);
  }
  k.box(7, 0.4, 2, G, 0, 6.5, 0.7);
  segPediment(k, 5.2, 0.85, 1.7, G, 0, 6.9, 0.7);
  k.prism(ring(2.9, 18, 0.62).map(([x, d]) => [x, d + 1.2]), 0, 0.75, GG, { holes: [ring(2.5, 18, 0.58).map(([x, d]) => [x, d + 1.2])] });
  k.prism(ring(2.5, 18, 0.58).map(([x, d]) => [x, d + 1.2]), 0, 0.55, 'water', { mat: MAT.water });
  bowls.forEach(({ r, y: rim }, i) => {
    const drop = i ? rim - bowls[i - 1].y : rim - 0.55;
    k.lathe([[0, 0], [0.45, 0], [0.4, 0.35], [0.9, 0.82], [1, 1], [0.92, 1], [0, 0.9]], 10, GG, 0, rim - 0.95, 0.35, { sr: r, sh: 0.95, sz: 0.75, smooth: true });
    k.cyl(r * 0.88, r * 0.88, 0.04, 10, 'water', 0, rim - 0.08, 0.35, { sz: 0.75 });
    for (const angle of [0.5, 1.1, 1.57, 2.04, 2.64]) {
      const x = Math.cos(angle) * r;
      const out = 0.35 + Math.sin(angle) * r * 0.75;
      k.segment([x, rim, out], [x * 1.02, rim - drop, out + 0.06], 0.035, 0.035, SPRAY_COLOR, SPRAY);
    }
    k.carving('rockery', { width: r * 2, y: rim, z: 0.35 });
  });
  k.sphere(0.28, GL, 0, 4.65, 0.35, { seg: 6, rings: 4, sy: 1.3, flat: true, mat: MAT.smooth });
  for (const side of [-1, 1]) k.segment([side * 0.1, 4.7, 0.3], [side * 0.62, 5.1, 0.25], 0.12, 0.3, GL, { mat: MAT.smooth });
  k.carving('pelican', { at: [0, 4.2, 0.4], scale: 1.1 });
  k.marker('fountain', 0, 0.6, 1.4, { kind: 'stair', sense: 'pelican', jets: 5, r: 2 });
  k.pop();
}

export function globeFountain(k, x, y, z) {
  k.push({ x, y, z });
  k.lathe([[0, 0], [0.75, 0], [0.7, 0.25], [0.42, 0.4], [0.36, 1.5], [0.5, 1.65], [0.36, 1.8], [2, 2.35], [2.1, 2.6], [1.9, 2.6], [0, 2.45]], 12, G, 0, 0, 0, { smooth: true });
  k.cyl(1.88, 1.88, 0.05, 12, 'water', 0, 2.5, 0);
  k.lathe([[0, 0], [0.42, 0], [0.24, 0.12], [0.22, 0.4], [0.38, 0.52], [0, 0.55]], 10, 'graniteWarm', 0, 2.5, 0, { smooth: true });
  k.sphere(0.62, 'dark', 0, 3.6, 0, { seg: 10, rings: 7 });
  for (const lift of [-0.42, -0.21, 0, 0.21, 0.42]) k.cyl(Math.sqrt(0.45 - lift * lift), Math.sqrt(0.45 - lift * lift), 0.1, 10, 'graniteWarm', 0, 3.55 + lift, 0, { smooth: true });
  for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.66, 0.05, 4, 12), 'graniteWarm', { y: 3.6, ry: (i * Math.PI) / 4, mat: MAT.smooth });
  k.box(0.17, 0.95, 0.15, 'graniteWarm', 0, 4.2, 0);
  k.box(0.72, 0.17, 0.15, 'graniteWarm', 0, 4.68, 0);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * TAU;
    k.segment([Math.cos(angle) * 2.08, 2.55, Math.sin(angle) * 2.08], [Math.cos(angle) * 2.14, 0.7, Math.sin(angle) * 2.14], 0.035, 0.035, SPRAY_COLOR, SPRAY);
  }
  k.pop();
}

export function boxGarden(k, y, z) {
  const bed = (x, at, r, squash) => {
    const place = (points) => points.map(([a, b]) => [a + x, b + at]);
    k.prism(place(ring(r, 24, squash)), y - 0.1, 0.55, 'hedge', { mat: MAT.leaf, holes: [place(ring(r - 0.45, 24, squash))] });
    return place;
  };
  const oval = bed(0, z, 6.2, 0.68);
  k.prism(oval(ring(5.75, 24, 0.68)), y - 0.1, 0.32, 'flowerYellow', { mat: MAT.leaf });
  k.prism(oval(ring(4.5, 20, 0.66)), y - 0.1, 0.5, 'hedge', { mat: MAT.leaf, holes: [oval(ring(4.15, 20, 0.66))] });
  k.prism(oval(ring(4.15, 20, 0.66)), y - 0.1, 0.38, 'flowerRed', { mat: MAT.leaf, holes: [oval(ring(3.1, 18, 0.64))] });
  k.prism(oval(ring(3.1, 18, 0.64)), y - 0.1, 0.42, 'hedge', { mat: MAT.leaf });
  k.ico(0.85, 1, 'flowerYellow', 0, y + 0.55, z, { sy: 0.7, mat: MAT.leaf });
  for (const side of [-1, 1]) {
    const round = bed(side * 10.2, z + 5.2, 2.3, 0.85);
    k.prism(round(ring(1.9, 16, 0.85)), y - 0.1, 0.32, 'flowerYellow', { mat: MAT.leaf });
    k.ico(1.15, 1, 'hedge', side * 10.2, y + 1.25, z + 5.2, { sy: 1.1, mat: MAT.leaf });
  }
}
