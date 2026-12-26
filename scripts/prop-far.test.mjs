import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { farGeometry, farUrl, looksFar, pickByDistance } from '../src/prop-far.js';
import { HORSE, farWords, modelGeometry } from './make-far-horse.mjs';

const root = new URL('../', import.meta.url);
const words = (url) => { const b = readFileSync(new URL(farUrl(url), root)); return new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const cameraAt = (z, fov = 60) => {
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 1000);
  camera.position.set(0, 1, z);
  camera.updateMatrixWorld();
  return camera;
};

test('the far horse is made from the horse beside it, and fills the same box', async () => {
  const near = await modelGeometry(HORSE);
  const made = words(HORSE);
  assert.deepEqual(made, await farWords(near), 'run node scripts/make-far-horse.mjs');
  const far = farGeometry(near, made);
  assert.ok(far.index.count <= near.attributes.position.count * 0.25);
  assert.equal(far.attributes.position, near.attributes.position);
  const drawn = new THREE.Box3();
  for (const i of far.index.array) drawn.expandByPoint(new THREE.Vector3().fromBufferAttribute(far.attributes.position, i));
  near.computeBoundingBox();
  const whole = near.boundingBox.getSize(new THREE.Vector3());
  const kept = drawn.getSize(new THREE.Vector3());
  for (const axis of ['x', 'y', 'z']) assert.ok(kept[axis] > whole[axis] * 0.95, `${axis} ${kept[axis] / whole[axis]}`);
});

test('a far file that does not fit the points of the model is not used', () => {
  const box = new THREE.BoxGeometry().toNonIndexed();
  assert.ok(farGeometry(box, new Uint16Array([36, 0, 1, 2])));
  assert.equal(farGeometry(box, new Uint16Array([33, 0, 1, 2])), null);
  assert.equal(farGeometry(box, new Uint16Array([36, 0, 1, 36])), null);
  assert.equal(farGeometry(box, new Uint16Array([36, 0, 1])), null);
  assert.equal(farGeometry(box, new Uint16Array([36])), null);
});

test('a copy near the limit does not flicker, and a zoomed lens brings the full model back', () => {
  const spot = new THREE.Vector3(0, 1, 0);
  assert.equal(looksFar(cameraAt(31), spot, 30, false), true);
  assert.equal(looksFar(cameraAt(29), spot, 30, false), false);
  assert.equal(looksFar(cameraAt(29), spot, 30, true), true);
  assert.equal(looksFar(cameraAt(26), spot, 30, true), false);
  assert.equal(looksFar(cameraAt(40, 20), spot, 30, false), false);
});

test('the light model is drawn beyond the limit and the full one inside it', () => {
  const near = new THREE.BoxGeometry(), far = new THREE.BoxGeometry(), spot = new THREE.Vector3(0, 1, 0);
  const mesh = new THREE.Mesh(near);
  const drawnFrom = (z, pair = { near, far }) => { pickByDistance(mesh, pair, cameraAt(z), spot, 30); return mesh.geometry; };
  assert.equal(drawnFrom(40), far);
  assert.equal(drawnFrom(10), near);
  assert.equal(drawnFrom(40, { near, far: null }), near);
});
