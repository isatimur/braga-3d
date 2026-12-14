import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, WIFI_BYTES, presetPacks, presetBytes, presetOf, needsWifi } from '../src/offline-presets.js';
import { PACKS } from './pack-manifest.mjs';
import '../public/sw-core.js';

// the live sizes of the 2026-12-14 build
const live = {
  core: { bytes: 30.0e6, missingBytes: 30.0e6 },
  ring: { bytes: 4.0e6, missingBytes: 0 },
  photos: { bytes: 3.8e6, missingBytes: 3.8e6 },
  photosFull: { bytes: 58.9e6, missingBytes: 58.9e6 },
};

test('Standard is the old default; Ultra is every pack', () => {
  assert.deepEqual(presetPacks('standard'), ['core', 'ring', 'photos']);
  assert.deepEqual([...presetPacks('ultra')].sort(), [...PACKS].sort());
  assert.deepEqual([...globalThis.swCore.PACK_NAMES].sort(), [...PACKS].sort());
  assert.deepEqual(presetPacks('nope'), []);
});

test('every preset pack is a real pack and core is always in', () => {
  for (const p of PRESETS) {
    assert.ok(p.packs.includes('core'), p.id);
    for (const n of p.packs) assert.ok(PACKS.includes(n), `${p.id}: ${n}`);
  }
});

test('preset sizes add up the packs', () => {
  assert.equal(presetBytes(live, 'standard'), 37.8e6);
  assert.equal(Math.round(presetBytes(live, 'ultra')), 96.7e6);
  assert.equal(presetBytes(live, 'standard', { missing: true }), 33.8e6);
  assert.equal(presetBytes(undefined, 'ultra'), 0);
  assert.equal(presetBytes({ core: { bytes: 5 } }, 'ultra'), 5);
});

test('Ultra is over the Wi-Fi line, Standard is not', () => {
  assert.equal(WIFI_BYTES, 50e6);
  assert.equal(needsWifi(presetBytes(live, 'ultra')), true);
  assert.equal(needsWifi(presetBytes(live, 'standard')), false);
  assert.equal(needsWifi(50e6), false);
  assert.equal(needsWifi(50e6 + 1), true);
});

test('presetOf names the ticked set, whatever the order', () => {
  assert.equal(presetOf(['photos', 'core', 'ring']), 'standard');
  assert.equal(presetOf(['core', 'ring', 'photos', 'photosFull']), 'ultra');
  assert.equal(presetOf(['core', 'ring']), null);
  assert.equal(presetOf(['core', 'photosFull']), null);
  assert.equal(presetOf([]), null);
});

test('a download that stopped half way resumes: stored hashes are not planned again', () => {
  const core = globalThis.swCore;
  const manifest = {
    schema: 1, version: 'v1',
    packs: {
      core: { files: [['a.json', 10, 'h1'], ['b.json', 20, 'h2']] },
      ring: { files: [] },
      photos: { files: [] },
      photosFull: { files: [['p.jpg', 1000, 'h3'], ['q.jpg', 2000, 'h4']] },
    },
  };
  const fresh = core.planDownload(manifest, presetPacks('ultra'), new Set());
  assert.equal(fresh.count, 4);
  const after = core.planDownload(manifest, presetPacks('ultra'), new Set(['h1', 'h3']));
  assert.equal(after.count, 2);
  assert.equal(after.bytes, 2020);
});
