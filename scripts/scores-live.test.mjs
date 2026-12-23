import test from 'node:test';
import assert from 'node:assert/strict';
import { createScoresLive, KEY_NAME, LEFT_NAME, liveUrl } from '../src/scores-live.js';

const FOX = 'Raposa Verde 12';
const OWL = 'Coruja Azul 40';
const flush = (t, ms) => t.mock.timers.tick(ms);

function setUp(t, { key = null, results = [] } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const kept = new Map(key ? [[KEY_NAME, key]] : []);
  const sockets = [], log = [];
  class Socket {
    constructor(url) {
      Object.assign(this, { url, readyState: 0, sent: [] });
      sockets.push(this);
    }
    send(raw) { this.sent.push(JSON.parse(raw)); }
    open() {
      this.readyState = 1;
      this.onopen();
    }
    say(m) { this.onmessage({ data: JSON.stringify(m) }); }
    close() {
      this.readyState = 3;
      this.onclose();
    }
  }
  const world = { results, today: 1 };
  const live = createScoresLive({
    url: 'wss://scores/braga/live', Socket, name: () => FOX, today: () => world.today, results: () => world.results,
    storage: () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }),
    onChange: (id) => log.push(`change ${id}`), onKept: (m) => log.push(`kept ${m.game}`), onPassed: (id, name) => log.push(`passed ${id} ${name}`), onFull: () => log.push('full'), onForgotten: () => log.push('forgotten'),
  });
  const table = (...rows) => ({ day: 0, players: rows.length, rows: rows.map(([name, n], i) => ({ place: i + 1, name, n })) });
  const greet = (mine = {}, name = null, boards = {}) => sockets.at(-1).say({ t: 'boards', day: 1, boards, name, mine });
  return { live, sockets, kept, log, world, table, greet };
}

test('a page that only watches sends no key and no result', (t) => {
  const { live, sockets, greet } = setUp(t, { results: [{ game: 'skate', n: 900 }] });
  live.watch();
  sockets[0].open();
  greet();
  live.played();
  assert.deepEqual(sockets[0].sent, [{ t: 'hello', key: null }]);
  assert.equal(live.joined, false);
});

test('joining sends the best results once, and only the better ones', (t) => {
  const { live, sockets, greet, kept, world } = setUp(t, { results: [{ game: 'skate', n: 900 }, { game: 'climb', n: 12, ymd: 1, trail: [] }, { game: 'penalty', n: 3 }] });
  live.watch();
  sockets[0].open();
  greet();
  live.join();
  assert.match(kept.get(KEY_NAME), /^[0-9a-f]{32}$/);
  greet({ penalty: { place: 1, n: 4, day: 0 }, climb: { place: 2, n: 14, day: 1 } }, FOX);
  assert.deepEqual(sockets[0].sent.at(-1).runs.map((r) => r.game), ['skate', 'climb']);
  live.played();
  live.played();
  assert.deepEqual(sockets[0].sent.map((m) => m.t), ['hello', 'hello', 'scores', 'here']);
  world.results = [{ game: 'skate', n: 1000 }];
  live.played();
  assert.deepEqual(sockets[0].sent.at(-1).runs, [{ game: 'skate', n: 1000 }]);
});

test('a slower climb on the route of a new day is sent', (t) => {
  const { live, sockets, greet, world } = setUp(t, { key: 'a'.repeat(32) });
  live.watch();
  sockets[0].open();
  greet({ climb: { place: 1, n: 12, day: 1 } }, FOX);
  world.today = 2;
  assert.equal(live.mineIn('climb'), null);
  world.results = [{ game: 'climb', n: 20, ymd: 2, trail: [] }];
  live.played();
  assert.ok(sockets[0].sent.some((m) => m.t === 'scores' && m.runs[0].n === 20));
});

test('a tab does not join again after another tab has left the table', (t) => {
  const { live, sockets, greet, kept, world } = setUp(t, { key: 'a'.repeat(32) });
  live.watch();
  sockets[0].open();
  greet({}, FOX);
  kept.delete(KEY_NAME);
  world.results = [{ game: 'skate', n: 900 }];
  live.played();
  assert.equal(live.joined, false);
  assert.deepEqual(sockets[0].sent.map((m) => m.t), ['hello']);
});

test('a result the server found too fast goes again a little later', (t) => {
  const { live, sockets, greet } = setUp(t, { key: 'a'.repeat(32), results: [{ game: 'skate', n: 900 }] });
  live.watch();
  sockets[0].open();
  greet();
  sockets[0].say({ t: 'refused', why: 'fast' });
  assert.equal(sockets[0].sent.length, 2);
  flush(t, 3000);
  assert.equal(sockets[0].sent.length, 3);
  sockets[0].say({ t: 'refused', why: 'score', game: 'skate' });
  flush(t, 60000);
  live.played();
  assert.equal(sockets[0].sent.filter((m) => m.t === 'scores').length, 2);
});

test('the player hears who went ahead, and nothing when nobody did', (t) => {
  const { live, sockets, greet, log, table } = setUp(t, { key: 'a'.repeat(32) });
  live.watch();
  sockets[0].open();
  greet({ skate: { place: 1, n: 900, day: 0 } }, FOX, { skate: table([FOX, 900]) });
  const change = (by, old, n, ...rows) => sockets[0].say({ t: 'board', game: 'skate', board: table(...rows), change: { by, old, n, place: 1 } });
  const passes = () => log.filter((l) => l.startsWith('passed'));
  change(OWL, null, 500, [FOX, 900], [OWL, 500]);
  assert.deepEqual(passes(), []);
  change(OWL, 500, 950, [OWL, 950], [FOX, 900]);
  assert.deepEqual(passes(), [`passed skate ${OWL}`]);
  assert.equal(live.mineIn('skate').place, 2);
  change(OWL, 950, 990, [OWL, 990], [FOX, 900]);
  assert.equal(passes().length, 1);
  assert.equal(live.mineIn('skate').place, 2);
  change(OWL, 990, null, [FOX, 900]);
  assert.equal(live.mineIn('skate').place, 1);
});

test('the place stays right outside the top ten, and the message names who passed', (t) => {
  const { live, sockets, greet, log, table } = setUp(t, { key: 'a'.repeat(32) });
  live.watch();
  sockets[0].open();
  const top = Array.from({ length: 10 }, (_, i) => [`Lince Azul ${10 + i}`, 9000 - i]);
  greet({ skate: { place: 30, n: 900, day: 0 } }, FOX, { skate: table(...top) });
  sockets[0].say({ t: 'board', game: 'skate', board: table(...top), change: { by: OWL, old: null, n: 950, place: 30 } });
  assert.ok(log.includes(`passed skate ${OWL}`));
  assert.equal(live.mineIn('skate').place, 31);
});

test('the line closes some time after the sheet, and comes back after a break', (t) => {
  const { live, sockets, greet } = setUp(t);
  live.watch();
  sockets[0].open();
  greet();
  sockets[0].close();
  assert.equal(live.state.open, false);
  flush(t, 1999);
  assert.equal(sockets.length, 1);
  flush(t, 1);
  assert.equal(sockets.length, 2);
  sockets[1].close();
  flush(t, 3999);
  assert.equal(sockets.length, 2);
  flush(t, 1);
  assert.equal(sockets.length, 3);
  sockets[2].open();
  live.unwatch();
  flush(t, 45000);
  assert.equal(sockets[2].readyState, 3);
  flush(t, 600000);
  assert.equal(sockets.length, 3);
});

test('a game played with the sheet closed still sends its result', (t) => {
  const { live, sockets, greet } = setUp(t, { key: 'a'.repeat(32), results: [{ game: 'skate', n: 900 }] });
  live.played();
  sockets[0].open();
  greet();
  assert.deepEqual(sockets[0].sent.map((m) => m.t), ['hello', 'scores', 'here']);
  flush(t, 45000);
  assert.equal(sockets[0].readyState, 3);
});

test('leaving is repeated on every connection until the server has answered', (t) => {
  const OLD = 'a'.repeat(32);
  const { live, sockets, greet, kept, log } = setUp(t, { key: OLD, results: [{ game: 'skate', n: 900 }] });
  live.watch();
  sockets[0].open();
  greet({ skate: { place: 1, n: 900, day: 0 } }, FOX);
  sockets[0].readyState = 3;
  live.forget();
  assert.equal(live.joined, false);
  assert.equal(kept.get(LEFT_NAME), OLD);
  sockets[0].close();
  live.join();
  const fresh = kept.get(KEY_NAME);
  assert.notEqual(fresh, OLD);
  sockets[1].open();
  assert.deepEqual(sockets[1].sent, [{ t: 'forget', key: OLD }, { t: 'hello', key: fresh }]);
  sockets[1].say({ t: 'forgotten', key: OLD });
  assert.equal(kept.has(LEFT_NAME), false);
  assert.equal(kept.get(KEY_NAME), fresh);
  assert.ok(log.includes('forgotten'));
});

test('a page opened after a broken goodbye finishes it without joining', (t) => {
  const { live, sockets, greet, kept } = setUp(t, { results: [{ game: 'skate', n: 900 }] });
  live.finishLeaving();
  assert.equal(sockets.length, 0);
  kept.set(LEFT_NAME, 'a'.repeat(32));
  live.finishLeaving();
  sockets[0].open();
  greet();
  assert.deepEqual(sockets[0].sent.map((m) => m.t), ['forget', 'hello']);
  flush(t, 45000);
  assert.equal(sockets[0].readyState, 3);
});

test('a line that opens only at the second try still closes after the game', (t) => {
  const { live, sockets, greet } = setUp(t, { key: 'a'.repeat(32) });
  live.played();
  sockets[0].close();
  flush(t, 2000);
  sockets[1].open();
  greet();
  flush(t, 45000);
  assert.equal(sockets[1].readyState, 3);
});

test('leaving clears the player at once', (t) => {
  const { live, sockets, greet, kept, log } = setUp(t, { key: 'a'.repeat(32) });
  live.watch();
  sockets[0].open();
  greet({ skate: { place: 1, n: 900 } }, FOX);
  live.forget();
  assert.deepEqual(sockets[0].sent.slice(-2), [{ t: 'forget', key: 'a'.repeat(32) }, { t: 'hello', key: null }]);
  sockets[0].say({ t: 'forgotten', key: 'a'.repeat(32) });
  assert.equal(kept.has(LEFT_NAME), false);
  assert.equal(kept.has(KEY_NAME), false);
  assert.ok(log.includes('forgotten'));
  assert.deepEqual(live.state.mine, {});
});

test('a tab opened before another tab joined says hello again before it leaves or sends', (t) => {
  const { live, sockets, greet, kept, world } = setUp(t);
  live.watch();
  sockets[0].open();
  greet();
  kept.set(KEY_NAME, 'b'.repeat(32));
  world.results = [{ game: 'skate', n: 900 }];
  live.played();
  live.played();
  assert.deepEqual(sockets[0].sent, [{ t: 'hello', key: null }, { t: 'hello', key: 'b'.repeat(32) }]);
  greet({}, null);
  assert.deepEqual(sockets[0].sent.slice(2).map((m) => m.t), ['scores', 'here']);
  kept.set(KEY_NAME, 'c'.repeat(32));
  live.forget();
  assert.deepEqual(sockets[0].sent.slice(-2), [{ t: 'forget', key: 'c'.repeat(32) }, { t: 'hello', key: null }]);
});

test('a full table is told once, and the next accepted result clears it', (t) => {
  const { live, sockets, greet, log } = setUp(t, { key: 'a'.repeat(32) });
  live.watch();
  sockets[0].open();
  greet();
  sockets[0].say({ t: 'refused', why: 'full', game: 'skate' });
  sockets[0].say({ t: 'refused', why: 'full', game: 'claps' });
  assert.equal(log.filter((l) => l === 'full').length, 1);
  assert.equal(live.state.full, true);
  sockets[0].say({ t: 'kept', game: 'skate', name: FOX, n: 5, place: 1, day: 0, players: 1 });
  assert.equal(live.state.full, false);
});

test('without an address the tables stay on the device', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const live = createScoresLive({ url: null, Socket: class { constructor() { assert.fail('no socket wanted'); } }, storage: () => { throw new Error('blocked'); } });
  live.watch();
  live.played();
  live.join();
  assert.equal(live.state.open, false);
});

test('the test address works only on this computer', () => {
  assert.equal(liveUrl('braga', { search: '?scoresUrl=ws://x', hostname: 'localhost' }), 'ws://x');
  assert.match(liveUrl('braga', { search: '?scoresUrl=ws://x', hostname: 'braga-3d.com' }), /^wss:\/\/braga-scores\.[a-z.-]+\/braga\/live$/);
  assert.equal(liveUrl('porto', { search: '', hostname: 'porto-3d.com' }), null);
});
