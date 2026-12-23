import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDressingOnMap, TARGET_NEAR_M, CAMERA_NEAR_M } from '../src/dressing-map.js';
import { setsAt } from '../src/dressing-core.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const DOC = read('data/dressing.json');
const CALENDAR = read('data/calendar.json').entries;
const M = 4;
const SQUARE = { x: 0, z: 0 };
const CLOSE_CAMERA = { x: 0, y: 60, z: 60 };

function onMap({ ymd = 20261223, load = async () => {} } = {}) {
  const clock = { ymd };
  const loads = [];
  const asked = [];
  const update = createDressingOnMap({
    centre: SQUARE,
    metresPerUnit: M,
    sceneClock: () => (clock.ymd ? { ymd: clock.ymd, hour: 12 } : null),
    inSeason: async (day) => { asked.push(day); return setsAt(DOC, CALENDAR, day).length > 0; },
    load: async () => { loads.push(clock.ymd); return load(); },
  });
  return { update, clock, loads, asked };
}

test('the tree, the wheel and the carousel load when the map comes to the square at Christmas', async () => {
  const { update, loads } = onMap();
  await update(SQUARE, CLOSE_CAMERA);
  assert.deepEqual(loads, [20261223]);
});

test('the whole-city view and a far place load nothing', () => {
  const { update, asked } = onMap();
  assert.equal(update(SQUARE, { x: 0, y: CAMERA_NEAR_M / M, z: 60 }), null);
  assert.equal(update({ x: TARGET_NEAR_M / M, z: 0 }, CLOSE_CAMERA), null);
  assert.deepEqual(asked, []);
});

test('out of season nothing loads, and a change to a Christmas date asks again', async () => {
  const { update, clock, loads, asked } = onMap({ ymd: 20260710 });
  await update(SQUARE, CLOSE_CAMERA);
  assert.equal(update(SQUARE, CLOSE_CAMERA), null);
  assert.deepEqual(asked, [20260710]);
  assert.deepEqual(loads, []);
  clock.ymd = 20261223;
  await update(SQUARE, CLOSE_CAMERA);
  assert.deepEqual(loads, [20261223]);
});

test('it waits for the scene clock', async () => {
  const { update, clock, loads } = onMap({ ymd: null });
  assert.equal(update(SQUARE, CLOSE_CAMERA), null);
  clock.ymd = 20261223;
  await update(SQUARE, CLOSE_CAMERA);
  assert.equal(loads.length, 1);
});

test('a failed load does not throw into the frame loop or repeat every frame', async () => {
  const { update, loads } = onMap({ load: async () => { throw new Error('offline'); } });
  await update(SQUARE, CLOSE_CAMERA);
  assert.equal(update(SQUARE, CLOSE_CAMERA), null);
  assert.equal(loads.length, 1);
});
