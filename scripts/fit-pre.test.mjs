// Precomputed landmark fits (src/fit-pre.js, data/landmark-fits.json): for all
// landmarks, the file holds what the runtime fit gives, and a lite fit built
// from it pads the ground exactly like the full one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createProjection } from '../src/geo.js';
import { fitLandmark, padFor, setDims } from '../src/fit.js';
import { liteFit, packFit, usablePre } from '../src/fit-pre.js';
import { loadCityModels } from '../src/models.js';
import { fitsHash } from './fits-hash.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const load = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const haveData = ['data/landmarks.json', 'data/roads.json', 'data/footprints.json', 'data/terrain.json', 'cities/braga.json'].every((f) => existsSync(new URL(`../${f}`, import.meta.url)));
const skip = haveData ? false : 'no braga data in this checkout';

// numbers equal within float noise (the smoothed ground is order dependent at about 1e-6 units)
function same(a, b, path) {
  if (typeof a === 'number' && typeof b === 'number') {
    assert.ok(Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(a)), `${path}: ${a} vs ${b}`);
  } else if (a && b && typeof a === 'object') {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), `${path}: keys`);
    for (const k of Object.keys(a)) same(a[k], b[k], `${path}.${k}`);
  } else assert.equal(a, b, path);
}

async function world() {
  const city = load('cities/braga.json');
  setDims(existsSync(new URL('../data/dimensions.json', import.meta.url)) ? load('data/dimensions.json') : {});
  await loadCityModels('braga');
  const landmarks = load('data/landmarks.json');
  const roads = load('data/roads.json');
  const terrain = load('data/terrain.json');
  const proj = createProjection(roads.origin, roads.bbox, landmarks, { ...terrain, walkDistricts: city.walk_districts || [] });
  const ctx = { project: proj.project, rawAt: proj.terrain.rawAt, heightAt: proj.terrain.heightAtNoPads, footprints: load('data/footprints.json') };
  return { landmarks, ctx };
}

test('data/landmark-fits.json is fresh and matches the runtime fit for every landmark', { skip }, async () => {
  const file = load('data/landmark-fits.json');
  assert.equal(file.hash, fitsHash(ROOT), 'stale file: run npm run prebuild');
  const { landmarks, ctx } = await world();
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const l of landmarks) {
      const pre = file.fits[l.id];
      assert.ok(pre, `${l.id} is in the file`);
      same(packFit(fitLandmark(l, ctx)), pre, l.id);
    }
  } finally {
    console.warn = warn;
  }
  assert.equal(Object.keys(file.fits).length, landmarks.length);
});

test('a lite fit pads the ground like the full fit', { skip }, async () => {
  const file = load('data/landmark-fits.json');
  const { landmarks, ctx } = await world();
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const l of landmarks) {
      const full = fitLandmark(l, ctx);
      const lite = liteFit(l, ctx, file.fits[l.id]);
      assert.equal(lite.lite, true);
      if (full.fallback) {
        assert.equal(lite.fallback, true);
        continue;
      }
      const a = padFor(full);
      const b = padFor(lite);
      for (const k of ['cx', 'cz', 'ux', 'uz', 'hu', 'hv', 'fall', 'y']) same(a[k], b[k], `${l.id} pad.${k}`);
      assert.equal(!!a.yAt, !!b.yAt, `${l.id}: part pad level`);
      if (a.yAt) {
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
          const x = a.cx + (i * a.hu) / 3;
          const z = a.cz + (j * a.hv) / 3;
          same(a.yAt(0, 0, x, z), b.yAt(0, 0, x, z), `${l.id} pad level`);
        }
      }
      // the box, pivot and the numbers the pins and labels read
      same(lite.box.min.toArray(), full.box.min.toArray(), `${l.id} box`);
      same(lite.frameBox.max.toArray(), full.frameBox.max.toArray(), `${l.id} frameBox`);
      same(lite.pivot.toArray(), full.pivot.toArray(), `${l.id} pivot`);
      same(lite.sizeM, full.sizeM, `${l.id} sizeM`);
      assert.equal(lite.geometry.userData.type, full.geometry.userData.type, `${l.id} type`);
    }
  } finally {
    console.warn = warn;
  }
});

test('usablePre ignores a file from another build', () => {
  assert.equal(usablePre({ hash: 'a', fits: { x: 1 } }, 'b'), null);
  assert.equal(usablePre({ hash: 'a', fits: { x: 1 } }, ''), null);
  assert.equal(usablePre(null, 'a'), null);
  assert.deepEqual(usablePre({ hash: 'a', fits: { x: 1 } }, 'a'), { x: 1 });
});
