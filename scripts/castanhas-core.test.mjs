import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CUSTOMERS, crashed, createRun, createStreets, EMBER, EMBER_APART_M, GAME, heatBar, HOT_S, MOST_POINTS, nearestOf, SELLER, SPILL } from '../src/castanhas-core.js';
import { isScore, LEAGUE, medalOf } from '../src/scores-core.js';
import { voiceLines } from './voice-lines.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const doc = read('data/locals.json');
const { ways } = read('data/castanhas.json');
const M = 0.25;
const metres = ([lat, lon]) => [(lon + 8.4257) * 83400 * M, -(lat - 41.5506) * 111320 * M];
const placeOf = (id) => { const [x, z] = metres(doc.people.find((one) => one.id === id).at); return { id, x, z }; };
const SQUARE = { 'a-b': [[0, 0], [100, 0], [100, 100]], 'b-c': [[100, 100], [0, 100]] };

test('every neighbour but the seller waits for a cone and has a thank-you', () => {
  assert.deepEqual([...CUSTOMERS, SELLER].sort(), doc.people.map(({ id }) => id).sort());
  assert.deepEqual(Object.keys(doc.run.thanks).sort(), [...CUSTOMERS].sort());
});

test('the seller and the customers say their lines aloud', () => {
  const known = new Set(voiceLines().map(({ speaker, text }) => `${speaker}|${text}`));
  assert.ok(known.has(`local-${SELLER}|${doc.run.send.pt}`));
  for (const id of CUSTOMERS) assert.ok(known.has(`local-${id}|${doc.run.thanks[id].pt}`), id);
});

test('the chestnuts cool to nothing in HOT_S seconds, and then the run ends', () => {
  const run = createRun();
  run.step(HOT_S / 2);
  assert.equal(Math.round(run.state.heat), 50);
  assert.equal(run.state.over, false);
  run.step(HOT_S / 2 + 0.01);
  assert.equal(run.state.heat, 0);
  assert.equal(run.state.over, true);
  assert.equal(run.deliver('avo'), 0);
});

test('a cone is worth the heat that is left, once for each neighbour', () => {
  const run = createRun();
  assert.equal(run.deliver('avo'), 100);
  assert.equal(run.deliver('avo'), 0);
  assert.equal(run.deliver(SELLER), 0);
  run.step(HOT_S / 4);
  assert.equal(run.deliver('bola'), 75);
  assert.equal(run.state.points, 175);
  assert.equal(run.state.left.length, CUSTOMERS.length - 2);
});

test('the last cone ends the run, and the clock stops', () => {
  const run = createRun();
  for (const id of CUSTOMERS) run.deliver(id);
  assert.equal(run.state.over, true);
  assert.equal(run.state.points, MOST_POINTS);
  run.step(5);
  assert.equal(run.state.time, 0);
});

test('a crash spills once a second, and never ends the run by itself', () => {
  const run = createRun();
  assert.equal(run.spill(), true);
  assert.equal(run.spill(), false);
  assert.equal(run.state.heat, 100 - SPILL);
  for (let n = 0; n < 40; n++) {
    run.step(1.01);
    run.spill();
    if (run.state.over) break;
    assert.ok(run.state.heat >= 0.3);
  }
  assert.ok(run.state.spills > 5);
});

test('a crash is a bounce back from speed, not braking or reversing', () => {
  assert.equal(crashed(30, -7), true);
  assert.equal(crashed(30, 0), false);
  assert.equal(crashed(4, -1), false);
  assert.equal(crashed(-3, -5), false);
});

test('the arrow points at the nearest neighbour who still waits', () => {
  const places = [{ id: 'a', x: 10, z: 0 }, { id: 'b', x: 3, z: 4 }];
  assert.deepEqual(nearestOf(places, { x: 0, z: 0 }), { place: places[1], away: 5 });
  assert.equal(nearestOf([], { x: 0, z: 0 }), null);
});

test('an ember warms the cones, but never above full heat', () => {
  const run = createRun();
  run.step(HOT_S / 2);
  run.warm();
  assert.equal(Math.round(run.state.heat), 50 + EMBER);
  for (let n = 0; n < 50; n++) run.warm();
  assert.equal(run.state.heat, 100);
  assert.equal(run.state.embers, 51);
  for (const id of CUSTOMERS) run.deliver(id);
  assert.equal(run.warm(), false);
});

test('the way goes round the corner, not through the house', () => {
  const streets = createStreets(SQUARE, 1);
  const c = { id: 'c', x: 0, z: 100 };
  const guide = streets.guide({ x: 1, z: 1 }, [c]);
  assert.equal(guide.place, c);
  assert.ok(Math.abs(guide.away - 300) < 12, `${guide.away}`);
  assert.ok(guide.ahead.x > 5 && Math.abs(guide.ahead.z) < 1, JSON.stringify(guide.ahead));
});

test('before a corner the way stays on the street that is in sight', () => {
  const c = { id: 'c', x: 0, z: 100 }, from = { x: 92, z: 0 };
  const sameStreet = (a, b) => a.x === b.x || a.z === b.z;
  const { ahead } = createStreets(SQUARE, 1).guide(from, [c], sameStreet);
  assert.deepEqual(ahead, { x: 100, z: 0 });
  assert.ok(createStreets(SQUARE, 1).guide(from, [c]).ahead.z > 0);
});

test('at a corner the arrow already turns into the next street', () => {
  const c = { id: 'c', x: 0, z: 100 }, from = { x: 98, z: 0 };
  const { ahead } = createStreets(SQUARE, 1).guide(from, [c], (a, b, narrow) => narrow || a.z === b.z);
  assert.ok(ahead.x === 100 && ahead.z >= 4 && ahead.z <= 8, JSON.stringify(ahead));
});

test('at a corner the arrow never points through the wall', () => {
  const c = { id: 'c', x: 0, z: 100 };
  const { ahead } = createStreets(SQUARE, 1).guide({ x: 98, z: 0 }, [c], (a, b) => a.z === b.z);
  assert.deepEqual(ahead, { x: 100, z: 0 });
});

test('off the street, the way starts at a point the rider can reach', () => {
  const c = { id: 'c', x: 0, z: 100 }, from = { x: 92, z: 7 };
  const wall = (a, b) => b.z > 6;
  assert.ok(createStreets(SQUARE, 1).guide(from, [c]).ahead.z < 100);
  const { ahead } = createStreets(SQUARE, 1).guide(from, [c], wall);
  assert.ok(ahead.x === 100 && ahead.z > 6, JSON.stringify(ahead));
});

test('the next stop is the nearest one along the streets', () => {
  const streets = createStreets(SQUARE, 1);
  const across = { id: 'c', x: 0, z: 100 }, along = { id: 'b', x: 100, z: 60 };
  assert.equal(streets.guide({ x: 0, z: 0 }, [across, along]).place, along);
  assert.equal(streets.guide({ x: 0, z: 0 }, []), null);
});

test('the arrow keeps its stop unless another is clearly nearer', () => {
  const streets = createStreets(SQUARE, 1);
  const west = { id: 'w', x: 0, z: 0 }, east = { id: 'e', x: 100, z: 0 };
  assert.equal(streets.guide({ x: 44, z: 0 }, [west, east]).place, west);
  assert.equal(streets.guide({ x: 44, z: 0 }, [west, east], undefined, 'e').place, east);
  assert.equal(streets.guide({ x: 20, z: 0 }, [west, east], undefined, 'e').place, west);
});

test('close to the stop, the way ends at the stop itself', () => {
  const c = { id: 'c', x: 0, z: 104 };
  assert.deepEqual(createStreets(SQUARE, 1).guide({ x: 6, z: 100 }, [c]).ahead, { x: 0, z: 104 });
});

test('the embers lie apart from each other and away from the people', () => {
  const streets = createStreets(SQUARE, 1);
  const people = [{ x: 0, z: 0 }, { x: 0, z: 100 }];
  const embers = streets.embers(people);
  assert.ok(embers.length >= 8, `${embers.length}`);
  embers.forEach((a, i) => {
    for (const b of embers.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= EMBER_APART_M);
    for (const p of people) assert.ok(Math.hypot(a.x - p.x, a.z - p.z) >= EMBER_APART_M / 2);
  });
});

test('the real streets join every neighbour to every other', () => {
  const streets = createStreets(Object.fromEntries(Object.entries(ways).map(([id, way]) => [id, way.map(metres)])), M);
  for (const from of [SELLER, ...CUSTOMERS]) for (const to of CUSTOMERS) {
    if (from === to) continue;
    const a = placeOf(from), b = placeOf(to), { away } = streets.guide(a, [b]);
    const crow = Math.hypot(a.x - b.x, a.z - b.z);
    assert.ok(away < 900 * M && away > crow * 0.8, `${from} ${to} ${away / M}`);
  }
  const embers = streets.embers([SELLER, ...CUSTOMERS].map(placeOf));
  assert.ok(embers.length >= 40 && embers.length <= 120, `${embers.length}`);
});

test('the heat bar is full, empty and never wider than its cells', () => {
  assert.equal(heatBar(100), '▮▮▮▮▮▮▮▮');
  assert.equal(heatBar(0), '▯▯▯▯▯▯▯▯');
  assert.equal(heatBar(1), '▮▯▯▯▯▯▯▯');
});

test('the city table takes every score a run can give, and no more', () => {
  assert.equal(LEAGUE[GAME].to, MOST_POINTS);
  assert.ok(isScore(GAME, 1) && isScore(GAME, MOST_POINTS) && !isScore(GAME, MOST_POINTS + 1));
  assert.ok(LEAGUE[GAME].levels.at(-1) < MOST_POINTS);
  assert.equal(medalOf(GAME, MOST_POINTS), 'gold');
});
