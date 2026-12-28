import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { S } from '../src/geo.js';
import { createRoofShutters, rolledRoofMatrix } from '../src/roof-shutter.js';
import { createPlaceMoments, furnaceLights, springLights } from '../src/place-moments.js';
import { createCollider } from '../src/walk-collide.js';
import { solidsOfFit } from '../src/wall-cuts.js';
import termasModels from '../src/models/termas.js';
import fonteModels from '../src/models/fonteidolo.js';
import { Kit } from '../src/models/kit.js';
import { DECK, HALL, PILAE, PIT, PORTAL, ROMAN_WALLS, lawnAt, siteLevel } from '../src/models/termas-plan.js';
import { FACE_Z, INSCRIPTIONS, LETTER_Z, faceTop, letterStrokes } from '../src/models/idolo-rock.js';
import { shadowBias } from '../src/scene.js';
import { messages } from '../src/locales/ui.js';

const TURNED = { ex: { x: 0.6, z: 0.8 }, ez: { x: -0.8, z: 0.6 } };

function placeAt(id, { metres = 0 } = {}) {
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  roof.userData.shutter = { from: -10 };
  const box = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  const item = { data: { id }, ready: true, movers: [roof], fit: { box, frame: TURNED }, meshes: [{ position: new THREE.Vector3(5, 2, 7) }] };
  return { item, roof, eye: new THREE.Vector3(1 + metres * S, 0, 0) };
}

const widthAlong = (matrix) => new THREE.Vector3(TURNED.ex.x, 0, TURNED.ex.z).applyMatrix4(matrix.clone().setPosition(0, 0, 0)).length();

test('a closed roof keeps its place and a rolled one shrinks towards its fixed end', () => {
  const closed = rolledRoofMatrix(new THREE.Matrix4(), TURNED, -10, 1);
  assert.ok(closed.equals(new THREE.Matrix4()));
  const half = rolledRoofMatrix(new THREE.Matrix4(), TURNED, -10, 0.5);
  const fixedEnd = new THREE.Vector3(TURNED.ex.x * -10 * S, 3, TURNED.ex.z * -10 * S);
  assert.ok(fixedEnd.clone().applyMatrix4(half).distanceTo(fixedEnd) < 1e-9);
  assert.ok(Math.abs(widthAlong(half) - 0.5) < 1e-9);
});

test('the roof opens for a near map camera, stays shut on foot and closes again far away', () => {
  const { item, roof, eye } = placeAt('termas-romanas', { metres: 100 });
  const roofs = createRoofShutters({ items: [item] });
  const wait = (seconds, walking, at = eye) => { for (let i = 0; i < seconds * 20; i++) roofs.update(at, 0.05, walking); };
  wait(4, true);
  assert.ok(roof.matrix.equals(new THREE.Matrix4()));
  wait(1, false);
  const half = widthAlong(roof.matrix);
  assert.ok(half > 0.02 && half < 0.98, `rolling, ${half}`);
  wait(3, false);
  assert.ok(widthAlong(roof.matrix) < 0.02);
  wait(4, false, placeAt('x', { metres: 270 }).eye);
  assert.ok(widthAlong(roof.matrix) < 0.02, 'the open roof waits a little longer before it closes');
  wait(4, false, placeAt('x', { metres: 300 }).eye);
  assert.ok(roof.matrix.equals(new THREE.Matrix4()));
});

test('with reduced motion the roof opens at once', () => {
  const { item, roof, eye } = placeAt('fonte-idolo');
  createRoofShutters({ items: [item], reducedMotion: true }).update(eye, 0.016, false);
  assert.ok(widthAlong(roof.matrix) < 0.02);
});

test('items without a rolling roof and items still loading are left alone', () => {
  const { item, eye } = placeAt('se-braga');
  item.movers = [];
  const loading = { ...placeAt('termas-romanas').item, ready: false };
  const roofs = createRoofShutters({ items: [item, loading], reducedMotion: true });
  assert.doesNotThrow(() => roofs.update(eye, 0.05, false));
  assert.ok(loading.movers[0].matrix.equals(new THREE.Matrix4()));
});

function moments({ id = 'fonte-idolo', at: [along, across] = [10, 0], active = true, lite = false, reducedMotion = false } = {}) {
  const { item } = placeAt(id);
  const eye = new THREE.Vector3(5 + (along * TURNED.ex.x + across * TURNED.ez.x) * S, 0, 7 + (along * TURNED.ex.z + across * TURNED.ez.z) * S);
  const glow = { uGlowAt: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uGlowColor: { value: [new THREE.Vector3(), new THREE.Vector3()] } };
  const said = [];
  const walk = { active, position: { x: eye.x, z: eye.z, yaw: 0 } };
  const show = createPlaceMoments({ items: [item], glow, getWalk: () => walk, say: (line) => said.push(line), t: (line) => line, lite, reducedMotion });
  return { show, glow, said, walk, eye };
}

test('the lamps stand at their local point in world units and go out far away', () => {
  const { show, glow, eye } = moments();
  show.update(eye, 1);
  const { at: [x, y, z], reach } = springLights(1, false)[0];
  const lamp = glow.uGlowAt.value[0];
  assert.ok(Math.abs(lamp.x - (5 + (x * 0.6 - z * 0.8) * S)) < 1e-9);
  assert.ok(Math.abs(lamp.y - (2 + y * S)) < 1e-9);
  assert.ok(Math.abs(lamp.z - (7 + (x * 0.8 + z * 0.6) * S)) < 1e-9);
  assert.equal(lamp.w, reach * S);
  show.update(new THREE.Vector3(500, 0, 0), 1);
  assert.deepEqual(glow.uGlowAt.value.map(({ w }) => w), [0, 0]);
});

test('the line is said once, on foot, inside the place', () => {
  const visitor = moments();
  for (let i = 0; i < 5; i++) visitor.show.update(visitor.eye, 1);
  assert.equal(visitor.said.length, 1);
  assert.equal(messages[visitor.said[0]]?.length, 2);
  const atTheBaths = moments({ id: 'termas-romanas', at: [0, 10] });
  atTheBaths.show.update(atTheBaths.eye, 1);
  assert.equal(messages[atTheBaths.said[0]]?.length, 2);
  for (const [id, at] of [['santa-barbara', [4, -0.6]], ['santa-barbara', [18, 20]], ['torre-menagem', [0, -7]], ['torre-menagem', [-7, 0]]]) {
    const arrived = moments({ id, at });
    arrived.show.update(arrived.eye, 1);
    assert.equal(arrived.said.length, 1, `${id} at ${at}`);
  }
  const onTheMap = moments({ active: false });
  onTheMap.show.update(onTheMap.eye, 1);
  const inTheStreet = moments({ at: [10, 6] });
  inTheStreet.show.update(inTheStreet.eye, 1);
  assert.equal(onTheMap.said.length + inTheStreet.said.length, 0);
  for (const at of [[0, 18], [-20, 0], [20, 0], [0, -16]]) {
    const outside = moments({ id: 'termas-romanas', at });
    outside.show.update(outside.eye, 1);
    assert.equal(outside.said.length, 0, `outside the hall at ${at}`);
  }
});

test('the garden speaks of its seasons only where the season flowers are drawn', () => {
  const lineOf = (lite) => {
    const visitor = moments({ id: 'santa-barbara', lite });
    visitor.show.update(visitor.eye, 1);
    return visitor.said[0];
  };
  const [full, light] = [lineOf(false), lineOf(true)];
  assert.ok(full.endsWith(` ${light}`));
  assert.equal(messages[light]?.length, 2);
  assert.equal(messages[full.slice(0, -light.length - 1)]?.length, 2);
});

test('with reduced motion both light shows stand still', () => {
  for (const lights of [springLights, furnaceLights]) assert.deepEqual(lights(1, true), lights(7.3, true));
  assert.notDeepEqual(springLights(1, false), springLights(5, false));
});

test('the heat starts at the furnace and stays inside the hall', () => {
  const [startX, , startZ] = furnaceLights(0, false)[0].at;
  assert.ok(startX > 3 && startX < 4.5 && startZ > -10.9 && startZ < -8.3, `${startX},${startZ}`);
  for (let seconds = 0; seconds < 9; seconds += 0.25) {
    for (const { at: [x, , z] } of furnaceLights(seconds, false)) assert.ok(x > HALL.south && x < HALL.north && z > HALL.west && z < HALL.east, `${x},${z}`);
  }
});

test('the ground is dug under the ruins and stays just below the lawn elsewhere', () => {
  for (const { line } of ROMAN_WALLS) for (const [x, z] of line) assert.ok(siteLevel(x, z) < 0, `wall end ${x},${z}`);
  for (const { x, z } of PILAE) assert.ok(siteLevel(x, z) < 0);
  assert.ok(siteLevel((PIT.x0 + PIT.x1) / 2, 0) < 0);
  assert.ok(Math.abs(siteLevel(-28, 0) - (lawnAt(-28, 0) - 0.22)) < 1e-9);
});

function reachableFrom(start, collider) {
  const step = 0.2;
  const key = (i, j) => `${i},${j}`;
  const cell = ([x, z]) => [Math.round(x / step), Math.round(z / step)];
  const queue = [cell(start)];
  const seen = new Set([key(...queue[0])]);
  for (const [i, j] of queue) {
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const [x, z] = [a * step, b * step];
      if (x < -31 || x > 42 || z < -34 || z > 26 || seen.has(key(a, b)) || collider.blocked(x, z, 0.3)) continue;
      seen.add(key(a, b));
      queue.push([a, b]);
    }
  }
  return (point) => seen.has(key(...cell(point)));
}

const termas = termasModels['termas-romanas'];

function colliderOf(rule, extraSides = []) {
  const frame = { toWorldM: (x, z) => [x, z] };
  return createCollider(solidsOfFit({ rule: { solidSides: [...rule.solidSides, ...extraSides] }, frame }, 1), 4);
}

test('the gate alone leads over the west deck and the stairs to the north deck', () => {
  const otherWaysShut = [
    [[PORTAL.x - 1.4, -23.6], [PORTAL.x + 1.4, -23.6]],
    [[PORTAL.x - 1.4, -12.1], [PORTAL.x - PORTAL.half, -12.1]],
    [[PORTAL.x + 1.4, -12.1], [PORTAL.x + PORTAL.half, -12.1]],
    [[HALL.south - 0.1, -12.1], [HALL.south - 0.1, -10]],
    [[15.8, 9.4], [18.2, 9.4]],
    [[15.8, 8.2], [15.8, 9.4]],
  ].map((points) => ({ points, widthM: 0.3 }));
  const reaches = reachableFrom([PORTAL.x, -20], colliderOf(termas.rule, otherWaysShut));
  assert.ok(reaches([-10, -11]) && reaches([17, 0]));
  assert.ok(!reaches([0, 18]), 'the lawn is shut off in this test');
});

test('no grass, earth or wall lies on the boards of the east deck', () => {
  const kit = new Kit(5);
  termas(kit);
  const site = new THREE.Mesh(kit.build(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const down = new THREE.Vector3(0, -1, 0);
  for (let x = -14.3; x < 15; x += 1.7) {
    for (const z of [8.75, 9.7, 10.9, 12.1]) {
      const [top] = new THREE.Raycaster(new THREE.Vector3(x, DECK.east + 1.6, z), down).intersectObject(site);
      assert.ok(Math.abs(top.point.y - DECK.east) < 0.15, `${x.toFixed(1)}, ${z}: ${top.point.y.toFixed(2)}`);
    }
  }
});

test('nobody stands in a wall of the fountain building', () => {
  const collider = colliderOf(fonteModels['fonte-idolo'].rule);
  assert.ok(!collider.blocked(8, 0, 0.3));
  assert.ok(collider.blocked(8, 2.45, 0.3) && collider.blocked(8, -2.65, 0.3));
});

test('a visitor reaches both decks and the lawn but never the pit', () => {
  const collider = colliderOf(termas.rule);
  const reaches = reachableFrom([PORTAL.x, -20], collider);
  for (const spot of [[0, -11], [17, 0], [0, 10], [0, 18]]) assert.ok(reaches(spot), `deck or lawn ${spot}`);
  for (const spot of [[0, 0], [15, -9], [24, 0], [24, -11]]) assert.ok(!reaches(spot), `pit ${spot}`);
  assert.ok(!reaches([0.2, HALL.east]), 'column foot');
});

test('every letter has strokes and lies on the carved face', () => {
  for (const line of INSCRIPTIONS) {
    for (const letter of line.text.replaceAll(' ', '')) assert.ok(letterStrokes({ ...line, text: letter }).length, letter);
    for (const point of letterStrokes(line).flat()) {
      assert.ok(point[0] > -1.75 && point[0] < 1.6, `${line.text} u ${point[0]}`);
      assert.ok(point[1] < faceTop(point[0]) + 0.05 && point[1] > 1.3, `${line.text} v ${point[1]}`);
    }
  }
  assert.ok(LETTER_Z > FACE_Z);
});

test('the shadow bias eats a hand of depth on the street and never more than it did before', () => {
  const depth = 6000;
  const lostMetres = (radius, mapSize, sunHeight = 0.7) => (-shadowBias((2 * radius) / mapSize, depth, sunHeight) * depth) / S;
  for (const sunHeight of [0, 0.05, 0.2, 0.7, 1]) {
    const lost = lostMetres(200, 2048, sunHeight);
    assert.ok(lost > 0.19 && lost <= 2.4 + 1e-9, `${lost} m with the sun at ${sunHeight}`);
  }
  assert.ok(lostMetres(30, 2048, 0.15) > lostMetres(30, 2048, 0.7) * 2, 'a low sun needs more bias');
  assert.ok(lostMetres(30, 4096) <= 0.2 + 1e-9, `${lostMetres(30, 4096)} m`);
  for (const mapSize of [1024, 2048, 4096]) assert.ok(lostMetres(30, mapSize) < 0.5);
  for (const radius of [30, 200, 2000]) assert.ok(lostMetres(radius, 1024) <= 2.4 + 1e-9);
});
