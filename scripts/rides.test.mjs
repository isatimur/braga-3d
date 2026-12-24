import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD, crankTurn, GEAR_M, pedalAt, RIDES } from '../src/rides-core.js';
import { messages } from '../src/locales/ui.js';

test('four rides, each with its own id, name and translation', () => {
  assert.deepEqual(RIDES.map(({ id }) => id), ['board', 'scooter', 'bicycle', 'ebike']);
  for (const { name } of RIDES) assert.equal(messages[name]?.filter(Boolean).length, 2, name);
});

test('every ride is faster with a boost and stays within city speed', () => {
  for (const { id, maxMps, boostMps, accMps2, turn } of RIDES) {
    assert.ok(boostMps > maxMps && maxMps > 4 && boostMps * 3.6 <= 45, id);
    assert.ok(accMps2 > 0 && turn > 0, id);
  }
});

test('only the skateboard hops', () => {
  assert.deepEqual(RIDES.filter(({ hops }) => hops).map(({ id }) => id), [BOARD.id]);
});

test('one gear length is one full turn of the pedals', () => {
  assert.ok(Math.abs(crankTurn(GEAR_M) - Math.PI * 2) < 1e-9);
  assert.equal(crankTurn(0), 0);
});

test('the pedals stand opposite each other around the crank', () => {
  for (const { saddle } of RIDES.filter((ride) => ride.saddle)) {
    for (const turn of [0, 1, 2.5, 6]) {
      const [ay, az] = pedalAt(saddle, turn, 1), [by, bz] = pedalAt(saddle, turn, -1);
      assert.ok(Math.abs((ay + by) / 2 - saddle.crank[0]) < 1e-9);
      assert.ok(Math.abs((az + bz) / 2 - saddle.crank[1]) < 1e-9);
      assert.ok(Math.min(ay, by) > 0.1);
    }
  }
});
