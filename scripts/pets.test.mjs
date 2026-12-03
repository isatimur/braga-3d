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

test('a: the geometry has 12 parts, 432 vertices and 144 triangles', async () => {
  const { petGeometry } = await import('../src/pets.js');
  const g = petGeometry();
  assert.equal(PARTS.length, 12);
  assert.equal(g.attributes.position.count, 432);
  assert.equal(g.attributes.position.count / 3, 144);
  assert.equal(new Set(g.attributes.aPart.array).size, 12);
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

// ---- c: petsErrors, placement, data pins
const { petsErrors, PHASE5_TOTAL, wordIds } = await import('../src/pets-check.js');
const { loadWorld, residentErrors, SEEDS, toM, RULES } = await import('./place-pets.mjs');
const { createProjection } = await import('../src/geo.js');
const { propAt } = await import('../src/dressing-core.js');
const { PEOPLE } = await import('../src/street-missions-data.js');
const clone = (x) => JSON.parse(JSON.stringify(x));
const EV = read('docs/evidence/play-mobile-v3/phase-6-placement.json');
const CITY = read('cities/braga.json');
const GLOSSARY_IDS = new Set(read('data/learn.json').glossary.map((g) => g.id));
const ZONES = [...new Set(SEEDS.map((s) => s[5]))];
const ANCHORS = new Set([
  ...read('data/landmarks.json').map((l) => l.id),
  ...read('data/dressing.json').points.map((p) => p.id),
  ...read('data/pois.json').pois.map((p) => p.id),
]);
const ctxOf = (over = {}) => ({ anchors: ANCHORS, glossaryIds: GLOSSARY_IDS, glossaryTotal: GLOSSARY_IDS.size, placement: [], zones: ZONES, ...over });
const WORLD = DOC ? loadWorld() : null;
const rules = (errs) => errs.map((x) => x.split(':')[0]);

test('c: the real data passes; each rule has a failing fixture', { skip: !DOC }, () => {
  const ok = petsErrors(DOC, ctxOf({ placement: residentErrors(WORLD, DOC.residents) }));
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.notices.length, 1);
  assert.match(ok.notices[0], /^pets words: 17 of 17 ids missing in data\/learn\.json \(Phase 5 is not merged\)$/);
  const bad = (rule, mut, over) => {
    const d = clone(DOC);
    mut(d);
    const r = petsErrors(d, ctxOf(over));
    assert.ok(rules(r.errors).includes(rule), `${rule}: ${JSON.stringify(r.errors)}`);
  };
  bad('E1', (d) => { d.fiction = false; });
  bad('E1', (d) => { delete d.ui.liked.ru; });
  bad('E2', (d) => { d.residents[1].id = d.residents[0].id; });
  bad('E2', (d) => { d.residents[0].breed = 'nope'; });
  bad('E3', (d) => { d.residents[0].coat.base = 'verde'; });
  bad('E3', (d) => { d.residents[0].coat.second = null; });
  bad('E4', (d) => { d.breeds[0].shape.h = 3; });
  bad('E5', (d) => { d.residents[10].collar = false; });
  bad('E5', (d) => { d.residents[0].perch_m = 0.4; });
  bad('E6', () => {}, { placement: ['x: P3 person 2.0 m < 12'] });
  bad('E7', () => {}, { placement: ['x: P5 prop 1.0 m < 1.5'] });
  bad('E8', () => {}, { placement: ['x: P8 area 1000 m > 900'] });
  bad('E10', (d) => { d.residents[0].seed.anchor = 'nowhere'; });
  bad('E9', () => {}, { glossaryTotal: PHASE5_TOTAL, glossaryIds: new Set(['gato']) });
});

test('c: E9 in four modes', { skip: !DOC }, () => {
  const ids = wordIds(DOC);
  assert.equal(ids.length, 17);
  const a = petsErrors(DOC, ctxOf({ glossaryIds: null }));
  assert.deepEqual(a.errors, []);
  assert.deepEqual(a.notices, ['pets words: data/learn.json did not parse, E9 not run']);
  const b = petsErrors(DOC, ctxOf({ glossaryIds: new Set(), glossaryTotal: 22 }));
  assert.deepEqual(b.errors, []);
  assert.equal(b.notices.length, 1);
  const c = petsErrors(DOC, ctxOf({ glossaryIds: new Set(ids.slice(1)), glossaryTotal: PHASE5_TOTAL }));
  assert.equal(c.errors.length, 1);
  assert.match(c.errors[0], /^E9:/);
  const d = petsErrors(DOC, ctxOf({ glossaryIds: new Set(ids.slice(1)), glossaryTotal: 22 }));
  assert.equal(d.errors.length, 1);
  assert.deepEqual(petsErrors(DOC, ctxOf({ glossaryIds: new Set(ids), glossaryTotal: 22 })).errors, []);
});

test('c: residentErrors fails four negative fixtures', { skip: !DOC }, () => {
  const [mla, mlo] = CITY.ms_centre;
  const msC = toM(mla, mlo);
  const bld = read('data/buildings.json').buildings.find((b) => b.p.length === 4 && b.p.every((q) => Math.hypot(...toM(q[0], q[1]).map((v, i) => v - msC[i])) < 300));
  const bc = [bld.p.reduce((s, q) => s + q[0], 0) / 4, bld.p.reduce((s, q) => s + q[1], 0) / 4];
  const dress = read('data/dressing.json');
  const site = dress.sets.flatMap((s) => s.sites).find((s) => s.id === 'natal/republica');
  const tree = site.props.find((p) => p.solid_r === 7);
  const rosa = PEOPLE.find((p) => p.name === 'Dona Rosa');
  const jesus = read('data/landmarks.json').find((l) => l.id === 'bom-jesus');
  const cases = [
    ['P1', bc],
    ['P5', propAt(site, tree, 41.5503)],
    ['P3', [rosa.at[0] + 2 / 110574, rosa.at[1]]],
    ['P8', [jesus.lat, jesus.lon]],
  ];
  for (const [rule, at] of cases) {
    const errs = residentErrors(WORLD, [{ id: 'fx', at, home_m: 1 }]);
    assert.ok(errs.some((e) => e.includes(` ${rule} `)), `${rule}: ${JSON.stringify(errs)}`);
  }
});

test('c: the data pins the evidence, the seeds and the palette', { skip: !DOC }, () => {
  assert.deepEqual(DOC.palette, COAT_HEX);
  assert.deepEqual(DOC.residents.map((r) => r.id), SEEDS.map((s) => s[0]));
  assert.equal(new Set(DOC.residents.map((r) => r.id)).size, 20);
  DOC.residents.forEach((r, i) => {
    const e = EV.residents.find((x) => x.id === r.id);
    assert.deepEqual(r.at, e.at, r.id);
    assert.equal(r.yaw_deg, e.yaw_deg, r.id);
    const [id, anchor, dx, dz, home, zone] = SEEDS[i];
    assert.deepEqual(r.seed, { anchor, dx, dz }, id);
    assert.equal(r.home_m, home);
    assert.equal(r.zone, zone);
  });
  assert.equal(PEOPLE.length, 8);
  assert.equal(RULES.PERSON_M, PERSON_M);
});

test('c: metres equal the projection; pairs near the show radius; counts at the three poses', { skip: !DOC }, () => {
  const proj = createProjection(CITY.origin, null, []).project;
  const pets = DOC.residents.map((r, i) => {
    const [x, z] = toM(r.at[0], r.at[1]);
    const c = proj(r.at[0], r.at[1]);
    assert.ok(Math.hypot(x - c.x / S, z - c.z / S) < 0.05, r.id);
    return makePet(r, i, DOC.breeds.find((b) => b.id === r.breed), c.x / S, c.z / S);
  });
  const pairs = [];
  let maxNear = 0;
  for (const a of pets) {
    let n = 0;
    for (const b of pets) {
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d <= 60) n++;
      if (a.index < b.index && d >= 59.9 && d <= 66.1) pairs.push(`${a.id}-${b.id}`);
    }
    maxNear = Math.max(maxNear, n);
  }
  // Rev. 5.1 listed three pairs. The browser tour (Gate 4 step 3) found roofed and blocked cells under five seeds,
  // EXTRA_SOLIDS moved Farrusco, Bolacha, Lua, Pipoca and Salsicha, and Bolacha now lies 59.9-66.1 m from Piloto.
  // Dream round (2026-12-03): the Natal stage stands on the Praça fountain, so place-pets moved Bolacha off it
  // (data/pets.json, the evidence file), and the pair bolacha-piloto no longer lies at the show radius.
  assert.deepEqual(pairs.sort(), ['mel-bobi', 'piloto-bobi', 'tareco-mimi'].sort());
  assert.ok(maxNear <= 4, `${maxNear}`);
  const budget = read('perf/budgets.json').walk;
  for (const pose of [budget.probe.start, budget.sites['avenida-central'], budget.sites['se-braga']]) {
    assert.equal(shown(pets, { x: pose.x / S, z: pose.z / S }, 16, []).length, 2);
  }
  // the carry case with the real positions
  const by = Object.fromEntries(pets.map((p) => [p.id, p]));
  assert.deepEqual(shown(pets, by.mimi, 16, [by.tareco]).map((p) => p.id).filter((id) => ['tareco', 'mimi'].includes(id)), ['tareco', 'mimi']);
  assert.deepEqual(shown(pets, by.mimi, 16, []).map((p) => p.id).filter((id) => ['tareco', 'mimi'].includes(id)), ['mimi']);
});
