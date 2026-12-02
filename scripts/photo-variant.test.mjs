// src/photo-variant.js: the variant name and the photo choice per network class.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { smallVariantUrl, photoPlan, SMALL_MAX_BYTES } from '../src/photo-variant.js';
import { PROFILES } from '../src/net-adapt.js';

test('variant name sits next to the original', () => {
  assert.equal(smallVariantUrl('assets/img/se-braga.jpg'), 'assets/img/se-braga.sm.webp');
  assert.equal(smallVariantUrl('/assets/img/a-1.JPEG?v=3'), '/assets/img/a-1.sm.webp?v=3');
  assert.equal(smallVariantUrl('assets/img/a.png#x'), 'assets/img/a.sm.webp#x');
  assert.equal(smallVariantUrl('assets/img/a.webp'), null);
  assert.equal(smallVariantUrl(''), null);
  assert.equal(smallVariantUrl(null), null);
});

test('choice per network class', () => {
  const url = '/assets/img/se-braga.jpg';
  for (const cls of ['fast', 'medium', 'offline']) {
    assert.deepEqual(photoPlan(url, PROFILES[cls]), { mode: 'full', src: url, full: url }, cls);
  }
  assert.deepEqual(photoPlan(url, PROFILES.slow), { mode: 'small', src: '/assets/img/se-braga.sm.webp', full: url });
  // no variant name: the old tap-to-load rule
  assert.deepEqual(photoPlan('/x/a.webp', PROFILES.slow), { mode: 'tap', src: null, full: '/x/a.webp' });
});

test('every committed original has a variant within the size cap', () => {
  const dir = new URL('../assets/img/', import.meta.url).pathname;
  for (const f of readdirSync(dir).filter((n) => /\.jpg$/.test(n))) {
    const sm = join(dir, smallVariantUrl(f));
    assert.ok(existsSync(sm), `${f} has no .sm.webp`);
    assert.ok(statSync(sm).size <= SMALL_MAX_BYTES, `${sm} over the cap`);
  }
});
