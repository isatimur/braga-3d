#!/usr/bin/env node
// The schema check of <data dir>/calendar.json (docs/specs/calendar.md
// section 1) plus one freshness rule (section 6). Schema errors exit 1;
// freshness warnings print and exit 0. npm run verify runs it.
//
//   node scripts/check-calendar.mjs [--city braga] [--today YYYY-MM-DD]
import { readFileSync, existsSync } from 'node:fs';
import { CITY, dataPath, loadLandmarks } from './city-lib.mjs';
import { calendarErrors, freshnessWarnings, SEASON_KEYS, TIME_KEYS } from '../src/calendar-core.js';

const file = dataPath('calendar.json');
if (!existsSync(file)) {
  console.log('no calendar.json');
  process.exit(0);
}
const ti = process.argv.indexOf('--today');
const today = ti >= 0 ? process.argv[ti + 1] : new Intl.DateTimeFormat('en-CA', { timeZone: CITY.timezone ?? 'Europe/Lisbon' }).format(new Date());

let doc;
try {
  doc = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`FAIL  calendar.json does not parse: ${e.message}`);
  process.exit(1);
}
const ctx = {
  city: CITY.id,
  bbox: CITY.core_bbox,
  landmarks: new Map(loadLandmarks().map((l) => [l.id, { lat: l.lat, lon: l.lon }])),
  seasons: SEASON_KEYS,
  times: TIME_KEYS,
  today,
};
const errors = calendarErrors(doc, ctx);
const warnings = errors.length ? [] : freshnessWarnings(doc, today);
for (const e of errors) console.error(`ERROR ${e}`);
for (const w of warnings) console.log(`WARN  ${w}`);
const n = Array.isArray(doc.entries) ? doc.entries.length : 0;
if (errors.length) {
  console.error(`FAIL  calendar.json: ${errors.length} error(s) in ${n} entries (today ${today})`);
  process.exit(1);
}
console.log(`ok  calendar.json: ${n} entries, ${warnings.length} freshness warning(s) (today ${today})`);
