#!/usr/bin/env node
// The play3 content check (docs/specs/play-mobile-v3.md): one loop over the
// data files of the parts. A file that is absent is skipped; with none of
// them it prints "play3: no data" and exits 0. npm run verify runs it.
//
//   node scripts/check-play3.mjs [--city braga] [--today YYYY-MM-DD] [--strict] [--icons <dir>]
//
// Errors exit 1. Warnings print and exit 0; with --strict a warning also
// exits 1. Each phase of the spec adds the check of its own file to FILES.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dressingErrors, dressingWarnings, dressingNotices } from '../src/dressing-check.js';
import { mochilaErrors, mochilaNotices } from '../src/mochila-check.js';
import { petsErrors } from '../src/pets-check.js';
import { loadWorld, residentErrors, SEEDS } from './place-pets.mjs';
import { PEOPLE, MISSIONS } from '../src/street-missions-data.js';
import { METRES_PER_UNIT } from '../src/geo.js';
import { loadDressingWorld } from './dressing-world.mjs';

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
async function checkDressing(doc, { today }) {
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
    // rules 16-18: a solid prop stands off the carriageways, the tree trunks and the buildings
    world: await loadDressingWorld(),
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

// The icon rule (play-mobile-v3-phase-3.md, Icons). A missing file is one notice until
// Phase 11; a file that exists and is wrong, or is not in doc.icons, is an error.
const ii = process.argv.indexOf('--icons');
const iconsDir = ii >= 0 ? process.argv[ii + 1] : new URL('../assets/mochila', import.meta.url).pathname;
const ICON_MAX_PX = 128, ICON_MAX_B = 4500, ICON_TOTAL_B = 110000;

function webpProblem(b) {
  if (b.length < 30) return 'shorter than 30 bytes';
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return 'not a RIFF/WEBP file';
  const fmt = b.toString('latin1', 12, 16);
  let w, h;
  if (fmt === 'VP8X') {
    if (!(b[20] & 0x10)) return 'VP8X alpha flag is clear';
    w = b.readUIntLE(24, 3) + 1;
    h = b.readUIntLE(27, 3) + 1;
  } else if (fmt === 'VP8L') {
    if (b[20] !== 0x2f) return 'VP8L signature byte is not 0x2F';
    w = (b[21] | ((b[22] & 0x3f) << 8)) + 1;
    h = ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)) + 1;
    if (!((b[24] >> 4) & 1)) return 'VP8L alpha hint is 0';
  } else return `format "${fmt.trim()}" has no alpha`;
  return w > ICON_MAX_PX || h > ICON_MAX_PX ? `canvas ${w}x${h} is over ${ICON_MAX_PX} px` : null;
}

function iconIssues(doc, dir) {
  const errors = [], notices = [], ids = doc.icons || [];
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.webp')) : [];
  let total = 0;
  for (const f of files) {
    const id = f.slice(0, -5), buf = readFileSync(`${dir}/${f}`);
    total += buf.length;
    if (!ids.includes(id)) errors.push(`icons: ${f} is not in doc.icons`);
    const bad = webpProblem(buf);
    if (bad) errors.push(`icons: ${f}: ${bad}`);
    if (buf.length > ICON_MAX_B) errors.push(`icons: ${f} is ${buf.length} B, over ${ICON_MAX_B} B`);
  }
  if (total > ICON_TOTAL_B) errors.push(`icons: the files take ${total} B, over ${ICON_TOTAL_B} B`);
  const missing = ids.filter((id) => !files.includes(`${id}.webp`));
  if (missing.length) notices.push(`icons: ${missing.length} of ${ids.length} files missing in assets/mochila (first five: ${missing.slice(0, 5).join(', ')})`);
  return { errors, notices };
}

// mochila.json (Part `mochila`): the rules M1-M13 and S1-S8; a planned set is a notice, never a warning
function checkMochila(doc) {
  const ctx = { festasDoc: readData('festas.json'), missionIds: MISSIONS.map((m) => m.id), dressingDoc: readData('dressing.json'),
    landmarks: loadLandmarks().map((l) => ({ id: l.id, lat: l.lat, lon: l.lon })), lat0: CITY.origin.lat };
  const icons = iconIssues(doc, iconsDir);
  return {
    errors: [...mochilaErrors(doc, ctx), ...icons.errors],
    warnings: [],
    notices: [...mochilaNotices(doc, ctx), ...icons.notices],
    summary: `${doc.items.length} items, ${doc.finds.length} finds, ${doc.badges.length} badges, ${doc.icons.length} icons, ${doc.sources.length} sources, ${doc.sights.length} sights`,
  };
}

// pets.json (Part `pets`): the rules E1-E10; the placement rules P1-P9 come from scripts/place-pets.mjs
function checkPets(doc) {
  const glossary = readData('learn.json')?.glossary;
  const ctx = {
    anchors: new Set([
      ...loadLandmarks().map((l) => l.id),
      ...(readData('dressing.json')?.points || []).map((p) => p.id),
      ...(readData('pois.json')?.pois || []).map((p) => p.id),
    ]),
    glossaryIds: Array.isArray(glossary) ? new Set(glossary.map((g) => g.id)) : null,
    glossaryTotal: Array.isArray(glossary) ? glossary.length : 0,
    placement: residentErrors(loadWorld(), doc.residents || []),
    zones: [...new Set(SEEDS.map((s) => s[5]))],
  };
  const { errors, notices } = petsErrors(doc, ctx);
  return { errors, warnings: [], notices, summary: `${doc.residents.length} residents, ${doc.breeds.length} breeds` };
}

// name -> check(doc, { today }) -> { errors, warnings, summary }; null: no check yet
const FILES = {
  'dressing.json': checkDressing,
  'mochila.json': checkMochila,
  'pets.json': checkPets,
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
