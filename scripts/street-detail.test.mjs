import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { floorCell, heightInCell, edgeTriangles } from '../src/carpet-edge.js';
import { LAMP_EMIT } from '../src/models/kit.js';
import { basinRims, WATER_LIFT } from '../src/basins.js';
import { buildWalls } from '../src/walls.js';
import { createSeatedPose, talking, SEAT_M } from '../src/seated-pose.js';
import { S } from '../src/geo.js';

const area = (poly) => Math.abs(poly.reduce((sum, p, i) => {
  const q = poly[(i + 1) % poly.length];
  return sum + p.x * q.z - q.x * p.z;
}, 0) / 2);

const floor = (Y, inside) => ({ nx: 2, nz: 2, Y, inside });

test('a floor cell with four known corners is whole', () => {
  assert.deepEqual(floorCell(floor([1, 2, 3, 4], [1, 1, 1, 1]), 0, 0), { heights: [1, 2, 3, 4], edge: false });
});

test('a cell across the outline keeps the height of its known corners', () => {
  assert.deepEqual(floorCell(floor([1, 3, NaN, NaN], [1, 1, 0, 0]), 0, 0), { heights: [1, 3, 2, 2], edge: true });
});

test('a cell under something that stands on the floor gets no paving', () => {
  assert.equal(floorCell(floor([1, 2, NaN, 4], [1, 1, 1, 1]), 0, 0), null);
  assert.equal(floorCell(floor([NaN, NaN, NaN, NaN], [0, 0, 0, 0]), 0, 0), null);
});

test('the height inside a cell meets its corners and its diagonal', () => {
  const corners = [0, 1, 2, 5];
  assert.equal(heightInCell(corners, 0, 0), 0);
  assert.equal(heightInCell(corners, 1, 0), 1);
  assert.equal(heightInCell(corners, 0, 1), 2);
  assert.equal(heightInCell(corners, 1, 1), 5);
  assert.equal(heightInCell(corners, 0.5, 0.5), 2.5);
});

test('the cells of an outline cover all of it and nothing more', () => {
  const outline = [{ x: 0.3, z: 0.2 }, { x: 5.4, z: 0.9 }, { x: 4.1, z: 2.2 }, { x: 5.2, z: 5.6 }, { x: 0.7, z: 4.4 }];
  let covered = 0;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (const face of edgeTriangles(outline, [2, 2, 2, 2], i, j, 1)) covered += area(face);
  assert.ok(Math.abs(covered - area(outline)) < 1e-9);
  assert.equal(edgeTriangles(outline, [2, 2, 2, 2], 8, 8, 1).length, 0);
  assert.ok(edgeTriangles(outline, [2, 2, 2, 2], 0, 0, 1).flat().every((p) => p.y === 2));
});

const project = (lat, lon) => ({ x: lon, z: lat });
const square = (side) => [[0, 0], [0, side], [side, side], [side, 0], [0, 0]];
const small = 12 * S;
const basin = (over = {}) => ({ k: 'water', id: 'w1', r: [square(small)], ...over });
const rimsOf = (areas, over = {}) => basinRims(areas, { project, heightAt: () => 2, ids: ['w1'], ...over });

test('a small basin gets one rim just above its water', () => {
  const [rim, ...rest] = rimsOf([basin()]);
  assert.equal(rest.length, 0);
  assert.equal(rim.ring.length, 4);
  assert.ok(rim.top > 2 + WATER_LIFT && rim.top < 2 + WATER_LIFT + 0.3 * S);
});

test('only a basin the city names gets a rim', () => {
  assert.deepEqual(rimsOf([basin({ id: 'w2' }), basin({ k: 'park' })]), []);
  assert.deepEqual(rimsOf([basin()], { ids: undefined }), []);
  assert.deepEqual(rimsOf(undefined), []);
});

test('the basins Braga names are drawn water, not water a model or nobody draws', () => {
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
  const { basin_rims: ids, model_water: byModel, not_water: dry } = read('../cities/braga.json');
  const water = read('../data/nature.json').areas.filter((a) => a.k === 'water').map((a) => a.id);
  assert.ok(ids.length > 0);
  for (const id of ids) assert.ok(water.includes(id) && !byModel.includes(id) && !dry.includes(id), id);
});

test('a rim is solid, closed and level, and the basin inside is solid too', () => {
  const rims = rimsOf([basin()]);
  const doc = { origin: { lat: 0, lon: 0 }, kinds: ['wall'], walls: [[0, 20, 4, 0, 0, 10, 10]] };
  const options = { project, heightAt: () => 2, material: new THREE.MeshBasicMaterial() };
  const plain = buildWalls(doc, options), rimmed = buildWalls(doc, { ...options, rims });
  assert.equal(rimmed.polys.length - plain.polys.length, 5);
  assert.equal(rimmed.stats.triangles - plain.stats.triangles, 4 * 10);
  const added = rimmed.mesh.geometry.attributes.position;
  const position = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), normal = new THREE.Vector3();
  const index = rimmed.mesh.geometry.index;
  for (let t = plain.stats.triangles * 3; t < index.count; t += 3) {
    position.fromBufferAttribute(added, index.getX(t));
    a.fromBufferAttribute(added, index.getX(t + 1)).sub(position);
    b.fromBufferAttribute(added, index.getX(t + 2)).sub(position);
    normal.fromBufferAttribute(rimmed.mesh.geometry.attributes.normal, index.getX(t));
    assert.ok(a.cross(b).normalize().dot(normal) > 0.99);
  }
});

test('a rim stands without any walls, half a metre wide and deep in the ground', () => {
  const rims = rimsOf([basin()]);
  const { mesh, polys } = buildWalls(undefined, { project, heightAt: () => 2, material: new THREE.MeshBasicMaterial(), rims });
  assert.equal(polys.length, 5);
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  assert.ok(min.y < 2);
  assert.ok(Math.abs(max.y - rims[0].top) < 1e-6);
  assert.ok(Math.abs(max.x - min.x - (12 + rims[0].widthM) * S) < 1e-4);
  assert.equal(buildWalls(undefined, { project, heightAt: () => 2, material: new THREE.MeshBasicMaterial() }).mesh, null);
});

test('the weight of a lamp survives the 8 bit buffer of a phone and is not a bulb', () => {
  assert.ok(Math.abs(Math.round(LAMP_EMIT * 255) / 255 - LAMP_EMIT) < 0.01);
  assert.ok(LAMP_EMIT + 0.015 < 0.99);
});

const BONES = ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'];
function person() {
  const root = new THREE.Group(), model = new THREE.Group();
  root.add(model);
  const hips = new THREE.Bone(), head = new THREE.Bone();
  hips.name = 'Hips';
  head.name = 'Head';
  hips.position.y = 0.9;
  head.position.y = 0.7;
  model.add(hips.add(head));
  const chain = (names, x, y, lengths) => {
    let parent = hips;
    names.forEach((name, i) => {
      const bone = new THREE.Bone();
      bone.name = name;
      bone.position.set(i ? 0 : x, i ? -lengths[i - 1] : y, 0);
      parent.add(bone);
      parent = bone;
    });
  };
  chain(BONES.slice(0, 3), 0.1, 0, [0.42, 0.4]);
  chain(BONES.slice(3, 6), -0.1, 0, [0.42, 0.4]);
  for (const [name, turn] of [['LeftFoot', 0.2], ['RightFoot', -1.6]]) {
    const toe = new THREE.Bone();
    toe.name = name.replace('Foot', 'ToeBase');
    toe.position.set(0, -0.06, 0.12);
    model.getObjectByName(name).add(toe);
    model.getObjectByName(name).rotation.y = turn;
  }
  chain(BONES.slice(6, 9), 0.2, 0.5, [0.28, 0.25]);
  chain(BONES.slice(9, 12), -0.2, 0.5, [0.28, 0.25]);
  return { root, model };
}
const placeOf = (model, name) => model.getObjectByName(name).getWorldPosition(new THREE.Vector3());

test('a seated person rests on the seat with bent knees and feet on the ground', () => {
  const { root, model } = person();
  const seat = createSeatedPose(root, model);
  assert.ok(seat);
  seat.sit(5, 0);
  root.updateMatrixWorld(true);
  const hip = placeOf(model, 'LeftUpLeg'), knee = placeOf(model, 'LeftLeg');
  assert.ok(hip.y > SEAT_M && hip.y < SEAT_M + 0.15);
  assert.ok(knee.z > hip.z + 0.25);
  for (const side of ['Left', 'Right']) {
    const ankle = placeOf(model, `${side}Foot`), toes = placeOf(model, `${side}ToeBase`).sub(ankle);
    assert.ok(Math.abs(ankle.y - 0.08) < 0.005, `${side} ankle ${ankle.y}`);
    assert.ok(Math.abs(toes.y + 0.06) < 0.005);
    assert.ok(Math.abs(Math.atan2(toes.x, toes.z)) < 0.2, `${side} toes`);
  }
});

test('a person who stands up again gets back the whole standing pose', () => {
  const { root, model } = person();
  const poseNow = () => {
    const pose = [model.position.toArray()];
    model.traverse((o) => { if (o.isBone) pose.push(o.quaternion.toArray(), o.position.toArray()); });
    return pose;
  };
  const before = poseNow();
  const seat = createSeatedPose(root, model);
  assert.deepEqual(poseNow(), before);
  seat.sit(1, 0);
  assert.ok(model.position.y < before[0][1]);
  seat.stand();
  assert.deepEqual(poseNow(), before);
});

test('an animation of the hips does not turn a seated person on the chair', () => {
  const { root, model } = person();
  const seat = createSeatedPose(root, model);
  const feetAt = (turn) => {
    model.getObjectByName('Hips').rotation.y = turn;
    seat.sit(5, 0);
    root.updateMatrixWorld(true);
    return [placeOf(model, 'LeftFoot'), placeOf(model, 'RightHand')];
  };
  const [foot, hand] = feetAt(0), [turnedFoot, turnedHand] = feetAt(1.4);
  assert.ok(foot.distanceTo(turnedFoot) < 1e-9 && hand.distanceTo(turnedHand) < 1e-9);
});

test('the right hand rises while the person talks, the left hand rests', () => {
  const { root, model } = person();
  const seat = createSeatedPose(root, model);
  const hands = (clock) => {
    seat.sit(clock, 0);
    root.updateMatrixWorld(true);
    return [placeOf(model, 'RightHand').y, placeOf(model, 'LeftHand').y];
  };
  const [quietRight, quietLeft] = hands(5), [right, left] = hands(1.6);
  assert.ok(right > quietRight + 0.1);
  assert.ok(Math.abs(left - quietLeft) < 1e-9);
});

test('a model without the needed bones stays as it is', () => {
  const root = new THREE.Group(), model = new THREE.Group();
  root.add(model);
  assert.equal(createSeatedPose(root, model), null);
});

test('a seated person talks for a while, then listens', () => {
  assert.ok(talking(1.6, 0) > 0.6);
  assert.equal(talking(5, 0), 0);
  for (let t = 0; t < 20; t += 0.05) assert.ok(talking(t, 3) >= 0 && talking(t, 3) <= 1);
});
