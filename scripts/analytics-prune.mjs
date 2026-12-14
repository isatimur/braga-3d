#!/usr/bin/env node
// Retention: delete raw events older than 13 months (docs/analytics-report.md).
//
//   DATABASE_URL=... npm run analytics:prune [-- --months 13] [--dry-run]
//
// Run it once a month. --dry-run only counts the rows it would delete.
export const DEFAULT_MONTHS = 13;

export function pruneSql(dry) {
  return dry
    ? "SELECT count(*)::int AS n FROM events WHERE ts < now() - make_interval(months => $1)"
    : 'WITH d AS (DELETE FROM events WHERE ts < now() - make_interval(months => $1) RETURNING 1) SELECT count(*)::int AS n FROM d';
}

export async function prune(sql, { months = DEFAULT_MONTHS, dry = false } = {}) {
  if (!Number.isInteger(months) || months < 1) throw new Error('--months must be a whole number, 1 or more');
  const rows = await sql.query(pruneSql(dry), [months]);
  return rows[0]?.n ?? 0;
}

async function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--months');
  const months = i >= 0 ? Number(args[i + 1]) : DEFAULT_MONTHS;
  const dry = args.includes('--dry-run');
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set');
    process.exit(2);
  }
  const { neon } = await import('@neondatabase/serverless');
  const n = await prune(neon(process.env.DATABASE_URL), { months, dry });
  console.log(`${dry ? 'would delete' : 'deleted'} ${n} events older than ${months} months`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
