import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHIMES, CHIMES_END_S, chimeAt, clockShift, countdown, createRaisins, flashAt, FULL_MOUTH_S, GAME, GOOD_POINTS, GOOD_S, MOST_POINTS, noticeAt, PERFECT_S, showYear, sinceMidnight, SKY_FROM_S, skyProgramme, wholeShow } from '../src/midnight-core.js';
import { digitPoints, shellPoints } from '../src/midnight-sky.js';
import { isScore, LEAGUE, medalOf } from '../src/scores-core.js';

const DOC = JSON.parse(readFileSync(new URL('../data/rodovia.json', import.meta.url), 'utf8'));

test('midnight is the one of Lisbon, before and after the turn of the year', () => {
  assert.equal(showYear(Date.parse('2026-12-27T10:00Z')), 2027);
  assert.equal(sinceMidnight(Date.parse('2026-12-31T23:59:50Z')), -10);
  assert.equal(sinceMidnight(Date.parse('2027-01-01T00:00:05Z')), 5);
  assert.equal(showYear(Date.parse('2027-01-10T10:00Z')), 2027);
  assert.equal(sinceMidnight(Date.parse('2027-12-31T23:59:59Z')), -1);
});

test('the countdown shows days and a clock', () => {
  assert.deepEqual(countdown(4 * 86400 + 3 * 3600 + 62), { days: 4, clock: '03:01:02' });
  assert.deepEqual(countdown(0.4), { days: 0, clock: '00:00:01' });
  assert.deepEqual(countdown(-5), { days: 0, clock: '00:00:00' });
});

test('a wrong device clock is set right, a good one is left alone', () => {
  const at = Date.parse('2026-12-31T12:00:00Z');
  assert.equal(clockShift(at, at + 200, 'Thu, 31 Dec 2026 12:00:00 GMT'), 0);
  assert.equal(clockShift(at, at + 200, 'Thu, 31 Dec 2026 12:01:00 GMT'), 60400);
  assert.equal(clockShift(at, at + 200, null), 0);
  assert.equal(clockShift(at, at + 200, 'nonsense'), 0);
  assert.equal(clockShift(at, at + 3600, 'Thu, 31 Dec 2026 12:00:03 GMT'), 0);
});

test('each notice comes at its own moment only', () => {
  const heard = [];
  for (let time = -700; time < 60; time++) if (noticeAt(time) && heard.at(-1)?.notice !== noticeAt(time)) heard.push({ time, notice: noticeAt(time) });
  assert.deepEqual(heard, [{ time: -600, notice: 600 }, { time: -60, notice: 60 }]);
  assert.equal(noticeAt(-300), null);
  assert.equal(noticeAt(-30), null);
});

test('twelve raisins on the chimes give every point', () => {
  const raisins = createRaisins();
  for (let n = 0; n < CHIMES; n++) assert.deepEqual(raisins.press(chimeAt(n) + PERFECT_S / 2), { did: 'perfect', index: n });
  assert.equal(raisins.state.points, MOST_POINTS);
  assert.equal(raisins.count(), CHIMES);
  assert.equal(medalOf(GAME, MOST_POINTS), 'gold');
});

test('a tap near the chime is good, one between chimes fills the mouth', () => {
  const raisins = createRaisins();
  assert.equal(raisins.press(chimeAt(1) - GOOD_S + 0.01).did, 'good');
  assert.equal(raisins.press(chimeAt(1)).did, 'early');
  assert.equal(raisins.press(chimeAt(1) + FULL_MOUTH_S / 2).did, 'full');
  assert.equal(raisins.press(chimeAt(2)).did, 'perfect');
  assert.equal(raisins.state.points, GOOD_POINTS + 100);
});

test('tapping without a break never earns a medal of gold', () => {
  for (const every of [0.05, 0.1, 0.2, 0.33, 0.5, 0.7]) {
    const raisins = createRaisins();
    for (let time = -1; time < CHIMES_END_S; time += every) raisins.press(time);
    assert.ok(raisins.state.points < LEAGUE[GAME].levels[2], `${every}: ${raisins.state.points}`);
  }
});

test('every score of the game fits the table', () => {
  assert.equal(LEAGUE[GAME].to, MOST_POINTS);
  assert.ok(isScore(GAME, GOOD_POINTS));
  assert.ok(isScore(GAME, MOST_POINTS));
});

test('everyone gets the same sky in one year, and another one in the next', () => {
  assert.deepEqual(wholeShow(2027), wholeShow(2027));
  assert.notDeepEqual(wholeShow(2027).shells, wholeShow(2028).shells);
  const settings = { sparks: 20, tails: 1, seed: 2027 };
  assert.deepEqual(shellPoints(wholeShow(2027).shells, settings), shellPoints(wholeShow(2027).shells, settings));
});

test('more raisins make a longer sky, and the year is always written', () => {
  const none = skyProgramme(2027, 0), all = skyProgramme(2027, 1);
  assert.ok(none.endS < all.endS);
  assert.ok(none.shells.length < all.shells.length);
  for (const { shells, endS } of [none, all]) {
    assert.equal(shells.filter(({ kind, text }) => kind === 'year' && text === '2027').length, 1);
    assert.ok(shells.every(({ at }) => at >= SKY_FROM_S && at < endS));
  }
});

test('the sky stays inside its budget of points', () => {
  const { shells } = wholeShow(2027);
  assert.ok(shellPoints(shells, { sparks: 160, tails: 5, seed: 1 }).length < 80000);
  assert.ok(shellPoints(shells, { sparks: 70, tails: 3, seed: 1 }).length < 25000);
});

test('the sky never flashes more than three times in a second', () => {
  for (let year = 2027; year < 2060; year++) {
    const at = [...new Set(wholeShow(year).shells.map((shell) => shell.at))].sort((a, b) => a - b);
    for (let n = 0; n + 3 < at.length; n++) assert.ok(at[n + 3] - at[n] >= 1, `${year}: ${at[n]}`);
  }
});

test('a burst lights the square softly and then goes out', () => {
  const shells = [{ at: 1, colour: 0xff0000, size: 38 }];
  assert.deepEqual(flashAt(shells, 0.9), [0, 0, 0]);
  const [red, green] = flashAt(shells, 1.1);
  assert.ok(red > 0.2 && red <= 0.55 && green === 0);
  assert.deepEqual(flashAt(shells, 3), [0, 0, 0]);
});

test('the year reads from left to right and sits in the middle', () => {
  const xs = digitPoints('2027').map(([x]) => x);
  assert.ok(Math.abs(Math.min(...xs) + Math.max(...xs)) < 0.01);
  for (const year of ['2028', '2034', '2056', '2019']) assert.ok(digitPoints(year).length > 40);
});

test('the texts have twelve wishes in three languages', () => {
  assert.equal(DOC.midnight.wishes.length, CHIMES);
  const lines = Object.values(DOC.midnight).flat();
  for (const line of lines) for (const language of ['pt', 'en', 'ru']) assert.ok(line[language]?.length > 1);
  assert.ok(DOC.boards.names[GAME]);
});
