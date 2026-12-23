import test from 'node:test';
import assert from 'node:assert/strict';
import { createPadReader, DEAD_ZONE, isPlayStation, padMarks, pickPad, stickOf } from '../src/gamepad.js';

const DUALSENSE = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const pad = ({ axes = [0, 0, 0, 0], down = [], r2 = 0, ...rest } = {}) => ({
  id: DUALSENSE, index: 0, connected: true, mapping: 'standard', timestamp: 1, axes,
  buttons: Array.from({ length: 18 }, (_, i) => (i === 7 ? { pressed: r2 > 0.1, value: r2 } : { pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })),
  ...rest,
});
const readerOf = (...frames) => {
  let i = 0;
  const reader = createPadReader(() => frames[Math.min(i++, frames.length - 1)]);
  return { reader, all: frames.map(() => reader.read()) };
};

test('a resting stick with drift gives no movement', () => {
  assert.deepEqual(stickOf(0.09, -0.1), { x: 0, y: 0 });
  assert.deepEqual(stickOf(undefined, undefined), { x: 0, y: 0 });
});

test('the stick starts from zero after the dead zone and never exceeds 1', () => {
  assert.ok(stickOf(DEAD_ZONE + 0.01, 0).x < 0.02);
  assert.equal(stickOf(1, 0).x, 1);
  const corner = stickOf(1, 1);
  assert.ok(Math.abs(Math.hypot(corner.x, corner.y) - 1) < 1e-9);
});

test('a DualSense, a DualShock 4 and an Xbox pad are told apart', () => {
  assert.equal(isPlayStation(DUALSENSE), true);
  assert.equal(isPlayStation('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)'), true);
  assert.equal(isPlayStation('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), false);
});

test('the pad used last wins; empty slots and unknown layouts are skipped', () => {
  const old = pad({ timestamp: 5 }), fresh = pad({ index: 1, timestamp: 9 });
  assert.equal(pickPad([null, old, fresh]), fresh);
  assert.equal(pickPad([null, pad({ mapping: '' })]), null);
  assert.equal(pickPad([pad({ connected: false })]), null);
  assert.equal(pickPad(null), null);
});

test('a button counts once per press, and the press that wakes the pad does not count', () => {
  const { all } = readerOf([pad({ down: [0] })], [pad()], [pad({ down: [0] })], [pad({ down: [0] })]);
  assert.equal(all[0].joined, true);
  assert.deepEqual(all.map((s) => s.pressed), [[], [], ['cross'], []]);
});

test('a button held since before a break in reading does not count', () => {
  let now = 0;
  const frames = [[pad()], [pad({ down: [0] })], [pad()], [pad({ down: [0] })]];
  const reader = createPadReader(() => frames.shift(), () => now);
  reader.read();
  now = 5000;
  assert.deepEqual(reader.read().pressed, []);
  now += 16;
  reader.read();
  now += 16;
  assert.deepEqual(reader.read().pressed, ['cross']);
});

test('R2 rises and L2 sinks', () => {
  const down = pad();
  down.buttons[6] = { pressed: true, value: 1 };
  const { all } = readerOf([pad({ r2: 1 })], [down], [pad()]);
  assert.deepEqual(all.map((s) => s.rise), [1, -1, 0]);
});

test('each kind of pad shows its own marks', () => {
  assert.deepEqual([padMarks(true).jump, padMarks(true).off, padMarks(true).rise], ['✕', '○', 'R2']);
  assert.deepEqual([padMarks(false).jump, padMarks(false).off, padMarks(false).rise], ['A', 'B', 'RT']);
});

test('R2 runs by its depth',() => {
  const { all } = readerOf([pad()], [pad({ r2: 0.05 })], [pad({ r2: 1 })]);
  assert.deepEqual(all.map((s) => s.run), [0, 0, 1]);
});

test('L3 keeps the run until the stick rests', () => {
  const walking = [0, -1, 0, 0];
  const { all } = readerOf([pad({ axes: walking })], [pad({ axes: walking, down: [10] })], [pad({ axes: walking })], [pad()], [pad({ axes: walking })]);
  assert.deepEqual(all.map((s) => s.run), [0, 1, 1, 0, 0]);
});

test('a pad that leaves is reported once', () => {
  const { all } = readerOf([pad()], [null], [null]);
  assert.equal(all[1].lost, true);
  assert.equal(all[2], null);
});

test('a pad without a motor, or with one that throws, does not break the game', () => {
  const { reader } = readerOf([pad()]);
  reader.rumble(1);
  const { reader: broken } = readerOf([pad({ vibrationActuator: { playEffect() { throw new Error('no motor'); } } })]);
  broken.rumble(1);
});
