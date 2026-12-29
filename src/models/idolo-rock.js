import * as THREE from 'three';
import { MAT } from './kit.js';

const ROCK = 0x8f826b;
const TONES = [0x9a8e76, 0x948870, 0x8b7f69, 0xa3977f, 0x857a65];
const DARK = 0x4a4238;
const SPAN = { from: -3, to: 3 };

const wave = (u, v, seed) => Math.sin(u * 3.1 + seed) * Math.sin(v * 2.7 + seed * 1.7) + 0.5 * Math.sin(u * 7.3 + v * 5.1 + seed * 3);
const ease = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const hollowAt = (u) => ease(0.35, 0.75, u) * (1 - ease(1.6, 1.95, u));
const carvedAt = (u) => ease(-1.95, -1.75, u) * (1 - ease(1.6, 2.2, u));
export const faceTop = (u) => 2.4 - 0.33 * Math.max(0, u - 1.2);
export const FACE_Z = 0.42;

function profile(u) {
  const hollow = hollowAt(u);
  const back = (1 - carvedAt(u)) * 0.35;
  const top = faceTop(u);
  return [
    [2.7, -0.15], [1.75, 0.02], [1.5, 0.3], [1.3, 0.66], [0.95, 0.9], [0.55, 1],
    [0.1 - hollow * 0.7, 1], [0.05 - hollow * 0.75, 1.08 + hollow * 0.22],
    [FACE_Z - 0.1 - back, 1.12 + hollow * 0.2], [FACE_Z - back, 1.3 + hollow * 0.06], [FACE_Z - back, 1.85], [FACE_Z - 0.04 - back, top - 0.06],
    [FACE_Z - 0.22 - back, top + 0.04], [-0.7, top + 0.2], [-1.7, top + 0.32], [-2.35, top + 0.2], [-2.75, top - 0.5],
  ];
}

function pointOnRock(u, along) {
  const line = profile(u);
  const i = Math.min(line.length - 2, Math.floor(along));
  const t = along - i;
  const z = line[i][0] + (line[i + 1][0] - line[i][0]) * t;
  const v = line[i][1] + (line[i + 1][1] - line[i][1]) * t;
  const dressed = carvedAt(u) * ease(8.6, 9.2, along) * (1 - ease(11, 11.8, along));
  const rough = (1 - dressed * 0.85) * (0.045 + 0.13 * (1 - carvedAt(u)));
  const crack = Math.abs(Math.sin(u * 2.3 + along * 0.9 + 0.6)) < 0.035 ? -0.05 * (1 - dressed) : 0;
  return [u, v + wave(u, along * 0.8, 2) * rough + crack, z + wave(u, along * 0.6, 5) * rough + crack];
}

function weathering(u, along) {
  const patches = 0.06 * wave(u * 0.8, along * 0.5, 9) + 0.035 * wave(u * 2.6, along * 1.7, 4);
  const damp = 0.24 * (1 - ease(2.5, 6.5, along));
  const seam = 0.22 * (1 - ease(0.02, 0.09, Math.abs(Math.sin(u * 2.3 + along * 0.9 + 0.6)))) * (1 - carvedAt(u) * 0.8);
  return 1 + patches - damp - seam;
}

const PROFILE_STEPS = 16;

export function rockSurface(kit, { across, up, raise = 0 }) {
  const positions = [];
  const shades = [];
  const put = (i, j) => {
    const u = SPAN.from + ((SPAN.to - SPAN.from) * i) / across;
    const along = (PROFILE_STEPS * j) / up;
    const [x, y, z] = pointOnRock(u, along);
    positions.push(x, y + raise, z + raise);
    shades.push(weathering(u, along));
  };
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < up; j++) {
      put(i, j);
      put(i + 1, j);
      put(i + 1, j + 1);
      put(i, j);
      put(i + 1, j + 1);
      put(i, j + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  kit.add(geometry, ROCK, { flat: true, mat: MAT.smooth, jit: 0, shades });
}

const STROKES = {
  A: [[0, 0, 0.5, 1], [0.5, 1, 1, 0], [0.22, 0.4, 0.78, 0.4]],
  B: [[0, 0, 0, 1], [0, 1, 0.7, 0.78], [0.7, 0.78, 0, 0.52], [0, 0.52, 0.8, 0.26], [0.8, 0.26, 0, 0]],
  C: [[0.9, 0.85, 0.4, 1], [0.4, 1, 0, 0.5], [0, 0.5, 0.4, 0], [0.4, 0, 0.9, 0.15]],
  D: [[0, 0, 0, 1], [0, 1, 0.8, 0.72], [0.8, 0.72, 0.8, 0.28], [0.8, 0.28, 0, 0]],
  E: [[0, 0, 0, 1], [0, 1, 0.7, 1], [0, 0.52, 0.55, 0.52], [0, 0, 0.7, 0]],
  F: [[0, 0, 0, 1], [0, 1, 0.7, 1], [0, 0.52, 0.55, 0.52]],
  G: [[0.9, 0.85, 0.4, 1], [0.4, 1, 0, 0.5], [0, 0.5, 0.4, 0], [0.4, 0, 0.9, 0.12], [0.9, 0.12, 0.9, 0.45]],
  I: [[0.5, 0, 0.5, 1]],
  M: [[0, 0, 0.2, 1], [0.2, 1, 0.5, 0.2], [0.5, 0.2, 0.8, 1], [0.8, 1, 1, 0]],
  N: [[0, 0, 0, 1], [0, 1, 0.85, 0], [0.85, 0, 0.85, 1]],
  O: [[0.5, 1, 0, 0.5], [0, 0.5, 0.5, 0], [0.5, 0, 1, 0.5], [1, 0.5, 0.5, 1]],
  R: [[0, 0, 0, 1], [0, 1, 0.75, 0.76], [0.75, 0.76, 0, 0.5], [0.25, 0.5, 0.85, 0]],
  S: [[0.8, 0.9, 0.1, 0.8], [0.1, 0.8, 0.75, 0.3], [0.75, 0.3, 0, 0.08]],
  T: [[0.5, 0, 0.5, 1], [0, 1, 1, 1]],
  V: [[0, 1, 0.5, 0], [0.5, 0, 1, 1]],
  L: [[0, 0, 0, 1], [0, 0, 0.7, 0]],
  J: [[0.65, 1, 0.65, 0.2], [0.65, 0.2, 0.35, 0], [0.35, 0, 0, 0.2]],
  P: [[0, 0, 0, 1], [0, 1, 0.75, 0.76], [0.75, 0.76, 0, 0.5]],
  U: [[0, 1, 0, 0.2], [0, 0.2, 0.45, 0], [0.45, 0, 0.9, 0.2], [0.9, 0.2, 0.9, 1]],
  2: [[0.05, 0.8, 0.45, 1], [0.45, 1, 0.8, 0.7], [0.8, 0.7, 0, 0], [0, 0, 0.85, 0]],
  8: [[0.45, 1, 0.1, 0.76], [0.1, 0.76, 0.8, 0.26], [0.8, 0.26, 0.45, 0], [0.45, 0, 0.1, 0.26], [0.1, 0.26, 0.8, 0.76], [0.8, 0.76, 0.45, 1]],
};

export const INSCRIPTIONS = [
  { text: 'ICVS FRONTO', u: -1.36, v: 2.18, lean: 0.24, size: 0.062 },
  { text: 'ARCOBRIGENSIS', u: -1.45, v: 2.05, lean: 0.24, size: 0.06 },
  { text: 'AMBIMOGIDVS', u: -1.42, v: 1.95, lean: 0.22, size: 0.056 },
  { text: 'FECIT', u: -1.22, v: 1.87, lean: 0.18, size: 0.056 },
  { text: 'TONGOE', u: 0.55, v: 1.8, lean: 0.02, size: 0.075 },
  { text: 'NABIAGOI', u: 0.53, v: 1.68, lean: 0.02, size: 0.066 },
  { text: 'CELICVS', u: 0.62, v: 1.98, lean: 0.42, size: 0.05 },
  { text: 'FECIT', u: 0.95, v: 2.17, lean: 0.36, size: 0.045 },
  { text: 'FRONT', u: 0.78, v: 1.42, lean: 0.03, size: 0.055 },
];

const LETTER_STEP = 1.12;

export function letterStrokes({ text, u, v, lean, size }) {
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  const place = (x, y) => [u + x * c - y * s, v + x * s + y * c];
  return [...text].flatMap((letter, i) => (STROKES[letter] ?? []).map(([x0, y0, x1, y1]) => {
    const start = i * size * LETTER_STEP;
    return [place(start + x0 * size * 0.78, y0 * size), place(start + x1 * size * 0.78, y1 * size)];
  }));
}

export const LETTER_Z = FACE_Z + 0.045;

function letters(kit) {
  for (const line of INSCRIPTIONS) {
    for (const [from, to] of letterStrokes(line)) kit.segment([...from, LETTER_Z], [...to, LETTER_Z], 0.012, 0.011, DARK, { mat: MAT.smooth, jit: 0 });
  }
}

const worn = (kit, color, x, y, z, [rx, ry, rz], turn = 0) =>
  kit.add(new THREE.SphereGeometry(1, 12, 9).scale(rx, ry, rz), color, { mat: MAT.smooth, x, y, z, rz: turn, jit: 0.02 });

export function robedFigure(kit, { sides = 28, rows = 14 } = {}) {
  const [base, height] = [1.2, 1.1];
  const outline = [[0, 0.27], [0.08, 0.26], [0.3, 0.215], [0.55, 0.185], [0.72, 0.2], [0.8, 0.17], [0.86, 0.075], [0.9, 0.085], [0.96, 0.08], [1, 0.02]];
  const widthAt = (level) => {
    const i = Math.max(1, outline.findIndex(([l]) => l >= level));
    const [[l0, w0], [l1, w1]] = [outline[i - 1], outline[i]];
    return w0 + ((w1 - w0) * (level - l0)) / (l1 - l0);
  };
  const positions = [];
  const at = (i, j) => {
    const level = j / rows;
    const angle = (i / sides) * Math.PI;
    const drape = Math.max(0, 1 - level / 0.8);
    const fold = 1 + drape * 0.13 * Math.sin(i * (Math.PI * 9 / sides) * 2 + level * 1.5);
    const r = widthAt(level) * fold;
    return [-0.66 - Math.cos(angle) * r + Math.sin(level * 3) * 0.02, base + level * height, FACE_Z - 0.02 + Math.sin(angle) * r * 0.75];
  };
  for (let i = 0; i < sides; i++) for (let j = 0; j < rows; j++) positions.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  kit.add(geometry, 0xc2b69d, { flat: true, mat: MAT.smooth });
}

function figureAttributes(kit) {
  worn(kit, 0xbdb198, -0.53, 2.12, FACE_Z + 0.12, [0.085, 0.12, 0.08], -0.15);
  worn(kit, 0xb9ad94, -0.52, 1.93, FACE_Z + 0.13, [0.065, 0.13, 0.07], -0.1);
  kit.segment([-0.5, 1.85, FACE_Z + 0.1], [-0.4, 1.36, FACE_Z + 0.07], 0.07, 0.07, 0xb9ad94, { round: true, seg: 7, mat: MAT.smooth });
  for (const [from, to] of [[[-0.84, 1.95, 0.55], [-0.76, 1.7, 0.6]], [[-0.76, 1.7, 0.6], [-0.56, 1.75, 0.6]]]) kit.segment(from, to, 0.1, 0.1, 0xc2b69d, { round: true, seg: 7, mat: MAT.smooth });
}

function niche(kit) {
  const [u, v, w, h] = [1.24, 1.5, 0.46, 0.38];
  kit.box(w, h, 0.02, 0x6a604f, u, v, FACE_Z + 0.03, { mat: MAT.smooth });
  kit.box(0.045, h, 0.07, TONES[0], u - w / 2, v, FACE_Z + 0.06, { mat: MAT.smooth });
  kit.cyl(0.05, 0.058, h, 9, TONES[3], u + w / 2, v, FACE_Z + 0.06, { smooth: true, mat: MAT.smooth });
  kit.box(w + 0.16, 0.045, 0.09, TONES[3], u, v - 0.045, FACE_Z + 0.06, { mat: MAT.smooth });
  const apex = [u, v + h + 0.22, FACE_Z + 0.07];
  for (const side of [-1, 1]) kit.segment([u + side * (w / 2 + 0.07), v + h, FACE_Z + 0.07], apex, 0.07, 0.055, TONES[3], { mat: MAT.smooth });
  kit.box(w + 0.1, 0.04, 0.08, TONES[3], u, v + h - 0.01, FACE_Z + 0.06, { mat: MAT.smooth });
  worn(kit, TONES[3], u - 0.06, v + h + 0.075, FACE_Z + 0.07, [0.055, 0.03, 0.025], 0.15);
  worn(kit, TONES[3], u - 0.005, v + h + 0.105, FACE_Z + 0.07, [0.02, 0.018, 0.018]);
  kit.box(0.015, 0.09, 0.02, TONES[3], u + 0.085, v + h + 0.035, FACE_Z + 0.07, { mat: MAT.smooth });
  kit.box(0.06, 0.028, 0.025, TONES[3], u + 0.085, v + h + 0.1, FACE_Z + 0.07, { mat: MAT.smooth });
  worn(kit, TONES[3], u + 0.06, v + 0.09, FACE_Z + 0.06, [0.13, 0.13, 0.05]);
  worn(kit, TONES[3], u + 0.06, v + 0.26, FACE_Z + 0.08, [0.055, 0.075, 0.05]);
}

function brokenRocks(kit) {
  for (const [u, v, z, size, turn] of [[1.75, 0.95, 0.95, 0.28, 0.5], [2.05, 0.9, 1.05, 0.34, 1.1], [2.4, 0.85, 0.95, 0.4, 0.2], [2.6, 1.6, 0.35, 0.42, 0.8], [2.3, 0.35, 1.7, 0.4, 0.6], [-2.4, 0.5, 1.6, 0.42, 0.9], [-2.6, 1.2, 0.9, 0.45, 0.3], [2.75, 2.3, -0.6, 0.5, 0.4], [2.6, 2.5, -1.7, 0.55, 1.4], [-2.7, 2.2, -0.4, 0.5, 0.6]]) {
    kit.add(new THREE.DodecahedronGeometry(size, 0).scale(1.1, 0.8, 0.75), TONES[Math.round(size * 20) % 5], { flat: true, mat: MAT.smooth, x: u, y: v, z, ry: turn, rz: turn * 0.7 });
  }
  kit.add(new THREE.ConeGeometry(0.1, 0.24, 4), 0xc4ccb8, { flat: true, mat: MAT.smooth, x: 0.86, y: 1.1, z: FACE_Z - 0.05, rx: Math.PI });
}

function idolRock(kit) {
  rockSurface(kit, { across: 90, up: 64, raise: 0.03 });
  brokenRocks(kit);
}

export function carvedSigns(kit) {
  letters(kit);
  figureAttributes(kit);
  niche(kit);
}

function pitMasonry(kit, { w, h, seed }) {
  let n = seed;
  const next = () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
  for (let y = 0; y < h - 0.12;) {
    const tall = Math.min(h - y, 0.24 + next() * 0.16);
    for (let x = -w / 2; x < w / 2 - 0.08;) {
      const wide = Math.min(w / 2 - x, 0.3 + next() * 0.6);
      const tone = [0x82775f, 0x776d56, 0x8b806a, 0x6d6450][Math.floor(next() * 4)];
      kit.box(wide - 0.035, tall - 0.035, 0.05 + next() * 0.035, tone, x + wide / 2, y, 0.02, { mat: MAT.smooth });
      x += wide;
    }
    y += tall;
  }
}

function railing(kit, { w }) {
  const posts = Math.round(w / 1.1);
  for (let i = 0; i <= posts; i++) kit.box(0.05, 1, 0.02, 'steel', (i / posts - 0.5) * w, 0, 0);
  kit.segment([-w / 2, 1.02, 0], [w / 2, 1.02, 0], 0.045, 0.045, 'steel', { round: true, seg: 8 });
  kit.segment([-w / 2, 0.12, 0], [w / 2, 0.12, 0], 0.02, 0.02, 'steel', { round: true, seg: 5 });
}

export const carvers = { idolRock, pitMasonry, railing };
