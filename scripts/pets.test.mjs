// Unit tests of the resident pets (src/pets-core.js, docs/specs/play-mobile-v3-phase-6.md, Gate 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { SHOW_M, HIDE_M, CAP, CAP_LITE, PET_PERIOD, POSES, PARTS, PIVOTS, EARS, TAILS, POSE, COAT_HEX, hash01, shapeOf, makePet, rowsOf, shown, mirror } from '../src/pets-core.js';
import { hash01 as ruleHash } from '../src/mochila-rules.js';
import { PERSON_M } from '../src/festas-core.js';
import { S } from '../src/geo.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const text = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const has = existsSync(new URL('../data/pets.json', import.meta.url));
const DOC = has ? read('data/pets.json') : null;

// a synthetic breed list of the 11 breeds of the spec, for tests that run before data/pets.json exists
const SHAPES = [
  ['gato', 'cat', 0.24, 1.15, 0.55, 'prick', 'long-up', 'short', 0.35],
  ['podengo', 'dog', 0.45, 1.25, 0.58, 'prick-large', 'sickle', 'short', 1.1],
  ['castro-laboreiro', 'dog', 0.58, 1.2, 0.5, 'drop', 'down', 'short', 1.0],
  ['serra-da-estrela', 'dog', 0.68, 1.25, 0.46, 'drop-small', 'hook', 'long', 0.9],
  ['cao-de-agua', 'dog', 0.52, 1.15, 0.5, 'drop', 'curl', 'curly', 1.0],
  ['rafeiro-alentejo', 'dog', 0.72, 1.2, 0.5, 'drop', 'down', 'short', 0.95],
  ['perdigueiro', 'dog', 0.54, 1.2, 0.52, 'drop-long', 'short', 'short', 1.1],
  ['barbado', 'dog', 0.52, 1.15, 0.5, 'drop', 'curl', 'long', 1.0],
  ['teckel', 'dog', 0.22, 1.8, 0.35, 'drop-long', 'down', 'short', 1.1],
  ['labrador', 'dog', 0.56, 1.2, 0.5, 'drop', 'otter', 'short', 1.0],
  ['rafeiro', 'dog', 0.4, 1.2, 0.52, 'half', 'up', 'short', 0.9],
].map(([id, species, h, len, leg, ears, tail, fur, snout]) => ({ id, species, shape: { h, len, leg, ears, tail, fur, snout } }));
const ALL = DOC ? DOC.breeds : SHAPES;

test('b: shapeOf keeps the standing height for all 11 breeds', () => {
  assert.equal(ALL.length, 11);
  for (const b of ALL) {
    const s = shapeOf(b);
    assert.ok(Math.abs(s.k * (s.L + 0.25) - b.shape.h) < 1e-9, b.id);
  }
  const t = shapeOf(SHAPES.find((b) => b.id === 'teckel'));
  assert.ok(Math.abs(t.k - 0.572) < 1e-3 && Math.abs(t.L - 0.1346) < 1e-3 && Math.abs(t.ls - 1.154) < 1e-3);
});

// ---- d: shown
const mk = (id, index, x, z) => ({ id, index, species: 'cat', x, z, yaw: 0, pose: 0, y: 0, slot: -1 });
test('d: shown caps, sorts by index and keeps the hysteresis band', () => {
  const pets = Array.from({ length: 20 }, (_, i) => mk('p' + i, i, (19 - i) * 3, 0));
  for (const cap of [CAP_LITE, CAP]) {
    const r = shown(pets, { x: 0, z: 0 }, cap, []);
    assert.equal(r.length, cap);
    assert.deepEqual(r.map((p) => p.index), r.map((p) => p.index).sort((a, b) => a - b));
    // the nearest are the highest indices here
    assert.ok(r.every((p) => p.index >= 20 - cap));
  }
  // an equal distance goes to the lower index
  const tie = [mk('a', 0, 5, 0), mk('b', 1, -5, 0), mk('c', 2, 0, 5)];
  assert.deepEqual(shown(tie, { x: 0, z: 0 }, 2, []).map((p) => p.id), ['a', 'b']);
  // nothing beyond 60 m is new; a kept pet stays to 66 m
  const far = [mk('x', 0, 61, 0), mk('y', 1, 60, 0), mk('z', 2, 66, 0), mk('w', 3, 66.01, 0)];
  assert.deepEqual(shown(far, { x: 0, z: 0 }, 16, []).map((p) => p.id), ['y']);
  assert.deepEqual(shown(far, { x: 0, z: 0 }, 16, far).map((p) => p.id), ['x', 'y', 'z']);
  // no flicker at 63 m over 100 random steps
  let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const one = [mk('f', 0, 63, 0)];
  let cur = shown(one, { x: 0, z: 0 }, 16, []);
  for (let i = 0; i < 100; i++) {
    const w = { x: (rnd() - 0.5) * 0.4, z: (rnd() - 0.5) * 0.4 };
    const next = shown(one, w, 16, cur);
    assert.equal(next.length, cur.length);
    cur = next;
  }
});

// ---- e: makePet, rowsOf, mirror
test('e: makePet, rowsOf and mirror', { skip: !DOC }, () => {
  const idx = DOC.residents.findIndex((r) => r.id === 'mimi');
  const r = DOC.residents[idx];
  const b = DOC.breeds.find((x) => x.id === r.breed);
  const p = makePet(r, idx, b, 10, -4);
  assert.equal(p.species, 'cat');
  assert.equal(p.pose, POSES.indexOf('sit'));
  assert.ok(Math.abs(p.yaw - (r.yaw_deg * Math.PI) / 180) < 1e-12);
  const row = rowsOf(p, DOC);
  assert.equal(row.look[0], 3); // laranja
  assert.equal(row.look[1], 4); // calico, no collar
  assert.equal(row.look[3], hash01(idx, 0x5e7e75));
  const a = rowsOf({ ...p, slot: 0 }, DOC), c = rowsOf({ ...p, slot: 9 }, DOC);
  assert.deepEqual(a, c);
  const plain = DOC.residents.findIndex((x) => x.coat.pattern === 'plain');
  assert.equal(rowsOf(makePet(DOC.residents[plain], plain, DOC.breeds.find((x) => x.id === DOC.residents[plain].breed), 0, 0), DOC).look[0], 6);
  const pets = DOC.residents.map((x, i) => makePet(x, i, DOC.breeds.find((y) => y.id === x.breed), i, 2 * i));
  const m = mirror(pets, S), m2 = mirror(pets, S);
  assert.equal(m.length, 20);
  assert.notEqual(m, m2);
  assert.deepEqual(m.map((q) => q.id), DOC.residents.map((x) => x.id));
  assert.ok(Math.abs(m[3].x - 3 * S) < 1e-12 && Math.abs(m[3].z - 6 * S) < 1e-12);
  assert.deepEqual(Object.keys(m[0]).sort(), ['id', 'pose', 'slot', 'x', 'y', 'z']);
});

// ---- f: idle terms, tables
const idle = (t, seed, on, dog) => {
  const ph = on * seed * 6.2832;
  return [0.005 * Math.sin(2.4 * t + ph), (dog ? 0.18 : 0.25) * Math.sin(1.3 * t + ph), 0.25 * Math.pow(Math.max(0, Math.sin(0.7 * t + 5 * ph)), 20)];
};
test('f: idle wraps at PET_PERIOD and is exactly zero at rest', () => {
  for (const seed of [0, 0.31, 0.77]) for (const t of [0, 3.3, 41.9]) {
    const a = idle(t, seed, 1, true), b = idle(t + PET_PERIOD, seed, 1, true);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-9);
  }
  for (const seed of [0, 0.5, 0.99]) for (const dog of [true, false]) assert.deepEqual(idle(0, seed, 0, dog), [0, 0, 0]);
  assert.equal(POSE.length, 4);
  for (const row of POSE) { assert.equal(row.length, 9); assert.ok(row.every(Number.isFinite)); }
  assert.equal(EARS.length, 6);
  assert.equal(TAILS.length, 8);
  assert.ok([...EARS, ...TAILS].flat().every(Number.isFinite));
  assert.equal(PARTS.length, 12);
  for (const hx of Object.values(COAT_HEX)) assert.match(hx, /^#[0-9a-f]{6}$/);
  for (let i = 0; i < 50; i++) assert.equal(hash01(i, 0x5e7e75), ruleHash(i, 0x5e7e75));
  assert.equal(PERSON_M, 12);
  assert.equal(SHOW_M, 60);
  assert.equal(HIDE_M, 66);
});

// ---- g: sources
test('g: the sources keep out of three.js, storage and the quiet rule', () => {
  const core = text('src/pets-core.js');
  assert.ok(!/from\s+['"](three|\.\/mochila-rules\.js|\.\/mochila-core\.js)/.test(core));
  assert.ok(!/localStorage|setItem/.test(core));
  for (const f of ['src/pets-core.js', 'src/pets.js']) {
    if (!existsSync(new URL(`../${f}`, import.meta.url))) continue;
    assert.ok(!/setItem|localStorage|quietNear/.test(text(f)), f);
  }
});

// ---- h: the shape transform (a JavaScript mirror, not shipped)
const roll = (x, y, px, py, a) => [px + (x - px) * Math.cos(a) + (y - py) * Math.sin(a), py + (y - py) * Math.cos(a) - (x - px) * Math.sin(a)];
const yaw = (x, z, px, pz, a) => [px + (x - px) * Math.cos(a) - (z - pz) * Math.sin(a), pz + (z - pz) * Math.cos(a) + (x - px) * Math.sin(a)];
function earBase(s, sgn) {
  const dL = s.L - 0.25, dz = 0.3 * (s.ls - 1);
  const [size, droop] = EARS[s.earsCode];
  const [px, py, pz] = [sgn * PIVOTS.ear[0], PIVOTS.ear[1], PIVOTS.ear[2]];
  const part = PARTS[sgn > 0 ? 4 : 5];
  const shape = (x, y, z) => {
    x = px + (x - px) * size; y = py + (y - py) * size; z = pz + (z - pz) * size;
    [x, y] = roll(x, y, px, py, sgn * droop * 1.35);
    return [x, y + dL, z + dz];
  };
  return { base: shape(px, py, pz), top: shape(px, part[3], pz), dL, dz };
}
test('h: pivots and the shape transform', () => {
  const ear = PARTS[4], tail = PARTS[10];
  assert.ok(Math.abs(PIVOTS.ear[0] - (ear[0] + ear[1]) / 2) < 1e-9 && Math.abs(PIVOTS.ear[1] - ear[2]) < 1e-9 && Math.abs(PIVOTS.ear[2] - (ear[4] + ear[5]) / 2) < 1e-9);
  assert.ok(Math.abs(PIVOTS.tail[1] - (tail[2] + tail[3]) / 2) < 1e-9 && Math.abs(PIVOTS.tail[2] - tail[5]) < 1e-9 && PIVOTS.tail[0] === 0);
  for (const b of ALL) {
    const s = shapeOf(b), dL = s.L - 0.25, dz = 0.3 * (s.ls - 1);
    assert.ok(Math.abs(PARTS[0][2] + dL - s.L) < 1e-9 && Math.abs(PARTS[0][3] + dL - (s.L + 0.25)) < 1e-9);
    assert.ok(Math.abs(PARTS[6][3] * (s.L / 0.25) - s.L) < 1e-9);
    // the head box on the neck box: the head keeps its offset to the neck
    assert.ok(PARTS[2][4] >= PARTS[1][4] && PARTS[2][4] <= PARTS[1][5]);
    assert.ok(Math.abs(PARTS[10][5] - dz - -0.3 * s.ls) < 1e-9);
    for (const sgn of [1, -1]) {
      const e = earBase(s, sgn);
      const want = [sgn * PIVOTS.ear[0], PIVOTS.ear[1] + dL, PIVOTS.ear[2] + dz];
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(e.base[i] - want[i]) < 1e-9, `${b.id} ear ${sgn} axis ${i}`);
      assert.ok(Math.abs(e.base[1] - (0.68 + dL)) < 1e-9);
      assert.ok(Math.abs(e.base[0]) >= PARTS[2][0] * 0 && Math.abs(e.base[0]) <= PARTS[2][1]);
      assert.ok(e.base[2] >= PARTS[2][4] + dz - 1e-9 && e.base[2] <= PARTS[2][5] + dz + 1e-9);
      // a roll of the base centre about Pe by any idle angle leaves it on Pe
      const r = roll(e.base[0], e.base[1], want[0], want[1], 0.7);
      assert.ok(Math.abs(r[0] - want[0]) < 1e-9 && Math.abs(r[1] - want[1]) < 1e-9);
    }
  }
  // the worked teckel example
  const t = earBase(shapeOf(SHAPES.find((b) => b.id === 'teckel')), 1);
  assert.ok(Math.abs(t.base[0] - 0.0525) < 1e-3 && Math.abs(t.base[1] - 0.5646) < 1e-3 && Math.abs(t.base[2] - 0.4062) < 1e-3);
  assert.ok(Math.abs(t.top[0] - 0.2136) < 1e-3 && Math.abs(t.top[1] - 0.6124) < 1e-3 && Math.abs(t.top[2] - 0.4062) < 1e-3);
  // the helpers: a point above the pivot (roll) and behind it (yaw) move toward +x for a positive angle
  assert.ok(roll(0, 1, 0, 0, 0.3)[0] > 0);
  assert.ok(yaw(0, -1, 0, 0, 0.3)[0] > 0);
});
