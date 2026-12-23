import test from 'node:test';
import assert from 'node:assert/strict';
import { createMapPad } from '../src/map-pad.js';

const REST = { joined: false, playstation: true, move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, run: 0, rise: 0, zoom: 0, pressed: [] };

function setup({ map = true, canFly = map, panel = false } = {}) {
  const log = [];
  let frame = null;
  const hud = {
    marks: null,
    setPad(marks) { hud.marks = marks; },
    padPress: () => panel,
    padFrame: () => panel,
  };
  const actions = Object.fromEntries(['cross', 'square', 'triangle', 'options', 'l1', 'r1'].map((name) => [name, () => log.push(name)]));
  const pad = createMapPad({
    hud, actions, rig: { turn: (yaw, tilt) => log.push(['turn', yaw > 0, tilt > 0]) }, fly: (input) => log.push(['fly', input.x, input.y, input.z]),
    canFly: () => canFly, isMap: () => map, greet: () => log.push('greet'), reader: { read: () => frame }, side: () => null, escape: () => log.push('escape'), tap: (key) => log.push(`key ${key}`),
  });
  return { hud, log, send: (part) => { frame = part && { ...REST, ...part }; pad.update(0.016); } };
}

test('a pad that joins on the map gets a greeting and its own marks', () => {
  const { hud, log, send } = setup();
  send({ joined: true });
  assert.deepEqual(log, []);
  for (let i = 0; i < 100; i++) send({});
  assert.deepEqual(log, ['greet']);
  assert.equal(hud.marks.jump, '✕');
});

test('the sticks and triggers fly the camera, and rest stops it once', () => {
  const { log, send } = setup();
  send({ move: { x: 0.5, y: -1 }, rise: 1 });
  send({});
  send({});
  assert.deepEqual(log, [['fly', 0.5, 1, 1], ['fly', 0, 0, 0]]);
  send({ look: { x: 1, y: 1 } });
  assert.deepEqual(log.at(-1), ['turn', true, true]);
});

test('each button has one job on the map and the circle goes back', () => {
  const { log, send } = setup();
  send({ pressed: ['cross', 'square', 'triangle', 'options', 'l1', 'r1', 'circle'] });
  assert.deepEqual(log, ['cross', 'square', 'triangle', 'options', 'l1', 'r1', 'escape']);
});

test('in a tour or a story the pad turns pages, pauses and goes back', () => {
  const { log, send } = setup({ map: false });
  send({ pressed: ['right', 'cross', 'square', 'circle'], move: { x: 1, y: 0 } });
  assert.deepEqual(log, ['key ArrowRight', 'key  ', 'escape']);
});

test('in the flight game the pad sends no keys', () => {
  const { log, send } = setup({ map: false, canFly: true });
  send({ pressed: ['right', 'cross'] });
  assert.deepEqual(log, []);
});

test('an open panel takes the stick away from the camera', () => {
  const { log, send } = setup({ panel: true });
  send({ joined: false, move: { x: 1, y: 0 }, pressed: ['cross'] });
  assert.deepEqual(log, []);
});

test('a pad that leaves stops the flight and gives the keys back', () => {
  const { hud, log, send } = setup();
  send({ move: { x: 1, y: 0 } });
  send({ lost: true });
  assert.deepEqual(log.at(-1), ['fly', 0, 0, 0]);
  assert.equal(hud.marks, null);
});
