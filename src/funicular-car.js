import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, paint } from './life-box.js';

export const CAR_M = 7;
export const RINGS_FULL = 7;
export const PEOPLE_PER_RING = 5;
export const LITRES_PER_RING = 500;

const BODY = { width: 2, length: 5.6, floor: 1.35, sill: 1.05, eaves: 2.25, lean: -0.13 };
const CREAM = 0xe9dfc0;
const PANEL = 0xf7f5ee;
const RED = 0x712d32;
const BLACK = 0x0d1316;
const STEEL = 0x3a3432;
const GLASS = 0x35505c;
const WINDOWS = 7;

function wheel(x, z) {
  return paint(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 12).rotateZ(Math.PI / 2).translate(x, 0.34, z), STEEL);
}

function chassis() {
  const parts = [box(1.7, 0.45, CAR_M - 0.6, 0, 0.42, 0, STEEL), box(1.9, 0.6, 2.2, 0, 0.75, 2, STEEL)];
  for (const x of [-0.6, 0.6]) for (const z of [-2.25, 2.25]) parts.push(wheel(x, z));
  return parts;
}

function side(sign, w, length, pitch) {
  const x = (sign * w) / 2;
  const parts = [
    box(0.08, 0.12, length, x, 0, 0, BLACK),
    box(0.06, BODY.sill, length, x, 0.1, 0, CREAM),
    box(0.1, 0.07, length, x, BODY.sill + 0.08, 0, RED),
    box(0.03, BODY.eaves - BODY.sill - 0.2, length, x, BODY.sill + 0.1, 0, GLASS, 1),
    box(0.08, 0.14, length, x, BODY.eaves - 0.1, 0, CREAM),
  ];
  for (let i = 0; i <= WINDOWS; i++) parts.push(box(0.09, BODY.eaves - BODY.sill, 0.09, x, BODY.sill, -length / 2 + i * pitch, CREAM));
  for (let i = 0; i < WINDOWS; i++) {
    const z = -length / 2 + (i + 0.5) * pitch;
    parts.push(box(0.08, 0.78, pitch - 0.24, x, 0.24, z, PANEL), box(0.06, BODY.eaves - BODY.sill, 0.04, x, BODY.sill, z, CREAM));
  }
  return parts;
}

function end(z, w) {
  const parts = [box(w, BODY.sill, 0.06, 0, 0.1, z, CREAM), box(w, BODY.eaves - BODY.sill, 0.03, 0, BODY.sill, z, GLASS, 1)];
  for (let i = 0; i <= 3; i++) parts.push(box(0.1, BODY.eaves - 0.1, 0.1, (i / 3 - 0.5) * w, 0.1, z, CREAM));
  for (let i = 0; i < 3; i++) for (const y of [0.2, 0.66]) parts.push(box(w / 3 - 0.2, 0.36, 0.1, ((i + 0.5) / 3 - 0.5) * w, y, z, PANEL));
  return parts;
}

function platform(z, sign, w) {
  return [
    box(w, 0.08, 0.95, 0, 0, z + sign * 0.48, STEEL),
    box(w, 1, 0.07, 0, -0.05, z + sign * 0.95, BLACK),
    ...[-1, 1].map((flank) => box(0.07, 1, 0.55, (flank * w) / 2, -0.05, z + sign * 0.68, BLACK)),
    box(0.28, 0.24, 0.03, 0, 0.42, z + sign * 1, PANEL),
    box(w * 0.7, 0.05, 0.3, 0, 1.05, z + sign * 0.85, STEEL),
    ...[-1, 1].map((flank) => box(0.07, BODY.eaves, 0.07, (flank * w) / 2, 0, z + sign * 0.1, CREAM)),
  ];
}

function roof(w, length) {
  const half = w / 2 + 0.15;
  const crown = Array.from({ length: 9 }, (_, i) => {
    const x = half - (i / 8) * 2 * half;
    return new THREE.Vector2(x, 0.09 + 0.26 * (1 - (x / half) ** 2));
  });
  const profile = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), ...crown]);
  const vault = new THREE.ExtrudeGeometry(profile, { depth: length, bevelEnabled: false }).translate(0, BODY.eaves, -length / 2);
  return [paint(vault, RED)];
}

export function carGeometry(scale) {
  const { width, length, floor, lean } = BODY;
  const cabin = length - 1.2;
  const body = mergeGeometries([
    box(width, 0.1, length, 0, 0, 0, STEEL),
    ...side(-1, width, cabin, cabin / WINDOWS),
    ...side(1, width, cabin, cabin / WINDOWS),
    ...end(-cabin / 2, width),
    ...end(cabin / 2, width),
    ...platform(-cabin / 2, -1, width),
    ...platform(cabin / 2, 1, width),
    ...roof(width, cabin + 2.1),
  ]);
  body.rotateX(lean).translate(0, floor, 0);
  return mergeGeometries([...chassis(), body]).scale(scale, scale, scale);
}
