import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createGreetings, createNoticePose, greetingAt, lookTurn, roomAcross, sidestep } from '../src/street-manners.js';
import { S } from '../src/geo.js';

const metres = (x, z, hx = 0, hz = 1) => ({ x: x * S, z: z * S, hx, hz });
const walker = metres(0, 0);
const roomy = { min: -Infinity, max: Infinity };
const room = (min, max) => ({ min: min * S, max: max * S });
const inMetres = (shift) => shift / S;

test('a walker leaves 0.9 m to a player who stands in the way, on the free side', () => {
  assert.ok(Math.abs(inMetres(sidestep(walker, metres(-0.3, 2), 0, roomy)) - (0.3 - 0.9)) < 1e-9);
  assert.ok(Math.abs(inMetres(sidestep(walker, metres(0.3, 2), 0, roomy)) - (0.9 - 0.3)) < 1e-9);
});

test('a walker goes straight on when the player is aside, far or behind', () => {
  for (const hero of [metres(1, 2), metres(0, 4), metres(0, -1)]) assert.equal(sidestep(walker, hero, 0, roomy), 0);
});

test('a walker keeps the side once chosen, and takes the other one at a wall', () => {
  const hero = metres(-0.1, 2);
  const right = sidestep(walker, hero, 0, roomy);
  assert.equal(Math.sign(sidestep(walker, hero, -right, roomy)), -Math.sign(right));
  const wall = right > 0 ? room(-2, 0) : room(0, 2);
  assert.equal(Math.sign(sidestep(walker, hero, 0, wall)), -Math.sign(right));
  assert.ok(Math.abs(sidestep(walker, hero, 0, room(0, 0))) === 0);
});

test('on a narrow pavement a walker gives what room there is, on the wider side', () => {
  assert.ok(Math.abs(inMetres(sidestep(walker, metres(0, 2), 0, room(-0.5, 0.2))) + 0.5) < 1e-9);
  assert.ok(Math.abs(inMetres(sidestep(walker, metres(0, 2), 0, room(-0.2, 0.5))) - 0.5) < 1e-9);
});

test('the room to step aside ends at the clear band, in both walking directions', () => {
  for (const direction of [1, -1]) {
    const { min, max } = roomAcross(0.8, 0.3, direction);
    assert.deepEqual([0.3 + min * direction, 0.3 + max * direction].map((x) => +x.toFixed(9)).sort((a, b) => a - b), [-0.8, 0.8]);
  }
});

test('the step aside turns with the walker', () => {
  for (const turn of [0.7, 2, -2.6]) {
    const person = { x: 0, z: 0, hx: Math.sin(turn), hz: Math.cos(turn) };
    const hero = { x: person.hx * 2 * S, z: person.hz * 2 * S };
    const shift = sidestep(person, hero, 0, roomy);
    const x = -person.hz * shift, z = person.hx * shift;
    const across = (hero.x - x) * -person.hz + (hero.z - z) * person.hx;
    assert.ok(Math.abs(Math.abs(inMetres(across)) - 0.9) < 1e-9);
  }
});

test('the head turns to the player, not past the shoulder and not backwards', () => {
  assert.ok(Math.abs(lookTurn(walker, metres(1, 1)) - Math.PI / 4) < 1e-9);
  assert.ok(Math.abs(lookTurn(walker, metres(-1, 1)) + Math.PI / 4) < 1e-9);
  assert.equal(lookTurn(walker, metres(3, 0)), 0.95);
  assert.equal(lookTurn(walker, metres(0.1, -2)), 0);
  assert.ok(Math.abs(lookTurn(metres(0, 0, 0.1, -1), metres(-0.1, -1))) < 0.3);
});

test('one friendly person at a time waves for two seconds, then not again for a while', () => {
  const greetings = createGreetings(), hero = metres(0, 3);
  const wave = (key, seed, now) => greetings.wave(key, seed, walker, hero, now);
  assert.equal(wave('a', 0, 10), 0);
  assert.equal(greetings.isGreeting('a', 10), true);
  assert.equal(wave('a', 0, 11), 1);
  assert.equal(wave('b', 1, 11), 0);
  assert.equal(greetings.isGreeting('b', 11), false);
  assert.equal(wave('a', 0, 12.1), 0);
  assert.equal(greetings.isGreeting('a', 12.1), false);
  wave('b', 1, 17.9);
  assert.equal(greetings.isGreeting('b', 17.9), false);
  wave('a', 0, 19);
  assert.equal(greetings.isGreeting('a', 19), false);
  wave('b', 1, 19);
  assert.equal(greetings.isGreeting('b', 19), true);
  wave('a', 0, 101);
  assert.equal(greetings.isGreeting('a', 101), true);
});

test('nobody greets a player behind the back, far away, or when not the greeting kind', () => {
  for (const [seed, hero] of [[0, metres(0, -2)], [0, metres(0, 4.5)], [3, metres(0, 2)]]) {
    const greetings = createGreetings();
    greetings.wave('a', seed, walker, hero, 10);
    assert.equal(greetings.isGreeting('a', 10), false);
  }
});

test('the greeting follows the hour of the scene', () => {
  assert.equal(greetingAt(9), 'Доброе утро!');
  assert.equal(greetingAt(12), 'Добрый день!');
  assert.equal(greetingAt(19.9), 'Добрый день!');
  for (const hour of [20, 23, 0, 4.9]) assert.equal(greetingAt(hour), 'Добрый вечер!');
});

function figure() {
  const bone = (name, x, y, z, ...children) => {
    const one = new THREE.Bone();
    one.name = name;
    one.position.set(x, y, z);
    if (children.length) one.add(...children);
    return one;
  };
  const arm = (side, x) => bone(`${side}Arm`, x, 0.45, 0, bone(`${side}ForeArm`, x, -0.2, 0, bone(`${side}Hand`, 0, -0.25, 0)));
  const leg = (side, x) => bone(`${side}UpLeg`, x, 0, 0, bone(`${side}Leg`, 0, -0.45, 0, bone(`${side}Foot`, 0, -0.45, 0)));
  const model = new THREE.Group(), root = new THREE.Group();
  model.add(bone('Hips', 0, 0.95, 0, bone('Head', 0, 0.6, 0), arm('Left', 0.1), arm('Right', -0.1), leg('Left', 0.1), leg('Right', -0.1)));
  root.add(model);
  root.scale.setScalar(S);
  root.updateWorldMatrix(true, true);
  return { root, model };
}

test('a wave lifts the right hand over the shoulder, whatever way the person faces', () => {
  for (const yaw of [0, 2.2]) {
    const { root, model } = figure();
    root.rotation.y = yaw;
    root.position.set(5, 1, -3);
    const pose = createNoticePose(root, model);
    const heightOf = (name) => root.worldToLocal(model.getObjectByName(name).getWorldPosition(new THREE.Vector3())).y;
    pose.apply(0.1, 0, 1, 0);
    root.updateWorldMatrix(true, true);
    assert.ok(heightOf('RightHand') > heightOf('RightArm') + 0.2);
    assert.ok(heightOf('LeftHand') < heightOf('LeftArm'));
  }
});

test('the head turns smoothly and leaves the arm alone without a wave', () => {
  const { root, model } = figure();
  const pose = createNoticePose(root, model);
  const head = model.getObjectByName('Head'), arm = model.getObjectByName('RightArm'), rest = arm.quaternion.clone();
  pose.apply(0.1, 0.9, 0, 0);
  const first = 2 * Math.asin(head.quaternion.y);
  assert.ok(first > 0.1 && first < 0.6, `${first}`);
  for (let i = 0; i < 40; i++) {
    head.quaternion.identity();
    pose.apply(0.1, 0.9, 0, 0);
  }
  assert.ok(Math.abs(2 * Math.asin(head.quaternion.y) - 0.9) < 0.01);
  assert.ok(arm.quaternion.equals(rest));
});

test('a pooled figure starts with a straight head for the next person', () => {
  const { root, model } = figure();
  const pose = createNoticePose(root, model), head = model.getObjectByName('Head');
  for (let i = 0; i < 40; i++) pose.apply(0.1, 0.9, 0, 0);
  pose.reset();
  pose.apply(0.02, 0, 0, 0);
  assert.ok(Math.abs(head.quaternion.y) < 1e-9);
});

test('a figure whose animation stands still does not wind up', () => {
  const { root, model } = figure();
  const pose = createNoticePose(root, model);
  const bones = ['Head', 'RightArm', 'RightForeArm'].map((name) => model.getObjectByName(name));
  const turns = () => bones.map(({ quaternion }) => quaternion.toArray());
  for (let i = 0; i < 60; i++) pose.apply(0.1, 0.9, 1, 0);
  const settled = turns();
  for (let i = 0; i < 60; i++) pose.apply(0, 0.9, 1, 0);
  assert.deepEqual(turns(), settled);
  assert.ok(Math.abs(2 * Math.asin(bones[0].quaternion.y) - 0.9) < 0.01);
  for (let i = 0; i < 60; i++) pose.apply(0.1, 0, 0, 0);
  assert.ok(bones.every(({ quaternion }) => Math.abs(quaternion.w) > 0.9999));
});
