import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inOutline } from '../src/rodovia-core.js';
import { emptySave, readSave } from '../src/rodovia-play-core.js';
import { createSet, readWorkoutSave, REPS_TO_WIN, SET_S, STAR_REPS, starsFor, STATIONS, WORKOUTS } from '../src/workout-core.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const doc = read('../data/rodovia.json');
const layout = read('../assets/rodovia/layout.json');
const FRAME_S = 1 / 60;

function train(late, { skip = () => false } = {}) {
  const set = createSet();
  let pressed = -1;
  for (let frame = 0; frame < 60 * (SET_S + 5) && !set.state.over; frame++) {
    set.step(FRAME_S);
    const { beat, nextBeat, time } = set.state;
    if (pressed === beat || time < nextBeat + late) continue;
    pressed = beat;
    if (!skip(beat)) set.press();
  }
  return set.state;
}

test('good timing earns three stars, loose timing wins, idle hands do not', () => {
  assert.equal(starsFor(train(0).reps), 3);
  const loose = train(0.2);
  assert.ok(loose.reps >= REPS_TO_WIN && loose.reps < STAR_REPS[2], `${loose.reps} loose reps`);
  assert.equal(train(0, { skip: () => true }).reps, 0);
});

test('every set ends, at the latest when the time is over', () => {
  for (const late of [0, 0.1, 0.25]) {
    const state = train(late);
    assert.ok(state.over && state.time <= SET_S + FRAME_S * 2);
  }
});

test('one beat gives one repetition, and hammering the button only costs strength', () => {
  const set = createSet();
  while (set.state.time < set.state.nextBeat) set.step(FRAME_S);
  assert.equal(set.press(), 'clean');
  assert.equal(set.press(), null);
  assert.equal(set.state.reps, 1);
  const hammer = createSet();
  for (let frame = 0; frame < 60 * SET_S && !hammer.state.over; frame++) {
    hammer.step(FRAME_S);
    if (frame % 6 === 0) hammer.press();
  }
  assert.ok(hammer.state.over && hammer.state.reps < REPS_TO_WIN, `${hammer.state.reps} hammered reps`);
});

test('after a press the ring waits for the next beat', () => {
  const set = createSet();
  while (set.state.time < set.state.nextBeat - 0.05) set.step(FRAME_S);
  set.press();
  assert.ok(set.toBeat() > 1);
});

test('the body goes up and comes back in one repetition', () => {
  const set = createSet();
  while (set.state.time < set.state.nextBeat) set.step(FRAME_S);
  assert.equal(set.effort(), 0);
  set.press();
  let high = 0;
  for (let t = 0; t < 1.4; t += FRAME_S) {
    set.step(FRAME_S);
    high = Math.max(high, set.effort());
  }
  assert.ok(high > 0.99 && set.effort() === 0);
});

test('a broken save gives empty results and a good one stays', () => {
  assert.deepEqual(readWorkoutSave('x'), [null, null, null]);
  assert.deepEqual(readWorkoutSave([12, -1, 1.5]), [12, null, null]);
  assert.deepEqual(readWorkoutSave([999]), [null, null, null]);
  const save = { ...emptySave(), workout: [12, null, 30] };
  assert.deepEqual(readSave(JSON.stringify(save), doc), save);
});

test('each station stands at a real bar of the park, with room for the player', () => {
  const raw = readFileSync(new URL('../assets/rodovia/parts.bin', import.meta.url));
  const { offset, vertices, low, step } = layout.parts.workout;
  const points = Array.from({ length: vertices }, (_, i) => [0, 1, 2].map((k) => low[k] + raw.readUInt16LE(offset + i * 12 + k * 2) * step[k]));
  const gap = (x, z) => Math.min(...layout.solids.map(([sx, sz, w, d]) => Math.hypot(Math.max(sx - x, 0, x - sx - w), Math.max(sz - z, 0, z - sz - d))));
  STATIONS.forEach(({ bar: [x, y, z], ahead: [ax, az], foot }, i) => {
    assert.ok(Math.abs(Math.hypot(ax, az) - 1) < 0.01, WORKOUTS[i]);
    for (const side of [-0.7, 0.7]) {
      const [bx, bz] = [x - az * side, z + ax * side];
      const onBar = points.filter((p) => Math.abs(p[1] - y) < 0.06);
      const across = Math.min(...onBar.map((p) => Math.abs((p[0] - bx) * ax + (p[2] - bz) * az)));
      assert.ok(across < 0.05, `${WORKOUTS[i]}: the hand is ${across.toFixed(2)} m from the bar`);
    }
    assert.ok(inOutline(...foot), `${WORKOUTS[i]} is outside the park`);
    assert.ok(gap(...foot) > 0.3, `${WORKOUTS[i]} starts in a post`);
  });
});

test('every exercise has a name', () => {
  for (const id of WORKOUTS) assert.ok(doc.games.workout.routes[id].pt);
});
