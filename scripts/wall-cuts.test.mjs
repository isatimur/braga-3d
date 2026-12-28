import test from 'node:test';
import assert from 'node:assert/strict';
import { outsideStrips, solidsOfFit, stripsOfFits } from '../src/wall-cuts.js';

const identityFit = (ownGround) => ({ rule: { ownGround }, frame: { toWorldM: (x, z) => [x, z] } });
const stair = stripsOfFits([identityFit([{ points: [[0, -10], [0, 10]], widthM: 4 }])], 1);
const length = (run) => run.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - run[i].x, p.z - run[i].z), 0);

test('a wall far from every strip comes back as the same points', () => {
  const wall = [{ x: 20, z: 0 }, { x: 30, z: 5 }];
  assert.deepEqual(outsideStrips(wall, stair), [wall]);
  assert.deepEqual(outsideStrips(wall, []), [wall]);
});

test('a wall across the stair opens by the width of the strip', () => {
  const runs = outsideStrips([{ x: -10, z: 0 }, { x: 10, z: 0 }], stair);
  assert.equal(runs.length, 2);
  assert.ok(Math.abs(length(runs[0]) - 8) < 0.2 && Math.abs(length(runs[1]) - 8) < 0.2);
  assert.ok(runs[0].at(-1).x < -2 && runs[1][0].x > 2);
  assert.ok(runs.every((run) => run.length === 2), 'straight runs keep two points');
});

test('a wall inside the strip is left to the model', () => {
  assert.deepEqual(outsideStrips([{ x: 1, z: -5 }, { x: 1, z: 5 }], stair), []);
});

test('corners survive the cut', () => {
  const runs = outsideStrips([{ x: -10, z: 5 }, { x: -6, z: 0 }, { x: 10, z: 0 }], stair);
  assert.equal(runs.length, 2);
  assert.deepEqual(runs[0].map((p) => Math.round(p.x)), [-10, -6, -2]);
});

test('a solid side becomes one thin rectangle per piece', () => {
  const fit = { rule: { solidSides: [{ points: [[3, 0], [3, 10], [8, 10]], widthM: 1 }] }, frame: { toWorldM: (x, z) => [x, z] } };
  const solids = solidsOfFit(fit, 0.5);
  assert.equal(solids.length, 2);
  assert.deepEqual(solids[0].map((p) => [p.x, p.z]), [[1.75, 0], [1.75, 5], [1.25, 5], [1.25, 0]]);
});

test('a place without own ground cuts nothing', () => {
  assert.deepEqual(solidsOfFit({ rule: {}, frame: null }, 0.25), []);
  assert.deepEqual(stripsOfFits([{ rule: {}, frame: null }], 0.25), []);
});
