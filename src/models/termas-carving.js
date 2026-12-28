import * as THREE from 'three';
import { MAT, mulberry32 } from './kit.js';

const STONES = [0xb3a285, 0xa8977c, 0x9c8c74, 0xbcab8f, 0x94866f];
const BRICKS = [0xc08a6c, 0xb07a5e, 0xc99a7c, 0xa77259];
const SMOOTH = { mat: MAT.smooth, jit: 0.07 };

function stone(kit, color, w, h, d, at) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const front = position.getZ(i) > 0;
    if (front) position.setXYZ(i, position.getX(i) * 0.86, position.getY(i) * 0.84, position.getZ(i));
  }
  kit.add(geometry, color, { ...SMOOTH, flat: true, ...at });
}

function rubble(kit, { a, b, h, base, seed }) {
  const rnd = mulberry32(seed + 7);
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dz);
  const turn = Math.atan2(-dz, dx);
  for (const side of [1, -1]) {
    for (let course = 0, y = 0.02; y < h * 0.7; course++) {
      const tall = 0.2 + rnd() * 0.08;
      for (let along = course % 2 ? -0.15 : 0; along < length - 0.1;) {
        const wide = 0.3 + rnd() * 0.42;
        const share = Math.min(1, (along + wide / 2) / length);
        const proud = 0.275 + rnd() * 0.04;
        const [x, z] = [a[0] + dx * share, a[1] + dz * share];
        stone(kit, STONES[Math.floor(rnd() * 5)], wide - 0.03, tall - 0.025, 0.12, {
          x: x + (Math.sin(turn) * proud * side), y: base[0] + (base[1] - base[0]) * share + y + tall / 2, z: z + Math.cos(turn) * proud * side, ry: turn + (side < 0 ? Math.PI : 0),
        });
        along += wide;
      }
      y += tall;
    }
  }
  for (let along = 0.2; along < length; along += 0.75) {
    const share = along / length;
    kit.add(new THREE.DodecahedronGeometry(0.2 + rnd() * 0.12, 0).scale(1.2, 0.7, 1), STONES[Math.floor(rnd() * 5)], {
      ...SMOOTH, flat: true, x: a[0] + dx * share, y: base[0] + (base[1] - base[0]) * share + h * 0.72 + rnd() * 0.12, z: a[1] + dz * share, ry: rnd() * 3,
    });
  }
}

function pila(kit, { x, z, ry, h }) {
  const rnd = mulberry32(Math.round((x * 31 + z * 17 + 900) * 100));
  const courses = Math.max(2, Math.round(h / 0.075));
  for (let i = 0; i < courses; i++) {
    kit.box(0.2, 0.058, 0.19, BRICKS[Math.floor(rnd() * 4)], x + (rnd() - 0.5) * 0.025, 0.08 + i * 0.075, z + (rnd() - 0.5) * 0.025, { ry: ry + (rnd() - 0.5) * 0.14, ...SMOOTH });
  }
}

function planks(kit, { x0, z0, x1, z1, y, color }) {
  const acrossX = x1 - x0 < z1 - z0;
  const [length, width] = acrossX ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
  const count = Math.round(length / 0.32);
  const tone = new THREE.Color(color);
  for (let i = 0; i < count; i++) {
    const along = ((i + 0.5) / count) * length;
    const board = tone.clone().multiplyScalar(0.88 + ((i * 7) % 5) * 0.05);
    const [x, z] = acrossX ? [(x0 + x1) / 2, z0 + along] : [x0 + along, (z0 + z1) / 2];
    kit.box(acrossX ? width : length / count - 0.02, 0.03, acrossX ? length / count - 0.02 : width, board, x, y, z, SMOOTH);
  }
}

export const carvers = { rubble, pila, planks };
