import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cardCount, drawLeavesOnly, leafLayerGeometry, shrinkCrownUnderLeaves } from '../src/leaf-cards.js';

test('a crown gets between 18 and 110 leaf cards', () => {
  assert.equal(cardCount({ rx: 0.01, ry: 0.01 }), 18);
  assert.equal(cardCount({ rx: 5, ry: 5 }), 110);
});

test('every attribute of the leaf layer covers every vertex', () => {
  const geometry = leafLayerGeometry({
    crowns: [{ cx: 0, cy: 0.7, cz: 0, rx: 0.3, ry: 0.3, hue: 0.4 }],
    trunks: [{ x: 0, z: 0, height: 0.5, radius: 0.04 }],
    bark: new THREE.Color(0x57504a),
    seed: 3,
  });
  const count = geometry.attributes.position.count;
  assert.ok(count > 18 * 6);
  for (const [name, { array, itemSize }] of Object.entries(geometry.attributes)) {
    assert.equal(array.length, count * itemSize, name);
    assert.ok(array.every(Number.isFinite), name);
  }
});

test('the shader patches still find their places in three.js', () => {
  const standard = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });
  const reach = { value: 50 };
  const crown = standard();
  shrinkCrownUnderLeaves(crown, reach);
  assert.match(crown.vertexShader, /uniform float uLeafReach/);
  assert.match(crown.vertexShader, /mix\(transformed, aCenter\.xyz/);
  const leaves = standard();
  drawLeavesOnly(leaves, { sprig: null, reach });
  for (const line of [/attribute vec2 aLeafUv/, /vLeafUv = aLeafUv/, /vLeafKeep = leafNearness/]) assert.match(leaves.vertexShader, line);
  for (const line of [/uniform sampler2D uSprig/, /normal = normalize\(vNormal\)/, /sprig\.a \* vLeafKeep < 0\.42\) discard/]) assert.match(leaves.fragmentShader, line);
});
