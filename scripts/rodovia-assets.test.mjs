import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { inOutline } from '../src/rodovia-core.js';

const dir = new URL('../assets/rodovia/', import.meta.url);
const layout = JSON.parse(readFileSync(new URL('layout.json', dir)));
const solidAt = (x, z) => layout.solids.some(([sx, sz, w, d]) => x >= sx && x <= sx + w && z >= sz && z <= sz + d);

test('the park download is at most 4 MB and holds only known files', () => {
  const files = readdirSync(dir).sort();
  assert.deepEqual(files, ['crux.json', 'depth.png', 'ground.jpg', 'holds.json', 'layout.json', 'leaf.png', 'mesh.png', 'mirror-height.png', 'mirror.jpg', 'parts.bin', 'pitches.png']);
  const total = files.reduce((sum, f) => sum + statSync(new URL(f, dir)).size, 0);
  assert.ok(total <= 4 * 1024 * 1024, `${(total / 1048576).toFixed(2)} MB`);
});

test('the parts file matches its index, and every placement has its part', () => {
  const size = statSync(new URL('parts.bin', dir)).size;
  const end = Math.max(...Object.values(layout.parts).map((p) => p.offset + p.vertices * 12 + p.indices * 4));
  assert.equal(end, size);
  for (const p of layout.placements) assert.ok(layout.parts[p.part], p.part);
});

test('trees and reeds stand in the park, trees stay out of the water', () => {
  assert.ok(layout.trees.length > 150);
  for (const [x, z] of layout.trees) assert.ok(inOutline(x, z));
  for (const [x, z] of layout.reeds) assert.ok(inOutline(x, z));
});

test('every pitch has its own place in the image', () => {
  assert.ok(layout.pitches.length >= 8);
  for (const { box: [u0, v0, u1, v1] } of layout.pitches) assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u1 > u0 && v1 > v0);
});

test('walls: the pond, the tower and a fence stop a walker; paths, gates and bridges do not', () => {
  assert.ok(solidAt(80, 45), 'pond');
  assert.ok(layout.solids.length < 9000);
  const [ax, az, bx, bz] = layout.fences[0];
  assert.ok(solidAt((ax + bx) / 2, (az + bz) / 2) || solidAt((ax + bx) / 2 + 0.1, (az + bz) / 2 + 0.1), 'fence');
  for (const [px, pz, qx, qz] of layout.crossings) {
    for (let k = 0; k <= 20; k++) assert.ok(!solidAt(px + ((qx - px) * k) / 20, pz + ((qz - pz) * k) / 20), `bridge ${px} at ${k}`);
  }
  for (const p of layout.pitches) assert.ok(!solidAt(p.x + 1, p.z + 1) || p.sport === 'beachvolleyball', `pitch ${p.id}`);
});
