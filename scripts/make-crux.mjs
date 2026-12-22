#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { cruxLayout } from '../src/crux-core.js';
import { TOWER } from '../src/rodovia-play-core.js';

const BEARINGS_DEG = [288, 320, 14];
const FAR_M = 14;
const PANEL_M = 0.7;
const STEP_LIMIT_M = 0.45;
const FOOT_OUT_M = 1.3;
const VERTEX_BYTES = 12;

const dir = new URL('../assets/rodovia/', import.meta.url);
const part = JSON.parse(readFileSync(new URL('layout.json', dir))).parts.tower;
const file = readFileSync(new URL('parts.bin', dir));
const vertex = (i) => [0, 1, 2].map((k) => part.low[k] + file.readUInt16LE(part.offset + i * VERTEX_BYTES + k * 2) * part.step[k]);
const indexAt = part.offset + part.vertices * VERTEX_BYTES;
const index = (i) => file.readUInt32LE(indexAt + i * 4);

const minus = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const long = (a) => Math.hypot(...a);

const panels = [];
for (let i = 0; i < part.indices; i += 3) {
  const [a, b, c] = [vertex(index(i)), vertex(index(i + 1)), vertex(index(i + 2))];
  if (Math.max(long(minus(a, b)), long(minus(b, c)), long(minus(c, a))) > PANEL_M) panels.push([a, minus(b, a), minus(c, a)]);
}

function wallAt(from, way) {
  let near = Infinity;
  for (const [a, e1, e2] of panels) {
    const p = cross(way, e2), det = dot(e1, p);
    if (Math.abs(det) < 1e-9) continue;
    const t = minus(from, a), u = dot(t, p) / det;
    if (u < -1e-4 || u > 1.0001) continue;
    const q = cross(t, e1), v = dot(way, q) / det;
    if (v < -1e-4 || u + v > 1.0001) continue;
    const far = dot(e2, q) / det;
    if (far > 0) near = Math.min(near, far);
  }
  return near;
}

const routes = BEARINGS_DEG.map((deg, level) => {
  const angle = (deg * Math.PI) / 180;
  const out = [Math.cos(angle), Math.sin(angle)], right = [Math.sin(angle), -Math.cos(angle)];
  const depth = [];
  const holds = cruxLayout(level).map(({ id, across, height }) => {
    const from = [TOWER[0] + out[0] * FAR_M + right[0] * across, height, TOWER[1] + out[1] * FAR_M + right[1] * across];
    const far = wallAt(from, [-out[0], 0, -out[1]]);
    if (!Number.isFinite(far)) throw new Error(`route ${level}: hold ${id} has no wall behind it`);
    depth.push(FAR_M - far);
    if (id >= 2 && Math.abs(depth[id] - depth[id - 2]) > STEP_LIMIT_M) throw new Error(`route ${level}: hold ${id} is ${(depth[id] - depth[id - 2]).toFixed(2)} m from the one below`);
    return [from[0] - out[0] * far, height, from[2] - out[1] * far].map((v) => +v.toFixed(3));
  });
  const foot = Math.max(...depth.slice(0, 10)) + FOOT_OUT_M;
  return { angle: +angle.toFixed(4), foot: [TOWER[0] + out[0] * foot, TOWER[1] + out[1] * foot].map((v) => +v.toFixed(2)), holds };
});
const text = `${JSON.stringify(routes)}\n`;
const target = new URL('crux.json', dir);
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== text) throw new Error('crux.json is stale: run node scripts/make-crux.mjs');
} else writeFileSync(target, text);
console.log(`crux.json: ${routes.map((r) => `${r.holds.length} holds, lean ${(Math.hypot(r.holds.at(-1)[0] - TOWER[0], r.holds.at(-1)[2] - TOWER[1]) - Math.hypot(r.holds[4][0] - TOWER[0], r.holds[4][2] - TOWER[1])).toFixed(1)} m`).join('; ')}`);
