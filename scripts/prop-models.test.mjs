import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { asFloat, bakedGeometry, turnHeadToFront, standOnGround, backTopY, squareToAxes, fitFootprint } from '../src/prop-models-core.js';

const near = (a, b, eps = 1e-4) => Math.abs(a - b) < eps;

function animal({ headX, headZ }) {
  const body = new THREE.BoxGeometry(1, 1, 1, 1, 1, 10).translate(0, 1, 0);
  const head = new THREE.BoxGeometry(0.3, 0.3, 0.3).translate(headX, 2, headZ);
  const root = new THREE.Group();
  root.add(new THREE.Mesh(body), new THREE.Mesh(head));
  return root;
}

test('a quantized attribute is read back as metres, not clipped to -1..1', () => {
  const q = new THREE.BufferAttribute(new Int16Array([32767, -32767, 0]), 3, true);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', q));
  mesh.scale.set(5, 5, 5);
  const root = new THREE.Group().add(mesh);
  const baked = bakedGeometry(root);
  assert.equal(baked.attributes.position.array.constructor, Float32Array);
  assert.ok(near(baked.attributes.position.getX(0), 5, 1e-3));
  assert.ok(near(baked.attributes.position.getY(0), -5, 1e-3));
  assert.ok(near(asFloat(q).getX(0), 1, 1e-3));
});

test('the head, the highest part, ends up toward +z whatever way the model faced', () => {
  for (const [headX, headZ] of [[0.8, 0], [-0.8, 0], [0, -0.8], [0.6, 0.6]]) {
    const g = turnHeadToFront(bakedGeometry(animal({ headX, headZ })));
    const pos = g.attributes.position;
    let top = 0;
    for (let i = 1; i < pos.count; i++) if (pos.getY(i) > pos.getY(top)) top = i;
    assert.ok(pos.getZ(top) > 0.5, `head at ${headX},${headZ} turned to z ${pos.getZ(top).toFixed(2)}`);
    assert.ok(Math.abs(pos.getX(top)) < 0.2);
  }
});

test('the model stands on y 0, centred, at the asked height', () => {
  const g = standOnGround(bakedGeometry(animal({ headX: 0, headZ: 0.8 })), 1.9);
  const box = g.boundingBox;
  assert.ok(near(box.min.y, 0));
  assert.ok(near(box.max.y - box.min.y, 1.9));
  assert.ok(near((box.max.x + box.min.x) / 2, 0));
  assert.ok(near((box.max.z + box.min.z) / 2, 0));
});

test('the back is the top of the middle band, below the head', () => {
  const g = standOnGround(turnHeadToFront(bakedGeometry(animal({ headX: 0, headZ: 0.8 }))), 2.15);
  const back = backTopY(g);
  assert.ok(back > 1.2 && back < 1.6, `back ${back.toFixed(2)}`);
  assert.ok(back < g.boundingBox.max.y);
});

test('a building turned 30 degrees is squared to the axes and fitted to its width', () => {
  const hut = new THREE.BoxGeometry(3, 2.5, 2).rotateY(Math.PI / 6);
  const g = fitFootprint(squareToAxes(hut), 3);
  const box = g.boundingBox;
  const w = box.max.x - box.min.x, d = box.max.z - box.min.z;
  assert.ok(near(w, 3, 1e-3));
  assert.ok(near(Math.min(w, d) / Math.max(w, d), 2 / 3, 0.02), `footprint ${w.toFixed(2)} x ${d.toFixed(2)}`);
  assert.ok(near(box.min.y, 0));
});

test('a deep house fits inside both sides of its footprint', () => {
  const g = fitFootprint(new THREE.BoxGeometry(1.5, 1.5, 1.9), 4.0, 3.2);
  const box = g.boundingBox;
  assert.ok(near(box.max.z - box.min.z, 3.2, 1e-3));
  assert.ok(box.max.x - box.min.x < 4.0);
});

test('a model already square to the axes keeps its front', () => {
  const g = new THREE.BoxGeometry(1.9, 1.5, 1.8, 2, 2, 2);
  g.translate(0, 0, 0.3);
  squareToAxes(g);
  g.computeBoundingBox();
  assert.ok(near(g.boundingBox.max.z, 1.2, 1e-3));
  assert.ok(near(g.boundingBox.max.x, 0.95, 1e-3));
});

test('quarter turns swap the long side between x and z', () => {
  const hut = () => new THREE.BoxGeometry(3, 2.5, 2);
  const flat = squareToAxes(hut(), 0);
  const turned = squareToAxes(hut(), 1);
  flat.computeBoundingBox();
  turned.computeBoundingBox();
  const width = (g) => g.boundingBox.max.x - g.boundingBox.min.x;
  assert.ok(near(width(flat) + width(turned), 5, 1e-3));
  assert.ok(Math.abs(width(flat) - width(turned)) > 0.9);
});
