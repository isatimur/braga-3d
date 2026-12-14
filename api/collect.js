// POST /api/collect: the first-party traffic counter. Docs: docs/analytics-report.md.
//
// Body: JSON, at most 2 KB, sent as text/plain (navigator.sendBeacon) or
// application/json: { name, city, route, stop, lang, type, utm_*, platform,
// visit, referrer }. Nothing else is read from it.
// Replies (no body):
//   204  stored, or dropped on purpose (unknown event, no DATABASE_URL, no secret)
//   400  the body is not a JSON object
//   403  an origin that is not the site or the app
//   405  not POST (OPTIONS answers 204 for the CORS check)
//   413  over 2 KB
//   429  more than 60 events from one visitor hash in a minute (per instance)
//
// No cookie is set or read. The IP address and the user agent feed the daily
// visitor hash and the device and bot flags, and nothing else: they are not
// stored and not logged. This module logs nothing at all.
// Env: COLLECT_SECRET (salt source), DATABASE_URL (Postgres). Either one
// missing means the record is dropped, so deploying first is safe.
import { createRateLimiter, clientIp } from './_coder-core.js';
import { readBody } from './_http.js';
import { MAX_BODY, originAllowed, toRecord } from './_collect-core.js';
import { storeFromEnv } from './_collect-store.js';

const header = (req, k) => {
  const v = req.headers[k];
  return Array.isArray(v) ? v[0] : v;
};

export function createHandler({ getStore = () => storeFromEnv(), env = process.env, now = Date.now, limit = 60 } = {}) {
  const allow = createRateLimiter({ limit, windowMs: 60e3 });
  let store; // the adapter, made on the first request that needs it

  return async function handler(req, res) {
    const send = (status, headers = {}) => {
      res.statusCode = status;
      for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
      res.end();
    };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Origin');

    const origin = header(req, 'origin');
    const host = String(header(req, 'x-forwarded-host') || header(req, 'host') || '');
    if (!originAllowed(origin, host)) return send(403);
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') return send(204);
    if (req.method !== 'POST') return send(405, { Allow: 'POST, OPTIONS' });

    let read;
    try {
      read = await readBody(req, MAX_BODY);
    } catch {
      return send(400);
    }
    if (read.size > MAX_BODY) return send(413);
    if (!read.json || typeof read.json !== 'object' || Array.isArray(read.json)) return send(400);

    const secret = env.COLLECT_SECRET?.trim();
    const t = now();
    const ip = clientIp(req.headers);
    const ua = String(header(req, 'user-agent') || '');
    const record = toRecord(read.json, { now: t, secret, ip, ua, country: header(req, 'x-vercel-ip-country'), host });
    if (!record) return send(204);
    if (!allow(record.visitor)) return send(429);

    try {
      store ??= await getStore();
      if (store) await store.insert(record);
    } catch {
      // a store failure must not break the page; nothing is logged, as a log could carry the record
    }
    return send(204);
  };
}

export default createHandler();
