import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createLeague, createDesk, isKey, JOINS_A_DAY, MESSAGES_AT_ONCE, placeOf, playerId, RECORDS_A_DAY, TOP } from '../scores-worker/src/league.js';
import { createClimb, dailyRoute, holdLinks, readHolds } from '../src/rodovia-play-core.js';
import { isName } from '../src/scores-core.js';
import { createClimbJudge } from '../worker/src/climb-judge.js';

const holdRows = JSON.parse(readFileSync(new URL('../assets/rodovia/holds.json', import.meta.url), 'utf8'));
const NOON = Date.UTC(2026, 11, 23, 12);
const DAY = 86_400_000;
const FOX = 'Raposa Verde 12';
const from = (place, network = place) => ({ place, network });
const ONE = from('one'), OTHER = from('other');

function open() {
  const db = new DatabaseSync(':memory:');
  const clock = { now: NOON };
  let seed = 7;
  const random = (n) => Uint8Array.from({ length: n }, () => (seed = (seed * 16807) % 2147483647) % 256);
  const sql = (query, ...values) => db.prepare(query).all(...values);
  const league = createLeague({ sql, judge: createClimbJudge(holdRows), now: () => clock.now, random });
  return { league, clock, sql };
}
function climbToday(ymd, waitS = 0.8) {
  const holds = readHolds(holdRows), links = holdLinks(holds);
  const route = dailyRoute(holds, links, ymd);
  const climb = createClimb(holds, links, route);
  for (const id of route.path.slice(1)) {
    for (let s = 0; s < waitS + 0.42; s += 1 / 60) climb.step(1 / 60);
    assert.ok(climb.move(id));
  }
  while (!climb.state.over) climb.step(1 / 60);
  assert.equal(climb.state.over, 'top');
  return { trail: climb.state.trail, n: +climb.state.time.toFixed(1) };
}

test('a better result replaces the old one, a worse one does not', () => {
  const { league } = open();
  const first = league.score('a', { game: 'skate', n: 900, name: FOX });
  assert.deepEqual([first.name, first.place, first.record], [FOX, 1, true]);
  assert.equal(league.score('a', { game: 'skate', n: 700 }).record, false);
  assert.equal(league.score('a', { game: 'skate', n: 1200 }).n, 1200);
  league.score('b', { game: 'skate', n: 1000 });
  assert.deepEqual(league.board('skate').rows.map((r) => [r.place, r.n]), [[1, 1200], [2, 1000]]);
  assert.equal(league.standing('skate', 'b').place, 2);
});

test('equal results share a place, and the table shows ten of all the players', () => {
  const { league } = open();
  for (let i = 0; i < 14; i++) league.score(`p${i}`, { game: 'penalty', n: i < 3 ? 5 : 3 });
  const board = league.board('penalty');
  assert.equal(board.rows.length, TOP);
  assert.equal(board.players, 14);
  assert.deepEqual(board.rows.slice(0, 4).map((r) => r.place), [1, 1, 1, 4]);
  assert.equal(league.standing('penalty', 'p13').place, 4);
});

test('every player gets an own name, also when two ask for the same', () => {
  const { league } = open();
  league.score('a', { game: 'claps', n: 5, name: FOX });
  const other = league.score('b', { game: 'claps', n: 6, name: FOX }).name;
  assert.notEqual(other, FOX);
  assert.ok(isName(other));
  assert.ok(isName(league.score('c', { game: 'claps', n: 6, name: '<b>rude</b>' }).name));
});

test('impossible results do not enter and leave no player behind', () => {
  const { league, sql } = open();
  for (const run of [{ game: 'skate', n: -1 }, { game: 'skate', n: '900' }, { game: 'skate', n: 1.5 }, { game: 'penalty', n: 6 }, { game: 'crux-easy', n: 4000 }, { game: 'aneis', n: 30 }, { game: 'aneis', n: 3601 }, { game: 'chess', n: 1 }, { game: 'toString', n: 1 }, {}]) assert.ok(league.score('a', run).refused, JSON.stringify(run));
  assert.equal(sql('SELECT COUNT(*) AS n FROM players')[0].n, 0);
});

test('the server climbs the route again and takes its own time', () => {
  const { league } = open();
  const ymd = league.today();
  const { trail, n } = climbToday(ymd);
  const kept = league.score('a', { game: 'climb', n: 2.1, ymd, trail });
  assert.equal(kept.place, 1);
  assert.ok(Math.abs(kept.n - n) <= 0.1, `${kept.n} for ${n}`);
  const quick = trail.map(([s, id]) => [s / 10, id]);
  const short = [trail[0], trail.at(-1)];
  for (const bad of [quick, short, trail.slice(0, -1), [], null, [[0, 1]], [...trail, trail.at(-1)], trail.map(([, id]) => ['1', id])]) assert.equal(league.score('b', { game: 'climb', n: 9, ymd, trail: bad }).refused, 'score');
  assert.equal(league.score('b', { game: 'climb', n: 9, ymd: ymd - 1, trail }).refused, 'score');
});

test('a new day clears the climb and keeps the other tables', () => {
  const { league, clock, sql } = open();
  const ymd = league.today();
  league.score('a', { game: 'climb', ymd, trail: climbToday(ymd).trail });
  league.score('a', { game: 'skate', n: 900 });
  clock.now += DAY;
  const boards = league.boards();
  assert.equal(boards.climb.rows.length, 0);
  assert.equal(boards.skate.rows.length, 1);
  assert.equal(sql("SELECT COUNT(*) AS n FROM runs WHERE game = 'climb'")[0].n, 0);
});

test('a player who stays away for a year is forgotten, an active one is not', () => {
  const { league, clock } = open();
  league.score('gone', { game: 'skate', n: 900 });
  league.score('here', { game: 'skate', n: 800 });
  clock.now += 200 * DAY;
  league.score('here', { game: 'skate', n: 10 });
  clock.now += 170 * DAY;
  assert.deepEqual(league.boards().skate.rows.map((r) => r.n), [800]);
  assert.equal(league.nameOf('gone'), null);
});

test('forget removes the player and every result', () => {
  const { league, sql } = open();
  const { name } = league.score('a', { game: 'skate', n: 900 });
  league.score('a', { game: 'claps', n: 8 });
  const changes = league.forget('a').sort((a, b) => a.game.localeCompare(b.game));
  assert.deepEqual(changes, [{ game: 'claps', by: name, old: 8, n: null, place: null }, { game: 'skate', by: name, old: 900, n: null, place: null }]);
  assert.equal(sql('SELECT (SELECT COUNT(*) FROM runs) + (SELECT COUNT(*) FROM players) AS n')[0].n, 0);
  assert.equal(league.board('skate').players, 0);
});

test('a player removed by the owner cannot come back with the same key', () => {
  const { league } = open();
  const { name } = league.score('a', { game: 'skate', n: 900 });
  assert.equal(league.ban('Coruja Azul 40'), null);
  assert.deepEqual(league.ban(name).map((change) => change.game), ['skate']);
  assert.equal(league.score('a', { game: 'skate', n: 900 }).refused, 'full');
  assert.equal(league.board('skate').players, 0);
});

test('a flood of new players stops at the limit of the day', () => {
  const { league, clock } = open();
  for (let i = 0; i < JOINS_A_DAY.city; i++) assert.ok(!league.score(`p${i}`, { game: 'skate', n: 1 + i }, from(`net${i % 50}`)).refused);
  assert.equal(league.score('late', { game: 'skate', n: 9000 }, OTHER).refused, 'full');
  assert.equal(league.score('p1', { game: 'skate', n: 9000 }, from('net1')).place, 1);
  clock.now += DAY;
  assert.equal(league.score('late', { game: 'skate', n: 9500 }, OTHER).place, 1);
});

test('one address cannot use up the new players of the whole city', () => {
  const { league } = open();
  for (let i = 0; i < JOINS_A_DAY.place; i++) assert.ok(!league.score(`p${i}`, { game: 'skate', n: 5 }, ONE).refused);
  assert.equal(league.score('more', { game: 'skate', n: 5 }, ONE).refused, 'full');
  assert.ok(!league.score('p1', { game: 'skate', n: 6 }, ONE).refused);
  assert.ok(!league.score('more', { game: 'skate', n: 5 }, OTHER).refused);
});

test('one network with many addresses cannot use them up either', () => {
  const { league } = open();
  for (let i = 0; i < JOINS_A_DAY.network; i++) assert.ok(!league.score(`p${i}`, { game: 'skate', n: 5 }, from(`home${i % 20}`, 'wide')).refused);
  assert.equal(league.score('more', { game: 'skate', n: 5 }, from('home99', 'wide')).refused, 'full');
  assert.ok(!league.score('more', { game: 'skate', n: 5 }, OTHER).refused);
});

test('the coded address changes every day and the old counts go', async () => {
  const { league, clock, sql } = open();
  const origin = await league.originOf('192.0.2.1');
  assert.deepEqual(await league.originOf('192.0.2.1'), origin);
  assert.notEqual((await league.originOf('192.0.2.2')).place, origin.place);
  const [home, neighbour] = [await league.originOf('2001:db8:1:2::1'), await league.originOf('2001:db8:1:3::1')];
  assert.notEqual(home.place, neighbour.place);
  assert.equal(home.network, neighbour.network);
  league.score('a', { game: 'skate', n: 5 }, origin);
  clock.now += DAY;
  assert.notEqual((await league.originOf('192.0.2.1')).place, origin.place);
  assert.equal(sql('SELECT COUNT(*) AS n FROM counts')[0].n, 0);
});

test('one player cannot use up the writes of the day', () => {
  const { league, clock } = open();
  for (let n = 1; n <= RECORDS_A_DAY.player; n++) assert.ok(league.score('a', { game: 'skate', n }, ONE).record);
  assert.equal(league.score('a', { game: 'skate', n: 5000 }, ONE).refused, 'full');
  assert.equal(league.score('a', { game: 'skate', n: 1 }, ONE).record, false);
  assert.ok(league.score('b', { game: 'skate', n: 5000 }, ONE).record);
  clock.now += DAY;
  assert.ok(league.score('a', { game: 'skate', n: 6000 }, ONE).record);
});

test('addresses of one IPv6 network count as one place', () => {
  assert.equal(placeOf('192.0.2.1'), '192.0.2.1');
  assert.equal(placeOf('2001:db8:1:2:aaaa::1'), '2001:db8:1:2');
  assert.equal(placeOf('2001:0DB8:1:2::9'), placeOf('2001:db8:1:2:3:4:5:6'));
  assert.equal(placeOf('2001:db8::1'), '2001:db8:0:0');
  assert.equal(placeOf('::1'), '0:0:0:0');
  assert.notEqual(placeOf('2001:db8:1:3::1'), placeOf('2001:db8:1:2::1'));
});

test('the number of players stays right after records, removals and a new day', () => {
  const { league, clock, sql } = open();
  const check = () => {
    for (const { game, period, n } of sql('SELECT game, period, n FROM sizes')) assert.equal(n, sql('SELECT COUNT(*) AS n FROM runs WHERE game = ? AND period = ?', game, period)[0].n, game);
  };
  league.score('a', { game: 'skate', n: 5 });
  assert.equal(league.score('a', { game: 'skate', n: 9 }).players, 1);
  assert.equal(league.score('b', { game: 'skate', n: 7 }).players, 2);
  check();
  league.forget('a');
  assert.equal(league.board('skate').players, 1);
  check();
  clock.now += 400 * DAY;
  assert.equal(league.boards().skate.players, 0);
  check();
});

test('there are names for more than five thousand players', () => {
  const { league } = open();
  const names = new Set(Array.from({ length: 900 }, (_, i) => league.score(`p${i}`, { game: 'claps', n: 5, name: FOX }, from(`net${i % 50}`)).name));
  assert.equal(names.size, 900);
  assert.ok([...names].every(isName));
  assert.ok([...names].some((name) => /\d{4}$/.test(name)));
});

test('a player who plays without records is not forgotten', () => {
  const { league, clock } = open();
  league.score('a', { game: 'skate', n: 900 });
  clock.now += 300 * DAY;
  league.seen('a');
  clock.now += 300 * DAY;
  assert.equal(league.boards().skate.players, 1);
});

test('the desk answers the player and tells everyone about a record', async () => {
  const { league, clock } = open();
  const seats = new Map();
  const heard = [];
  const desk = createDesk({ league, everyone: () => seats.keys(), seatOf: (who) => seats.get(who), setSeat: (who, seat) => seats.set(who, seat), send: (who, m) => heard.push([who, m]), now: () => clock.now });
  const say = async (who, m) => {
    heard.length = 0;
    seats.set(who, await desk.hear(who, seats.get(who) ?? { player: null, at: 0 }, typeof m === 'string' ? m : JSON.stringify(m)));
    return heard.map(([to, { t }]) => `${to} ${t}`);
  };
  const KEY = 'a'.repeat(32);
  assert.deepEqual(await say('ana', '{broken'), []);
  assert.deepEqual(await say('ana', { t: 'scores', runs: [{ game: 'skate', n: 5 }] }), []);
  assert.deepEqual(await say('ana', { t: 'hello', key: KEY }), ['ana boards']);
  assert.deepEqual(await say('rui', { t: 'hello' }), ['rui boards']);
  assert.deepEqual(await say('rui', { t: 'scores', runs: [{ game: 'skate', n: 5 }] }), []);
  assert.deepEqual(await say('ana', { t: 'scores', runs: [{ game: 'skate', n: 900 }, null, { game: 'penalty', n: 9 }] }), ['ana kept', 'ana board', 'rui board', 'ana refused', 'ana refused']);
  assert.deepEqual(heard[1][1].change, { by: heard[0][1].name, old: null, n: 900, place: 1 });
  assert.deepEqual(await say('ana', { t: 'scores', runs: [{ game: 'skate', n: 950 }] }), ['ana refused']);
  assert.deepEqual(await say('ana', { t: 'here' }), []);
  clock.now += 3000;
  assert.deepEqual(await say('ana', { t: 'scores', runs: [{ game: 'skate', n: 800 }] }), ['ana kept']);
  assert.deepEqual(await say('ana2', { t: 'hello', key: KEY }), ['ana2 boards']);
  assert.equal(heard[0][1].mine.skate.place, 1);
  clock.now += 3000;
  assert.deepEqual((await say('ana', { t: 'scores', runs: [{ game: 'claps', n: 8 }] })).slice(0, 2), ['ana kept', 'ana2 kept']);
  assert.deepEqual((await say('rui', { t: 'forget', key: 'x' })), []);
  assert.deepEqual((await say('ana', { t: 'forget', key: KEY })).slice(0, 2), ['ana forgotten', 'ana board']);
  assert.equal(league.board('skate').players, 0);
  assert.deepEqual(await say('rui', { t: 'forget', key: KEY }), ['rui forgotten']);
  clock.now += 3000;
  assert.deepEqual(await say('ana2', { t: 'scores', runs: [{ game: 'skate', n: 900 }] }), []);
  assert.deepEqual(await say('ana2', { t: 'hello', key: 'b'.repeat(32) }), ['ana2 boards']);
  await say('ana2', { t: 'scores', runs: [{ game: 'skate', n: 900 }, { game: 'skate', n: 901 }] });
  assert.equal(heard.filter(([, m]) => m.t === 'kept').length, 1);
  assert.deepEqual(league.board('skate').rows.map((r) => r.n), [901]);
  await say('rui', { t: 'forget', key: 'b'.repeat(32) });
  assert.equal(league.board('skate').players, 0);
});

test('a page that floods the desk loses its line, a calm one does not', async () => {
  const { league, clock } = open();
  const desk = createDesk({ league, everyone: () => [], send() {}, now: () => clock.now });
  let seat = { player: null, at: 0 };
  for (let i = 0; i < MESSAGES_AT_ONCE; i++) seat = await desk.hear('ana', seat, '{"t":"hello"}');
  assert.ok(seat);
  assert.equal(await desk.hear('ana', seat, '{"t":"hello"}'), null);
  for (let i = 0; i < 100; i++) {
    clock.now += 1000;
    seat = await desk.hear('ana', seat, '{broken');
    assert.ok(seat, `message ${i}`);
  }
});

test('the key never reaches the table, only its hash', async () => {
  assert.ok(isKey('0123456789abcdef0123456789abcdef'));
  for (const bad of ['', 'x'.repeat(32), 'A'.repeat(32), null, 5]) assert.equal(isKey(bad), false);
  const id = await playerId('a'.repeat(32));
  assert.match(id, /^[0-9a-f]{64}$/);
});
