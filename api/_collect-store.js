// Storage adapters for the traffic collector. One interface:
//   insert(record)  -> Promise<void>   record: see RECORD_KEYS in _collect-core.js
// createMemoryStore() is for tests. createPgStore() writes to Postgres
// (Neon, over HTTPS). storeFromEnv() returns null when DATABASE_URL is unset,
// and the endpoint then drops the record.
import { RECORD_KEYS } from './_collect-core.js';

export function createMemoryStore() {
  const records = [];
  return {
    records,
    async insert(record) {
      records.push({ ...record });
    },
  };
}

export const INSERT_SQL = `INSERT INTO events (${RECORD_KEYS.join(', ')}) VALUES (${RECORD_KEYS.map((_, i) => `$${i + 1}`).join(', ')})`;

// `sql` is a neon() query function: sql.query(text, params). Injected so tests need no network.
export function createPgStore(sql) {
  return {
    async insert(record) {
      await sql.query(INSERT_SQL, RECORD_KEYS.map((k) => record[k] ?? null));
    },
  };
}

export async function storeFromEnv(env = process.env) {
  const url = env.DATABASE_URL?.trim();
  if (!url) return null;
  const { neon } = await import('@neondatabase/serverless');
  return createPgStore(neon(url));
}
