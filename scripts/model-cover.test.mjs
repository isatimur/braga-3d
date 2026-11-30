// node --test scripts/model-cover.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelCover, samplesIn, planMask, COVER_MIN } from '../src/model-cover.js';

// a flat roof (two triangles) over x 0..10, z 0..10 at height y, relative to the pivot
const roof = (y) => [0, y, 0, 10, y, 0, 10, y, 10, 0, y, 0, 10, y, 10, 0, y, 10];
const sq = (x0, z0, s) => [{ x: x0, z: z0 }, { x: x0 + s, z: z0 }, { x: x0 + s, z: z0 + s }, { x: x0, z: z0 + s }];
const flat = () => 0;

test('samplesIn: points inside the polygon, never empty', () => {
  const pts = samplesIn(sq(0, 0, 4));
  assert.ok(pts.length >= 16 && pts.length <= 40);
  for (const p of pts) assert.ok(p.x > 0 && p.x < 4 && p.z > 0 && p.z < 4);
  // a sliver thinner than the lattice still gets its centre
  assert.ok(samplesIn([{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 0.001 }]).length >= 1);
});

test('a house under the model is covered, a house beside it is not', () => {
  const cover = modelCover(roof(8), null, { x: 100, y: 5, z: 200 }, () => 5, 2.5);
  assert.equal(cover(sq(102, 202, 4)), 1);
  assert.equal(cover(sq(120, 202, 4)), 0);
  // half under the roof edge: about a half
  const half = cover(sq(108, 202, 4));
  assert.ok(half > 0.3 && half < 0.7, String(half));
  assert.ok(half >= COVER_MIN);
});

test('paving and steps are no mass; the ground level counts', () => {
  assert.equal(modelCover(roof(0.4), null, { x: 0, y: 0, z: 0 }, flat, 2.5)(sq(2, 2, 4)), 0);
  // the same roof 8 up, on ground that rises to 7 under the house: 1 m over it
  assert.equal(modelCover(roof(8), null, { x: 0, y: 0, z: 0 }, () => 7, 2.5)(sq(2, 2, 4)), 0);
});

test('indexed geometry and walls seen from above', () => {
  const pos = [0, 6, 0, 10, 6, 0, 10, 6, 10, 0, 6, 10, /* a wall: no area in plan */ 20, 0, 0, 20, 9, 0, 20, 9, 0];
  const cover = modelCover(pos, [0, 1, 2, 0, 2, 3, 4, 5, 6], { x: 0, y: 0, z: 0 }, flat, 2.5);
  assert.equal(cover(sq(1, 1, 3)), 1);
  assert.equal(cover(sq(19, -1, 2)), 0);
});

test('planMask: the box alone no longer hides; the model does, in the box and outside', () => {
  // the model: a roof over x 0..10, z 0..10; its mask box is x 0..30, z 0..10; its whole box x -20..30
  const cover = modelCover(roof(8), null, { x: 0, y: 0, z: 0 }, flat, 2.5);
  const rect = { cx: 15, cz: 5, ux: 1, uz: 0, hu: 15, hv: 5 };
  const plan = { ...rect, cover, box: { x0: -20, x1: 30, z0: 0, z1: 10 } };
  const centre = (p) => [p.reduce((s, q) => s + q.x, 0) / p.length, p.reduce((s, q) => s + q.z, 0) / p.length];
  const mask = (plans, p) => planMask(plans, ...centre(p), p);
  assert.equal(mask([plan], sq(3, 3, 4)), 1); // under the roof
  assert.equal(mask([plan], sq(20, 3, 4)), 2); // in the box, beside the model
  assert.equal(mask([plan], sq(50, 3, 4)), 0); // clear
  assert.equal(mask([rect], sq(20, 3, 4)), 1); // a plan without cover masks its whole box
  // a model part outside the mask box: only a house mostly under it
  const wing = { ...rect, cx: 100, cover, box: { x0: -20, x1: 30, z0: 0, z1: 10 } };
  assert.equal(mask([wing], sq(3, 3, 4)), 1);
  assert.equal(mask([wing], [{ x: 7, z: 3 }, { x: 17, z: 3 }, { x: 17, z: 7 }, { x: 7, z: 7 }]), 0); // 30 % under it
  assert.equal(mask([null, wing], sq(-15, 3, 4)), 0);
});
