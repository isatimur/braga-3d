#!/usr/bin/env node
// Precompute the tunnel cuttings of the road network (src/network-pre.js)
// into data/network-pre.json.
//
//   node scripts/precompute-network.mjs            write the file (npm run prebuild)
//   node scripts/precompute-network.mjs --check    fail when the file is missing or stale
//
// Runs after precompute-fits.mjs: it lays the pads of data/landmark-fits.json
// on the ground the way main.js does (lite fits, padFor, addPad), builds the
// network without a precomputed answer and packs what planCuts did. Braga
// only; another city has no file and the app runs planCuts at boot.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProjection } from '../src/geo.js';
import { padFor, setDims } from '../src/fit.js';
import { liteFit } from '../src/fit-pre.js';
import { buildNetwork } from '../src/road-network.js';
import { packCuts } from '../src/network-pre.js';
import { clearCity, createZone } from '../src/rodovia-core.js';
import { fitsHash } from './fits-hash.mjs';
import { networkHash } from './network-hash.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
export const NET_FILE = resolve(ROOT, 'data/network-pre.json');
const load = (f) => JSON.parse(readFileSync(resolve(ROOT, f), 'utf8'));

// The world the boot sees when it builds the network: every pad laid.
// Returns { roads, proj } (a fresh roads object: buildNetwork memoizes on it).
export function bootWorld(fitsFile) {
  const city = load('cities/braga.json');
  setDims(existsSync(resolve(ROOT, 'data/dimensions.json')) ? load('data/dimensions.json') : {});
  const landmarks = load('data/landmarks.json').filter((l) => Number.isFinite(Number(l.lat)) && Number.isFinite(Number(l.lon)));
  const roads = load('data/roads.json');
  const footprints = load('data/footprints.json');
  const terrain = load('data/terrain.json');
  const proj = createProjection(roads.origin, roads.bbox, landmarks, { ...terrain, walkDistricts: city.walk_districts || [] });
  const ctx = { project: proj.project, rawAt: proj.terrain.rawAt, heightAt: proj.terrain.heightAtNoPads, footprints };
  const fits = landmarks.map((l) => liteFit(l, ctx, fitsFile.fits[l.id]));
  const park = city.rodovia_default === true ? createZone(proj.project, proj.S) : null;
  if (park) proj.terrain.addPad(park.pad);
  for (const f of fits) if (!f.fallback) proj.terrain.addPad(padFor(f));
  return { roads: park ? clearCity({ roads }, park, proj.project).roads : roads, proj };
}

export function computeNetworkPre(fitsFile) {
  const { roads, proj } = bootWorld(fitsFile);
  const net = buildNetwork(roads, proj.project, proj.heightAt);
  return packCuts({ cuts: net.cuts, Y0: net.Y0, CW: net.CW }, { Y: net.Y, HID: net.HID, portals: net.portals, ways: net.ways });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const inputs = ['data/landmarks.json', 'data/roads.json', 'data/footprints.json', 'data/terrain.json', 'cities/braga.json', 'data/landmark-fits.json'];
  if (inputs.some((f) => !existsSync(resolve(ROOT, f)))) {
    console.log('network-pre.json: skipped (this checkout has no braga data or fits)');
  } else {
    const hash = networkHash(ROOT);
    if (process.argv.includes('--check')) {
      const file = existsSync(NET_FILE) ? JSON.parse(readFileSync(NET_FILE, 'utf8')) : null;
      if (!file || file.hash !== hash) {
        console.error(`network-pre.json is ${file ? 'stale' : 'missing'} (run npm run prebuild)`);
        process.exit(1);
      }
      console.log(`network-pre.json ok (${file.pre.idx.length} points, ${file.pre.cuts.length} cuts, hash ${hash})`);
    } else {
      const fitsFile = load('data/landmark-fits.json');
      if (fitsFile.hash !== fitsHash(ROOT)) {
        console.error('network-pre.json: data/landmark-fits.json is stale (run precompute-fits.mjs first)');
        process.exit(1);
      }
      const t0 = performance.now();
      const pre = computeNetworkPre(fitsFile);
      writeFileSync(NET_FILE, JSON.stringify({ hash, pre }));
      console.log(`network-pre.json: ${pre.idx.length} points, ${pre.cuts.length} cuts, hash ${hash}, ${(performance.now() - t0).toFixed(0)} ms`);
    }
  }
}
