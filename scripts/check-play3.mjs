#!/usr/bin/env node
// The play3 content check (docs/specs/play-mobile-v3.md): one loop over the
// data files of the parts. A file that is absent is skipped; with none of
// them it prints "play3: no data" and exits 0. npm run verify runs it.
//
//   node scripts/check-play3.mjs [--city braga] [--strict]
//
// Phase 0 has the file loop only: a file that exists must parse. Phase 1 adds
// dressingErrors and the warn rule (D19); later phases add their own checks.
import { readFileSync, existsSync } from 'node:fs';

// play3 is Braga only: another city (or one this checkout does not hold) has
// no data. city-lib.mjs reads --city at import and throws for an unknown city,
// so the check of the name comes first; the city is then resolved through it.
const ci = process.argv.indexOf('--city');
if (ci >= 0 && process.argv[ci + 1] !== 'braga') {
  console.log('play3: no data');
  process.exit(0);
}
const { dataPath } = await import('./city-lib.mjs');

// name -> check(doc) -> { errors, warnings, summary }; null: no check yet
const FILES = {
  'dressing.json': null,
  'mochila.json': null,
  'pets.json': null,
};

let seen = 0, errorCount = 0;
for (const [name, check] of Object.entries(FILES)) {
  const file = dataPath(name);
  if (!existsSync(file)) continue;
  seen++;
  let doc;
  try {
    doc = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(`ERROR ${name} does not parse: ${e.message}`);
    errorCount++;
    continue;
  }
  if (!check) {
    console.log(`ok  ${name}: parses (no rules yet)`);
    continue;
  }
  const { errors = [] } = await check(doc);
  for (const e of errors) console.error(`ERROR ${name}: ${e}`);
  errorCount += errors.length;
}
if (!seen) {
  console.log('play3: no data');
  process.exit(0);
}
if (errorCount) {
  console.error(`FAIL  play3: ${errorCount} error(s)`);
  process.exit(1);
}
console.log(`ok  play3: ${seen} file(s)`);
