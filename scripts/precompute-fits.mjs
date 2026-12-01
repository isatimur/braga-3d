#!/usr/bin/env node
// Precompute the landmark fits (src/fit-pre.js) into data/landmark-fits.json.
//
//   node scripts/precompute-fits.mjs            write the file (npm run prebuild)
//   node scripts/precompute-fits.mjs --check    fail when the file is missing or stale
//
// The fits run on the same inputs as main.js start(): the projection with the
// city's walk districts, the terrain before any pad, the footprints and
// data/dimensions.json. Braga only: another city has no file and the app fits
// at boot, as before.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProjection } from '../src/geo.js';
import { fitLandmark, setDims } from '../src/fit.js';
import { packFit } from '../src/fit-pre.js';
import { loadCityModels } from '../src/models.js';
import { fitsHash } from './fits-hash.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
export const FITS_FILE = resolve(ROOT, 'data/landmark-fits.json');

const load = (f) => JSON.parse(readFileSync(resolve(ROOT, f), 'utf8'));

// The packed fit of every landmark of data/landmarks.json, by id.
export async function computeFits() {
  const city = load('cities/braga.json');
  setDims(existsSync(resolve(ROOT, 'data/dimensions.json')) ? load('data/dimensions.json') : {});
  await loadCityModels('braga');
  const landmarks = load('data/landmarks.json').filter((l) => Number.isFinite(Number(l.lat)) && Number.isFinite(Number(l.lon)));
  const roads = load('data/roads.json');
  const footprints = load('data/footprints.json');
  const terrain = load('data/terrain.json');
  const proj = createProjection(roads.origin, roads.bbox, landmarks, { ...terrain, walkDistricts: city.walk_districts || [] });
  const warn = console.warn;
  console.warn = () => {}; // the deviation warnings belong to check-fit
  const fits = {};
  try {
    for (const l of landmarks) {
      fits[l.id] = packFit(fitLandmark(l, { project: proj.project, rawAt: proj.terrain.rawAt, heightAt: proj.terrain.heightAtNoPads, footprints }));
    }
  } finally {
    console.warn = warn;
  }
  return fits;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const hash = fitsHash(ROOT);
  const inputs = ['data/landmarks.json', 'data/roads.json', 'data/footprints.json', 'data/terrain.json', 'cities/braga.json'];
  if (inputs.some((f) => !existsSync(resolve(ROOT, f)))) {
    console.log('landmark-fits.json: skipped (this checkout has no braga data)');
  } else if (process.argv.includes('--check')) {
    const file = existsSync(FITS_FILE) ? JSON.parse(readFileSync(FITS_FILE, 'utf8')) : null;
    if (!file || file.hash !== hash) {
      console.error(`landmark-fits.json is ${file ? 'stale' : 'missing'} (run npm run prebuild)`);
      process.exit(1);
    }
    console.log(`landmark-fits.json ok (${Object.keys(file.fits).length} landmarks, hash ${hash})`);
  } else {
    const t0 = performance.now();
    const fits = await computeFits();
    writeFileSync(FITS_FILE, JSON.stringify({ hash, fits }));
    console.log(`landmark-fits.json: ${Object.keys(fits).length} landmarks, hash ${hash}, ${(performance.now() - t0).toFixed(0)} ms`);
  }
}
