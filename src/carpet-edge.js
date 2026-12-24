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

const FINEST = 2;
const LONGEST_MITRE = 2;

export function uncoveredQuads(pointAt, covered, [u0, v0, u1, v1] = [0, 0, 1, 1], depth = 0) {
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  const quad = [pointAt(u0, v0), pointAt(u1, v0), pointAt(u1, v1), pointAt(u0, v1)];
  const middle = covered(pointAt(u, v));
  const hidden = quad.filter(covered).length + (middle ? 1 : 0);
  if (hidden === 5) return [];
  if (hidden === 0) return [quad];
  if (depth === FINEST) return middle ? [] : [quad];
  return [[u0, v0, u, v], [u, v0, u1, v], [u0, v, u, v1], [u, v, u1, v1]].flatMap((part) => uncoveredQuads(pointAt, covered, part, depth + 1));
}

export function hemQuads(poly, width, step) {
  const turn = Math.sign(poly.reduce((sum, p, i) => {
    const q = poly[(i + 1) % poly.length];
    return sum + p.x * q.z - q.x * p.z;
  }, 0)) || 1;
  const outward = (i) => {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: ((b.z - a.z) / long) * turn, z: (-(b.x - a.x) / long) * turn };
  };
  const corner = poly.map((p, i) => {
    const m = outward((i + poly.length - 1) % poly.length), n = outward(i);
    const long = Math.hypot(m.x + n.x, m.z + n.z) || 1;
    const reach = (width * Math.min(LONGEST_MITRE, 2 / long)) / long;
    return { x: p.x + (m.x + n.x) * reach, z: p.z + (m.z + n.z) * reach };
  });
  const mix = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
  return poly.flatMap((a, i) => {
    const next = (i + 1) % poly.length, b = poly[next];
    const pieces = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step);
    return Array.from({ length: pieces }, (_, k) => {
      const from = k / pieces, to = (k + 1) / pieces;
      return [mix(a, b, from), mix(a, b, to), mix(corner[i], corner[next], to), mix(corner[i], corner[next], from)];
    });
  });
}
