#!/usr/bin/env node
// Monthly usage report for one city, from a file of product events.
//
//   npm run report -- --city braga --month 2026-12 --in events.ndjson --out public/report/braga-2026-12.html [--sample]
//
// --in is NDJSON (one event per line) or a JSON array. Each record has the
// keys events.js emits plus `ts` (ISO time, added by the collector).
// --sample labels the page as invented data. Bad lines are counted, not fatal.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { cityArg, ROOT } from './city-lib.mjs';
import { buildReport } from './analytics-core.mjs';
import { renderReport } from './analytics-render.mjs';

export function parseEvents(text) {
  const t = text.trim();
  if (t.startsWith('[')) return { events: JSON.parse(t), bad: 0 };
  const events = [];
  let bad = 0;
  for (const line of t.split('\n')) {
    if (!line.trim()) continue;
    try { events.push(JSON.parse(line)); } catch { bad++; }
  }
  return { events, bad };
}

function main() {
  const args = process.argv.slice(2);
  const city = cityArg(args);
  const val = (k) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
  const month = val('month');
  const input = val('in');
  const out = val('out');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') || !input || !out) {
    console.error('usage: npm run report -- --city <id> --month YYYY-MM --in events.ndjson --out report.html [--sample]');
    process.exit(2);
  }
  const cfg = JSON.parse(readFileSync(resolve(ROOT, 'cities', `${city}.json`), 'utf8'));
  const lm = JSON.parse(readFileSync(resolve(ROOT, cfg.landmarks_file), 'utf8'));
  const rt = JSON.parse(readFileSync(resolve(ROOT, cfg.data_dir || 'data', 'routes.json'), 'utf8')).routes;
  const { events, bad } = parseEvents(readFileSync(resolve(input), 'utf8'));
  const report = buildReport(events, {
    city,
    month,
    timeZone: cfg.timezone,
    landmarks: lm.map((l) => ({ id: l.id, name: l.name_pt })),
    routes: rt.map((r) => ({ id: r.id, name: r.id })),
    headline: cfg.report?.headline_landmarks ?? null,
  });
  const html = renderReport(report, { cityName: cfg.name?.pt ?? city, sample: args.includes('--sample') });
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), html);
  console.log(`${out}: ${report.visits} visits, ${report.placeOpens} place opens, ${events.length} events read${bad ? `, ${bad} bad lines skipped` : ''}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
