import * as THREE from 'three';
import { MAT } from './kit.js';

export const WARM = 'graniteWarm';
export const TRIM = 'granite';
export const PALE = 'carvedStone';
export const STATUE = 'statueStone';
export const GRILLE = 'wroughtIron';
export const TILE = 'terracotta';
export const AXIS = 5.3;
export const WEST = 29.9;
export const NAVE = { x0: AXIS - 4, x1: AXIS + 4, z0: -14.6, z1: 24, eaves: 12.6, ridge: 14.8 };
export const AISLE = { north: -4.4, south: 15.1, eaves: 9, top: 11 };
export const QUARTERS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

const shapeOf = (points) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

export function archRise(width, pointed) {
  if (!pointed) return width / 2;
  const radius = width * pointed;
  return Math.sqrt(radius ** 2 - (radius - width / 2) ** 2);
}

export function archCurve(x, spring, width, { pointed = 0, grow = 0, steps = 12 } = {}) {
  const radius = (pointed ? width * pointed : width / 2) + grow;
  const shift = pointed ? width * pointed - width / 2 : 0;
  const crown = Math.acos(shift / radius);
  const half = Math.max(2, Math.round(steps / 2));
  const left = Array.from({ length: half + 1 }, (_, i) => {
    const angle = (i / half) * crown;
    return [x + shift - Math.cos(angle) * radius, spring + Math.sin(angle) * radius];
  });
  const right = left.slice(0, -1).reverse().map(([px, py]) => [2 * x - px, py]);
  return [...left, ...right];
}

export function archBand(k, { x = 0, y = 0, w, h, pointed = 0, steps = 10 }, band, depth, color, z) {
  const spring = y + h - archRise(w, pointed);
  const outer = archCurve(x, spring, w, { pointed, grow: band, steps });
  const inner = archCurve(x, spring, w, { pointed, steps }).reverse();
  k.extrude(shapeOf([[x - w / 2 - band, y], ...outer, [x + w / 2 + band, y], [x + w / 2, y], ...inner, [x - w / 2, y]]), depth, color, 0, 0, z, { mat: MAT.smooth });
}

export function archPane(k, { x = 0, y = 0, w, h, pointed = 0, steps = 10 }, color, z, o = {}) {
  const spring = y + h - archRise(w, pointed);
  k.plane(shapeOf([[x - w / 2, y], [x + w / 2, y], ...archCurve(x, spring, w, { pointed, steps }).reverse()]), color, 0, 0, z, { mat: MAT.flat, ...o });
}

export function archedWall(k, { x0, x1, height, thick, openings }, color, z) {
  const points = [[x0, 0]];
  for (const { x, w, h, pointed } of openings) {
    points.push([x - w / 2, 0], ...archCurve(x, h - archRise(w, pointed), w, { pointed, steps: 14 }), [x + w / 2, 0]);
  }
  points.push([x1, 0], [x1, height], [x0, height]);
  k.extrude(shapeOf(points), thick, color, 0, 0, z - thick / 2);
}

export function archWindow(k, opening, color, z, { band = 0.25, depth = 0.25, pane = 'glass' } = {}) {
  archBand(k, opening, band, depth, color, z + depth / 2);
  archPane(k, opening, pane, z + 0.04);
}

export function slit(k, x, y, w, h, z) {
  k.box(w + 0.3, h + 0.3, 0.08, TRIM, x, y - 0.15, z);
  k.box(w, h, 0.12, 'dark', x, y, z);
}

export function barredWindow(k, { x, y, w, h }, z) {
  k.surround({ x, y, w, h }, 0.24, 0.18, TRIM, z);
  k.box(w, h, 0.06, 'dark', x, y, z);
  k.push({ x, y, z: z + 0.08 });
  k.carving('bars', { w, h });
  k.pop();
}

export function gableWall(k, w, eaves, rise, thick, color, z) {
  k.extrude(shapeOf([[-w / 2, 0], [w / 2, 0], [w / 2, eaves], [0, eaves + rise], [-w / 2, eaves]]), thick, color, 0, 0, z - thick / 2);
  for (const side of [-1, 1]) k.segment([side * (w / 2 + 0.15), eaves, z - thick / 2], [0, eaves + rise + 0.1, z - thick / 2], thick + 0.25, 0.35, TRIM, { ext: 0.2 });
}

export function stoneCross(k, x, y, z, size = 1.3) {
  k.box(0.16, size, 0.16, TRIM, x, y, z);
  k.box(size * 0.62, 0.16, 0.16, TRIM, x, y + size * 0.62, z);
}

export function corbels(k, length, y, z) {
  k.box(length, 0.22, 0.4, TRIM, 0, y, z + 0.2);
  k.push({ y, z });
  k.carving('corbels', { length });
  k.pop();
}

export function flameFinial(k, h, x, y, z) {
  k.box(h * 0.34, h * 0.16, h * 0.34, TRIM, x, y, z);
  k.lathe([[0, 0], [0.12, 0], [0.42, 0.3], [0.14, 0.48], [0.24, 0.62], [0, 1]], 5, TRIM, x, y + h * 0.16, z, { sr: h * 0.4, sh: h * 0.84, flat: true, mat: MAT.smooth });
  k.push({ x, y: y + h * 0.16, z });
  k.carving('flame', { h: h * 0.84 });
  k.pop();
}

export function lantern(k, { x, z, w, d, base, eaves, rise, rounds }) {
  k.box(w, eaves - base, d, WARM, x, base, z);
  k.box(w + 0.7, 0.3, d + 0.7, TRIM, x, eaves - 0.3, z);
  k.hipRoof(w, d, rise, TILE, x, eaves, z, { over: 0.45 });
  k.sphere(0.28, TRIM, x, eaves + rise + 0.2, z, { seg: 6, rings: 4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) flameFinial(k, 2.1, x + sx * (w / 2 - 0.35), eaves, z + sz * (d / 2 - 0.35));
  for (const { turn, r, y } of rounds) {
    const reach = Math.abs(Math.sin(turn)) > 0.5 ? w / 2 : d / 2;
    k.push({ x, y, z, ry: turn });
    k.cyl(r + 0.28, r + 0.28, 0.24, 14, TRIM, 0, -0.12, reach + 0.06, { rx: Math.PI / 2 });
    k.cyl(r, r, 0.3, 14, 'glass', 0, -0.15, reach + 0.08, { rx: Math.PI / 2, mat: MAT.flat });
    k.push({ z: reach + 0.24 });
    k.carving('roundGrid', { r });
    k.pop();
    k.pop();
  }
}

export function leanTo(k, { along, x0, x1, y0, y1, z }) {
  const run = x1 - x0;
  k.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z, rz: Math.atan2(y1 - y0, run) });
  k.box(Math.hypot(run, y1 - y0) + 0.5, 0.3, along, TILE, 0, -0.1, 0, { mat: MAT.tile });
  k.pop();
}
