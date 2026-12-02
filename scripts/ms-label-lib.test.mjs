// node --test scripts/ms-label-lib.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawSample, allocate, dedupe, orthoUrl, wilson, pooledRate, score, finalLabels } from './ms-label-lib.mjs';
import { M_LON, M_LAT } from './geo-lib.mjs';

const pop = (nc, nr) => ({
  core: Array.from({ length: nc }, (_, i) => ({ id: `c${String(i).padStart(5, '0')}` })),
  ring: Array.from({ length: nr }, (_, i) => ({ id: `r${String(i).padStart(5, '0')}` })),
});
const ids = (rows) => rows.map((r) => r.id);

test('1. same seed same ids, other seed differs, input order does not matter', () => {
  const p = pop(300, 1000);
  assert.deepEqual(ids(drawSample(p, 50, 7)), ids(drawSample(p, 50, 7)));
  assert.notDeepEqual(ids(drawSample(p, 50, 7)), ids(drawSample(p, 50, 8)));
  const q = { core: [...p.core].reverse(), ring: [...p.ring].reverse() };
  assert.deepEqual(ids(drawSample(q, 50, 7)), ids(drawSample(p, 50, 7)));
});

test('2. split 48 / 202, unique ids, duplicate counts once, strata mixed', () => {
  assert.deepEqual(allocate({ core: 15839, ring: 66480 }, 250), { core: 48, ring: 202 });
  const rows = drawSample(pop(15839, 66480), 250, 1);
  assert.equal(new Set(ids(rows)).size, 250);
  assert.equal(rows.filter((r) => r.stratum === 'core').length, 48);
  const first = rows.slice(0, 20).map((r) => r.stratum);
  assert.ok(first.includes('core') && first.includes('ring'));
  assert.equal(dedupe([{ id: 'a', x: 1 }, { id: 'a', x: 2 }, { id: 'b' }]).length, 2);
  assert.equal(dedupe([{ id: 'a', x: 1 }, { id: 'a', x: 2 }])[0].x, 1);
});

test('3. the WMS url: bbox s,w,n,e, 480 px, layer, M_LON', () => {
  const u = new URL(orthoUrl(41.55, -8.42));
  assert.equal(u.searchParams.get('layers'), 'Ortos2021-RGB');
  assert.equal(u.searchParams.get('width'), '480');
  assert.equal(u.searchParams.get('height'), '480');
  const [s, w, n, e] = u.searchParams.get('bbox').split(',').map(Number);
  assert.ok(Math.abs(n - s - 60 / M_LAT) < 1e-9);
  assert.ok(Math.abs(e - w - 60 / M_LON) < 1e-9);
  assert.ok(s < 41.55 && 41.55 < n && w < -8.42 && -8.42 < e);
});

test('4. Wilson intervals', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.0006, `${a} vs ${b}`);
  const [l0, u0] = wilson(0, 250);
  near(l0, 0); near(u0, 0.015);
  const [l5, u5] = wilson(5, 250);
  near(l5, 0.009); near(u5, 0.046);
});

test('6. pooled rate', () => {
  assert.ok(Math.abs(pooledRate([{ N: 15839, rate: 0.02 }, { N: 66480, rate: 0 }]) - 0.0038) < 5e-5);
});

const mkSample = (extra = {}) => ({
  v: 1, seed: 1, n: 4, pop: { core: 100, ring: 300 },
  rows: [
    { n: 1, id: 'a', stratum: 'core', area_m2: 50 }, { n: 2, id: 'b', stratum: 'ring', area_m2: 60 },
    { n: 3, id: 'c', stratum: 'ring', area_m2: 70 }, { n: 4, id: 'd', stratum: 'ring', area_m2: 80 },
  ], ...extra,
});
const L = (id, label, kind) => ({ id, label, kind, note: '' });
const B = (id) => L(id, 'building', '');
const all = (f) => ['a', 'b', 'c', 'd'].map(f);

test('5. score rejects bad input; resolved overrides; present drops a missing id', () => {
  const s = mkSample();
  assert.throws(() => score(s, all(B).concat([]).slice(0, 3), all(B), [], []), /missing id d/);
  assert.throws(() => score(s, [...all(B).slice(0, 3), L('d', 'maybe')], all(B), [], []), /bad label/);
  assert.throws(() => score(s, [...all(B), B('a')], all(B), [], []), /duplicate id a/);
  assert.throws(() => score(s, [...all(B), B('zz')], all(B), [], []), /not in the sample/);
  assert.throws(() => score(s, [...all(B).slice(0, 3), L('d', 'false')], all(B), [], []), /false without kind/);
  const l1 = [...all(B).slice(0, 3), L('d', 'false', 'tree')];
  assert.throws(() => score(s, l1, all(B), [], []), /no final label for d/);
  const r = score(s, l1, all(B), [], [L('d', 'false', 'tree')]);
  assert.equal(r.false, 1);
  assert.equal(score(s, l1, all(B), [], [B('d')]).false, 0);
  const p = score(s, all(B), all(B), [], [], { present: new Set(['a', 'b', 'c']) });
  assert.deepEqual(p.gone, ['d']);
  assert.equal(p.n, 3);
  assert.equal(p.strata.ring.N, 300 * (2 / 3));
});

test('5b. labels3 that is not building must be resolved', () => {
  const s = mkSample();
  assert.throws(() => finalLabels(s, all(B), all(B), [L('b', 'false', 'tree')], []), /no final label for b/);
});

test('7. a from sample: counts only; crown decision', () => {
  const rows = Array.from({ length: 28 }, (_, i) => ({ n: i + 1, id: `x${i}`, stratum: i < 7 ? 'core' : 'ring', area_m2: 40 }));
  const s = { v: 1, from: 'crown-shadow.json', n: 28, rows };
  const mk = (nb) => rows.map((r, i) => (i < nb ? B(r.id) : L(r.id, 'false', 'tree')));
  const one = score(s, mk(1), mk(1), [], [], { tag: 'crown', today: '2026-12-02' });
  assert.equal(one.pooled, undefined);
  assert.equal(one.decision.realShedRate, 0.0357);
  assert.equal(one.decision.decision, 'enforce');
  assert.equal(score(s, mk(2), mk(2), [], [], { tag: 'crown' }).decision.decision, 'report-only');
  const unclear = rows.map((r, i) => (i < 2 ? L(r.id, 'unclear', 'other') : L(r.id, 'false', 'tree')));
  assert.equal(score(s, unclear, unclear, [], [], { tag: 'crown' }).decision.decision, 'report-only');
  assert.equal(score(s, mk(1), mk(1), [], []).decision, undefined);
});
