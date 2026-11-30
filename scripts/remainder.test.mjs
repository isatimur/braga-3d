import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remainderRings } from './remainder.mjs';

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const area = (xy) => {
  let a = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) a += xy[j][0] * xy[i][1] - xy[i][0] * xy[j][1];
  return Math.abs(a / 2);
};
const inside = (x, y, xy) => {
  let c = false;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const a = xy[i];
    const b = xy[j];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

test('a row outline with one mapped house keeps the rest of the row', () => {
  // a 60 x 12 m row; OSM maps the 10 m house at its west end
  const rings = remainderRings(rect(0, 0, 60, 12), [rect(0, 0, 10, 12)]);
  assert.equal(rings.length, 1);
  const a = area(rings[0]);
  assert.ok(a > 520 && a < 600, `area ${a}`); // 50 x 12 less the 2 m margin
  // the kept walls keep the outline's own corners
  assert.ok(rings[0].some((p) => p[0] === 60 && p[1] === 12));
  assert.ok(rings[0].some((p) => p[0] === 60 && p[1] === 0));
  // nothing of it lies on the mapped house
  for (const [x, y] of rings[0]) assert.ok(x >= 10, `x ${x}`);
});

test('an outline a little larger than the mapped house leaves nothing', () => {
  assert.deepEqual(remainderRings(rect(-2, -2, 22, 14), [rect(0, 0, 20, 12)]), []);
});

test('a mapped house in the middle splits the row in two', () => {
  const rings = remainderRings(rect(0, 0, 70, 12), [rect(30, -1, 40, 13)]);
  assert.equal(rings.length, 2);
  for (const r of rings) assert.ok(area(r) > 300 && area(r) < 360, `area ${area(r)}`);
});

test('a small leftover is dropped', () => {
  assert.deepEqual(remainderRings(rect(0, 0, 20, 12), [rect(0, 0, 14, 12)]), []);
});

test('no ring covers a blocker that stands inside the outline', () => {
  const hole = rect(20, 20, 30, 30);
  const rings = remainderRings(rect(0, 0, 50, 50), [hole]);
  assert.ok(rings.length >= 1);
  const total = rings.reduce((s, r) => s + area(r), 0);
  assert.ok(total > 2000 && total < 2400, `total ${total}`);
  for (const r of rings) assert.equal(inside(25, 25, r), false);
});

test('the result does not change from run to run', () => {
  const poly = [[0, 0], [40, 3], [38, 30], [-2, 26]];
  const a = remainderRings(poly, [rect(0, 0, 12, 12)]);
  const b = remainderRings(poly, [rect(0, 0, 12, 12)]);
  assert.deepEqual(a, b);
  assert.equal(a.length, 1);
});
