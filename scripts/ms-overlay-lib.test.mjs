import test from 'node:test';
import assert from 'node:assert/strict';
import { toPixel, ringTouchesCrop, osmPolygons, kappa, overlayRates } from './ms-overlay-lib.mjs';
import { windowOf, svgPoint } from './ms-label-lib.mjs';

test('the crop centre maps to pixel 240,240', () => {
  const [x, y] = toPixel([41.5, -8.4], 41.5, -8.4);
  assert.ok(Math.abs(x - 240) < 1e-6 && Math.abs(y - 240) < 1e-6);
});

test('window corners map to the crop corners (north-west is 0,0)', () => {
  const b = windowOf(41.5, -8.4);
  const nw = toPixel([b.n, b.w], 41.5, -8.4);
  const se = toPixel([b.s, b.e], 41.5, -8.4);
  assert.ok(Math.abs(nw[0]) < 1e-6 && Math.abs(nw[1]) < 1e-6);
  assert.ok(Math.abs(se[0] - 480) < 1e-6 && Math.abs(se[1] - 480) < 1e-6);
});

test('same formula as the sheet', () => {
  const v = [41.5003, -8.3996];
  assert.deepEqual(toPixel(v, 41.5, -8.4), svgPoint(v, 41.5, -8.4));
});

test('kappa: perfect, and chance-level agreement', () => {
  assert.equal(kappa(['a', 'b', 'a'], ['a', 'b', 'a']), 1);
  assert.equal(kappa(['a', 'a', 'b', 'b'], ['a', 'b', 'a', 'b']), 0);
});

test('overlayRates leaves unclear out of the denominator', () => {
  const rows = [
    { stratum: 'core', label: 'false' }, { stratum: 'core', label: 'building' },
    { stratum: 'ring', label: 'offset' }, { stratum: 'ring', label: 'unclear' },
  ];
  const r = overlayRates(rows, () => [0, 1]);
  assert.equal(r.pooled.denom, 3);
  assert.ok(Math.abs(r.pooled.false_rate - 1 / 3) < 1e-9);
  assert.equal(r.strata.ring.denom, 1);
  assert.equal(r.strata.ring.offset_rate, 1);
});

test('osmPolygons keeps only rings that touch the crop', () => {
  const near = [[41.5001, -8.4001], [41.5002, -8.4], [41.5, -8.3999]];
  const far = [[41.6, -8.5], [41.6001, -8.5], [41.6, -8.5001]];
  assert.equal(ringTouchesCrop(far, 41.5, -8.4), false);
  const out = osmPolygons([near, far], 41.5, -8.4);
  assert.equal(out.length, 1);
  assert.equal(out[0].length, 3);
});
