import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as dressingRules from '../src/dressing-core.js';
import { createNatalGames, everyStopOpen, NATAL_KEY, NATAL_STOPS, openNatalStore, seasonOf } from '../src/natal-games.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const DRESSING = read('../data/dressing.json');
const CALENDAR = read('../data/calendar.json').entries;
const TEXTS =read('../data/rodovia.json').natal;
const memoryStorage = () => {
  const kept = new Map();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
};

function square({ active = true, start = async () => true, ready = () => true, dressed = true, storage = memoryStorage(), pause = async () => {} } = {}) {
  const log = [];
  const walk = {
    active, seated: false, riding: false, position: { x: 14, z: 20 },
    dismount() { log.push('get off'); walk.riding = false; },
    standUp() { log.push('stand up'); walk.seated = false; },
    freeNear: (x, z, metres) => { log.push(['search', metres]); return { x, z }; },
    teleport(x, z) { log.push(['go', x, z]); return true; },
    turn(yaw, pitch) { log.push(['turn', yaw, pitch]); },
  };
  const store = openNatalStore(() => storage);
  const games = createNatalGames({
    store,
    season: () => 2026,
    isOn: async () => true,
    square: { x: 100, z: 100 },
    getWalk: () => walk,
    startWalk: async () => { const came = await start(); walk.active = came; return came; },
    loadDressing: () => log.push('load'),
    propOf: () => (dressed ? { x: 10, y: 0, z: 20 } : null),
    activities: Object.fromEntries(Object.keys(NATAL_STOPS).map((id) => [id, { ready, start: () => { log.push(`start ${id}`); } }])),
    metre: 0.25,
    celebrate: () => log.push('celebrate'),
    watch: () => log.push('watch'),
    burst: () => log.push('burst'),
    pause,
  });
  return { games, log, walk, store };
}

test('every stop of the sheet stands in the dressing data and has its texts', () => {
  const kinds = new Set(DRESSING.sets.find((s) => s.id === 'natal').sites.flatMap((s) => s.props.map((p) => p.kind)));
  for (const [id, { prop }] of Object.entries(NATAL_STOPS)) {
    assert.ok(kinds.has(prop), prop);
    for (const line of [TEXTS.stops[id].name, TEXTS.stops[id].about]) for (const lang of ['pt', 'en', 'ru']) assert.ok(line[lang], `${id} ${lang}`);
  }
});

test('January belongs to the Christmas that began in December', () => {
  assert.equal(seasonOf(20261224), 2026);
  assert.equal(seasonOf(20270105), 2026);
  assert.equal(seasonOf(20271201), 2027);
});

test('one tap takes the walker to the ride and starts it', async () => {
  const { games, log } = square();
  assert.equal(await games.visit('carousel', () => true), true);
  assert.deepEqual(log.filter((x) => typeof x === 'string'), ['load', 'start carousel']);
  assert.deepEqual(log.find(([what]) => what === 'search'), ['search', 8]);
});

test('from the map it starts a walk; a walk that does not start ends the visit quietly', async () => {
  const from = square({ active: false });
  assert.equal(await from.games.visit('wheel', () => true), true);
  const none = square({ active: false, start: async () => false });
  assert.equal(await none.games.visit('wheel', () => true), null);
  assert.ok(!none.log.includes('start wheel'));
});

test('a walker who already sits on a ride stands up first', async () => {
  const { games, log, walk } = square();
  walk.seated = true;
  await games.visit('wheel', () => true);
  assert.equal(log[0], 'stand up');
});

test('a scooter rider gets off, and the ride starts', async () => {
  const { games, log, walk } = square();
  walk.riding = true;
  assert.equal(await games.visit('carousel', () => true), true);
  assert.ok(log.indexOf('get off') === 0 && log.includes('start carousel'));
});

test('the sheet offers Christmas only while all three stops stand on the square', () => {
  const open = (ymd) => everyStopOpen(dressingRules, DRESSING, CALENDAR, { ymd, hour: 13 });
  assert.deepEqual([20261130, 20261201, 20261224, 20270106, 20270107, 20270110, 20270111].map(open), [false, true, true, true, false, false, false]);
});

test('a square that never opens reports false, a cancelled visit starts nothing', async () => {
  assert.equal(await square({ ready: () => false }).games.visit('tree', () => true), false);
  const cancelled = square({ ready: () => false });
  assert.equal(await cancelled.games.visit('tree', () => false), null);
  assert.ok(!cancelled.log.includes('start tree'));
});

test('the three stops together set off the fireworks, once a season', async () => {
  const { games, log } = square();
  games.done('tree');
  games.done('tree');
  games.done('carousel');
  assert.ok(!log.includes('celebrate'));
  games.done('wheel');
  await new Promise((done) => setImmediate(done));
  assert.equal(log.filter((x) => x === 'celebrate').length, 1);
  assert.ok(log.filter((x) => x === 'burst').length > 5);
  assert.equal(log.filter((x) => x === 'watch').length, 1);
  games.done('wheel');
  assert.equal(log.filter((x) => x === 'celebrate').length, 1);
  assert.deepEqual([...games.finished()].sort(), ['carousel', 'tree', 'wheel']);
});

test('the fireworks wait until the walker steps off the ride', async () => {
  let waits = 0;
  const { games, log, walk } = square({ pause: async () => {
    waits++;
    if (waits === 3) {
      assert.ok(!log.includes('burst'));
      walk.seated = false;
    }
  } });
  walk.seated = true;
  for (const id of Object.keys(NATAL_STOPS)) games.done(id);
  await new Promise((done) => setImmediate(done));
  assert.ok(waits > 3 && log.includes('watch') && log.includes('burst'));
});

test('a page closed on the last ride keeps the fireworks for the next ride', async () => {
  const storage = memoryStorage();
  const closed = square({ storage, pause: () => new Promise(() => {}) });
  closed.walk.seated = true;
  for (const id of Object.keys(NATAL_STOPS)) closed.games.done(id);
  assert.ok(!closed.log.includes('celebrate'));
  const back = square({ storage });
  back.games.done('carousel');
  await new Promise((done) => setImmediate(done));
  back.games.done('carousel');
  await new Promise((done) => setImmediate(done));
  assert.equal(back.log.filter((x) => x === 'celebrate').length, 1);
  assert.equal(back.games.finished().size, 3);
});

test('seasons are kept apart, and broken or blocked storage does not break the game', () => {
  const storage = memoryStorage();
  storage.setItem(NATAL_KEY, '{"2025":["tree","carousel","wheel","x"],"2026":7}');
  const store = openNatalStore(() => storage);
  assert.equal(store.read(2025).size, 3);
  assert.equal(store.read(2026).size, 0);
  store.add(2026, 'tree');
  assert.equal(store.read(2025).size, 3);
  const refuse = () => { throw new Error('no'); };
  for (const getStorage of [refuse, () => ({ getItem: refuse, setItem: refuse })]) {
    const blocked = openNatalStore(getStorage);
    for (const id of Object.keys(NATAL_STOPS)) blocked.add(2026, id);
    blocked.markShown(2026);
    assert.equal(blocked.read(2026).size, 3);
    assert.ok(blocked.wasShown(2026));
  }
});
