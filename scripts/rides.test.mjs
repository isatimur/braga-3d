import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD, crankTurn, GEAR_M, pedalAt, RIDES, steerBite, touchWall } from '../src/rides-core.js';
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

test('a ride turns at half strength at a crawl, fully at its top speed, and not when it stands', () => {
  assert.equal(steerBite(0, 9), 0);
  assert.equal(steerBite(1, 9), 0.5);
  assert.equal(steerBite(-1.5, 9), 0.5);
  assert.equal(steerBite(9, 9), 1);
  assert.equal(steerBite(12, 9), 1);
});

test('a head-on hit bounces, a glancing touch scrapes along the wall', () => {
  const dt = 1 / 60, ahead = { speed: 8, heading: 0, wantX: 0, wantZ: -8 * dt, dt };
  assert.deepEqual(touchWall({ ...ahead, gotX: 0, gotZ: 0 }), { bounced: true, speed: -2, heading: 0 });
  const slide = Math.PI / 6, share = Math.cos(slide);
  const scrape = touchWall({ ...ahead, gotX: Math.sin(slide) * share * 8 * dt, gotZ: -Math.cos(slide) * share * 8 * dt });
  assert.equal(scrape.bounced, false);
  assert.ok(scrape.speed < 8 && scrape.speed > 7.8, `${scrape.speed}`);
  assert.ok(scrape.heading > 0 && scrape.heading < slide, `${scrape.heading}`);
});

test('a glancing touch in reverse turns the ride along the same wall', () => {
  const dt = 1 / 60, slide = 0.4, share = Math.cos(slide);
  const back = touchWall({ speed: -1.5, heading: 0, wantX: 0, wantZ: 1.5 * dt, gotX: -Math.sin(slide) * share * 1.5 * dt, gotZ: Math.cos(slide) * share * 1.5 * dt, dt });
  assert.equal(back.bounced, false);
  assert.ok(back.heading > 0 && back.heading < slide, `${back.heading}`);
});
