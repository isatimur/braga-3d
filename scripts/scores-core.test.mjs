import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GOALS_TO_WIN, SHOTS } from '../src/rodovia-play-core.js';
import { CLAPS, CLAPS_TO_WIN } from '../src/locals-core.js';
import { LINE_TO_WIN } from '../src/skate-core.js';
import { boardOf, emptyScores, isName, isScore, LEAGUE, medalOf, openScores, ratingOf, readDuel, readScores, ROWS, SCORES_KEY, writeDuel } from '../src/scores-core.js';

const TODAY = 20261223;
const YESTERDAY = 20261222;
const FOX = 'Raposa Verde 12';
const OWL = 'Coruja Azul 40';
function storageOf(first = {}) {
  const kept = new Map(Object.entries(first));
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
}
const open = ({ kept = storageOf(), day = TODAY, ...others } = {}) => openScores({ storage: () => kept, today: () => day, random: (n) => new Uint8Array(n), ...others });

test('the levels of every game go up and stay inside the limits of the game', () => {
  for (const [id, { levels, lowWins }] of Object.entries(LEAGUE)) {
    assert.equal(levels.length, 3, id);
    for (const level of levels) assert.ok(isScore(id, level), `${id} ${level}`);
    const [bronze, silver, gold] = levels;
    assert.ok(lowWins ? bronze > silver && silver > gold : bronze < silver && silver < gold, id);
  }
});

test('bronze is what the game itself calls a win, and gold is possible', () => {
  assert.equal(LEAGUE.penalty.levels[0], GOALS_TO_WIN);
  assert.equal(LEAGUE.penalty.levels[2], SHOTS);
  assert.equal(LEAGUE.claps.levels[0], CLAPS_TO_WIN);
  assert.equal(LEAGUE.claps.levels[2], CLAPS);
  assert.equal(LEAGUE.skate.levels[0], LINE_TO_WIN);
  const people = JSON.parse(readFileSync(new URL('../data/locals.json', import.meta.url), 'utf8')).people;
  assert.equal(LEAGUE.keepups.levels[0], people.find((p) => p.play.kind === 'keepups').play.goal);
});

test('the rating goes from 0 to 100 and never falls when the result gets better', () => {
  assert.equal(ratingOf('skate', null), 0);
  assert.equal(ratingOf('skate', 1500), 40);
  assert.equal(ratingOf('skate', 3000), 70);
  assert.equal(ratingOf('skate', 4500), 85);
  assert.equal(ratingOf('skate', 90000), 100);
  assert.equal(ratingOf('climb', 25), 40);
  assert.equal(ratingOf('climb', 50), 20);
  assert.equal(ratingOf('climb', 9.5), 100);
  let last = 0;
  for (let s = 90; s >= 5; s -= 0.1) {
    const now = ratingOf('climb', s);
    assert.ok(now >= last, `${s}`);
    last = now;
  }
});

test('the medal and the rating agree', () => {
  assert.equal(medalOf('penalty', null), null);
  assert.equal(medalOf('penalty', 2), null);
  assert.equal(medalOf('penalty', 3), 'bronze');
  assert.equal(medalOf('climb', 15), 'silver');
  assert.equal(medalOf('climb', 10), 'gold');
  for (const id of Object.keys(LEAGUE)) for (let n = 1; n < 70; n++) assert.equal(medalOf(id, n) !== null, ratingOf(id, n) >= 40, `${id} ${n}`);
});

test('the table puts the best result first and gives equal results the same place', () => {
  const save = { ...emptyScores(), runs: { penalty: [{ n: 4, ymd: TODAY }, { n: 2, ymd: TODAY }] }, rivals: { penalty: [{ n: 4, ymd: TODAY, name: FOX }, { n: 5, ymd: YESTERDAY, name: OWL }] } };
  const { rows, mine } = boardOf('penalty', save, { today: TODAY });
  assert.deepEqual(rows.map((r) => [r.place, r.n]), [[1, 5], [2, 4], [2, 4]]);
  assert.equal(mine.place, 2);
});

test('five own runs do not push a slower challenger out of the table', () => {
  const save = { ...emptyScores(), runs: { skate: [900, 800, 700, 600, 500].map((n) => ({ n, ymd: TODAY })) }, rivals: { skate: [{ n: 100, ymd: TODAY, name: FOX }] } };
  assert.deepEqual(boardOf('skate', save, { today: TODAY }).rows.map((r) => [r.place, r.n, r.name]), [[1, 900, null], [2, 100, FOX]]);
});

test('a climb that began yesterday does not enter the table of today', () => {
  const scores = open();
  assert.equal(scores.add('climb', 12, YESTERDAY), null);
  assert.deepEqual(scores.board('climb').rows, []);
  assert.equal(scores.add('climb', 12, TODAY).mine.n, 12);
});

test('the player is always in the table, even behind five friends', () => {
  const names = ['Lince Azul 10', 'Lince Azul 11', 'Lince Azul 12', 'Lince Azul 13', 'Lince Azul 14', 'Lince Azul 15'];
  const save = { ...emptyScores(), runs: { skate: [{ n: 100, ymd: TODAY }] }, rivals: { skate: names.map((name, i) => ({ n: 2000 + i, ymd: TODAY, name })) } };
  const { rows } = boardOf('skate', save, { today: TODAY });
  assert.equal(rows.length, ROWS);
  assert.deepEqual([rows.at(-1).name, rows.at(-1).place], [null, 7]);
});

test('the climb compares only runs on the route of today, and the rating keeps the old best', () => {
  const save = { ...emptyScores(), runs: { climb: [{ n: 9, ymd: YESTERDAY }] }, rivals: { climb: [{ n: 8, ymd: YESTERDAY, name: FOX }] } };
  const board = boardOf('climb', save, { today: TODAY, older: 14 });
  assert.deepEqual(board.rows, []);
  assert.equal(board.mine, null);
  assert.deepEqual([board.best, board.medal], [9, 'gold']);
});

test('a record from before the tables is in the table without a day', () => {
  const board = boardOf('skate', { ...emptyScores(), runs: { skate: [{ n: 800, ymd: TODAY }] } }, { today: TODAY, older: 2000 });
  assert.deepEqual(board.rows.map((r) => [r.n, r.ymd]), [[2000, null], [800, TODAY]]);
  const passed = boardOf('skate', { ...emptyScores(), runs: { skate: [{ n: 2000, ymd: TODAY }] } }, { today: TODAY, older: 2000 });
  assert.equal(passed.rows.length, 1);
});

test('the store keeps the five best runs and refuses impossible results', () => {
  const kept = storageOf();
  const scores = open({ kept });
  for (const n of [100, 700, 300, 500, 200, 600, 400]) scores.add('skate', n);
  assert.deepEqual(open({ kept }).board('skate').rows.map((r) => r.n), [700, 600, 500, 400, 300]);
  assert.equal(scores.add('penalty', 6), null);
  assert.equal(scores.add('penalty', 0), null);
  assert.equal(scores.add('penalty', 2.5), null);
  assert.equal(scores.add('climb', 0.4), null);
  assert.equal(scores.add('chess', 5), null);
  assert.equal(scores.add('climb', 12.4).mine.place, 1);
});

test('a day later the climb table is empty again', () => {
  const kept = storageOf();
  open({ kept, day: YESTERDAY }).add('climb', 12);
  const scores = open({ kept });
  assert.deepEqual(scores.board('climb').rows, []);
  scores.add('climb', 20);
  assert.deepEqual(scores.board('climb').rows.map((r) => r.n), [20]);
});

test('a challenge survives the link and brings the friend into the table', () => {
  const sender = open();
  const duel = { id: 'climb', n: 12.4, ymd: TODAY, name: sender.name() };
  const got = readDuel(new URLSearchParams(`duel=${writeDuel(duel)}`).get('duel'));
  assert.deepEqual(got, duel);
  const receiver = open({ random: (n) => new Uint8Array(n).fill(3) });
  receiver.add('climb', 14);
  assert.equal(receiver.meet(got), 'new');
  assert.deepEqual(receiver.board('climb').rows.map((r) => [r.place, r.name]), [[1, duel.name], [2, null]]);
  receiver.meet({ ...got, n: 20 });
  assert.equal(receiver.board('climb').rows[0].n, 12.4);
  receiver.meet({ ...got, n: 11 });
  assert.deepEqual(receiver.board('climb').rows.map((r) => r.n), [11, 14]);
});

test('an own link and a climb of another day do not enter the table', () => {
  const scores = open();
  const name = scores.name();
  assert.equal(scores.name(), name);
  assert.equal(scores.meet({ id: 'skate', n: 900, ymd: TODAY, name }), 'own');
  assert.equal(scores.meet({ id: 'climb', n: 9, ymd: YESTERDAY, name: FOX }), 'late');
  assert.equal(scores.meet({ id: 'skate', n: 900, ymd: YESTERDAY, name: FOX }), 'new');
  assert.equal(scores.board('climb').rows.length, 0);
});

test('a broken or invented link is refused', () => {
  const good = writeDuel({ id: 'skate', n: 900, ymd: TODAY, name: FOX });
  assert.ok(readDuel(good));
  const bad = [null, '', 'skate', `${good}_1`, good.replace('900', '9e9'), good.replace('900', '-5'), good.replace('900', ''), good.replace('skate', 'constructor'),
    good.replace('skate', '__proto__'), good.replace(`${TODAY}`, '1'), good.replace('_12', '_<b>'), good.replace('_12', '_7'), `skate_900_${TODAY}_99_1_12`, `skate_900_${TODAY}_length_1_12`];
  for (const raw of bad) assert.equal(readDuel(raw), null, String(raw));
  assert.equal(isName('Raposa Verde 12 <b>'), false);
});

test('a damaged save opens as an empty table', () => {
  for (const raw of [null, 'x', '[]', '{"v":2}', '{"v":1,"runs":[],"rivals":7,"name":"<b>"}']) assert.deepEqual(readScores(raw), emptyScores());
  const mixed = readScores(JSON.stringify({ v: 1, name: FOX, runs: { skate: [{ n: 'a', ymd: TODAY }, { n: 50, ymd: TODAY, extra: 1 }] }, rivals: { skate: [{ n: 60, ymd: TODAY, name: 'Ana' }] } }));
  assert.deepEqual(mixed, { v: 1, name: FOX, runs: { skate: [{ n: 50, ymd: TODAY }] }, rivals: {} });
});

test('with blocked storage the results stay for the visit', () => {
  const scores = open({ storage: () => { throw new Error('blocked'); } });
  scores.add('skate', 900);
  scores.add('skate', 1200);
  assert.deepEqual(scores.board('skate').rows.map((r) => r.n), [1200, 900]);
  assert.ok(isName(scores.name()));
  const full = open({ kept: { getItem: () => JSON.stringify({ v: 1, runs: { skate: [{ n: 10, ymd: TODAY }] } }), setItem() { throw new Error(SCORES_KEY); } } });
  full.add('skate', 20);
  assert.deepEqual(full.board('skate').rows.map((r) => r.n), [20, 10]);
});
