#!/usr/bin/env node
// Monthly usage report for one city, from a file of product events.
//
//   npm run analytics:report -- --city braga --month 2026-12 --in events.ndjson --out public/report/braga-2026-12.html [--sample]
//
// --in is NDJSON (one event per line) or a JSON array. Each record has the
// keys events.js emits plus `ts` (ISO time with Z or an offset, added by the
// collector). --sample labels the page as invented data. A first NDJSON line
// {"_sample":true} does the same, so a fixture cannot ship unlabelled.
// Bad lines are counted, not fatal. Bad arguments and unreadable input exit 2.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { buildReport } from './analytics-core.mjs';
import { renderReport } from './analytics-render.mjs';

// Throws on a JSON array that does not parse. `sample` is true when the input
// carries the {"_sample":true} header record.
export function parseEvents(text) {
  const t = text.trim();
  if (t.startsWith('[')) return { events: JSON.parse(t), bad: 0, sample: false };
  const events = [];
  let bad = 0;
  let sample = false;
  for (const line of t.split('\n')) {
    if (!line.trim()) continue;
    try {
      const rec = JSON.parse(line);
      if (rec && typeof rec === 'object' && rec._sample === true) sample = true;
      else events.push(rec);
    } catch { bad++; }
  }
  return { events, bad, sample };
}

const fail = (msg) => {
  console.error(msg);
  process.exit(2);
};

async function main() {
  const args = process.argv.slice(2);
  let lib;
  try {
    lib = await import('./city-lib.mjs'); // loads the default city at import time
  } catch (e) {
    fail(`city: ${e.message}`);
  }
  const { cityArg, loadCity, ROOT } = lib;
  let cfg;
  let city;
  try {
    city = cityArg(args);
    cfg = loadCity(city);
  } catch (e) {
    fail(`city: ${e.message}`);
  }
  const val = (k) => {
    const i = args.indexOf('--' + k);
    if (i < 0) return undefined;
    const v = args[i + 1];
    return v === undefined || v.startsWith('-') ? null : v;
  };
  const month = val('month');
  const input = val('in');
  const out = val('out');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') || !input || !out) {
    fail('usage: npm run analytics:report -- --city <id> --month YYYY-MM --in events.ndjson --out report.html [--sample]');
  }
  let parsed;
  try {
    parsed = parseEvents(readFileSync(resolve(input), 'utf8'));
  } catch (e) {
    fail(`input ${input}: ${e.message}`);
  }
  const { events, bad, sample } = parsed;
  if (!Array.isArray(events)) fail(`input ${input}: expected a JSON array or NDJSON`);
  let lm;
  let rt;
  try {
    lm = JSON.parse(readFileSync(cfg.landmarksPath, 'utf8'));
    rt = JSON.parse(readFileSync(resolve(ROOT, cfg.data_dir, 'routes.json'), 'utf8')).routes;
  } catch (e) {
    fail(`city data for ${city}: ${e.message}`);
  }
  const report = buildReport(events, {
    city,
    month,
    timeZone: cfg.timezone,
    landmarks: lm.map((l) => ({ id: l.id, name: l.name_pt })),
    routes: rt.map((r) => ({ id: r.id, name: r.id })),
    headline: cfg.report?.headline_landmarks ?? null,
  });
  const html = renderReport(report, { cityName: cfg.name?.pt ?? city, sample: sample || args.includes('--sample') });
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), html);
  console.log(`${out}: ${report.visits} visits, ${report.placeOpens} place opens, ${events.length} events read${bad ? `, ${bad} bad lines skipped` : ''}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
