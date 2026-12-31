import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import * as THREE from 'three';
import { handoff } from '../src/home/handoff.js';
import { HIDDEN_SLICE_MS, inSlices, SLICE_MS } from '../src/slices.js';
import { dropZeroAreaTriangles } from '../src/zero-area.js';

const STEP_MS = 4;

async function pausesOf(count) {
  let clock = 0;
  let pauses = 0;
  function* work() {
    for (let i = 0; i < count; i++) {
      clock += STEP_MS;
      yield;
    }
    return 'built';
  }
  const value = await inSlices(work(), { now: () => clock, pause: async () => { pauses++; } });
  return { value, pauses };
}

afterEach(() => Object.assign(handoff, { start: null, over: false }));

test('a long build pauses after every slice and returns its result', async () => {
  const stepsPerSlice = Math.ceil(SLICE_MS / STEP_MS);
  assert.deepEqual(await pausesOf(30), { value: 'built', pauses: Math.floor(30 / stepsPerSlice) });
});

test('a short build never pauses', async () => {
  assert.deepEqual(await pausesOf(1), { value: 'built', pauses: 0 });
});

test('slices are longer while the home picture covers the city, and short again after it', async () => {
  handoff.start = { kind: 'walk' };
  assert.equal((await pausesOf(90)).pauses, Math.floor(90 / Math.ceil(HIDDEN_SLICE_MS / STEP_MS)));
  handoff.over = true;
  assert.equal((await pausesOf(90)).pauses, Math.floor(90 / Math.ceil(SLICE_MS / STEP_MS)));
});

test('a build that fails tells its caller', async () => {
  function* broken() {
    yield;
    throw new Error('no street');
  }
  await assert.rejects(inSlices(broken()), /no street/);
});

test('triangles without area go, and every attribute stays aligned', () => {
  const geometry = new THREE.BufferGeometry();
  const flat = [0, 0, 0, 1, 0, 0, 2, 0, 0];
  const real = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...flat, ...real], 3));
  geometry.setAttribute('aEmit', new THREE.Float32BufferAttribute([1, 1, 1, 7, 8, 9], 1));
  dropZeroAreaTriangles(geometry);
  assert.deepEqual([...geometry.attributes.position.array], real);
  assert.deepEqual([...geometry.attributes.aEmit.array], [7, 8, 9]);
  const kept = geometry.attributes.position;
  assert.equal(dropZeroAreaTriangles(geometry).attributes.position, kept);
});
