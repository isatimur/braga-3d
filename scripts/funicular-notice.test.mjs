import test from 'node:test';
import assert from 'node:assert/strict';
import { createFunicularNotice } from '../src/funicular-notice.js';

const METRE = 0.25;

function visitor({ active = true, metres = 0 } = {}) {
  const heard = [];
  const said = [];
  const node = () => ({
    type: '',
    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    gain: { setValueAtTime() {}, exponentialRampToValueAtTime: (value) => heard.push(value) },
    connect: (next) => next,
    start() {},
    stop() {},
  });
  const context = { state: 'running', currentTime: 0, createOscillator: node, createGain: node };
  const walk = { active, position: { x: metres * METRE, z: 0 }, audio: { context, out: node(), sfxMuted: false } };
  const ring = createFunicularNotice({ metre: METRE, getWalk: () => walk, say: (text) => said.push(text), t: (source) => source });
  return { heard, said, ring: (rung, rings = 4) => ring({ rung, rings, stations: [{ x: 0, z: 0 }, { x: 5000, z: 0 }] }) };
}

test('a visitor at the station hears every ring and reads the count once, at the last one', () => {
  const near = visitor({ metres: 30 });
  for (const rung of [1, 2, 3]) near.ring(rung);
  assert.ok(near.heard.length > 0);
  assert.deepEqual(near.said, []);
  near.ring(4);
  assert.equal(near.said.length, 1);
  for (const number of ['4', '20', '2000']) assert.match(near.said[0], new RegExp(`(^|\\D)${number}(\\D|$)`));
  assert.doesNotMatch(near.said[0], /[{}]/);
});

test('further away the bell is only heard, softer', () => {
  const [near, far] = [visitor({ metres: 30 }), visitor({ metres: 100 })];
  near.ring(4);
  far.ring(4);
  assert.deepEqual(far.said, []);
  assert.ok(Math.max(...far.heard) > 0 && Math.max(...far.heard) < Math.max(...near.heard));
});

test('nothing reaches a visitor out of hearing or on the map', () => {
  for (const nobody of [visitor({ metres: 170 }), visitor({ active: false })]) {
    nobody.ring(4);
    assert.deepEqual([nobody.heard, nobody.said], [[], []]);
  }
});
