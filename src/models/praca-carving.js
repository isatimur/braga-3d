import * as THREE from 'three';
import { DETAIL, SHIELD } from './stonework.js';
import { ARCADA } from './praca-plan.js';

const TAU = Math.PI * 2;
const RUST = 0x3f342d;
const IRON = 'iron';

function parapetRings(kit, { xs, y, z }) {
  for (const x of xs) {
    for (const off of [-ARCADA.pitch / 4, ARCADA.pitch / 4]) {
      kit.add(new THREE.TorusGeometry(0.11, 0.017, 6, 16), RUST, { ...DETAIL, x: x + off, y: y - 0.1, z: z + 0.035, rx: -0.12 });
      kit.cyl(0.03, 0.03, 0.09, 6, RUST, x + off, y, z + 0.03, { ...DETAIL, rx: Math.PI / 2 });
    }
  }
}

function balconyIron(kit, { length, x, y, z }) {
  const step = 0.25;
  const count = Math.floor(length / step);
  for (let i = 0; i < count; i++) {
    const at = x + ((i + 0.5) / count - 0.5) * length;
    kit.add(new THREE.TorusGeometry(0.095, 0.012, 4, 10), IRON, { ...DETAIL, x: at, y: y + 0.85, z });
    kit.box(0.018, 0.62, 0.018, IRON, at, y + 0.1, z, DETAIL);
    if (i % 2) kit.add(new THREE.TorusGeometry(0.06, 0.011, 4, 8), IRON, { ...DETAIL, x: at, y: y + 0.4, z });
  }
}

function scroll(kit, color, [x, y], radius, way) {
  const turns = 14;
  const at = (i) => {
    const angle = (i / turns) * TAU * 1.2;
    const reach = radius * (1 - i / (turns * 1.25));
    return [x + way * Math.cos(angle) * reach, y + Math.sin(angle) * reach, 0.2];
  };
  for (let i = 0; i < turns; i++) kit.segment(at(i), at(i + 1), 0.09, 0.1, color, { ...DETAIL, round: true, seg: 5 });
}

function archbishopArms(kit, { h, color }) {
  const size = h * 0.42;
  kit.extrude(SHIELD, 0.14, color, 0, h * 0.42, 0.2, { ...DETAIL, sx: size, sy: size * 1.2 });
  for (const [x, y] of [[0, 0], [-0.17, 0], [0.17, 0], [0, 0.2], [0, -0.2]]) kit.extrude(SHIELD, 0.06, color, x, h * 0.42 + y, 0.3, { ...DETAIL, sx: 0.13, sy: 0.15 });
  for (const way of [-1, 1]) {
    scroll(kit, color, [way * size * 0.72, h * 0.56], 0.26, way);
    scroll(kit, color, [way * size * 0.62, h * 0.18], 0.2, way);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i <= row; i++) kit.sphere(0.055, color, way * (size * 0.95 + (i - row / 2) * 0.13), h * 0.4 - row * 0.15, 0.18, { ...DETAIL, seg: 7, rings: 5 });
    }
    kit.segment([way * 0.2, h * 0.86, 0.2], [way * size * 0.95, h * 0.5, 0.2], 0.03, 0.03, color, { ...DETAIL, round: true, seg: 5 });
  }
  kit.cyl(0.55, 0.62, 0.07, 18, color, 0, h * 0.82, 0.12, { ...DETAIL, sz: 0.4 });
  kit.sphere(0.24, color, 0, h * 0.86, 0.12, { ...DETAIL, seg: 14, rings: 8, sz: 0.6, sy: 0.75 });
  kit.box(0.06, 0.5, 0.05, color, 0, h * 0.92, 0.1, DETAIL);
  kit.box(0.28, 0.06, 0.05, color, 0, h * 1.03, 0.1, DETAIL);
}

export const carvers = { parapetRings, balconyIron, archbishopArms };
