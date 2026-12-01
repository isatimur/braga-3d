// node --test scripts/stable-order.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { stableOrder, stableSeeds } from './stable-order.mjs';
import { placeViolations, outlineKey } from './ms-gates.mjs';
import { dataPath } from './geo-lib.mjs';

const r = (key, x = 0, y = 0) => ({ key, x, y });
const keys = (next, order) => order.map((j) => next[j].key);

test('the same list in another order goes back to the old order', () => {
  const prev = [r('a'), r('b'), r('c')];
  const next = [r('c'), r('a'), r('b')];
  const s = stableOrder(prev, next);
  assert.deepEqual(keys(next, s.order), ['a', 'b', 'c']);
  assert.deepEqual([s.kept, s.changed, s.added, s.moved, s.gone], [3, 0, 0, 0, 0]);
});

test('new records go last', () => {
  const prev = [r('a'), r('b')];
  const next = [r('n', 500, 500), r('b'), r('a'), r('m', 900, 900)];
  const s = stableOrder(prev, next);
  assert.deepEqual(keys(next, s.order), ['a', 'b', 'n', 'm']);
  assert.equal(s.added, 2);
  assert.equal(s.moved, 0);
});

test('a redrawn outline takes the place of the one it replaces', () => {
  const prev = [r('a', 0, 0), r('b', 100, 0), r('c', 200, 0)];
  const next = [r('a', 0, 0), r('c', 200, 0), r('far', 900, 0), r('b2', 103, 1)];
  const s = stableOrder(prev, next);
  assert.deepEqual(keys(next, s.order), ['a', 'b2', 'c', 'far']);
  assert.deepEqual([s.kept, s.changed, s.added, s.moved, s.gone], [2, 1, 1, 0, 0]);
});

test('a new record far away fills a free place before the list grows', () => {
  const prev = [r('a'), r('b', 100, 0), r('c')];
  const next = [r('a'), r('c'), r('n', 900, 900)];
  const s = stableOrder(prev, next);
  assert.deepEqual(keys(next, s.order), ['a', 'n', 'c']);
  assert.deepEqual([s.added, s.moved, s.gone], [1, 0, 1]);
});

test('more gone than new: only records from the end move', () => {
  const prev = [r('a'), r('b'), r('c'), r('d'), r('e')];
  const next = [r('a'), r('c'), r('e')];
  const s = stableOrder(prev, next);
  assert.deepEqual(keys(next, s.order), ['a', 'e', 'c']);
  assert.deepEqual([s.kept, s.moved, s.gone], [3, 1, 2]);
});

test('twins (equal keys) each keep a place; every record is placed once', () => {
  const prev = [r('a'), r('t'), r('t'), r('b')];
  const next = [r('t'), r('b'), r('t'), r('a'), r('t')];
  const s = stableOrder(prev, next);
  assert.deepEqual(keys(next, s.order), ['a', 't', 't', 'b', 't']);
  assert.deepEqual([...s.order].sort(), [0, 1, 2, 3, 4]);
});

test('an empty old list keeps the new order', () => {
  const next = [r('x'), r('y')];
  assert.deepEqual(stableOrder([], next).order, [0, 1]);
  assert.deepEqual(stableOrder([r('x')], []).order, []);
});

// ---- S1: placeViolations (tests 10 to 12) ----
const mk = (n) => Array.from({ length: n }, (_, i) => r('k' + i, i * 100, 0));
const mulberry32 = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test('10. remove one from the middle of 1 000: only the hole closes', () => {
  const prev = mk(1000);
  const next = prev.filter((_, i) => i !== 400);
  const s = stableOrder(prev, next);
  assert.equal(s.order.length, 999);
  for (let i = 0; i < 999; i++) if (i !== 400) assert.equal(next[s.order[i]].key, prev[i].key);
  assert.deepEqual(placeViolations(prev, next, s.order), []);
  const swapped = s.order.slice();
  [swapped[10], swapped[11]] = [swapped[11], swapped[10]];
  assert.deepEqual(placeViolations(prev, next, swapped), [10, 11]);
});

test('11. remove 10 seeded-random records: kept places hold their key, movers come from the end', () => {
  const prev = mk(1000);
  const rng = mulberry32(11);
  const gone = new Set();
  while (gone.size < 10) gone.add(Math.floor(rng() * 1000));
  const next = prev.filter((_, i) => !gone.has(i));
  const s = stableOrder(prev, next);
  assert.deepEqual(placeViolations(prev, next, s.order), []);
  s.order.forEach((j, i) => {
    if (next[j].key !== prev[i].key) assert.ok(Number(next[j].key.slice(1)) >= 990, 'a mover came from the last 10 places');
  });
});

test('12. replay on real data', (t) => {
  const p = dataPath('buildings-ms.json');
  if (!existsSync(p)) return t.skip('no MS data');
  const prev = JSON.parse(readFileSync(p, 'utf8')).buildings.map((b) => ({ key: outlineKey(b.p), x: 0, y: 0 }));
  prev.forEach((q, i) => ((q.x = i * 100), (q.y = 0)));
  const rng = mulberry32(12);
  const gone = new Set();
  while (gone.size < 25) gone.add(Math.floor(rng() * prev.length));
  const next = prev.filter((_, i) => !gone.has(i));
  for (let i = 0; i < 5; i++) next.push({ key: 'new' + i, x: -1e7 - i * 1000, y: 1e7 });
  const s = stableOrder(prev, next);
  assert.deepEqual(placeViolations(prev, next, s.order), []);
});

test('placeViolations: a duplicate key gives no false violation', () => {
  const prev = [r('t'), r('t'), r('b')];
  const next = [r('t'), r('b')];
  const s = stableOrder(prev, next);
  assert.deepEqual(placeViolations(prev, next, s.order), []);
});

// ---- S3: stableSeeds (tests S3-3 to S3-6) ----
const rec = (n, sd = 0) => ({ b: { p: [[n, 1], [n, 2], [n + 1, 2]] }, sd });
const docOf = (list, gaps = []) => ({ gaps, buildings: list.map((x) => ({ p: x.b.p })) });
const seedsOf = (list) => list.map((x) => x.sd);

test('S3-3. the same set in another order gets the order and seeds of the file', () => {
  const written = [rec(1), rec(2), rec(3), rec(4)];
  const doc = docOf(written);
  const shuffled = [rec(3, 0), rec(1, 1), rec(4, 2), rec(2, 3)];
  const out = stableSeeds(doc, shuffled);
  assert.deepEqual(out.map((x) => x.b.p[0][0]), [1, 2, 3, 4]);
  assert.deepEqual(seedsOf(out), [0, 1, 2, 3]);
});

test('S3-4. a vanished record leaves a gap; the others keep their seed', () => {
  const doc = docOf([rec(1), rec(2), rec(3), rec(4)], []);
  const out = stableSeeds(doc, [rec(1), rec(3), rec(4)]);
  assert.deepEqual(seedsOf(out), [0, 2, 3]);
  // the written file with a gap at 1: record 1 has seed 2 (i + gaps at or below)
  const doc2 = docOf([rec(1), rec(3), rec(4)], [1]);
  assert.deepEqual(seedsOf(stableSeeds(doc2, [rec(4), rec(1), rec(3)])), [0, 2, 3]);
});

test('S3-5. new records go after the largest written seed, in list order; twins take two seeds', () => {
  const doc = docOf([rec(1), rec(2), rec(2)], [1]); // seeds 0, 2, 3
  const out = stableSeeds(doc, [rec(9), rec(2), rec(1), rec(8), rec(2)]);
  assert.deepEqual(out.map((x) => x.b.p[0][0]), [1, 2, 2, 9, 8]);
  assert.deepEqual(seedsOf(out), [0, 2, 3, 4, 5]);
});

test('S3-6. real data: a shuffled copy of the file comes back record for record', (t) => {
  const p = dataPath('buildings.json');
  if (!existsSync(p)) return t.skip('no buildings.json');
  const doc = JSON.parse(readFileSync(p, 'utf8'));
  const list = doc.buildings.map((b, i) => ({ b, sd: i }));
  const rng = mulberry32(36);
  const sh = list.slice();
  for (let i = sh.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [sh[i], sh[j]] = [sh[j], sh[i]];
  }
  const out = stableSeeds(doc, sh);
  assert.equal(out.length, list.length);
  // records with one ring (twins) are interchangeable, so compare the ring and the seed
  out.forEach((x, i) => assert.equal(JSON.stringify(x.b.p), JSON.stringify(doc.buildings[i].p)));
  // seeds equal the seedOf rule of the file
  let gi = 0;
  out.forEach((x, i) => {
    while (gi < doc.gaps.length && doc.gaps[gi] <= i + gi) gi++;
    assert.equal(x.sd, i + gi);
  });
});
