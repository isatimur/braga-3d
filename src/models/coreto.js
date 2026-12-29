import * as THREE from 'three';
import { MAT } from './kit.js';
import { BANDSTAND } from './avenida-plan.js';

const TAU = Math.PI * 2;
const SIDES = 8;
const FLAT = Math.PI / SIDES;
const STONE = 'graniteWarm';
const ZINC = 0xb9bcbc;
const ZINC_LOOK = { mat: MAT.smooth };
const SMOOTH = { mat: MAT.smooth };
const HOLE_WALLS = [1, 5, 7];
const DOOR_WALL = 4;

const EAVE_Y = 5.9;
const ROOF_TOP = 7.3;

const corner = (i, flat) => {
  const angle = i * (TAU / SIDES) + FLAT;
  const radius = flat / Math.cos(FLAT);
  return [Math.sin(angle) * radius, Math.cos(angle) * radius];
};

const eachWall = (k, draw) => {
  for (let i = 0; i < SIDES; i++) {
    k.push({ ry: i * (TAU / SIDES) });
    draw(i);
    k.pop();
  }
};

const wallWidth = (flat) => 2 * flat * Math.tan(FLAT);

function octagon(k, flat, y, h, color, o = SMOOTH) {
  k.prism(Array.from({ length: SIDES }, (_, i) => corner(i, flat)), y, h, color, o);
}

function roundWindow(k, z) {
  k.cyl(0.42, 0.42, 0.1, 14, STONE, 0, 1.62, z + 0.04, { rx: Math.PI / 2, ...SMOOTH });
  k.cyl(0.27, 0.27, 0.04, 14, 'dark', 0, 1.66, z + 0.1, { rx: Math.PI / 2 });
}

function podium(k) {
  const { podium: flat, floor } = BANDSTAND;
  octagon(k, flat + 0.55, 0, 0.62, STONE);
  octagon(k, flat + 0.04, 0.6, 0.62, STONE);
  octagon(k, flat - 0.04, 1.2, floor - 1.45, 'white', { mat: MAT.render });
  octagon(k, flat + 0.12, floor - 0.27, 0.27, STONE);
  eachWall(k, (i) => {
    if (HOLE_WALLS.includes(i)) roundWindow(k, flat - 0.04);
    if (i === DOOR_WALL) {
      k.box(1.1, 1.95, 0.08, STONE, 0, 0.62, flat);
      k.box(0.8, 1.75, 0.1, 'lampGreen', 0, 0.62, flat + 0.02);
    }
  });
  for (let i = 0; i < SIDES; i++) {
    const [x, z] = corner(i, flat - 0.12);
    for (let n = 0; n < 4; n++) k.box(0.52, 0.36, 0.52, STONE, x, 1.22 + n * 0.39, z, { ry: Math.atan2(x, z), ...SMOOTH });
  }
}

function stair(k) {
  const { podium: flat, floor, stairTurn, steps, stairWidth, stairRun } = BANDSTAND;
  k.push({ ry: stairTurn, z: 0 });
  const foot = flat + 0.12 + stairRun;
  for (let i = 0; i < steps; i++) {
    const height = 0.48 + ((floor - 0.48) * (i + 1)) / (steps + 1);
    const depth = stairRun / steps;
    k.box(stairWidth, 0.09, depth + 0.05, STONE, 0, height - 0.09, foot - (i + 0.5) * depth, SMOOTH);
    k.box(stairWidth - 0.1, 0.2, 0.05, STONE, 0, height - 0.28, foot - (i + 0.94) * depth, SMOOTH);
  }
  for (const side of [-1, 1]) {
    const x = side * (stairWidth / 2 + 0.07);
    k.segment([x, 0.45, foot], [x, floor - 0.25, foot - stairRun], 0.14, 0.42, STONE, SMOOTH);
    k.segment([x, 1.42, foot], [x, floor + 0.9, foot - stairRun], 0.05, 0.05, ZINC, ZINC_LOOK);
    k.box(0.32, 1.2, 0.32, STONE, x, 0.4, foot + 0.1, SMOOTH);
    k.sphere(0.17, STONE, x, 1.74, foot + 0.1, { seg: 8, rings: 6, ...SMOOTH });
  }
  k.pop();
}

function railing(k) {
  const { podium: flat, floor, stairTurn } = BANDSTAND;
  const entry = Math.round(stairTurn / (TAU / SIDES));
  eachWall(k, (i) => {
    if (i === entry) return;
    const width = wallWidth(flat - 0.08);
    k.box(width, 0.05, 0.07, ZINC, 0, floor + 0.98, flat - 0.02, ZINC_LOOK);
    k.box(width, 0.05, 0.05, ZINC, 0, floor + 0.05, flat - 0.1, ZINC_LOOK);
    const bars = 9;
    for (let n = 0; n < bars; n++) {
      const x = ((n + 0.5) / bars - 0.5) * width;
      k.segment([x, floor + 0.05, flat - 0.1], [x, floor + 0.36, flat + 0.1], 0.03, 0.03, ZINC, ZINC_LOOK);
      k.segment([x, floor + 0.36, flat + 0.1], [x, floor + 0.98, flat - 0.02], 0.03, 0.03, ZINC, ZINC_LOOK);
    }
  });
}

function lyre(k) {
  const curl = [[0.05, 0], [0.3, 0.2], [0.33, 0.5], [0.2, 0.75], [0.3, 1]];
  k.push({ y: ROOF_TOP });
  k.cyl(0.05, 0.12, 0.25, 8, ZINC, 0, 0, 0, ZINC_LOOK);
  for (const side of [-1, 1]) {
    curl.slice(1).forEach(([x, y], i) => k.segment([side * curl[i][0], 0.2 + curl[i][1], 0], [side * x, 0.2 + y, 0], 0.07, 0.09, ZINC, { ...ZINC_LOOK, ext: 0.03 }));
  }
  k.box(0.5, 0.06, 0.07, ZINC, 0, 0.94, 0, ZINC_LOOK);
  for (const x of [-0.12, -0.04, 0.04, 0.12]) k.box(0.02, 0.72, 0.03, ZINC, x, 0.24, 0, ZINC_LOOK);
  k.pop();
}

function roof(k) {
  const { podium: flat, floor, roof: reach } = BANDSTAND;
  for (let i = 0; i < SIDES; i++) {
    const [x, z] = corner(i, flat - 0.32);
    k.cyl(0.055, 0.075, EAVE_Y - floor, 8, ZINC, x, floor, z, ZINC_LOOK);
    k.cyl(0.13, 0.07, 0.2, 8, ZINC, x, EAVE_Y - 0.22, z, ZINC_LOOK);
    k.cyl(0.09, 0.12, 0.3, 8, ZINC, x, floor, z, ZINC_LOOK);
  }
  const ring = (outer, inner, y0, y1, color) => {
    const positions = [];
    for (let i = 0; i < SIDES; i++) {
      const [a, b] = [corner(i, outer), corner(i + 1, outer)];
      const [c, d] = [corner(i, inner), corner(i + 1, inner)];
      positions.push(a[0], y0, a[1], b[0], y0, b[1], d[0], y1, d[1], a[0], y0, a[1], d[0], y1, d[1], c[0], y1, c[1]);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    k.add(geometry, color, { flat: true, ...ZINC_LOOK });
  };
  ring(reach, 2.7, EAVE_Y + 0.12, EAVE_Y + 0.42, ZINC);
  ring(2.7, 1.7, EAVE_Y + 0.42, EAVE_Y + 1, 0xc3c6c5);
  ring(1.7, 0, EAVE_Y + 1, ROOF_TOP, 0xc9cccb);
  ring(0.01, reach, EAVE_Y + 0.55, EAVE_Y + 0.05, 0x8d9090);
  eachWall(k, () => {
    k.box(wallWidth(reach), 0.2, 0.05, ZINC, 0, EAVE_Y, reach, ZINC_LOOK);
    k.carving('eaveLace', { width: wallWidth(reach), y: EAVE_Y, z: reach });
  });
}

export function coreto(k) {
  podium(k);
  stair(k);
  railing(k);
  roof(k);
  lyre(k);
}
