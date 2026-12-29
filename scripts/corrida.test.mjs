import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTracker, placeAt } from '../src/corrida/tracker.js';
import { createTrail, walked, whereAt } from '../src/corrida/trail.js';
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
  for (const minutes of [55, 70]) {
    const { worst, state } = run({ minutes, gap: [1500, 1740] });
    assert.ok(worst < 120, `${minutes} min: ${worst.toFixed(0)} m off`);
    assert.ok(state.finished);
  }
});

test('the finish time is right and the distance never goes back', () => {
  for (const minutes of [45, 55, 70]) for (const everyS of [6, 30, 60]) {
    const { samples } = run({ minutes, everyS }).state;
    assert.ok(Math.abs(samples.at(-1)[0] - START - minutes * 60) <= 45, `${minutes} min, every ${everyS} s`);
    assert.ok(samples.every(([t, d], i) => !i || (t >= samples[i - 1][0] && d >= samples[i - 1][1])));
  }
});

function trackerAt(metres, t) {
  const saved = { t: START + t, d: metres, finished: false, samples: [[START + t, metres]] };
  return createTracker({ points: route.points, stepM: route.step_m, startsAt: START, saved });
}
const placeOf = (metres) => { const [lat, lon] = route.points[Math.round(metres / route.step_m)]; return { lat, lon }; };

test('one wrong point on the finish line does not end the run', () => {
  const tracker = trackerAt(9750, 3200);
  assert.equal(tracker.accept({ t: START + 3230, ...placeOf(10_000) }), 'arrived');
  assert.equal(tracker.accept({ t: START + 3240, ...placeOf(9870) }), 'kept');
  assert.equal(tracker.state.finished, false);
  assert.ok(tracker.state.d < 9950);
});

test('a point sent twice or followed at once by another wrong point does not end the run', () => {
  const tracker = trackerAt(9750, 3200);
  const wrong = { t: START + 3230, ...placeOf(10_000) };
  for (const point of [wrong, wrong, { t: START + 3238, lat: 41.6, lon: -8.42 }]) assert.equal(tracker.accept(point), 'arrived');
  assert.equal(tracker.settle(START + 3300), false);
  assert.equal(tracker.accept({ t: START + 3246, ...placeOf(9890) }), 'kept');
});

test('the run ends when the runner leaves the finish, stops there or the phone goes silent', () => {
  for (const end of [(tracker) => tracker.settle(START + 3500),(tracker) => tracker.accept({ t: START + 3300, lat: 41.6, lon: -8.42 }), (tracker) => tracker.stop()]) {
    const tracker = trackerAt(9900, 3200);
    tracker.accept({ t: START + 3235, ...placeOf(10_000) });
    end(tracker);
    assert.ok(tracker.state.finished);
    assert.equal(tracker.state.d, tracker.length);
  }
});

test('a stop on the course keeps the place where it happened', () => {
  const tracker = trackerAt(4000, 1300);
  tracker.stop();
  assert.ok(tracker.state.finished);
  assert.equal(tracker.state.d, 4000);
});

test('the tracker keeps no coordinates', () => {
  const { state } = run({ minutes: 55 });
  assert.deepEqual(Object.keys(state).sort(), ['arrived', 'd', 'finished', 'samples', 't']);
  assert.ok(!/41\.5|-8\.4/.test(JSON.stringify(state)));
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

test('standing at the finish too soon is not a finish, even after a long silence', () => {
  const tracker = createTracker({ points: route.points, stepM: route.step_m, startsAt: START });
  for (const t of [20, 1470, 1480, 1490]) tracker.accept({ t: START + t, ...placeOf(tracker.length) });
  assert.equal(tracker.state.finished, false);
  assert.ok(!tracker.state.arrived);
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

test('the free trail keeps good points in order and refuses the rest', () => {
  const trail = createTrail();
  assert.equal(trail.accept({ t: 100, lat: 41.55, lon: -8.42, acc: 10 }), 'kept');
  assert.equal(trail.accept({ t: 100, lat: 41.55, lon: -8.42, acc: 10 }), 'old');
  assert.equal(trail.accept({ t: 90, lat: 41.55, lon: -8.42, acc: 10 }), 'old');
  assert.equal(trail.accept({ t: 110, lat: 41.5501, lon: -8.42, acc: 200 }), 'vague');
  assert.equal(trail.accept({ t: 110, lat: Number.NaN, lon: -8.42 }), 'broken');
  assert.equal(trail.accept({ t: 110, lat: 141.55, lon: -8.42 }), 'broken');
  assert.equal(trail.accept({ t: 110, lat: 41.65, lon: -8.42, acc: 10 }), 'jump');
  assert.equal(trail.accept({ t: 110, lat: 41.5501, lon: -8.42, acc: 10 }), 'kept');
  assert.deepEqual(trail.state.points, [[100, 41.55, -8.42], [110, 41.5501, -8.42]]);
});

test('the free trail recovers after one false point when time passes', () => {
  const trail = createTrail();
  trail.accept({ t: 0, lat: 41.65, lon: -8.42, acc: 10 });
  assert.equal(trail.accept({ t: 10, lat: 41.55, lon: -8.42, acc: 10 }), 'jump');
  assert.equal(trail.accept({ t: 600, lat: 41.55, lon: -8.42, acc: 10 }), 'kept');
});

test('the free trail keeps only the newest 720 points', () => {
  const trail = createTrail();
  for (let i = 0; i < 800; i++) trail.accept({ t: i * 5, lat: 41.55 + i * 1e-5, lon: -8.42, acc: 5 });
  assert.equal(trail.state.points.length, 720);
  assert.equal(trail.state.points.at(-1)[0], 799 * 5);
  assert.equal(trail.state.points[0][0], 80 * 5);
});

test('a saved free trail goes on where it stopped', () => {
  const first = createTrail();
  first.accept({ t: 100, lat: 41.55, lon: -8.42, acc: 10 });
  const second = createTrail({ saved: JSON.parse(JSON.stringify(first.state)) });
  assert.equal(second.accept({ t: 100, lat: 41.55, lon: -8.42, acc: 10 }), 'old');
  assert.equal(second.accept({ t: 105, lat: 41.55001, lon: -8.42, acc: 10 }), 'kept');
});

test('whereAt moves between points and holds at both ends', () => {
  const points = [[100, 41.55, -8.42], [110, 41.551, -8.421]];
  assert.equal(whereAt([], 100), null);
  assert.deepEqual(whereAt(points, 50), { lat: 41.55, lon: -8.42 });
  assert.deepEqual(whereAt(points, 500), { lat: 41.551, lon: -8.421 });
  const middle = whereAt(points, 105);
  assert.ok(Math.abs(middle.lat - 41.5505) < 1e-9);
  assert.ok(Math.abs(middle.lon + 8.4205) < 1e-9);
});

test('walked adds the metres along the trail', () => {
  const metres = walked([[0, 41.55, -8.42], [10, 41.551, -8.42], [20, 41.552, -8.42]]);
  assert.ok(Math.abs(metres - 222.39) < 0.5, String(metres));
  assert.equal(walked([]), 0);
});

test('every free-mode line exists in three languages', () => {
  for (const name of ['follow', 'freeMoving', 'freeQuiet', 'freeOutside']) for (const language of ['pt', 'en', 'ru']) assert.ok(WORDS[name][language], `${name} ${language}`);
});
