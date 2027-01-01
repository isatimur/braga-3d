import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyHeights, heightKey } from './lidar-heights-lib.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
const house = (lat, h) => ({ p: [[lat, -8.42], [lat, -8.41999], [lat + 0.0001, -8.42]], h, k: 'residential' });

test('a measured height replaces the estimate of its own house only', () => {
  const buildings = [house(41.55, 7), house(41.56, 7), house(41.57, 9)];
  const heights = { [heightKey(buildings[1].p)]: 24.5, [heightKey(buildings[2].p)]: 9, gone: 5 };
  assert.deepEqual(applyHeights(buildings, heights), { changed: 1, used: 2, unused: ['gone'] });
  assert.deepEqual(buildings.map((b) => b.h), [7, 24.5, 9]);
});

test('an outline that is mapped twice gets the height twice', () => {
  const buildings = [house(41.55, 7), house(41.55, 8)];
  assert.deepEqual(applyHeights(buildings, { [heightKey(buildings[0].p)]: 12 }), { changed: 2, used: 1, unused: [] });
});

test('a bell tower on the same outline keeps its own height', () => {
  const buildings = [house(41.55, 7), { ...house(41.55, 18), k: 'tower' }];
  applyHeights(buildings, { [heightKey(buildings[0].p)]: 9 });
  assert.deepEqual(buildings.map((b) => b.h), [9, 18]);
});

test('the key tells apart two outlines that share their first wall', () => {
  const [first, second] = house(41.55, 7).p;
  assert.notEqual(heightKey([first, second, [41.5501, -8.42]]), heightKey([first, second, [41.5499, -8.42]]));
});

test('the shipped buildings carry every measured height', () => {
  const { source, heights, surfaceTiles } = read('overrides/lidar-heights.json');
  assert.ok(surfaceTiles.length >= 4);
  for (const name of ['buildings', 'buildings-ms']) {
    const doc = read(`${name}.json`);
    const measured = Object.values(heights[name]);
    assert.ok(measured.length > 1000);
    assert.ok(measured.every((h) => h >= 2.5 && h <= 60 && Number.isInteger(h * 2)));
    assert.equal(doc.heightSource, source);
    assert.deepEqual(applyHeights(doc.buildings, heights[name]), { changed: 0, used: measured.length, unused: [] }, `${name}: run node scripts/apply-lidar-heights.mjs, then node scripts/pack-buildings.mjs`);
  }
});

test('tall blocks of the centre stand as tall as the survey saw them', () => {
  const { buildings } = read('buildings.json');
  const startingAt = (lat, lon) => buildings.find(({ p }) => p[0][0] === lat && p[0][1] === lon);
  for (const [lat, lon, h] of [[41.55856, -8.42157, 37.5], [41.54823, -8.40967, 38], [41.5493, -8.40951, 41]]) {
    assert.ok(Math.abs(startingAt(lat, lon).h - h) <= 1, `${lat},${lon}: ${startingAt(lat, lon).h}`);
  }
});

test('a house that carries a monument keeps the height its model was made for', () => {
  const { monuments } = JSON.parse(readFileSync(new URL('../cities/braga.json', import.meta.url), 'utf8'));
  const { heights } = read('overrides/lidar-heights.json');
  const { buildings } = read('buildings.json');
  const contains = (ring, { lat, lon }) => ring.reduce((inside, [lat0, lon0], i) => {
    const [lat1, lon1] = ring[(i + 1) % ring.length];
    return (lat0 > lat) !== (lat1 > lat) && lon < lon0 + ((lat - lat0) / (lat1 - lat0)) * (lon1 - lon0) ? !inside : inside;
  }, false);
  const hosts = buildings.filter(({ p }) => monuments.some((monument) => contains(p, monument.host ?? monument)));
  assert.deepEqual(hosts.map(({ h }) => h).sort((a, b) => a - b), [12, 12.8]);
  for (const { p } of hosts) assert.ok(!Object.hasOwn(heights.buildings, heightKey(p)));
});
