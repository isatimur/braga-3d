#!/usr/bin/env node
// Monthly usage report for one city, from a file of product events.
//
//   npm run report -- --city braga --month 2026-12 --in events.ndjson --out public/report/braga-2026-12.html [--sample]
//
//   DATABASE_URL=... npm run report -- --city braga --month 2026-12 --db --out report.html
//
// --in is NDJSON (one event per line) or a JSON array. Each record has the
// keys api/collect.js stores (see db/migrations/001_events.sql). --db reads
// the same records from Postgres with DATABASE_URL instead.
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

export const DB_COLUMNS = 'ts, name, city, route, stop, lang, type, utm_source, utm_medium, utm_campaign, platform, device, referrer, country, is_bot, visitor, visit';

// The rows of one city around one month (a day of slack each side: the city's
// month edge is not the UTC one). `sql` is a neon() function. -> records
export async function eventsFromDb(sql, city, month) {
  const [y, m] = month.split('-').map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1) - 864e5).toISOString();
  const to = new Date(Date.UTC(y, m, 1) + 864e5).toISOString();
  const rows = await sql.query(`SELECT ${DB_COLUMNS} FROM events WHERE city = $1 AND ts >= $2 AND ts < $3 ORDER BY ts`, [city, from, to]);
  return rows.map((r) => ({ ...r, ts: r.ts instanceof Date ? r.ts.toISOString() : r.ts }));
}

async function main() {
  const args = process.argv.slice(2);
  const city = cityArg(args);
  const val = (k) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
  const month = val('month');
  const input = val('in');
  const out = val('out');
  const useDb = args.includes('--db');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') || (!input && !useDb) || !out) {
    console.error('usage: npm run report -- --city <id> --month YYYY-MM (--in events.ndjson | --db) --out report.html [--sample]');
    console.error('  --db reads the events table with DATABASE_URL (db/migrations/001_events.sql)');
    process.exit(2);
  }
  if (useDb && !process.env.DATABASE_URL) {
    console.error('--db needs DATABASE_URL in the environment');
    process.exit(2);
  }
  const cfg = JSON.parse(readFileSync(resolve(ROOT, 'cities', `${city}.json`), 'utf8'));
  const lm = JSON.parse(readFileSync(resolve(ROOT, cfg.landmarks_file), 'utf8'));
  const rt = JSON.parse(readFileSync(resolve(ROOT, cfg.data_dir || 'data', 'routes.json'), 'utf8')).routes;
  let events;
  let bad = 0;
  if (useDb) {
    const { neon } = await import('@neondatabase/serverless');
    events = await eventsFromDb(neon(process.env.DATABASE_URL), city, month);
  } else {
    ({ events, bad } = parseEvents(readFileSync(resolve(input), 'utf8')));
  }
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
  console.log(`${out}: ${report.visits} visits, ${report.pageViews} page views, ${report.placeOpens} place opens, ${events.length} events read${bad ? `, ${bad} bad lines skipped` : ''}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
