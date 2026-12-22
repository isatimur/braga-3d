import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { lisbonDay } from '../src/festas-core.js';
import { createZone } from '../src/rodovia-core.js';
import { besideOthers, meetingParams, rankOf } from '../src/rodovia-live-core.js';
import { createClimb, dailyRoute, holdLinks, readHolds, TOWER } from '../src/rodovia-play-core.js';
import { CITIES } from '../worker/src/cities.js';
import { createClimbJudge, MOVE_MS } from '../worker/src/climb-judge.js';
import { createRoom, LIMITS } from '../worker/src/room-core.js';

const rows = JSON.parse(readFileSync(new URL('../assets/rodovia/holds.json', import.meta.url)));
const holds = readHolds(rows);
const links = holdLinks(holds);
const judge = createClimbJudge(rows);
const CITY = CITIES.braga;
const NOON = Date.UTC(2027, 0, 1, 12);
const DAY = lisbonDay(new Date(NOON)).ymd;
const { path } = dailyRoute(holds, links, DAY);
const WAIT_MS = 900;
const LAST_MS = (path.length - 1) * WAIT_MS + (path.length - 2) * MOVE_MS;

function openRoom({ rules = judge } = {}) {
  const h = { t: NOON, timerAt: null, sent: new Map(), closed: new Map(), saved: new Map(), players: 0 };
  let seed = 7;
  const random = (n) => Uint8Array.from({ length: n }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  const fx = {
    send: (key, m) => h.sent.get(key)?.push(structuredClone(m)),
    close: (key, code) => h.closed.set(key, code),
    save: (key, att) => h.saved.set(key, structuredClone(att)),
    timer: (ms) => { h.timerAt = Math.min(h.timerAt ?? Infinity, h.t + ms); },
    banGet: () => 0, banPut() {}, resumeGet: () => null, resumePut() {}, stat() {},
    mintIce: async () => null, mintInvite: async () => null, telegram: async () => true, log() {},
  };
  const build = () => createRoom({ city: CITY, kind: 'invite', cap: 8, caps: { text: true, voice: true }, exp: NOON + 1e9, now: () => h.t, random, fx, judge: rules });
  h.room = build();
  h.advance = (ms) => {
    const end = h.t + ms;
    while (h.timerAt !== null && h.timerAt <= end) {
      h.t = Math.max(h.t, h.timerAt);
      h.timerAt = null;
      h.room.flush();
    }
    h.t = end;
  };
  h.sleepAndWake = () => {
    h.timerAt = null;
    h.room = build();
    h.room.restore([...h.saved].map(([key, att]) => ({ key, att })));
  };
  h.join = (aside = 8) => {
    const key = `k${h.players++}`;
    h.sent.set(key, []);
    h.room.admit({ net: key });
    h.room.open(key, { net: key });
    const send = (m) => h.room.message(key, JSON.stringify(m));
    send({ v: 1, t: 'hello', city: 'braga' });
    send({ t: 'p', x: CITY.tower.x + aside / 4, z: CITY.tower.z, yaw: 0 });
    h.advance(6000);
    const id = h.sent.get(key).find((m) => m.t === 'welcome').id;
    const climbs = () => h.sent.get(key).filter((m) => m.t === 'climb');
    return {
      key, send, id, climbs,
      begin() {
        send({ t: 'climb', day: DAY });
        this.startAt = h.t + climbs().findLast((m) => m.id === id && Number.isFinite(m.in)).in;
      },
      clear: () => { h.sent.get(key).length = 0; },
    };
  };
  return h;
}

function race(h, runners, { lagMs = 80, waits = runners.map(() => WAIT_MS) } = {}) {
  const events = runners.flatMap((runner, r) => {
    let ms = 0;
    return path.slice(1).map((hold, i) => {
      ms += waits[r] + (i ? MOVE_MS : 0);
      return { at: runner.startAt + ms + lagMs, runner, hold, ms };
    });
  }).sort((a, b) => a.at - b.at);
  for (const { at, runner, hold, ms } of events) {
    h.advance(Math.max(0, at - h.t));
    runner.send({ t: 'climb', hold, ms });
  }
}

test('the server and the city agree on where the tower stands', () => {
  const KX = Math.cos((41.5503 * Math.PI) / 180) * 111320;
  const zone = createZone((lat, lon) => ({ x: ((lon + 8.42) * KX) / 4, z: (-(lat - 41.5503) * 110574) / 4 }), 0.25);
  const tower = zone.toWorld(...TOWER);
  assert.ok(Math.hypot(tower.x - CITY.tower.x, tower.z - CITY.tower.z) * 4 < 1);
});

test('a climb alone starts at once and the server confirms the top', () => {
  const h = openRoom();
  const a = h.join();
  a.begin();
  const [start] = a.climbs();
  assert.deepEqual([start.id, start.in, start.hold], [a.id, 0, path[0]]);
  race(h, [a]);
  const end = a.climbs().at(-1);
  assert.deepEqual([end.over, end.ms], ['top', LAST_MS]);
});

test('two friends share one countdown, see each other climb, and the faster one comes first', () => {
  const h = openRoom();
  const a = h.join(), b = h.join(10);
  a.begin();
  h.advance(3000);
  b.begin();
  const mine = a.climbs()[0], joined = b.climbs().find((m) => m.id === b.id);
  assert.equal(mine.in, LIMITS.climbCountdownMs);
  assert.equal(joined.in, LIMITS.climbCountdownMs - 3000);
  assert.equal(joined.race, mine.race);
  assert.ok(b.climbs().some((m) => m.id === a.id && m.in === LIMITS.climbCountdownMs), 'b hears that a is about to start');
  race(h, [a, b], { waits: [WAIT_MS, 700] });
  const tops = a.climbs().filter((m) => m.over === 'top');
  assert.deepEqual(tops.map((m) => m.id), [b.id, a.id]);
  assert.equal(a.climbs().filter((m) => m.id === b.id && Number.isInteger(m.hold) && m.in === undefined).length, path.length - 1);
  assert.deepEqual(rankOf([tops[0]], tops[1].ms), { place: 2, total: 2 });
  assert.deepEqual(rankOf([tops[1]], tops[0].ms), { place: 1, total: 2 });
});

test('a race takes four climbers and the fifth opens a new one', () => {
  const h = openRoom();
  const all = Array.from({ length: 5 }, (_, i) => h.join(6 + i));
  for (const one of all) one.send({ t: 'climb', day: DAY });
  const races = all.map((one) => one.climbs().find((m) => m.id === one.id && m.in !== undefined).race);
  assert.equal(new Set(races.slice(0, 4)).size, 1);
  assert.notEqual(races[4], races[0]);
});

test('the server stops a climb with an impossible hold, time or start', () => {
  const far = holds.reduce((best, x) => (x.y > best.y ? x : best)).id;
  const cheats = {
    'a hold out of reach': [{ hold: far, ms: 900 }, 980],
    'a time ahead of the clock': [{ hold: path[1], ms: 5000 }, 900],
    'a time far behind the clock': [{ hold: path[1], ms: 900 }, 4000],
  };
  for (const [name, [move, after]] of Object.entries(cheats)) {
    const h = openRoom();
    const a = h.join();
    a.send({ t: 'climb', day: DAY });
    h.advance(after);
    a.send({ t: 'climb', ...move });
    assert.equal(a.climbs().at(-1).over, 'off', name);
  }
  const h = openRoom();
  const a = h.join();
  a.send({ t: 'climb', day: DAY });
  h.advance(900);
  a.send({ t: 'climb', hold: path[1], ms: 900 });
  a.send({ t: 'climb', hold: path[2], ms: 1000 });
  assert.equal(a.climbs().at(-1).over, 'off', 'two moves in one breath');
  const away = openRoom();
  const b = away.join(200);
  b.send({ t: 'climb', day: DAY });
  assert.deepEqual(b.climbs().map((m) => m.over), ['off'], 'a start far from the tower');
  const c = away.join();
  c.send({ t: 'climb', day: DAY + 3 });
  assert.equal(c.climbs().at(-1).over, 'off', 'the route of another day');
});

test('the judge lets an honest climber finish every day for two months', () => {
  for (let d = 0; d < 60; d++) {
    const ymd = lisbonDay(new Date(NOON + d * 86_400_000)).ymd;
    const route = dailyRoute(holds, links, ymd);
    const climb = createClimb(holds, links, route), judged = judge.start(ymd);
    for (const id of route.path.slice(1)) {
      for (let t = 0; t < 1; t += 0.033) climb.step(0.033);
      assert.ok(climb.move(id));
      assert.ok(judge.move(judged, id, Math.round(climb.state.time * 1000)), `${ymd}: hold ${id}`);
      while (climb.state.moving > 0) climb.step(0.033);
    }
    assert.equal(climb.state.over, 'top');
    assert.equal(judged.over, 'top');
  }
});

test('a blocked walker neither joins the race nor sees it', () => {
  const h = openRoom();
  const a = h.join(), b = h.join(10);
  a.send({ t: 'block', id: b.id });
  h.advance(500);
  b.clear();
  a.send({ t: 'climb', day: DAY });
  b.send({ t: 'climb', day: DAY });
  const own = (one) => one.climbs().find((m) => m.id === one.id);
  assert.notEqual(own(a).race, own(b).race);
  assert.ok(b.climbs().every((m) => m.id === b.id));
});

test('a walker who comes later sees the climber on the right hold, and a fall is told', () => {
  const h = openRoom();
  const a = h.join();
  a.send({ t: 'climb', day: DAY });
  h.advance(900);
  a.send({ t: 'climb', hold: path[1], ms: 900 });
  const b = h.join(10);
  const seen = b.climbs().find((m) => m.id === a.id);
  assert.deepEqual([seen.hold, seen.ms], [path[1], 900]);
  assert.ok(seen.in < 0);
  a.send({ t: 'climb', end: true });
  a.send({ t: 'climb', end: true });
  assert.deepEqual(b.climbs().filter((m) => m.over).map((m) => m.over), ['fall']);
});

test('a room that slept and woke keeps the climb', () => {
  const h = openRoom();
  const a = h.join();
  a.send({ t: 'climb', day: DAY });
  h.advance(900);
  a.send({ t: 'climb', hold: path[1], ms: 900 });
  h.sleepAndWake();
  h.advance(900 + MOVE_MS);
  a.send({ t: 'climb', hold: path[2], ms: 1800 + MOVE_MS });
  assert.deepEqual([a.climbs().at(-1).hold, a.climbs().at(-1).over], [path[2], undefined]);
});

test('a room without climbing rules says nothing about climbing', () => {
  const h = openRoom({ rules: null });
  h.join();
  assert.equal(h.sent.get('k0').find((m) => m.t === 'welcome').climb, undefined);
  const on = openRoom();
  on.join();
  assert.equal(on.sent.get('k0').find((m) => m.t === 'welcome').climb, 1);
});

test('climbers on one hold hang side by side, and stay on their holds when they are apart', () => {
  const at = { x: 0, y: 2, z: 0, right: [1, 0] };
  const placed = [at];
  for (let i = 0; i < 3; i++) {
    const shift = besideOthers(at, placed);
    placed.push({ ...at, x: at.x + shift.x, z: at.z + shift.z });
  }
  for (const a of placed) for (const b of placed) if (a !== b) assert.ok(Math.abs(a.x - b.x) > 0.7);
  assert.deepEqual(besideOthers(at, [{ x: 0, y: 4, z: 0 }]), { x: 0, z: 0 });
  assert.deepEqual(besideOthers(at, []), { x: 0, z: 0 });
});

test('an invitation from the park leads a friend into the park', () => {
  const params = new URLSearchParams('rodovia=1&play3=1&social=1&lang=en');
  assert.deepEqual(meetingParams(params, true), { rodovia: '1', play3: '1', meet: 'parque' });
  assert.deepEqual(meetingParams(params, false), {});
});
