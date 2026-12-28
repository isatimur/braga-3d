import * as THREE from 'three';
import { MAT } from './kit.js';

const STONE = 'graniteGrey';
const DOOR = 0x26402f;

export function stationBell(kit) {
  kit.box(1.1, 2, 0.9, STONE, 0, -1.7, 0);
  for (const side of [-1, 1]) kit.cyl(0.05, 0.07, 3, 8, 'iron', side * 0.45, 0.3, 0);
  kit.box(1.1, 0.08, 0.1, 'iron', 0, 3.3, 0);
  kit.lathe([[0.3, 0], [0.28, 0.06], [0.2, 0.3], [0.17, 0.42], [0.06, 0.5], [0, 0.5]], 16, 'bronze', 0, 2.68, 0, { smooth: true, mat: MAT.metal });
  kit.cyl(0.03, 0.03, 0.2, 6, 'iron', 0, 3.14, 0);
  kit.ico(0.055, 1, 'iron', 0, 2.66, 0);
  for (const [rx, ry] of [[0, 0], [0, Math.PI / 2], [Math.PI / 2, 0], [Math.PI / 2.8, 0.4]]) {
    kit.add(new THREE.TorusGeometry(0.28, 0.018, 5, 20).rotateX(rx).rotateY(ry), 'iron', { x: 0, y: 3.72, z: 0, mat: MAT.metal });
  }
  kit.cyl(0.015, 0.015, 0.75, 5, 'iron', 0, 3.38, 0);
}

function quoins(kit, x, height, z) {
  for (let y = 0, i = 0; y < height - 0.3; y += 0.45, i++) kit.box(i % 2 ? 0.55 : 0.8, 0.42, 0.14, STONE, x, y, z);
}

export function lowerStation(kit, { width, eaves }) {
  const middle = width * 0.36;
  const top = eaves + 1.9;
  kit.box(middle, top, 0.3, 'white', 0, 0, 0.1);
  kit.box(middle + 0.5, 0.3, 0.6, STONE, 0, top, 0.1);
  kit.wall(middle, 1.3, 0.3, 'white', [], 0, top + 0.3, 0.1);
  kit.box(middle * 0.5, 0.25, 0.5, STONE, 0, top + 1.6, 0.1);
  for (const side of [-1, 1]) {
    quoins(kit, side * (width / 2 - 0.3), eaves - 0.5, 0.05);
    quoins(kit, side * (middle / 2 - 0.2), top, 0.25);
  }
  for (const across of [-0.36, 0, 0.36]) {
    const z = across ? 0.02 : 0.26;
    const door = { x: across * width, y: 0, w: 1.9, h: 3.1, arch: 'round' };
    kit.wall(door.w, door.h, 0.06, DOOR, [], door.x, 0, z + 0.04);
    kit.surround(door, 0.28, 0.2, STONE, z + 0.08);
  }
  const drops = Math.floor(width / 0.45);
  for (let i = 0; i < drops; i++) {
    const x = ((i + 0.5) / drops - 0.5) * width;
    if (Math.abs(x) > middle / 2 + 0.3) kit.cone(0.13, 0.36, 4, 'white', x, eaves - 0.82, 0.42, { rx: Math.PI });
  }
}
