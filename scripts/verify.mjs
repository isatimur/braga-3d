#!/usr/bin/env node
// Single verification gate for braga-3d. Runs the repository's checks and the
// production build, and reports PASS / FAIL / SKIP for each. Any FAIL exits 1.
//
//   npm run verify [-- --city guimaraes]
//
// A check is SKIPped when its input data has not been produced yet, so the gate
// stays honest and green while data rounds are in progress. Do not weaken this
// gate to make a feature pass; produce the missing data or fix the check.
//
// This repo is the engine source of truth and hosts more than one city
// (data/ = Braga, data/guimaraes/ = Guimarães). Set CITY or pass --city.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const cityFlag = argv.findIndex((a) => a === '--city');
const CITY =
  process.env.CITY ||
  (cityFlag >= 0 ? argv[cityFlag + 1] : undefined) ||
  argv.find((a) => a.startsWith('--city='))?.slice('--city='.length) ||
  'braga';
const dataDir = CITY === 'braga' ? 'data' : `data/${CITY}`;
const has = (...parts) => existsSync(join(ROOT, ...parts));

const checks = [
  // unit tests first: CI runs only verify, so without this step a failing
  // unit test never fails a build
  { name: 'unit tests', cmd: ['npm', 'test'], needs: [] },
  { name: 'build', cmd: ['npm', 'run', 'build'], needs: [] },
  // pt-BR marker words (no server) and the advisory register check; the grammar
  // gate check:pt needs LanguageTool and runs in its own CI job (verify.yml).
  // Learn data is Braga-only (data/learn.json), so the step is gated to braga.
  ...(CITY === 'braga' ? [{ name: 'pt-BR markers', cmd: ['node', 'scripts/check-pt-markers.mjs'], needs: ['data/learn.json'] }] : []),
  // the Layers panel's sizes (<data dir>/layers.json) match the build just made
  { name: 'layers manifest', cmd: ['node', 'scripts/layers-manifest.mjs', '--check', '--city', CITY], needs: [`${dataDir}/layers.json`] },
  ...(CITY === 'braga' ? [{ name: 'discovery', cmd: ['npm', 'run', 'check:discovery'], needs: ['data/pois.json', 'data/landmarks.json'] }] : []),
  // the history routes' text pages (public/route/) match data/quest.json
  ...(CITY === 'braga' ? [{ name: 'route pages', cmd: ['node', 'scripts/route-pages.mjs', '--check'], needs: ['data/quest.json'] }] : []),
  // the printable QR sheet (public/qr/) matches data/landmarks.json and data/routes.json
  ...(CITY === 'braga' ? [{ name: 'qr sheet', cmd: ['node', 'scripts/qr-sheet.mjs', '--check'], needs: ['data/landmarks.json', 'data/routes.json'] }] : []),
  {
    name: 'data contract',
    cmd: ['node', 'scripts/check-data.mjs', '--city', CITY],
    needs: [`${dataDir}/landmarks.json`, `${dataDir}/routes.json`],
  },
  // routes.json against the route editor's validator (src/route-edit-core.js)
  { name: 'routes file', cmd: ['node', 'scripts/check-routes.mjs', '--city', CITY], needs: [`${dataDir}/landmarks.json`, `${dataDir}/routes.json`] },
  // white-label brand block of cities/<id>.json: keys, hex colours, 4.5:1 contrast (docs/branding.md)
  { name: 'brand', cmd: ['node', 'scripts/check-brand.mjs', '--all'], needs: [] },
  // traditions and events: schema errors fail, freshness warnings only print
  { name: 'calendar', cmd: ['node', 'scripts/check-calendar.mjs', '--city', CITY], needs: [`${dataDir}/calendar.json`, `${dataDir}/landmarks.json`] },
  // festas content (play-mobile-v2 4.2): errors fail; quiet-year warnings only print (--strict is for the festas phase gates)
  { name: 'festas', cmd: ['node', 'scripts/check-festas.mjs', '--city', CITY], needs: [`${dataDir}/festas.json`] },
  // play3 content (play-mobile-v3): the script skips each absent data file itself, so needs stays empty
  { name: 'play3', cmd: ['node', 'scripts/check-play3.mjs', '--city', CITY], needs: [] },
  { name: 'geo', cmd: ['node', 'scripts/check-geo.mjs', '--city', CITY], needs: [] },
  {
    name: 'dimensions',
    cmd: ['node', 'scripts/check-dimensions.mjs', '--city', CITY],
    needs: [`${dataDir}/dimensions.json`, `${dataDir}/landmarks.json`],
  },
  {
    name: '1:1 fit',
    cmd: ['node', 'scripts/check-fit.mjs', '--city', CITY],
    needs: [`${dataDir}/footprints.json`, `${dataDir}/landmarks.json`],
  },
  { name: 'traffic', cmd: ['node', 'scripts/check-traffic.mjs', '--city', CITY], needs: [`${dataDir}/roads.json`] },
  // no Microsoft or traced building stands on a carriageway or a pedestrian area
  // (Braga fails; the other cities, whose MS data was not cut at the streets yet, only report)
  {
    name: 'buildings off the street',
    cmd: ['node', 'scripts/check-roads.mjs', '--city', CITY, ...(CITY === 'braga' ? [] : ['--report'])],
    needs: [`${dataDir}/roads.json`, `${dataDir}/buildings-ms.json`],
  },
  // roads.json against an independent OSM pull in the walk districts; measure
  // only (prints the coverage table). Needs the cached pull, so CI skips it.
  { name: 'osm coverage', cmd: ['node', 'scripts/check-osm.mjs', '--city', CITY], needs: [`${dataDir}/roads.json`, `${dataDir}/.cache/osm-check-raw.json.gz`] },
  // the packed core buildings decode to exactly buildings.json (skipped for a city without a packed file)
  { name: 'packed buildings', cmd: ['node', 'scripts/pack-buildings.mjs', '--city', CITY, '--check'], needs: [`${dataDir}/buildings.json`, `${dataDir}/buildings.bin.gz`] },
  {
    name: 'models',
    cmd: ['node', 'scripts/count-tris.mjs', '--city', CITY],
    needs: [`${dataDir}/footprints.json`, `${dataDir}/landmarks.json`, `${dataDir}/roads.json`, `${dataDir}/terrain.json`],
  },
];

let failed = 0;
let skipped = 0;

console.log(`city: ${CITY}  (data dir: ${dataDir})\n`);

for (const check of checks) {
  const missing = check.needs.filter((f) => !has(f));
  if (missing.length) {
    skipped += 1;
    console.log(`SKIP  ${check.name}  (missing: ${missing.join(', ')})`);
    continue;
  }
  console.log(`RUN   ${check.name}  ($ ${check.cmd.join(' ')})`);
  const result = spawnSync(check.cmd[0], check.cmd.slice(1), {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });
  if (result.status === 0) {
    console.log(`PASS  ${check.name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${check.name}  (exit ${result.status})`);
  }
}

console.log(
  `\nverify: ${failed ? 'FAILED' : 'OK'}` +
    (skipped ? ` — ${skipped} check(s) skipped, data not produced yet` : ''),
);
process.exit(failed ? 1 : 0);
