import * as THREE from 'three';
import { clipRect } from './models/drape.js';

export function floorCell(floor, i, j) {
  const at = [j * floor.nx + i, j * floor.nx + i + 1, (j + 1) * floor.nx + i, (j + 1) * floor.nx + i + 1];
  const known = at.map((k) => floor.Y[k]).filter(Number.isFinite);
  if (!known.length || at.some((k) => floor.inside[k] && !Number.isFinite(floor.Y[k]))) return null;
  const mean = known.reduce((sum, y) => sum + y, 0) / known.length;
  return { heights: at.map((k) => (Number.isFinite(floor.Y[k]) ? floor.Y[k] : mean)), edge: at.some((k) => !floor.inside[k]) };
}

export function heightInCell([a, b, c, d], u, v) {
  return u >= v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v;
}

export function edgeTriangles(outline, heights, x, z, step) {
  const part = clipRect(outline.map((p) => [p.x, p.z]), x, z, x + step, z + step);
  if (part.length < 3) return [];
  const corners = part.map(([px, pz]) => ({ x: px, z: pz, y: heightInCell(heights, (px - x) / step, (pz - z) / step) }));
  return THREE.ShapeUtils.triangulateShape(part.map(([px, pz]) => new THREE.Vector2(px, pz)), []).map((face) => face.map((k) => corners[k]));
}
