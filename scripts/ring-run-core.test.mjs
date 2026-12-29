import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrial, gapText, GHOST_SAMPLES_MAX, ghostAt, keepFaster, readGhost, RING_ROUTE, ROUTE_SIGN, SAMPLE_S } from '../src/ring-run-core.js';
import { isScore, LEAGUE, medalOf } from '../src/scores-core.js';

const rings = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 20, z: 0 }];

function runThrough(trial, speed = 5, dt = 1 / 60) {
  let x = -1;
  for (let guard = 0; guard < 100000 && !trial.state.over; guard++) {
    trial.step(dt, x, 0);
    trial.pass(x, 0, 0.5);
    x += speed * dt;
  }
  return trial;
}

test('the clock starts at the first ring and stops at the last', () => {
  const trial = createTrial(rings);
  trial.step(5, -1, 0);
  assert.equal(trial.state.time, 0);
  runThrough(trial);
  assert.equal(trial.state.over, 'finish');
  assert.ok(Math.abs(trial.result() - 4) < 0.2, String(trial.result()));
  assert.equal(trial.state.splits.length, rings.length);
});

test('rings count only in order', () => {
  const trial = createTrial(rings);
  assert.equal(trial.pass(20, 0, 0.5), null);
  assert.equal(trial.pass(0, 0, 0.5).index, 0);
  assert.equal(trial.pass(20, 0, 0.5), null);
  assert.equal(trial.pass(10, 0, 0.5).index, 1);
});

test('a ghost gives a gap at each ring, and only a faster run replaces it', () => {
  const slow = runThrough(createTrial(rings), 4);
  const ghost = keepFaster(null, slow);
  assert.ok(ghost);
  const fast = createTrial(rings, { ghost });
  let x = -1, gap = null;
  for (let guard = 0; guard < 100000 && !fast.state.over; guard++) {
    fast.step(1 / 60, x, 0);
    const passed = fast.pass(x, 0, 0.5);
    if (passed?.last) gap = passed.gap;
    x += 6 / 60;
  }
  assert.ok(gap < 0, String(gap));
  assert.ok(keepFaster(ghost, fast).time < ghost.time);
  assert.equal(keepFaster(keepFaster(ghost, fast), slow), null);
});

test('the ghost replays its trail and survives a round trip', () => {
  const ghost = keepFaster(null, runThrough(createTrial(rings), 5));
  const back = readGhost(JSON.stringify(ghost), rings.length);
  assert.deepEqual(back, ghost);
  const start = ghostAt(back, 0), mid = ghostAt(back, 2);
  assert.ok(mid.x > start.x);
  assert.ok(Math.abs(mid.yaw - Math.PI / 2) < 0.01);
  assert.equal(ghostAt(back, 999).done, true);
  assert.ok(back.trail.length / 2 >= Math.floor(back.time / SAMPLE_S));
});

test('a broken ghost is ignored', () => {
  const good = { v: 1, route: ROUTE_SIGN, time: 50, splits: [1, 2, 3], trail: [0, 0, 1, 1] };
  assert.deepEqual(readGhost(JSON.stringify(good), rings.length), good);
  const broken = [
    { v: 2 },
    { route: 'another route' },
    { route: undefined },
    { time: 0 },
    { time: 3601 },
    { time: '50' },
    { splits: [1, 2] },
    { splits: [1, null, 3] },
    { trail: [0, 0, 1] },
    { trail: [0, 0, 1, 1, 2] },
    { trail: [0, 0, null, 1] },
    { trail: new Array(GHOST_SAMPLES_MAX * 2 + 2).fill(0) },
  ];
  for (const change of broken) assert.equal(readGhost(JSON.stringify({ ...good, ...change }), rings.length), null, JSON.stringify(change));
  for (const raw of [null, '', '{', 'null', '[]', '{"v":1}']) assert.equal(readGhost(raw, rings.length), null, String(raw));
});

test('the ghost moves smoothly between samples and stays put outside its trail', () => {
  const ghost = { trail: [0, 0, 10, 0] };
  const half = ghostAt(ghost, SAMPLE_S / 2);
  assert.ok(Math.abs(half.x - 5) < 1e-9, String(half.x));
  assert.equal(half.done, false);
  assert.equal(ghostAt(ghost, -1).x, 0);
  assert.equal(ghostAt(ghost, 99).x, 10);
  assert.equal(ghostAt({ trail: [] }, 0), null);
});

test('a finished or lost run takes no more rings and keeps no ghost', () => {
  const done = runThrough(createTrial(rings));
  assert.equal(done.pass(20, 0, 0.5), null);
  const lost = createTrial(rings);
  lost.pass(0, 0, 0.5);
  lost.lost(500, 0, 70);
  assert.equal(lost.pass(10, 0, 0.5), null);
  assert.equal(keepFaster(null, lost), null);
  assert.equal(keepFaster(null, createTrial(rings)), null);
});

test('a long run still makes a ghost that loads again', () => {
  const trial = createTrial([{ x: 0, z: 0 }, { x: 1, z: 0 }]);
  trial.pass(0, 0, 0.5);
  for (let s = 0; s < 700 / SAMPLE_S; s++) trial.step(SAMPLE_S, 0.5, 0);
  trial.pass(1, 0, 0.5);
  assert.equal(trial.state.trail.length, GHOST_SAMPLES_MAX * 2);
  const ghost = keepFaster(null, trial);
  assert.deepEqual(readGhost(JSON.stringify(ghost), 2), ghost);
});

test('leaving the route ends the run', () => {
  const trial = createTrial(rings);
  assert.equal(trial.lost(500, 0, 70), false);
  trial.pass(0, 0, 0.5);
  assert.equal(trial.lost(30, 0, 70), false);
  assert.equal(trial.lost(500, 0, 70), true);
  assert.equal(trial.result(), null);
});

test('a long leg between two rings is not leaving the route', () => {
  const far = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
  const trial = createTrial(far);
  trial.pass(0, 0, 0.5);
  assert.equal(trial.lost(5, 0, 20), false);
  assert.equal(trial.lost(50, 15, 20), false);
  assert.equal(trial.lost(50, 30, 20), true);
});

test('gaps read as signed tenths', () => {
  assert.equal(gapText(null), '');
  assert.equal(gapText(-1.24), '−1.2');
  assert.equal(gapText(2), '+2.0');
  assert.equal(gapText(0), '±0.0');
});

test('the league knows the ring run as a timed game', () => {
  assert.ok(LEAGUE.aneis.lowWins);
  assert.equal(LEAGUE.aneis.unit, 's');
  assert.ok(isScore('aneis', 133.4));
  assert.ok(!isScore('aneis', 30));
  assert.ok(!isScore('aneis', 3601));
  assert.equal(medalOf('aneis', 130), 'gold');
  assert.equal(medalOf('aneis', 200), null);
  assert.equal(RING_ROUTE.length, 11);
});
