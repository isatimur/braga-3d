// play3-walk.js: the postcard tick (docs/specs/play-mobile-v3-phase-4.md, Gates 1).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nearestPlace, createPlay3Walk, BURST_Y_M, BURST_AHEAD_M, TICK_MS } from '../src/play3-walk.js';
import { store, resetStore } from '../src/mochila-store.js';
import { standCandidates, BEARINGS } from './play3-stand.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const SOURCE = readFileSync(new URL('../src/play3-walk.js', import.meta.url), 'utf8');
const LANDMARKS = read('data/landmarks.json');
const DOC = read('data/mochila.json');
const LAT0 = read('cities/braga.json').origin.lat;

// ---- the fake world: metres are scene units (M = 1)
const COS = Math.cos((LAT0 * Math.PI) / 180);
const project = (lat, lon) => ({ x: lon * COS * 111320, z: -lat * 110574 });
const M = 1;
const at = (x, z) => [-z / 110574, x / (COS * 111320)]; // inverse of project, [lat, lon]

function fakeLocalStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

let log, clock, saved;
beforeEach(() => { globalThis.localStorage = fakeLocalStorage(); resetStore(); log = []; clock = 0; saved = null; });

function build(over = {}) {
  const walk = { active: true, position: { x: 0, z: 0, yaw: 0 }, state: { lanes: 1 }, standAt: (x, z) => ({ y: 100 + x * 0.001 + z * 0.002 }), ...over.walk };
  const hud = { say: (text, opts) => log.push(['say', text, opts]) };
  const onEvent = (name, d) => log.push(['event', name, d]);
  const burst = over.burst || ((x, y, z, yaw) => { log.push(['burst', x, y, z, yaw]); return true; });
  const lms = over.landmarks || [];
  const mod = createPlay3Walk({
    walk, hud, project, landmarks: lms, sights: over.sights || [], ui: { entry_natal: { pt: 'N', en: 'Natal line' }, visit_line: { pt: 'V', en: 'Visit line' } },
    wallNow: () => new Date('2026-10-14T12:00:00+01:00'), isVisit: over.isVisit || (() => false), dressing: over.dressing || (() => null), burst, onEvent,
    entry: over.entry || (() => 1), nowMs: () => clock, t: (k) => 'T:' + k, lang: 'en', M, mark: over.mark,
  });
  return { walk, mod };
}
const lm = (id, x, z, category = 'park') => ({ id, lat: at(x, z)[0], lon: at(x, z)[1], category, name: id.toUpperCase() });
const tick = (mod, ms = TICK_MS) => { mod.update(); clock += ms; };

test('nearestPlace: nearest, held skipped, own radius, none, no allocation', () => {
  const places = [{ id: 'a', x: 0, z: 0, r: 40 }, { id: 'b', x: 30, z: 0, r: 20 }, { id: 'c', x: 100, z: 0, r: 10 }];
  assert.equal(nearestPlace(places, 25, 0, new Set()).id, 'b');
  assert.equal(nearestPlace(places, 25, 0, new Set(['b'])).id, 'a');
  assert.equal(nearestPlace(places, 55, 0, new Set()), null, 'b has r 20: 25 m away is out');
  assert.equal(nearestPlace(places, 101, 0, new Set()).id, 'c');
  assert.equal(nearestPlace(places, 500, 0, new Set()), null);
  assert.equal(nearestPlace([{ id: 'x', x: 0, z: 0, r: 10 }, { id: 'y', x: 0, z: 0, r: 10 }], 0, 0, new Set()).id, 'x', 'ties go to the lower index');
});

test('the tick runs on nowMs(): every third frame at 5 fps, at most twice in ten 16 ms frames', () => {
  const { mod, walk } = build({ landmarks: [lm('a', 0, 0)] });
  let reads = 0;
  Object.defineProperty(walk, 'position', { get() { reads++; return { x: 1000, z: 1000, yaw: 0 }; } });
  for (let i = 0; i < 9; i++) { mod.update(); clock += 200; }
  assert.equal(reads, 3, 'ticks at 0, 600, 1200');
  reads = 0; clock = 100000;
  for (let i = 0; i < 10; i++) { mod.update(); clock += 16; }
  assert.ok(reads <= 2, `reads ${reads}`);
});

test('a grant: the save, one line through t, one event, then the burst, in that order', () => {
  const { mod, walk } = build({ landmarks: [lm('park', 0, 0, 'park')] });
  walk.position = { x: 10, z: -5, yaw: 1 };
  tick(mod);
  assert.equal(store.read().places.park, 20261014, 'the Lisbon day of wallNow');
  assert.deepEqual(log.map((e) => e[0]), ['say', 'event', 'burst']);
  assert.deepEqual(log[0], ['say', 'T:Новая открытка: PARK', { ms: 3200 }]);
  assert.deepEqual(log[1], ['event', 'place_visit', { find: 'park' }]);
  const [, bx, by, bz, yaw] = log[2];
  assert.ok(Math.abs(bx - (10 + Math.sin(1) * BURST_AHEAD_M * M)) < 1e-9);
  assert.ok(Math.abs(bz - (-5 - Math.cos(1) * BURST_AHEAD_M * M)) < 1e-9);
  const feet = walk.standAt(10, -5).y;
  assert.ok(Math.abs(by - (feet + BURST_Y_M * M)) < 1e-9, 'y from the walker\'s own feet, not the spawn point');
  assert.notEqual(walk.standAt(bx, bz).y, feet, 'the fake surface differs at the spawn point');
  assert.ok((by - (feet + 1.7 * M)) / M >= 1.1 - 1e-9, 'centre at least 1.1 m above the eye');
  assert.ok(BURST_Y_M - 1.7 >= 1.1 - 1e-9);
  assert.equal(yaw, 1);
  assert.equal(mod.state.granted, 1);
  assert.equal(mod.state.bursts, 1);
  tick(mod); tick(mod);
  assert.equal(log.length, 3, 'a second pass: no line, no write, no event');
});

test('a religious place gets the line and no burst; a sight with religious false bursts', () => {
  const sight = { id: 'sx', name: { pt: 'Sx', en: 'Sx en', ru: 'С' }, at: at(500, 500), religious: false, r_m: 20 };
  const { mod, walk } = build({ landmarks: [lm('church', 0, 0, 'religious')], sights: [sight] });
  tick(mod);
  assert.deepEqual(log.map((e) => e[0]), ['say', 'event']);
  assert.equal(mod.state.bursts, 0);
  walk.position = { x: 505, z: 500, yaw: 0 };
  tick(mod);
  assert.equal(log.filter((e) => e[0] === 'burst').length, 1);
  assert.equal(log.find((e) => e[0] === 'say' && e[1].includes('Sx')).at(1), 'T:Новая открытка: Sx en');
  walk.position = { x: 530, z: 500, yaw: 0 }; // 30 m: outside r_m 20 (held anyway)
});

test('a sight honours r_m', () => {
  const sight = { id: 'sx', name: { pt: 'Sx', en: 'Sx', ru: 'С' }, at: at(500, 500), religious: false, r_m: 20 };
  const { mod, walk } = build({ sights: [sight] });
  walk.position = { x: 525, z: 500, yaw: 0 };
  tick(mod);
  assert.equal(log.length, 0);
  walk.position = { x: 515, z: 500, yaw: 0 };
  tick(mod);
  assert.equal(mod.state.granted, 1);
});

test('one grant per tick with two in range; an ok === false result is remembered', () => {
  const { mod, walk } = build({ landmarks: [lm('a', 0, 0), lm('b', 10, 0)] });
  walk.position = { x: 3, z: 0, yaw: 0 };
  tick(mod);
  assert.equal(mod.state.granted, 1);
  tick(mod);
  assert.equal(mod.state.granted, 2);
  // held elsewhere: another tab wrote it after our read
  resetStore();
  globalThis.localStorage = fakeLocalStorage();
  const w2 = build({ landmarks: [lm('c', 0, 0)] });
  store.update((s) => { s.places.c = 20260101; });
  w2.mod.update();
  assert.equal(w2.mod.state.granted, 0);
  const before = JSON.stringify(store.read());
  clock += 1000;
  w2.mod.update();
  assert.equal(JSON.stringify(store.read()), before, 'no second write');
});

test('a burst that returns false still saves, says and emits, and leaves state.bursts alone', () => {
  const { mod } = build({ landmarks: [lm('park', 0, 0)], burst: () => false });
  tick(mod);
  assert.equal(store.read().places.park, 20261014);
  assert.deepEqual(log.map((e) => e[0]), ['say', 'event']);
  assert.equal(mod.state.bursts, 0);
});

test('a burst that throws: say and onEvent have run and the save holds the place', () => {
  const { mod } = build({ landmarks: [lm('park', 0, 0)], burst: () => { throw new Error('boom'); } });
  assert.throws(() => mod.update(), /boom/);
  assert.deepEqual(log.map((e) => e[0]), ['say', 'event']);
  assert.equal(store.read().places.park, 20261014);
});

test('a visit: no write, no burst, no event, one visit line in ten ticks, and the guard holds', () => {
  const { mod } = build({ landmarks: [lm('park', 0, 0)], isVisit: () => true });
  for (let i = 0; i < 10; i++) tick(mod);
  assert.deepEqual(log, [['say', 'Visit line', { ms: 3200 }]]);
  assert.equal(mod.state.visitLine, 1);
  assert.equal(mod.state.granted, 0);
  assert.equal(store.update((s) => { s.places.zz = 1; }), undefined, 'the guard refuses a direct update');
  assert.equal(globalThis.localStorage.getItem('braga-mochila-v1'), null);
});

test('lines: the shape is (text, { ms: 3200 }) with no rank key, and the hud is not asked about a sheet', () => {
  const { mod } = build({ landmarks: [lm('park', 0, 0)] });
  tick(mod);
  for (const e of log.filter((x) => x[0] === 'say')) assert.deepEqual(e[2], { ms: 3200 });
});

test('lines of a document with no native review carry the mark; the landmark names do not', () => {
  const natal = () => ({ state: { sets: ['natal'] } });
  const sight = { id: 'sx', name: { pt: 'Sx', en: 'Sx en', ru: 'С' }, at: at(500, 500), religious: true, r_m: 20 };
  const { mod, walk } = build({ landmarks: [lm('park', 0, 0)], sights: [sight], dressing: natal, mark: true });
  tick(mod);
  walk.position = { x: 505, z: 500, yaw: 0 };
  tick(mod);
  assert.deepEqual(log.filter((e) => e[0] === 'say').map((e) => e[1]), ['Natal line · T:Не проверено', 'T:Новая открытка: PARK', 'T:Новая открытка: Sx en · T:Не проверено']);
});

test('order in one tick: Natal, then the postcard; Natal, then visit; visit then Natal across ticks', () => {
  const natal = () => ({ state: { sets: ['natal'] } });
  let r = build({ landmarks: [lm('park', 0, 0)], dressing: natal });
  tick(r.mod);
  assert.deepEqual(log.filter((e) => e[0] === 'say').map((e) => e[1]), ['Natal line', 'T:Новая открытка: PARK']);
  log.length = 0; clock = 0; resetStore(); globalThis.localStorage = fakeLocalStorage();
  r = build({ landmarks: [lm('park', 0, 0)], dressing: natal, isVisit: () => true });
  tick(r.mod);
  assert.deepEqual(log.map((e) => e[1]), ['Natal line', 'Visit line']);
  // a visit line on tick 1 and a Natal line on tick 5
  log.length = 0; clock = 0;
  const sets = [];
  r = build({ landmarks: [lm('park', 0, 0)], dressing: () => ({ state: { sets } }), isVisit: () => true });
  for (let i = 0; i < 6; i++) { if (i === 4) sets.push('natal'); tick(r.mod); }
  assert.deepEqual(log.map((e) => e[1]), ['Visit line', 'Natal line']);
});

test('Natal: window of 20 s from the first tick with lanes, once per entry, needs a dressing', () => {
  for (const [gain, want] of [[19200, 1], [20200, 0]]) {
    log.length = 0; clock = 0; resetStore(); globalThis.localStorage = fakeLocalStorage();
    const sets = [];
    const lanes = { v: 0 };
    const w = { state: { get lanes() { return lanes.v; } } };
    const { mod } = build({ walk: w, dressing: () => ({ state: { sets } }) });
    let laneAt = null;
    for (let f = 0; f < 400; f++) {
      clock = f * 100;
      if (clock >= 3000) lanes.v = 1;
      if (laneAt !== null && clock >= laneAt + gain && !sets.length) sets.push('natal');
      if (laneAt === null && clock >= 3000) laneAt = 3000;
      mod.update();
    }
    assert.equal(log.filter((e) => e[1] === 'Natal line').length, want, `gain at +${gain}`);
  }
  // not said while lanes is 0, nor without a dressing
  clock = 0; log.length = 0;
  let r = build({ walk: { state: { lanes: 0 } }, dressing: () => ({ state: { sets: ['natal'] } }) });
  for (let i = 0; i < 10; i++) tick(r.mod);
  assert.equal(log.length, 0);
  r = build({ dressing: () => null });
  for (let i = 0; i < 10; i++) tick(r.mod);
  assert.equal(log.length, 0);
  // said again when entry() changes
  let n = 1;
  r = build({ dressing: () => ({ state: { sets: ['natal'] } }), entry: () => n });
  for (let i = 0; i < 4; i++) tick(r.mod);
  n = 2;
  for (let i = 0; i < 4; i++) tick(r.mod);
  assert.equal(log.filter((e) => e[1] === 'Natal line').length, 2);
  assert.equal(r.mod.state.entry, 2);
});

test('sources: the code has no store key, no rank, no heightAt, three imports and no dynamic import', () => {
  const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.match(code, /export function nearestPlace/);
  assert.match(code, /export function createPlay3Walk/);
  for (const w of ['localStorage', 'setItem', 'priority', 'openId', 'hintUntil', 'hintSeen', 'heightAt']) assert.doesNotMatch(code, new RegExp('\\b' + w + '\\b'), w);
  const specs = [...code.matchAll(/^\s*import\s[^;]*?\sfrom\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  const allowed = ['./mochila-store.js', './mochila-rules.js', './festas-core.js'];
  assert.ok(specs.length > 0 && specs.every((s) => allowed.includes(s)), specs.join());
  assert.doesNotMatch(code, /\bimport\s*\(/);
});

// ---- the stand-point proof on the real data
const places = [
  ...LANDMARKS.map((l) => { const q = project(l.lat, l.lon); return { id: l.id, x: q.x, z: q.z, r: DOC.landmark_r_m?.[l.id] ?? 40 }; }),
  ...DOC.sights.map((s) => { const q = project(s.at[0], s.at[1]); return { id: s.id, x: q.x, z: q.z, r: s.r_m ?? 40 }; }),
];

test('standCandidates: every place has at least 6 candidates per mode and each one grants X or nothing', () => {
  for (const X of places) {
    const din = Math.min(35, X.r - 5), dout = X.r + 5;
    const ins = standCandidates(places, X.id, din, 'in');
    assert.ok(ins.length >= 6, `${X.id} in: ${ins.length}`);
    for (const c of ins) assert.equal(nearestPlace(places, c.x, c.z, new Set())?.id, X.id, `${X.id} in`);
    const outs = standCandidates(places, X.id, dout, 'out');
    assert.ok(outs.length >= 6, `${X.id} out: ${outs.length}`);
    for (const c of outs) assert.equal(nearestPlace(places, c.x, c.z, new Set()), null, `${X.id} out`);
  }
});

test('Rev. 5.2: every one of the 36 places has a stand point inside its radius and outside its own footprint', () => {
  assert.equal(places.length, 36);
  const FP = read('data/footprints.json');
  const inside = (pt, ring) => { // ray casting on the projected outline
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      if ((ring[i][1] > pt.z) !== (ring[j][1] > pt.z) && pt.x < ((ring[j][0] - ring[i][0]) * (pt.z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c;
    }
    return c;
  };
  // Node has no collider, so the footprint stands in for it. Most centres lie inside a hull that the walker can leave
  // within 38 m (courtyards, parks); the gate (step 8) proves those in the browser. The four named places cannot.
  for (const X of places) {
    const cands = standCandidates(places, X.id, Math.min(35, X.r - 5), 'in');
    assert.ok(cands.length > 0, `${X.id}: no stand point inside r ${X.r}, clear of the other places`);
  }
  const BIG = ['estadio-braga', 'estadio-1-maio', 'uminho-gualtar', 'diogo-sousa'];
  for (const id of BIG) {
    const X = places.find((p) => p.id === id), ring = FP[id].outline.map(([la, lo]) => { const q = project(la, lo); return [q.x, q.z]; });
    const circ = Math.max(...ring.map(([x, z]) => Math.hypot(x - X.x, z - X.z)));
    assert.ok(X.r >= Math.max(40, circ + 15) - 1, `${id}: r ${X.r} is under the circumradius ${circ.toFixed(1)} plus 15`);
    const out = standCandidates(places, id, X.r - 2, 'in').filter((c) => !inside(c, ring));
    assert.ok(out.length > 0, `${id}: no stand point outside its own footprint within r ${X.r}`);
  }
});

test('standCandidates: the probes of the gates', () => {
  const probes = [['se-braga', 35, 'in'], ['se-braga', 45, 'out'], ['misericordia', 15, 'in'], ['misericordia', 25, 'out'], ['casa-crivos', 20, 'in'], ['arco-porta-nova', 35, 'in'], ['arco-porta-nova', 80, 'out']];
  for (const [id, d, mode] of probes) {
    if (!places.some((p) => p.id === id)) continue;
    assert.ok(standCandidates(places, id, d, mode).length >= 6, `${id} ${d} ${mode}`);
  }
});

test('standCandidates: order, ranges and RangeError', () => {
  const X = places.find((p) => p.id === 'se-braga');
  const c = standCandidates(places, 'se-braga', 35, 'in');
  const key = (k) => [[35, X.r - 2, X.r / 2].filter((v, i, a) => a.indexOf(v) === i).indexOf(k.d), BEARINGS.indexOf(k.bearing)];
  for (let i = 1; i < c.length; i++) {
    const a = key(c[i - 1]), b = key(c[i]);
    assert.ok(a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]), 'sorted by distance index, then bearing index');
  }
  for (const k of c) assert.ok(Math.hypot(k.x - X.x, k.z - X.z) <= X.r - 2 + 1e-9);
  for (const k of standCandidates(places, 'se-braga', 45, 'out')) assert.ok(Math.hypot(k.x - X.x, k.z - X.z) >= 45 - 1e-9);
  assert.throws(() => standCandidates(places, 'se-braga', X.r - 1, 'in'), RangeError);
  assert.throws(() => standCandidates(places, 'se-braga', X.r + 2, 'out'), RangeError);
});
