#!/usr/bin/env node
// The play3 content check (docs/specs/play-mobile-v3.md): one loop over the
// data files of the parts. A file that is absent is skipped; with none of
// them it prints "play3: no data" and exits 0. npm run verify runs it.
//
//   node scripts/check-play3.mjs [--city braga] [--today YYYY-MM-DD] [--strict]
//
// Errors exit 1. Warnings print and exit 0; with --strict a warning also
// exits 1. Each phase of the spec adds the check of its own file to FILES.
import { readFileSync, existsSync } from 'node:fs';
import { dressingErrors, dressingWarnings, dressingNotices } from '../src/dressing-check.js';
import { mochilaErrors, mochilaNotices } from '../src/mochila-check.js';
import { PEOPLE, MISSIONS } from '../src/street-missions-data.js';
import { METRES_PER_UNIT } from '../src/geo.js';

// play3 is Braga only: another city (or one this checkout does not hold) has
// no data. city-lib.mjs reads --city at import and throws for an unknown city,
// so the check of the name comes first; the city is then resolved through it.
const ci = process.argv.indexOf('--city');
if (ci >= 0 && process.argv[ci + 1] !== 'braga') {
  console.log('play3: no data');
  process.exit(0);
}
const { CITY, dataPath, loadLandmarks } = await import('./city-lib.mjs');

const ti = process.argv.indexOf('--today');
const today = ti >= 0 ? process.argv[ti + 1] : new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date());
if (!/^\d{4}-\d{2}-\d{2}$/.test(today || '')) {
  console.error(`FAIL  --today ${today}: want YYYY-MM-DD`);
  process.exit(2);
}
const strict = process.argv.includes('--strict');

const readData = (name) => (existsSync(dataPath(name)) ? JSON.parse(readFileSync(dataPath(name), 'utf8')) : null);

// dressing.json (Part `dress`): the rules 1-11 and the one warn rule (D19)
function checkDressing(doc, { today }) {
  const entries = readData('calendar.json')?.entries;
  const cal = Array.isArray(entries) ? entries : [];
  const calendarYears = new Map();
  for (const e of cal) {
    if (!e.start || !e.end) continue; // the warn rule counts a row with start and end dates
    if (!calendarYears.has(e.id)) calendarYears.set(e.id, new Set());
    calendarYears.get(e.id).add(e.year);
  }
  // rule 12: the polyline of each OSM way, its segments in order
  const ways = {};
  for (const f of [...(readData('roads.json')?.features || [])].sort((a, b) => (a.seg || 0) - (b.seg || 0))) {
    if (f.osm && Array.isArray(f.pts)) ways[f.osm] = [...(ways[f.osm] || []), ...f.pts];
  }
  // rule 13: the probe poses, scene units -> metres on the plane (x east, z south)
  const budget = JSON.parse(readFileSync(new URL('../perf/budgets.json', import.meta.url), 'utf8'));
  const poses = {};
  for (const [id, p] of Object.entries(budget.walk?.sites || {})) if (id !== '_doc') poses[id] = { x: p.x * METRES_PER_UNIT, z: p.z * METRES_PER_UNIT };
  const ctx = {
    finds: (readData('festas.json')?.sets || []).flatMap((s) => (s.finds || []).map((f) => f.at)).filter(Boolean),
    people: PEOPLE.map((p) => p.at),
    ways,
    poses,
    lon0: CITY.origin.lon,
    calendarIds: new Set(cal.map((e) => e.id)),
    calendarYears,
    landmarks: loadLandmarks().map((l) => ({ id: l.id, lat: l.lat, lon: l.lon, category: l.category })),
    avoid: (readData('festas.json')?.avoid || []).map((a) => a.at),
    today,
    lat0: CITY.origin.lat,
  };
  const sets = Array.isArray(doc.sets) ? doc.sets : [];
  const sites = sets.flatMap((s) => s.sites || []);
  return {
    errors: dressingErrors(doc, ctx),
    warnings: dressingWarnings(doc, ctx),
    notices: dressingNotices(doc, ctx),
    summary: `${sets.length} set(s), ${sites.length} sites, ${sites.reduce((n, s) => n + (s.props?.length || 0), 0)} props, ${sets.reduce((n, s) => n + (s.cortejos?.length || 0), 0)} cortejos, ${doc.sources?.length ?? 0} sources`,
  };
}

// mochila.json (Part `mochila`): the rules M1-M14; a planned set is a notice, never a warning
function checkMochila(doc) {
  const ctx = { festasDoc: readData('festas.json'), missionIds: MISSIONS.map((m) => m.id), dressingDoc: readData('dressing.json') };
  return {
    errors: mochilaErrors(doc, ctx),
    warnings: [],
    notices: mochilaNotices(doc, ctx),
    summary: `${doc.items.length} items, ${doc.finds.length} finds, ${doc.badges.length} badges, ${doc.icons.length} icons, ${doc.sources.length} sources`,
  };
}

// name -> check(doc, { today }) -> { errors, warnings, summary }; null: no check yet
const FILES = {
  'dressing.json': checkDressing,
  'mochila.json': checkMochila,
  'pets.json': null,
};

let seen = 0, errorCount = 0, warnCount = 0;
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
  const { errors = [], warnings = [], notices = [], summary = '' } = await check(doc, { today });
  for (const e of errors) console.error(`ERROR ${name}: ${e}`);
  for (const w of warnings) console.log(`WARN  ${name}: ${w}`);
  // a notice is never a warning: it exits 0 and --strict does not fail on it
  for (const n of notices) console.log(`note: ${n}`);
  errorCount += errors.length;
  warnCount += warnings.length;
  if (!errors.length) console.log(`ok  ${name}: ${warnings.length} warning(s); ${summary}`);
}
if (!seen) {
  console.log('play3: no data');
  process.exit(0);
}
if (errorCount || (strict && warnCount)) {
  console.error(`FAIL  play3: ${errorCount} error(s), ${warnCount} warning(s) (today ${today}${strict ? ', strict' : ''})`);
  process.exit(1);
}
console.log(`ok  play3: ${seen} file(s), ${warnCount} warning(s) (today ${today}${strict ? ', strict' : ''})`);
