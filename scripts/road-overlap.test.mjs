import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overlapOf, onStreet, clipOutOfStreets, ON_STREET } from './road-overlap.mjs';

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const area = (xy) => {
  let a = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) a += xy[j][0] * xy[i][1] - xy[i][0] * xy[j][1];
  return Math.abs(a / 2);
};
// a fake mask: a street along y = 0 that is 8 m wide, a pedestrian square at x 100..120
const street = rect(-1000, -4, 1000, 4);
const square = rect(100, 20, 120, 40);
const inRect = (x, y, r) => x >= r[0][0] && x <= r[2][0] && y >= r[0][1] && y <= r[2][1];
const mask = {
  carriage: (x, y) => (inRect(x, y, street) ? { label: 'Rua Teste' } : null),
  area: (x, y) => inRect(x, y, square),
  blockers: () => [street, square],
};

test('overlapOf measures the street and the square under an outline', () => {
  const o = overlapOf(mask, rect(0, -10, 10, 10)); // 20 x 10, 8 m of it on the street
  assert.equal(o.area, 200);
  assert.equal(o.road, 80);
  assert.equal(o.ped, 0);
  assert.equal(o.street, 'Rua Teste');
  const p = overlapOf(mask, rect(100, 30, 110, 50)); // half in the square
  assert.equal(p.ped, 100);
});

test('onStreet: a strip of a big outline is on the street, a few square metres are not', () => {
  assert.ok(onStreet({ area: 200, road: 80, ped: 0 }));
  assert.ok(onStreet({ area: 4000, road: 61, ped: 0 })); // big outline: the absolute rule
  assert.ok(!onStreet({ area: 4000, road: 40, ped: 0 })); // under 15 % and under 60 m2
  assert.ok(!onStreet({ area: 200, road: ON_STREET.minM2 - 1, ped: 0 }));
  assert.ok(onStreet({ area: 100, ped: 40, road: 0 })); // a square counts for a Microsoft outline
  assert.ok(!onStreet({ area: 100, ped: 40, road: 0 }, { osm: true })); // not for OSM: kiosks stand in squares
});

test('clipOutOfStreets keeps the houses on both sides and nothing on the street', () => {
  const row = rect(0, -20, 60, 20); // two houses with the street between
  const rings = clipOutOfStreets(mask, row);
  assert.equal(rings.length, 2);
  for (const r of rings) {
    assert.ok(!onStreet(overlapOf(mask, r)));
    assert.ok(area(r) > 400 && area(r) < 60 * 15.5, `area ${area(r)}`);
  }
});

test('clipOutOfStreets leaves an outline off the street alone', () => {
  assert.equal(clipOutOfStreets(mask, rect(0, 10, 20, 30)), null);
});

test('clipOutOfStreets drops an outline that lies in the street', () => {
  assert.deepEqual(clipOutOfStreets(mask, rect(0, -3, 20, 3)), []);
});
