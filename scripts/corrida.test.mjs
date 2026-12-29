import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTracker, placeAt } from '../src/corrida/tracker.js';
import { createTrail, freshPoints, metresBetween, secondsPerKm, statusOf, walked, whereAt } from '../src/corrida/trail.js';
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

const BRAGA = [41.55, -8.42];
const north = (metres) => BRAGA[0] + metres / 111_195;
const fix = (t, metres, acc = 10) => ({ t, lat: north(metres), lon: BRAGA[1], acc });

test('the free trail keeps good points in order and refuses the rest', () => {
  const trail = createTrail();
  assert.equal(trail.accept(fix(100, 0)), 'kept');
  assert.equal(trail.accept(fix(100, 0)), 'old');
  assert.equal(trail.accept(fix(90, 0)), 'old');
  assert.equal(trail.accept(fix(110, 10, 200)), 'vague');
  assert.equal(trail.accept({ t: 110, lat: Number.NaN, lon: -8.42 }), 'broken');
  assert.equal(trail.accept({ t: 110, lat: 141.55, lon: -8.42 }), 'broken');
  assert.equal(trail.accept(fix(104, 4)), 'soon');
  assert.equal(trail.accept(fix(105, 5)), 'kept');
  assert.equal(trail.accept(fix(110, 10)), 'kept');
  assert.deepEqual(trail.state.points.map(([t]) => t), [100, 105, 110]);
});

test('a point is a jump one metre past 80 m plus 45 m for each second', () => {
  const near = createTrail();
  near.accept(fix(0, 0));
  assert.equal(near.accept(fix(10, 529)), 'kept');
  const far = createTrail();
  far.accept(fix(0, 0));
  assert.equal(far.accept(fix(10, 531)), 'jump');
  assert.equal(far.state.points.length, 1);
});

test('one false point is dropped and the trail goes on', () => {
  const trail = createTrail();
  trail.accept(fix(0, 0));
  assert.equal(trail.accept(fix(10, 11_000)), 'jump');
  assert.equal(trail.accept(fix(20, 20)), 'kept');
  assert.deepEqual(trail.state.points.map(([t]) => t), [0, 20]);
});

test('a false point that was kept blocks only one true point', () => {
  const trail = createTrail();
  assert.equal(trail.accept(fix(0, 11_000)), 'kept');
  assert.equal(trail.accept(fix(10, 0)), 'jump');
  assert.equal(trail.accept(fix(20, 10)), 'kept');
  assert.deepEqual(trail.state.points.map(([t]) => t), [10, 20]);
});

test('a false point inside a long trail costs only itself', () => {
  const trail = createTrail();
  for (let i = 0; i < 60; i++) trail.accept(fix(i * 10, i * 15));
  assert.equal(trail.accept(fix(650, 59 * 15 + 2000)), 'kept');
  assert.equal(trail.accept(fix(655, 980)), 'jump');
  assert.equal(trail.accept(fix(660, 990)), 'kept');
  assert.equal(trail.state.points.length, 62);
  assert.deepEqual(trail.state.points.slice(-3).map(([t]) => t), [590, 655, 660]);
});

test('a pause longer than 15 minutes starts a new trail', () => {
  const trail = createTrail();
  trail.accept(fix(0, 0));
  trail.accept(fix(10, 10));
  assert.equal(trail.accept(fix(900, 20)), 'kept');
  assert.equal(trail.state.points.length, 3);
  assert.equal(trail.accept(fix(1801, 90_000)), 'kept');
  assert.deepEqual(trail.state.points.map(([t]) => t), [1801]);
});

test('the free trail keeps only the newest 720 points', () => {
  const trail = createTrail();
  for (let i = 0; i < 721; i++) trail.accept(fix(i * 5, i));
  assert.equal(trail.state.points.length, 720);
  assert.equal(trail.state.points[0][0], 5);
  for (let i = 721; i < 800; i++) trail.accept(fix(i * 5, i));
  assert.equal(trail.state.points.length, 720);
  assert.equal(trail.state.points.at(-1)[0], 799 * 5);
  assert.equal(trail.state.points[0][0], 80 * 5);
});

test('a saved free trail goes on where it stopped, and clear empties it', () => {
  const first = createTrail();
  first.accept(fix(100, 0));
  const second = createTrail({ saved: JSON.parse(JSON.stringify(first.state)) });
  assert.equal(second.accept(fix(100, 0)), 'old');
  assert.equal(second.accept(fix(105, 5)), 'kept');
  second.clear();
  assert.deepEqual(second.state, { points: [], doubt: null });
  assert.equal(second.accept(fix(50, 0)), 'kept');
});

test('freshPoints drops future, day-old and broken points and sorts the rest', () => {
  const now = 1_000_000;
  const points = [{ t: now - 5 }, { t: now + 60 }, { t: now + 61 }, { t: now - 86_400 }, { t: now - 86_399 }, null, { t: 'x' }, {}];
  assert.deepEqual(freshPoints(points, now).map(({ t }) => t), [now - 86_399, now - 5, now + 60]);
  assert.deepEqual(freshPoints([], now), []);
  assert.deepEqual(freshPoints([{ t: now - 16 }, { t: now - 15 }, { t: now + 1 }], now + 2, now).map(({ t }) => t), [now - 15, now + 1]);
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

test('walked adds the metres along the trail, and longitude is narrower than latitude', () => {
  const metres = walked([[0, 41.55, -8.42], [10, 41.551, -8.42], [20, 41.552, -8.42]]);
  assert.ok(Math.abs(metres - 222.39) < 0.5, String(metres));
  assert.equal(walked([]), 0);
  const east = metresBetween([0, 41.55, -8.42], [0, 41.55, -8.419]);
  assert.ok(Math.abs(east - 111.195 * Math.cos((41.55 * Math.PI) / 180)) < 0.01, String(east));
});

test('pace covers the last minute and is empty when slow or short of points', () => {
  const running = [[0, north(0), -8.42], [30, north(100), -8.42], [60, north(200), -8.42]];
  assert.ok(Math.abs(secondsPerKm(running, 60) - 300) < 1);
  assert.ok(Math.abs(secondsPerKm([[-100, north(0), -8.42], ...running.slice(1)], 60) - 300) < 1);
  assert.equal(secondsPerKm(running, 20), null);
  assert.equal(secondsPerKm([[0, north(0), -8.42], [60, north(20), -8.42]], 60), null);
  assert.equal(secondsPerKm([], 60), null);
});

test('the status follows the link, the network, the points and the map, in that order', () => {
  const live = { hasReply: true, isMissing: false, hasFailed: false, hasPoints: true, isInside: true, heardAgo: 10 };
  assert.equal(statusOf({ ...live, hasReply: false, isMissing: true, hasFailed: true }), 'missing');
  assert.equal(statusOf({ ...live, hasReply: false, hasFailed: true }), 'offline');
  assert.equal(statusOf({ ...live, hasReply: false }), 'loading');
  assert.equal(statusOf({ ...live, hasFailed: true }), 'offline');
  assert.equal(statusOf({ ...live, hasPoints: false, isInside: false }), 'waiting');
  assert.equal(statusOf({ ...live, isInside: false }), 'freeOutside');
  assert.equal(statusOf({ ...live, heardAgo: 90 }), 'freeMoving');
  assert.equal(statusOf({ ...live, heardAgo: 91 }), 'freeQuiet');
  assert.equal(statusOf(live), 'freeMoving');
});

test('every free-mode line exists in three languages with its blanks', () => {
  const blanks = { follow: [], freeMoving: ['{time}'], freeQuiet: ['{time}'], freeOutside: ['{name}'] };
  for (const [name, wanted] of Object.entries(blanks)) {
    for (const language of ['pt', 'en', 'ru']) {
      assert.ok(WORDS[name][language], `${name} ${language}`);
      for (const blank of wanted) assert.ok(WORDS[name][language].includes(blank), `${name} ${language} ${blank}`);
    }
  }
});
