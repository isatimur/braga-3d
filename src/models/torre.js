import * as THREE from 'three';
import { MAT } from './kit.js';
import { bbox } from './geom.js';
import { archBand, archPane } from './se-parts.js';
import { merlon as pointedMerlon } from './stonework.js';
import { BODY, COURSES, CROWN, FACES, STAIR, VARA, WARM, WARM_STEP, weathering } from './torre-plan.js';

const STONE = 0xa29d92;
const CROWN_STONE = 0x6e6a60;
const STAIR_STONE = 0x827e75;
const DRESSED = 0xa09a8b;
const GREEN = 0x2f5a4c;
const SMOOTH = { mat: MAT.smooth };
const MASONRY = { mat: MAT.ashlar };
const STONE_BANDS = 6;
const { half } = BODY;
const OUTER = half + STAIR.out;

function wallSheet(k, name) {
  const { color } = FACES[name];
  const [across, up] = [14, 30];
  const bins = new Map();
  const at = (i, j) => [-half + (2 * half * i) / across, BODY.y0 + ((BODY.y1 - BODY.y0) * j) / up];
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < up; j++) {
      const corners = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const heat = Math.round(weathering(name, ...at(i + 0.5, j + 0.5)).warm * 4);
      if (!bins.has(heat)) bins.set(heat, { positions: [], shades: [] });
      const { positions, shades } = bins.get(heat);
      for (const c of [0, 1, 2, 0, 2, 3]) {
        positions.push(...corners[c], half);
        shades.push(weathering(name, ...corners[c]).shade);
      }
    }
  }
  for (const [heat, { positions, shades }] of bins) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    k.add(geometry, new THREE.Color(color).lerp(WARM, heat * WARM_STEP), { shades, jit: 0, mat: MAT.ashlar });
  }
}

function lancet(k, { u, y, w, h }, { frame = 0.05, band = 0.2 } = {}) {
  const opening = { x: u, y, w, h, pointed: 0.85 };
  archBand(k, opening, band, 0.2, DRESSED, half + 0.05);
  archPane(k, opening, 'glass', half + 0.02);
  archBand(k, { x: u, y: y + frame, w: w - 2 * frame, h: h - 2 * frame, pointed: 0.85 }, frame, 0.05, GREEN, half + 0.05);
  k.push({ x: u, y, z: half + 0.04 });
  k.carving('leadPanes', { w: w * 0.92, h: h * 0.84 });
  k.pop();
}

const openings = {
  slit(k, { u, y, w, h }) {
    k.box(w, h, 0.03, 'dark', u, y, half + 0.005, { mat: MAT.flat });
    for (const side of [-1, 1]) k.box(0.1, h + 0.1, 0.1, DRESSED, u + side * (w / 2 + 0.05), y - 0.05, half + 0.03, SMOOTH);
  },
  pair(k, { u, y, w, h, post }) {
    for (const side of [-1, 1]) lancet(k, { u: u + side * (w + post) * 0.5, y, w, h }, { band: 0.17 });
    k.box(2 * w + post + 0.5, 0.42, 0.22, DRESSED, u, y - 0.42, half + 0.03, SMOOTH);
  },
  wide(k, { u, y, w, h }) {
    lancet(k, { u, y, w, h }, { frame: 0.06, band: 0.3 });
    k.box(0.06, h * 0.9, 0.06, GREEN, u, y, half + 0.06, SMOOTH);
    k.box(w + 0.7, 0.2, 0.26, DRESSED, u, y - 0.2, half + 0.04, SMOOTH);
  },
  door(k, { u, y, w, h }) {
    const opening = { x: u, y, w, h, pointed: 0.85 };
    archBand(k, opening, 0.27, 0.24, DRESSED, half + 0.04);
    archPane(k, opening, GREEN, half + 0.03, SMOOTH);
    for (const x of [-0.2, 0, 0.2]) k.box(0.02, h * 0.75, 0.02, 0x23443a, u + x, y, half + 0.045, SMOOTH);
    k.box(0.05, 0.14, 0.06, 'iron', u + 0.28, y + 0.75, half + 0.06);
    k.push({ x: u + 0.58, y: y + 0.32, z: half + 0.09 });
    k.carving('romanWord', { text: 'SERVE', size: 0.08 });
    k.pop();
  },
  arms(k, { u, y, w, h }) {
    k.box(w + 0.1, h + 0.1, 0.14, DRESSED, u, y - 0.05, half + 0.03, SMOOTH);
    k.push({ x: u, y, z: half + 0.1 });
    k.carving('royalArms', { w, h });
    k.pop();
  },
};

const { corbelFoot, corbelTop, top, out, corner } = CROWN;
const STEP = (corbelTop - corbelFoot) / 3;
const CORBEL = [0, 1, 2].flatMap((step) => {
  const reach = ((step + 1) * out) / 3;
  const y = step * STEP;
  return [[reach - 0.12, y], [reach - 0.03, y + 0.06], [reach, y + 0.16], [reach, y + STEP]];
});

const corbel = (k, u, z = half) => k.cornice(0.42, CORBEL, STONE, u, corbelFoot, z, SMOOTH);

const merlon = (k, u, z, { w = 0.72, h = 1.35, d = 0.45 } = {}) => pointedMerlon(k, u, top, z, { w, h, d, color: CROWN_STONE });

function crownSide(k, name) {
  const { merlons } = FACES[name];
  const edge = half + out - 0.23;
  k.box(2 * half, top - corbelTop + 0.2, 0.5, CROWN_STONE, 0, corbelTop - 0.2, half - 0.24, MASONRY);
  for (const u of merlons) merlon(k, u, half - 0.22);
  for (const side of [-1, 1]) {
    const inner = side * (half + out - corner);
    corbel(k, inner + side * 0.24);
    corbel(k, side * (half - 0.5));
    merlon(k, side * (half + out - 1.15), edge, { w: 0.55, h: 0.95 });
    merlon(k, side * (half + out - 2), edge, { w: 0.5, h: 0.85 });
  }
  if (name !== 'east') return;
  for (const u of [-0.78, 0, 0.78]) corbel(k, u);
  k.box(1.99, top - corbelTop, out, CROWN_STONE, 0, corbelTop, half + out / 2, MASONRY);
  for (const u of [-0.65, 0.65]) merlon(k, u, edge, { w: 0.5, h: 0.85 });
}

function crown(k) {
  const centre = half + out - corner / 2;
  for (const [x, z, turn] of [[1, 1, Math.PI / 4], [1, -1, (3 * Math.PI) / 4], [-1, -1, (-3 * Math.PI) / 4], [-1, 1, -Math.PI / 4]]) {
    k.box(corner, top - corbelTop, corner, CROWN_STONE, x * centre, corbelTop, z * centre, MASONRY);
    k.push({ x: x * half, z: z * half, ry: turn });
    k.cornice(0.42, CORBEL.map(([reach, y]) => [reach * 1.25, y]), STONE, 0, corbelFoot, -0.12, SMOOTH);
    k.pop();
    merlon(k, x * (half + out - 0.28), z * (half + out - 0.28), { w: 0.52, h: 1.1, d: 0.52 });
  }
  k.box(2 * half - 1, 0.2, 2 * half - 1, 'graniteDark', 0, corbelTop - 0.1, 0);
  k.hipRoof(7, 7, 1.1, 'terracotta', 0, corbelTop + 0.15, 0, { over: 0.2 });
}

const outline = (points) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

function stair(k) {
  const width = STAIR.out - 0.25;
  const middle = half + width / 2;
  const parapet = OUTER - 0.125;
  k.push({ ry: FACES.south.turn });
  k.extrude(outline([[STAIR.foot, -0.6], [STAIR.foot, 1], [STAIR.bend, 4.1], [OUTER, 4.1], [OUTER, -0.6]]), 0.25, STAIR_STONE, 0, 0, parapet, MASONRY);
  k.push({ z: OUTER });
  k.carving('stairStones', { left: STAIR.foot, right: OUTER, top: 4.1, slope: [[STAIR.foot, 1], [STAIR.bend, 4.1]] });
  k.pop();
  k.push({ x: (STAIR.foot + STAIR.bend) / 2, z: middle, ry: -Math.PI / 2 });
  k.stairs(width, STAIR.bend - STAIR.foot, STAIR.landing, 17, STAIR_STONE, 0, 0, 0, { below: 0.6 });
  k.pop();
  k.box(OUTER - STAIR.bend, STAIR.landing + 0.6, width, STAIR_STONE, (OUTER + STAIR.bend) / 2, -0.6, middle);
  for (let i = 0; i < 7; i++) k.box(0.03, 1.27, 0.03, 'iron', STAIR.foot - 0.5 - i * 0.08, 0.02, half + 0.12 + i * 0.05);
  k.box(0.64, 0.04, 0.04, 'iron', STAIR.foot - 0.74, 1.1, half + 0.27, { ry: -0.56 });
  k.box(0.64, 0.04, 0.04, 'iron', STAIR.foot - 0.74, 0.25, half + 0.27, { ry: -0.56 });
  k.pop();

  const foot = STAIR.turn + 0.35;
  k.extrude(outline([[-OUTER, -0.6], [-OUTER, 4.1], [foot, 4.1], [STAIR.high, 6.35], [STAIR.end, 6.35], [STAIR.end, -0.6]]), 0.25, STAIR_STONE, 0, 0, parapet, MASONRY);
  k.push({ z: OUTER });
  k.carving('stairStones', { left: -OUTER, right: STAIR.end, top: 6.35, slope: [[foot, 4.1], [STAIR.high, 6.35]] });
  k.pop();
  k.push({ x: (foot + STAIR.high) / 2, z: middle, ry: -Math.PI / 2 });
  k.stairs(width, STAIR.high - foot, STAIR.door - STAIR.landing, 12, STAIR_STONE, 0, STAIR.landing, 0, { below: STAIR.landing + 0.6 });
  k.pop();
  k.box(half + foot, STAIR.landing + 0.6, width, STAIR_STONE, (foot - half) / 2, -0.6, middle);
  k.box(STAIR.end - STAIR.high, STAIR.door + 0.6, width, STAIR_STONE, (STAIR.end + STAIR.high) / 2, -0.6, middle);
  k.box(0.22, 6.95, STAIR.out, STAIR_STONE, STAIR.end - 0.11, -0.6, half + STAIR.out / 2, MASONRY);
  k.cyl(0.04, 0.04, 5.2, 6, GREEN, STAIR.end + 0.08, 0, half + 0.12, SMOOTH);
}

function westWall(k) {
  k.push({ ry: FACES.west.turn });
  for (const [u, w] of [[-3.45, 0.48], [-2.35, 0.38]]) k.cornice(w, [[0.12, 0], [0.24, 0.1], [0.26, 0.2], [0.26, 0.36]], DRESSED, u, 18, half, SMOOTH);
  for (const [u, y] of [[0.7, 15.8], [-2.35, 6.3]]) k.box(0.21, 0.11, 0.4, DRESSED, u, y, half + 0.18, SMOOTH);
  for (const [a, b] of [[[-1.2, 2.9], [2.3, 4.5]], [[2.3, 4.5], [half - 0.1, 3.3]]]) k.segment([...a, half + 0.075], [...b, half + 0.075], 0.03, 0.09, 0x6f695e, SMOOTH);
  k.push({ x: VARA.u, y: VARA.y, z: half });
  k.carving('vara', { length: VARA.length, onPhones: true });
  k.pop();
  k.pop();
}

function torre(k, { footprint } = {}) {
  const { cx = 0, cz = 0 } = footprint ? bbox(footprint.outline) : {};
  k.push({ x: cx, z: cz });
  k.begin('site');
  k.begin('main');
  COURSES.forEach(({ size, y, h }) => k.box(size, h, size, STONE, 0, y, 0, { mat: MAT.ashlar }));
  for (const [name, { turn }] of Object.entries(FACES)) {
    k.push({ ry: turn });
    wallSheet(k, name);
    k.push({ z: half });
    for (let i = 0; i < STONE_BANDS; i++) {
      const height = (BODY.y1 - BODY.y0) / STONE_BANDS;
      k.carving('courses', { name, from: BODY.y0 + i * height - 0.01, to: BODY.y0 + (i + 1) * height - 0.01 });
    }
    k.carving('masonMarks', { name, onPhones: true });
    k.pop();
    k.pop();
  }
  k.end('main');
  k.end('site');
  k.begin('height');
  for (const [name, { turn, openings: list }] of Object.entries(FACES)) {
    k.push({ ry: turn });
    for (const opening of list) openings[opening.kind](k, opening);
    crownSide(k, name);
    k.pop();
  }
  crown(k);
  k.end('height');
  stair(k);
  westWall(k);
  k.pop();
}
torre.metric = true;
torre.rule = {
  view: -0.62,
  elevation: 0.32,
  solidSides: [
    { points: [[-half, -half], [half, -half], [half, half], [-half, half], [-half, -half]], widthM: 0.1 },
    { points: [[-OUTER + 0.12, STAIR.foot], [-OUTER + 0.12, OUTER - 0.12], [STAIR.end - 0.1, OUTER - 0.12], [STAIR.end - 0.1, half]], widthM: 0.24 },
  ],
  note: 'keep after the photogrammetric survey in Rocha 2023 (CC BY 4.0): 26 m to the merlon tops, door, stair and arms on the east face; the fit box is the body on its base, the crown and the stair stand outside it',
};

export default { 'torre-menagem': torre };
