import test from 'node:test';
import assert from 'node:assert/strict';
import { bellPhase, createRinger, loadOf, RING_EVERY_S, ringsOf } from '../src/funicular-bell.js';
import { CAR_M, carGeometry, RINGS_FULL } from '../src/funicular-car.js';

const TIMES = { trip: 32, dwell: 8 };

test('one ring stands for five people and 500 litres', () => {
  assert.deepEqual(loadOf(1), { people: 5, litres: 500 });
  assert.deepEqual(loadOf(2), { people: 10, litres: 1000 });
});

test('a departure never rings for more people than the 38 seats', () => {
  const seen = new Set();
  for (let departure = 0; departure < 500; departure++) seen.add(ringsOf(departure));
  assert.ok(Math.min(...seen) >= 2 && Math.max(...seen) <= RINGS_FULL);
  assert.ok(loadOf(Math.max(...seen)).people <= 38);
  assert.ok(seen.size >= 5);
});

test('the bell counts up while the car waits and is done when it leaves', () => {
  for (let departure = 0; departure < 6; departure++) {
    const start = departure * (TIMES.trip + TIMES.dwell);
    const heard = [];
    const looks = (TIMES.dwell / RING_EVERY_S) * 8;
    for (let look = 0; look < looks; look++) {
      const { rung, waiting } = bellPhase(start + ((look + 0.5) / looks) * TIMES.dwell, TIMES);
      assert.ok(waiting);
      if (rung !== (heard.at(-1) ?? 0)) heard.push(rung);
    }
    assert.deepEqual(heard, Array.from({ length: ringsOf(departure) }, (_, i) => i + 1));
    assert.equal(bellPhase(start + TIMES.dwell + 1, TIMES).waiting, false);
  }
});

const leg = TIMES.trip + TIMES.dwell;

test('each ring sounds once, however many frames see it', () => {
  const ringer = createRinger(TIMES);
  const rungs = [];
  for (let time = 0; time < leg; time += 1 / 60) rungs.push(ringer(time)?.rung);
  assert.deepEqual(rungs.filter(Boolean), Array.from({ length: ringsOf(0) }, (_, i) => i + 1));
});

test('a slow frame over the departure still gives the last ring', () => {
  const ringer = createRinger(TIMES);
  ringer(TIMES.dwell - RING_EVERY_S * 1.5);
  const { rung, rings } = ringer(TIMES.dwell + 1);
  assert.equal(rung, rings);
  assert.equal(ringer(TIMES.dwell + 2), null);
});

test('a page that opens or wakes up in the middle of a trip rings nothing', () => {
  const ringer = createRinger(TIMES);
  assert.equal(ringer(TIMES.dwell + 10), null);
  assert.equal(ringer(3 * leg + TIMES.dwell + 10), null);
});

test('the car has its real size and stands on its wheels', () => {
  const car = carGeometry(1);
  car.computeBoundingBox();
  const { min, max } = car.boundingBox;
  assert.ok(Math.abs(max.z - min.z - CAR_M) < 0.6, `${max.z - min.z} m long`);
  assert.ok(max.x - min.x > 1.9 && max.x - min.x < 2.5);
  assert.ok(Math.abs(min.y) < 0.02 && max.y > 3.4 && max.y < 4.8, `${max.y} m high`);
  assert.ok(car.attributes.position.count / 3 < 2200, `${car.attributes.position.count / 3} triangles`);
});
