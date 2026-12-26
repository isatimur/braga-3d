import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { blockIndex } from '../src/ground-blocks.js';
import { createCellCuller } from '../src/cell-runs.js';
import { drawInstancesInView } from '../src/instances-in-view.js';

const LINES = 201;
const SPACING = 4;
const axis = Array.from({ length: LINES }, (_, i) => (i - 100) * SPACING);
const WALK_LEVELS = [
  { rect: [84, 124, 84, 124], step: 1 },
  { rect: [64, 144, 64, 144], step: 2 },
  { rect: [0, 200, 0, 200], step: 4 },
];

const build = (levels, out = new Uint32Array(LINES * LINES * 6)) => {
  return { out, ...blockIndex({ xs: axis, zs: axis, low: -1, high: 1, levels, out }) };
};
const corners = (out, at) => [...out.subarray(at, at + 3)].map((v) => [axis[v % LINES], axis[Math.floor(v / LINES)]]);
const areaOf = ([a, b, c]) => ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])) / 2;
const groundMesh = ({ out, count }) => {
  const position = new Float32Array(LINES * LINES * 3);
  for (let v = 0; v < LINES * LINES; v++) position.set([axis[v % LINES], 0, axis[Math.floor(v / LINES)]], v * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setIndex(new THREE.BufferAttribute(out, 1));
  geometry.setDrawRange(0, count);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
};
const cameraAt = (x, z, turn) => {
  const camera = new THREE.PerspectiveCamera(50, 0.5, 0.1, 1250);
  camera.position.set(x, 1, z);
  camera.rotation.y = turn;
  camera.updateMatrixWorld();
  return camera;
};
const drawnRanges = (mesh) => mesh.children.filter((s) => s.visible).map((s) => [s.geometry.drawRange.start, s.geometry.drawRange.start + s.geometry.drawRange.count]);

test('the whole grid keeps every triangle once', () => {
  const { out, count } = build([{ rect: [0, LINES - 1, 0, LINES - 1], step: 1 }]);
  assert.equal(count, (LINES - 1) ** 2 * 6);
  const seen = new Set();
  for (let at = 0; at < count; at += 3) seen.add(out.subarray(at, at + 3).join());
  assert.equal(seen.size, count / 3);
});

test('the walk squares tile the ground without a hole or an overlap', () => {
  const { out, count } = build(WALK_LEVELS);
  let area = 0;
  for (let at = 0; at < count; at += 3) {
    const triangle = areaOf(corners(out, at));
    assert.ok(triangle > 0);
    area += triangle;
  }
  assert.equal(area, (200 * SPACING) ** 2);
});

test('the blocks follow each other and hold their triangles', () => {
  const { out, count, cells } = build(WALK_LEVELS);
  let next = 0;
  for (const cell of cells) {
    assert.equal(cell.start, next);
    next += cell.count;
    for (let at = cell.start; at < next; at += 3) {
      for (const [x, z] of corners(out, at)) assert.ok(cell.box.containsPoint(new THREE.Vector3(x, 0, z)));
    }
  }
  assert.equal(next, count);
});

test('a buffer that is too small holds fewer triangles and does not stop the frame', () => {
  const { count, cells } = blockIndex({ xs: axis, zs: axis, low: 0, high: 0, levels: WALK_LEVELS, out: new Uint32Array(60) });
  assert.equal(count, 60);
  assert.equal(cells.reduce((sum, c) => sum + c.count, 0), 60);
});

test('every ground triangle in view is drawn, also after the walk window moves', () => {
  let ground = build(WALK_LEVELS);
  const mesh = groundMesh(ground);
  const culler = createCellCuller();
  culler.add(mesh, { maxRuns: 5, gapShare: 0.03, liveCells: () => ground.cells });
  const frustum = new THREE.Frustum();
  const check = (camera) => {
    culler.update(camera);
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const ranges = drawnRanges(mesh);
    let missed = 0;
    for (let at = 0; at < ground.count; at += 3) {
      const box = new THREE.Box3().setFromPoints(corners(ground.out, at).map(([x, z]) => new THREE.Vector3(x, 0, z)));
      if (frustum.intersectsBox(box) && !ranges.some(([from, to]) => at >= from && at < to)) missed++;
    }
    assert.equal(missed, 0);
    return ranges.reduce((sum, [from, to]) => sum + to - from, 0);
  };
  for (let k = 0; k < 8; k++) check(cameraAt(10, 10, k * 0.8));
  ground = build([{ rect: [104, 144, 44, 84], step: 1 }, { rect: [84, 164, 24, 104], step: 2 }, { rect: [0, 200, 0, 200], step: 4 }], ground.out);
  for (let k = 0; k < 8; k++) check(cameraAt(90, -140, k * 0.8));
  ground = build([{ rect: [0, 200, 0, 200], step: 1 }]);
  mesh.geometry.setIndex(new THREE.BufferAttribute(ground.out, 1));
  for (let k = 0; k < 8; k++) assert.ok(check(cameraAt(10, 10, k * 0.8)) < ground.count * 0.7);
  assert.ok(mesh.children.every((slot) => slot.geometry.index === mesh.geometry.index));
});

test('only the stalls in view are drawn, and all of them cast a shadow', () => {
  const stalls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 8);
  const view = drawInstancesInView(stalls);
  const spots = [[0, -10], [0, 10], [2, -20], [0, 30]];
  view.place(spots.map(([x, z]) => new THREE.Matrix4().makeTranslation(x, 1, z)));
  view.cull(cameraAt(0, 0, 0));
  const depths = () => Array.from({ length: stalls.count }, (_, i) => {
    const m = new THREE.Matrix4();
    stalls.getMatrixAt(i, m);
    return m.elements[14];
  });
  assert.deepEqual(depths(), [-10, -20]);
  stalls.onBeforeShadow();
  assert.deepEqual(depths(), [-10, -20, 10, 30]);
  stalls.onAfterShadow();
  assert.equal(stalls.count, 2);
  view.cull(cameraAt(0, 0, Math.PI));
  assert.equal(stalls.count, 2);
  assert.equal(view.total, 4);
});
