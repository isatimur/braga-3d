import * as THREE from 'three';
import { MAT } from './kit.js';

const ROBE = [[0, 0.195], [0.05, 0.19], [0.2, 0.172], [0.38, 0.15], [0.54, 0.128], [0.62, 0.132], [0.7, 0.15], [0.755, 0.148], [0.79, 0.105], [0.815, 0.056], [0.85, 0.046]];
const FOLDS = 7;
const HALF_DEPTH = 0.72;

function ringedSurface(rings, sides, pointAt) {
  const positions = [];
  const corner = (ring, side) => pointAt(ring, ((side % sides) / sides) * Math.PI * 2);
  for (let ring = 0; ring < rings; ring++) {
    for (let side = 0; side < sides; side++) {
      const a = corner(ring, side);
      const b = corner(ring, side + 1);
      const c = corner(ring + 1, side + 1);
      const d = corner(ring + 1, side);
      positions.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function robe(height, sides, turn) {
  return ringedSurface(ROBE.length - 1, sides, (ring, angle) => {
    const [level, radius] = ROBE[ring];
    const drape = Math.max(0, 1 - level / 0.72);
    const fold = 1 + (0.1 * Math.sin(FOLDS * angle + turn) + 0.05 * Math.sin((FOLDS + 4) * angle - turn * 2 + level * 5)) * drape;
    const r = radius * fold * height;
    return [Math.cos(angle) * r, level * height, Math.sin(angle) * r * HALF_DEPTH];
  });
}

function sleeve(from, to, wide, narrow, sides) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const axis = end.clone().sub(start).normalize();
  const side = new THREE.Vector3(0, 0, 1).addScaledVector(axis, -axis.z).normalize();
  const other = new THREE.Vector3().crossVectors(axis, side);
  const rings = [[0, wide * 0.8], [0.35, wide], [0.8, wide * 0.9], [0.82, narrow], [1, narrow]];
  return ringedSurface(rings.length - 1, sides, (ring, angle) => {
    const [along, radius] = rings[ring];
    const p = start.clone().lerp(end, along).addScaledVector(side, Math.cos(angle) * radius).addScaledVector(other, Math.sin(angle) * radius);
    return [p.x, p.y, p.z];
  });
}

const ARMS = {
  down: (s) => [[s * 0.215, 0.62, 0.02], [s * 0.17, 0.46, 0.09]],
  pray: (s) => [[s * 0.2, 0.6, 0.06], [s * 0.02, 0.655, 0.19]],
  raise: (s) => (s > 0 ? [[0.25, 0.79, 0.05], [0.235, 1.02, 0.08]] : [[-0.2, 0.61, 0.04], [-0.1, 0.55, 0.16]]),
  hold: (s) => (s > 0 ? [[0.2, 0.6, 0.06], [0.0, 0.6, 0.18]] : [[-0.215, 0.62, 0.02], [-0.16, 0.47, 0.09]]),
};

function rod(kit, from, to, thick, color, stone) {
  kit.segment(from, to, thick, thick, color, { ...stone, round: true, seg: 6 });
}

const ATTRIBUTES = {
  book: (kit, h, color, stone) => kit.box(h * 0.13, h * 0.17, h * 0.035, color, -h * 0.02, h * 0.56, h * 0.2, stone),
  tablets: (kit, h, color, stone) => {
    for (const s of [-1, 1]) {
      kit.box(h * 0.11, h * 0.2, h * 0.03, color, -h * 0.02 + s * h * 0.06, h * 0.52, h * 0.2, stone);
      kit.cyl(h * 0.055, h * 0.055, h * 0.03, 10, color, -h * 0.02 + s * h * 0.06, h * 0.705, h * 0.2, { ...stone, rx: Math.PI / 2 });
      rod(kit, [s * h * 0.045, h * 0.96, h * 0.02], [s * h * 0.12, h * 1.1, h * 0.03], h * 0.025, color, stone);
    }
  },
  harp: (kit, h, color, stone) => {
    rod(kit, [-h * 0.12, h * 0.48, h * 0.2], [h * 0.12, h * 0.52, h * 0.24], h * 0.035, color, stone);
    rod(kit, [h * 0.12, h * 0.52, h * 0.24], [h * 0.14, h * 0.84, h * 0.22], h * 0.03, color, stone);
    rod(kit, [h * 0.14, h * 0.84, h * 0.22], [-h * 0.12, h * 0.48, h * 0.2], h * 0.03, color, stone);
    for (const t of [0.3, 0.5, 0.7]) rod(kit, [-h * 0.12 + h * 0.24 * t, h * 0.49 + h * 0.03 * t, h * 0.22], [-h * 0.12 + h * 0.26 * t, h * 0.48 + h * 0.36 * t, h * 0.21], h * 0.008, color, stone);
  },
  chalice: (kit, h, color, stone) => kit.lathe([[0, 0], [0.5, 0], [0.12, 0.2], [0.12, 0.5], [0.55, 0.62], [0.6, 1], [0, 0.9]], 10, color, 0, h * 0.61, h * 0.2, { ...stone, sr: h * 0.075, sh: h * 0.15, smooth: true }),
  anchor: (kit, h, color, stone) => {
    rod(kit, [h * 0.24, 0, h * 0.12], [h * 0.2, h * 0.58, h * 0.14], h * 0.035, color, stone);
    rod(kit, [h * 0.1, h * 0.5, h * 0.14], [h * 0.31, h * 0.5, h * 0.14], h * 0.03, color, stone);
    kit.add(new THREE.TorusGeometry(h * 0.13, h * 0.02, 6, 12, Math.PI).rotateZ(Math.PI), color, { ...stone, x: h * 0.235, y: h * 0.16, z: h * 0.12 });
  },
  sceptre: (kit, h, color, stone) => {
    rod(kit, [h * 0.05, h * 0.5, h * 0.2], [h * 0.22, h * 0.95, h * 0.14], h * 0.022, color, stone);
    kit.sphere(h * 0.032, color, h * 0.225, h * 0.96, h * 0.14, { ...stone, seg: 8, rings: 6 });
    for (let i = 0; i < 6; i++) kit.cone(h * 0.016, h * 0.06, 5, color, Math.cos(i * 1.047) * h * 0.06, h * 0.985, Math.sin(i * 1.047) * h * 0.06, stone);
  },
  palm: (kit, h, color, stone) => {
    rod(kit, [0, h * 0.45, h * 0.2], [h * 0.14, h * 0.9, h * 0.18], h * 0.018, color, stone);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) rod(kit, [h * (0.05 + i * 0.018), h * (0.6 + i * 0.058), h * 0.19], [h * (0.05 + i * 0.018 + s * 0.06), h * (0.67 + i * 0.058), h * 0.19], h * 0.014, color, stone);
  },
  lamb: (kit, h, color, stone) => {
    kit.sphere(h * 0.08, color, -h * 0.01, h * 0.6, h * 0.2, { ...stone, seg: 9, rings: 7, sx: 1.6 });
    kit.sphere(h * 0.045, color, h * 0.13, h * 0.65, h * 0.22, { ...stone, seg: 8, rings: 6, sx: 1.3 });
  },
  child: (kit, h, color, stone) => {
    kit.sphere(h * 0.062, color, h * 0.05, h * 0.62, h * 0.17, { ...stone, seg: 9, rings: 7, sy: 1.5 });
    kit.sphere(h * 0.042, color, h * 0.045, h * 0.745, h * 0.18, { ...stone, seg: 9, rings: 7 });
    rod(kit, [h * 0.07, h * 0.55, h * 0.2], [h * 0.02, h * 0.46, h * 0.23], h * 0.035, color, stone);
    rod(kit, [h * 0.03, h * 0.66, h * 0.21], [-h * 0.03, h * 0.69, h * 0.16], h * 0.025, color, stone);
  },
  children: (kit, h, color, stone) => {
    for (const s of [-1, 1]) {
      kit.lathe(ROBE.map(([y, r]) => [r, y]), 10, color, s * h * 0.23, 0, h * 0.1, { ...stone, sr: h * 0.5, sh: h * 0.5, smooth: true });
      kit.sphere(h * 0.055, color, s * h * 0.23, h * 0.46, h * 0.1, { ...stone, seg: 9, rings: 7 });
    }
  },
};

export function carvedFigure(kit, { matrix, height, pose, color, holds = pose === 'hold' ? 'book' : null }, { sides = 18, seed = 0 } = {}) {
  const stone = { mat: MAT.smooth, jit: 0.05 };
  const scaled = (p) => p.map((v) => v * height);
  const elbows = ARMS[pose] ?? ARMS.down;
  kit.stack.push(kit.top().clone().multiply(matrix));
  kit.add(robe(height * 1.03, sides, seed * 1.7), color, stone);
  kit.add(new THREE.SphereGeometry(height * 0.072, 10, 8).scale(0.88, 1.18, 1), color, { ...stone, y: height * 0.905, z: height * 0.012 });
  kit.add(new THREE.SphereGeometry(height * 0.08, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.05, 1.02), color, { ...stone, y: height * 0.922, z: -height * 0.006 });
  if (seed % 3) kit.add(new THREE.ConeGeometry(height * 0.04, height * 0.085, 7).rotateX(Math.PI), color, { ...stone, y: height * 0.845, z: height * 0.052 });
  for (const s of [-1, 1]) {
    const [elbow, hand] = elbows(s);
    const shoulder = [s * 0.128, 0.755, 0.005];
    kit.add(sleeve(scaled(shoulder), scaled(elbow), height * 0.05, height * 0.042, 8), color, stone);
    kit.add(sleeve(scaled(elbow), scaled(hand), height * 0.047, height * 0.022, 8), color, stone);
    kit.sphere(height * 0.028, color, ...scaled(hand), { ...stone, seg: 6, rings: 4 });
  }
  if (holds) ATTRIBUTES[holds](kit, height, color, stone);
  kit.pop();
}
