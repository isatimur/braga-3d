#!/usr/bin/env node
// The festas content check (docs/specs/play-mobile-v2.md 4.2): the schema,
// the sources (every fact cites a V source), the find points (anchor, spacing,
// religious landmarks, avoid points, people, walk start), the daily pool and
// the quiet years of the calendar. npm run verify runs it.
//
//   node scripts/check-festas.mjs [--city braga] [--today YYYY-MM-DD] [--strict]
//
// Errors exit 1. Warnings (rule 4.2.10: a missing next-year quiet entry from
// 1 December, a missing current-year entry in January) print and exit 0;
// with --strict (each festas phase gate) a warning also exits 1.
import { readFileSync, existsSync } from 'node:fs';
import { CITY, dataPath, loadLandmarks } from './city-lib.mjs';
import { PEOPLE, MISSIONS } from '../src/street-missions-data.js';
import { festasErrors, festasWarnings } from '../src/festas-core.js';

const file = dataPath('festas.json');
if (!existsSync(file)) {
  console.log('no festas.json');
  process.exit(0);
}
const ti = process.argv.indexOf('--today');
const today = ti >= 0 ? process.argv[ti + 1] : new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date());
if (!/^\d{4}-\d{2}-\d{2}$/.test(today || '')) {
  console.error(`FAIL  --today ${today}: want YYYY-MM-DD`);
  process.exit(2);
}
const strict = process.argv.includes('--strict');

let doc;
try {
  doc = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`FAIL  festas.json does not parse: ${e.message}`);
  process.exit(1);
}
let calendarIds = null, calendarYears = null;
const calFile = dataPath('calendar.json');
if (existsSync(calFile)) {
  const cal = JSON.parse(readFileSync(calFile, 'utf8'));
  const entries = Array.isArray(cal.entries) ? cal.entries : [];
  calendarIds = new Set(entries.map((e) => e.id));
  calendarYears = new Map();
  for (const e of entries) {
    if (!e.start) continue;
    if (!calendarYears.has(e.id)) calendarYears.set(e.id, new Set());
    calendarYears.get(e.id).add(e.year);
  }
}
const district = CITY.walk_districts?.[0];
if (!district?.start) {
  console.error(`FAIL  cities/${CITY.id}.json has no walk_districts[0].start`);
  process.exit(1);
}
const ctx = {
  landmarks: new Map(loadLandmarks().map((l) => [l.id, { lat: l.lat, lon: l.lon, category: l.category }])),
  people: PEOPLE.map((p) => ({ id: p.id, at: p.at })),
  missionIds: new Set(MISSIONS.map((m) => m.id)),
  start: district.start,
  calendarIds,
  calendarYears,
  today,
};
const errors = festasErrors(doc, ctx);
const warnings = festasWarnings(doc, ctx);
for (const e of errors) console.error(`ERROR ${e}`);
for (const w of warnings) console.log(`WARN  ${w}`);
const sets = Array.isArray(doc.sets) ? doc.sets.length : 0;
const finds = Array.isArray(doc.sets) ? doc.sets.reduce((n, s) => n + (s.finds?.length || 0), 0) : 0;
const summary = `${sets} sets, ${finds} finds, ${doc.words?.length ?? 0} words, ${doc.daily?.length ?? 0} daily, ${doc.sources?.length ?? 0} sources; calendar ${calendarIds ? 'read' : 'missing'} (today ${today}${strict ? ', strict' : ''})`;
if (errors.length || (strict && warnings.length)) {
  console.error(`FAIL  festas.json: ${errors.length} error(s), ${warnings.length} warning(s); ${summary}`);
  process.exit(1);
}
console.log(`ok  festas.json: ${warnings.length} warning(s); ${summary}`);
