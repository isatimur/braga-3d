import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inOutline } from '../src/rodovia-core.js';
import {
  bridgeAt, climbOptions, createClimb, createLine, createPenalty, dailyLine, dailyRoute, emptySave, ghostAt, holdLinks, keeperDive,
  LINE_RINGS, LINE_START, newGifts, openStore, parkWords, PENALTY_GOAL, PENALTY_SPOT, readHolds, readSave, REACH_M, RING_R_M, shotResult, sweepHeight, sweepSide,
} from '../src/rodovia-play-core.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const doc = read('../data/rodovia.json');
const layout = read('../assets/rodovia/layout.json');
const holds = readHolds(read('../assets/rodovia/holds.json'));
const links = holdLinks(holds);
const gap = (x, z) => Math.min(...layout.solids.map(([sx, sz, w, d]) => Math.hypot(Math.max(sx - x, 0, x - sx - w), Math.max(sz - z, 0, z - sz - d))));
const days = Array.from({ length: 365 }, (_, i) => +new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10).replaceAll('-', ''));

function climbWith(route, wait) {
  const climb = createClimb(holds, links, route);
  for (const id of route.path.slice(1)) {
    for (let t = 0; t < wait; t += 0.05) climb.step(0.05);
    if (!climb.move(id)) return climb.state;
    while (climb.state.moving > 0) climb.step(0.05);
  }
  return climb.state;
}

test('every day of a year has a route that a calm player can finish', () => {
  const starts = new Set();
  for (const ymd of days) {
    const route = dailyRoute(holds, links, ymd);
    assert.ok(route, `no route on ${ymd}`);
    assert.equal(climbWith(route, 1).over, 'top', `the route of ${ymd} ends before the top`);
    starts.add(route.start);
  }
  assert.ok(starts.size > 10, `only ${starts.size} different starts`);
});

test('the same day gives the same route', () => {
  assert.deepEqual(dailyRoute(holds, links, 20270101), dailyRoute(holds, links, 20270101));
});

test('the offered holds are within reach and stand on the side they name', () => {
  for (const h of holds) {
    const { left, up, right } = climbOptions(holds, links, h.id);
    const seen = [left, up, right].filter((id) => id !== null);
    assert.equal(new Set(seen).size, seen.length);
    for (const id of seen) assert.ok(Math.hypot(holds[id].x - h.x, holds[id].y - h.y, holds[id].z - h.z) <= REACH_M);
    if (up !== null) assert.ok(holds[up].y > h.y);
  }
  const south = [{ id: 0, x: 0, y: 1, z: 0, size: 0.2, angle: Math.PI / 2 }, { id: 1, x: -0.6, y: 1, z: 0, size: 0.2, angle: Math.PI / 2 }, { id: 2, x: 0.6, y: 1, z: 0, size: 0.2, angle: Math.PI / 2 }];
  assert.deepEqual(climbOptions(south, holdLinks(south), 0), { left: 1, up: null, right: 2 });
});

test('a climber who waits too long falls, and one on a rest hold does not', () => {
  const route = dailyRoute(holds, links, 20270101);
  const tired = createClimb(holds, links, { ...route, rests: new Set() });
  for (let i = 0; i < 400; i++) tired.step(0.1);
  assert.equal(tired.state.over, 'fall');
  assert.equal(tired.move(tired.options().up), false);
  const calm = createClimb(holds, links, { ...route, rests: new Set([route.start]) });
  for (let i = 0; i < 400; i++) calm.step(0.1);
  assert.equal(calm.state.over, null);
});

test('a climb takes no hold that is not offered', () => {
  const route = dailyRoute(holds, links, 20270101);
  const climb = createClimb(holds, links, route);
  assert.equal(climb.move(null), false);
  assert.equal(climb.move(holds.findIndex((h) => h.y > 9)), false);
  assert.equal(climb.state.at, route.start);
});

test('the ghost follows the recorded climb', () => {
  const trail = [[0, 5], [2, 9], [4, 11]];
  assert.deepEqual(ghostAt(trail, 1), { from: 5, to: 5, k: 1 });
  assert.equal(ghostAt(trail, 2.21).from, 5);
  assert.equal(ghostAt(trail, 2.21).to, 9);
  assert.ok(ghostAt(trail, 2.21).k > 0.4 && ghostAt(trail, 2.21).k < 0.6);
  assert.deepEqual(ghostAt(trail, 60), { from: 9, to: 11, k: 1 });
});

test('every ring and the way between the rings is open ground', () => {
  const stops = [LINE_START, ...LINE_RINGS, LINE_RINGS[0]];
  for (const [x, z] of LINE_RINGS) assert.ok(gap(x, z) >= RING_R_M, `ring ${x}, ${z} is ${gap(x, z).toFixed(2)} m from a wall`);
  for (let i = 1; i < stops.length; i++) {
    const [ax, az] = stops[i - 1], [bx, bz] = stops[i];
    for (let k = 0; k <= 1; k += 0.05) assert.ok(gap(ax + (bx - ax) * k, az + (bz - az) * k) > 0.7, `a wall between ring ${i - 1} and ${i}`);
  }
});

test('the line pays for order, jumps and speed', () => {
  const rings = dailyLine(20270101);
  assert.equal(rings.filter((r) => r.high).length, 3);
  const line = createLine(rings);
  assert.equal(line.step(0.1, rings[1].x + 9, rings[1].z, 0), null);
  for (const r of rings) {
    line.step(1, 0, 0, 0);
    if (r.high) assert.equal(line.step(0.1, r.x, r.z, 0), null, 'a gold ring needs a jump');
    assert.ok(line.step(0.1, r.x, r.z, 0.5));
  }
  assert.equal(line.state.over, 'win');
  assert.equal(line.state.combo, 5);
  const slow = createLine(rings);
  for (let i = 0; i < 700; i++) slow.step(0.1, 0, 0, 0);
  assert.equal(slow.state.over, 'lose');
});

test('a high corner beats the keeper, the middle does not, a wild shot misses', () => {
  assert.equal(shotResult({ side: 0.93, height: 0.93, dive: 1 }), 'goal');
  assert.equal(shotResult({ side: 0, height: 0.3, dive: 0 }), 'saved');
  assert.equal(shotResult({ side: 0.6, height: 0.3, dive: 1 }), 'saved');
  assert.equal(shotResult({ side: 0.6, height: 0.3, dive: -1 }), 'goal');
  assert.equal(shotResult({ side: 1.1, height: 0.3, dive: 0 }), 'out');
  assert.equal(shotResult({ side: 0.5, height: 1.1, dive: 0 }), 'out');
});

test('the keeper learns the favourite side', () => {
  const dives = (sides) => Array.from({ length: 100 }, (_, i) => keeperDive(sides, i / 100)).filter((d) => d === 1).length;
  assert.ok(dives([0.9, 0.9, 0.9]) > dives([]));
  assert.ok(dives([]) > dives([-0.9, -0.9]));
});

test('the aim reaches both posts, the bar and beyond', () => {
  const times = Array.from({ length: 200 }, (_, i) => i / 100);
  assert.ok(Math.max(...times.map(sweepSide)) > 1 && Math.min(...times.map(sweepSide)) < -1);
  assert.ok(Math.max(...times.map(sweepHeight)) > 1 && Math.min(...times.map(sweepHeight)) < 0.05);
});

test('five penalties end the game', () => {
  const game = createPenalty(() => 0);
  for (let i = 0; i < 5; i++) {
    game.step(0.35);
    assert.equal(game.press(), 'side');
    game.step(0.4);
    assert.equal(game.press(), 'shot');
    assert.equal(game.press(), null);
    game.again();
  }
  assert.equal(game.state.shot, 5);
  assert.ok(['win', 'lose'].includes(game.state.over));
});

test('words stand on open ground in the park, and every bridge has its number',() => {
  for (const w of doc.words) {
    assert.ok(inOutline(...w.at), `${w.id} is outside the park`);
    assert.ok(gap(...w.at) > 0.5, `${w.id} stands in a wall`);
  }
  assert.equal(layout.crossings.length, 4);
  layout.crossings.forEach(([ax, az, bx, bz], i) => assert.equal(bridgeAt(layout.crossings, (ax + bx) / 2, (az + bz) / 2), i));
  assert.equal(bridgeAt(layout.crossings, 0, 0), -1);
});

test('each gift is given once and the medal needs the other five', () => {
  const save = emptySave();
  assert.deepEqual(newGifts(save, doc, 'climb', 20270101), ['magnesio']);
  assert.deepEqual(newGifts(save, doc, 'climb', 20270102), []);
  newGifts(save, doc, 'line', 20270102);
  newGifts(save, doc, 'penalty', 20270102);
  save.words = doc.words.map((w) => w.id);
  assert.deepEqual(newGifts(save, doc, null, 20270103), ['caderno']);
  save.bridges = [0, 1, 2, 3];
  assert.deepEqual(newGifts(save, doc, null, 20270104), ['folha', 'medalha']);
  assert.equal(parkWords(save, doc).length, doc.words.length + doc.gifts.length);
});

test('a broken or old save never breaks the park', () => {
  for (const raw of [null, '', '{', '[]', '{"v":9}', '{"v":1,"best":7,"ghost":{"ymd":1,"trail":[["x"]]},"words":[3,"nope"],"bridges":["a",9],"gifts":[]}']) assert.deepEqual(readSave(raw, doc), emptySave());
  const good = { ...emptySave(), words: ['rio'], bridges: [2], gifts: { bola: 20270101 }, ghost: { ymd: 20270101, time: 9, trail: [[0, 4]] } };
  assert.deepEqual(readSave(JSON.stringify(good), doc), good);
});

test('a browser with no storage keeps the save for the page', () => {
  const store = openStore(doc, () => { throw new Error('blocked'); });
  store.write({ ...emptySave(), words: ['rio'] });
  assert.deepEqual(store.read().words, ['rio']);
});

test('the penalty goal is a real goal of the park', () => {
  assert.ok(layout.placements.some((p) => p.part === 'goal' && p.x === PENALTY_GOAL.x && p.z === PENALTY_GOAL.z && p.yaw === PENALTY_GOAL.yaw));
  assert.ok(gap(...PENALTY_SPOT) > 3);
  const away = Math.hypot(PENALTY_SPOT[0] - PENALTY_GOAL.x, PENALTY_SPOT[1] - PENALTY_GOAL.z);
  assert.ok(away > 8.5 && away < 10.5);
});

test('every text has all three languages and waits for a review', () => {
  const lines = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if ('pt' in node) lines.push(node);
    else Object.values(node).forEach(visit);
  };
  visit(doc);
  assert.ok(lines.length > 60);
  for (const line of lines) {
    for (const lang of ['pt', 'en', 'ru']) assert.ok(line[lang]?.trim(), JSON.stringify(line));
    if (doc.review.status !== 'reviewed') assert.equal(line.reviewed, false);
    const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
    assert.equal(holes(line.pt), holes(line.en), line.en);
    assert.equal(holes(line.ru), holes(line.en), line.en);
  }
});
