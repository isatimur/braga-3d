#!/usr/bin/env node
// Validates <data dir>/routes.json with the route editor's validator
// (src/route-edit-core.js), so a file the editor exports and the file the app
// ships follow one set of rules.
//
// This is the superset of the route rules in check-data.mjs. It checks the
// same things (ids, stops, legs, times, distances) and also the editor's
// limits and the optional "translations" and "day" fields. One difference:
// check-data demands exactly 3 routes (the Braga content contract); this
// script accepts 1 to 50, because a file from the editor can hold any number.
//
// Usage: node scripts/check-routes.mjs [--city braga] [--file path/to/routes.json]
// Exit code: 0 when the file is valid, 1 when it has errors.
import { existsSync, readFileSync } from 'node:fs';
import { CITY, dataPath } from './city-lib.mjs';
import { validateRoutesFile, formatErrors } from '../src/route-edit-core.js';

const argv = process.argv.slice(2);
const at = argv.findIndex((a) => a === '--file' || a.startsWith('--file='));
const file = at < 0 ? dataPath('routes.json') : argv[at].includes('=') ? argv[at].slice('--file='.length) : argv[at + 1];
if (!file || !existsSync(file) || !existsSync(CITY.landmarksPath)) {
  console.log(`check-routes: no routes or landmarks for ${CITY.id}, skipped`);
  process.exit(at < 0 ? 0 : 1);
}
const raw = JSON.parse(readFileSync(CITY.landmarksPath, 'utf8'));
const landmarks = (Array.isArray(raw) ? raw : raw.landmarks).map((l) => ({ id: l.id, lat: l.lat, lon: l.lon }));
let parsed;
try {
  parsed = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`  file: not valid JSON (${String(e.message).slice(0, 80)})`);
  console.error(`check-routes: ${CITY.id} FAILED (1)`);
  process.exit(1);
}
const errors = validateRoutesFile(parsed, { landmarks, bbox: CITY.wide_bbox });
if (errors.length) {
  for (const line of formatErrors(errors, 50)) console.error(`  ${line}`);
  console.error(`check-routes: ${CITY.id} FAILED (${errors.length})`);
  process.exit(1);
}
console.log(`check-routes: ${CITY.id} routes.json OK`);
