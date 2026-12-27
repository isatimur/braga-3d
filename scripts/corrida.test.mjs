import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTracker, placeAt } from '../src/corrida/tracker.js';
import { CUES, BREATHS, WORDS, distanceAt, finishTime, splitsFor, timeAt } from '../src/corrida/plan.js';

const route = JSON.parse(readFileSync(new URL('../src/corrida/route.json', import.meta.url)));
const START = 1_000_000;

function noise(seed) {
  let state = seed;
  const next = () => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
  return () => (next() + next() + next() - 1.5) * 1.4;
}

function run({ minutes, everyS = 6, noiseM = 12, gap = null, seed = 7 }) {
  const splits = splitsFor(minutes);
  const tracker = createTracker({ points: route.points, stepM: route.step_m, startsAt: START });
  const random = noise(seed);
  let worst = 0;
  for (let t = everyS; t <= minutes * 60 + 60; t += everyS) {
    if (gap && t > gap[0] && t < gap[1]) continue;
    const truth = Math.min(tracker.length, distanceAt(splits, t));
    const [lat, lon] = route.points[Math.min(route.points.length - 1, Math.round(truth / route.step_m))];
    const result = tracker.accept({ t: START + t, lat: lat + (random() * noiseM) / 111_195, lon: lon + (random() * noiseM) / 83_200, acc: 10 });
    if (result === 'finished') break;
    worst = Math.max(worst, Math.abs(tracker.state.d - truth));
  }
  return { worst, state: tracker.state };
}

test('the tracker follows a run through every there-and-back leg', () => {
  for (const minutes of [42, 55, 75]) for (const seed of [3, 11, 29]) {
    const { worst, state } = run({ minutes, seed });
    assert.ok(worst < 90, `${minutes} min, seed ${seed}: ${worst.toFixed(0)} m off`);
    assert.ok(state.finished);
  }
});

test('the tracker finds the runner again after four silent minutes', () => {
  const { state } = run({ minutes: 55, gap: [1500, 1740] });
  assert.ok(state.finished);
});

test('points before the start, far away, old or vague are left out', () => {
  const tracker = createTracker({ points: route.points, stepM: route.step_m, startsAt: START });
  const [lat, lon] = route.points[2];
  assert.equal(tracker.accept({ t: START - 5, lat, lon }), 'early');
  assert.equal(tracker.accept({ t: START + 9, lat: 41.6, lon }), 'away');
  assert.equal(tracker.accept({ t: START + 9, lat, lon, acc: 500 }), 'vague');
  assert.equal(tracker.accept({ t: 'x', lat, lon }), 'broken');
  assert.equal(tracker.accept({ t: START + 9, lat, lon }), 'kept');
  assert.equal(tracker.accept({ t: START + 8, lat, lon }), 'old');
});

test('standing at the finish right after the start is not a finish', () => {
  const tracker = createTracker({ points: route.points, stepM: route.step_m, startsAt: START });
  const [lat, lon] = route.points.at(-1);
  tracker.accept({ t: START + 20, lat, lon });
  assert.equal(tracker.state.finished, false);
});

test('nothing is kept after the finish', () => {
  const { state } = run({ minutes: 50 });
  const tracker = createTracker({ points: route.points, stepM: route.step_m, startsAt: START, saved: state });
  const count = state.samples.length;
  assert.equal(tracker.accept({ t: START + 9000, lat: 41.55, lon: -8.42 }), 'finished');
  assert.equal(state.samples.length, count);
});

test('the place moves between samples and waits when the signal is gone', () => {
  const samples = [[START + 100, 300], [START + 200, 600]];
  assert.equal(placeAt(samples, START, START + 150), 450);
  assert.equal(placeAt(samples, START, START + 210), 630);
  assert.equal(placeAt(samples, START, START + 900), 720);
  assert.equal(placeAt([], START, START + 900), 0);
});

test('every plan ends on its own minute and distance and time agree', () => {
  for (const minutes of [45, 50, 55, 60, 70]) {
    const splits = splitsFor(minutes);
    assert.ok(Math.abs(finishTime(splits) - minutes * 60) < 1e-6);
    assert.ok(Math.abs(distanceAt(splits, timeAt(splits, 4321)) - 4321) < 1e-6);
  }
});

test('cues run in order and every text has three languages', () => {
  const full = (text) => ['pt', 'en', 'ru'].every((language) => text[language]?.length);
  CUES.forEach((cue, i) => {
    assert.ok(!i || cue.km > CUES[i - 1].km);
    assert.ok(typeof cue.place === 'string' ? cue.place : full(cue.place));
    assert.ok(full(cue.act) && full(cue.feel));
  });
  assert.ok(BREATHS.every(full));
  assert.ok(Object.values(WORDS).every(full));
});
