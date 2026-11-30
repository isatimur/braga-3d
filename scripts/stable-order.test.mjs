// node --test scripts/stable-order.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stableOrder } from './stable-order.mjs';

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
