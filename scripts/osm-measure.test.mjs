// node --test scripts/osm-measure.test.mjs — the math behind scripts/check-osm.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipSegment, clipLine, lengthIn, pointSegDist, distToLines, samples, quantile, coverageTable } from './osm-measure.mjs';

const box = { x0: 0, y0: 0, x1: 10, y1: 10 };
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

test('clipSegment keeps the part inside the box', () => {
  assert.deepEqual(clipSegment([-5, 5], [15, 5], box), [[0, 5], [10, 5]]);
  assert.deepEqual(clipSegment([2, 2], [8, 8], box), [[2, 2], [8, 8]]);
  assert.equal(clipSegment([-5, -5], [-1, 20], box), null);
  assert.equal(clipSegment([11, 0], [11, 10], box), null); // parallel, outside
});

test('lengthIn sums the clipped pieces of a polyline', () => {
  // in at x 0, out at x 10, back in on the return leg
  near(lengthIn([[-5, 5], [15, 5], [15, 8], [5, 8]], box), 10 + 5);
  near(lengthIn([[20, 20], [30, 30]], box), 0);
  assert.equal(clipLine([[1, 1], [1, 1]], box).length, 0); // a zero-length segment adds nothing
});

test('pointSegDist and distToLines', () => {
  near(pointSegDist([5, 3], [0, 0], [10, 0]), 3);
  near(pointSegDist([-3, 4], [0, 0], [10, 0]), 5); // past the end: to the end point
  near(pointSegDist([1, 1], [2, 2], [2, 2]), Math.SQRT2); // a point segment
  near(distToLines([5, 3], [[[0, 0], [10, 0]], [[0, 4], [10, 4]]]), 1);
  assert.equal(distToLines([0, 0], []), Infinity);
});

test('samples walk a segment every step, ends included', () => {
  const s = samples([[[0, 0], [10, 0]]], 2.5);
  assert.equal(s.length, 5);
  assert.deepEqual(s.at(-1), [10, 0]);
  assert.equal(samples([[[0, 0], [0.2, 0]]], 1).length, 2);
});

test('quantile interpolates and handles the edges', () => {
  assert.equal(quantile([], 0.95), null);
  assert.equal(quantile([7], 0.95), 7);
  near(quantile([0, 10], 0.95), 9.5);
  near(quantile([4, 1, 3, 2, 5], 0.5), 3);
  near(quantile(Array.from({ length: 101 }, (_, i) => i), 0.95), 95);
});

test('coverageTable is length-weighted per class, with an "all" row last', () => {
  const osm = [
    { cls: 'footway', id: 'w1', len: 100 },
    { cls: 'footway', id: 'w2', len: 300 },
    { cls: 'residential', id: 'w3', len: 600 },
  ];
  const drawn = [
    { cls: 'footway', id: 'w1', len: 98 },
    { cls: 'residential', id: 'w3', len: 600 },
  ];
  const dist = [{ cls: 'footway', d: 0.5 }, { cls: 'footway', d: 1.5 }, { cls: 'residential', d: 0.1 }];
  const t = coverageTable(osm, drawn, dist);
  assert.deepEqual(t.map((r) => r.cls), ['residential', 'footway', 'all']);
  const foot = t.find((r) => r.cls === 'footway');
  near(foot.cover, 98 / 400);
  near(foot.byId, 100 / 400); // w1 is drawn, w2 is not
  near(foot.p95, 1.45);
  assert.equal(foot.max, 1.5);
  const all = t.at(-1);
  near(all.osmM, 1000);
  near(all.drawnM, 698);
  near(all.byId, 0.7);
  assert.equal(all.n, 3);
  // a class only drawn, not in OSM: coverage has no denominator
  const extra = coverageTable([], [{ cls: 'path', id: 'w9', len: 5 }], []);
  assert.equal(extra[0].cover, null);
  assert.equal(extra[0].p95, null);
});
