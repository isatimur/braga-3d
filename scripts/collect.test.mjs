// api/collect.js (the traffic collector), its pure core and stores, the client
// (src/collect.js), the migration and the report's database reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHandler } from '../api/collect.js';
import { RECORD_KEYS, deviceOf, referrerHost, countryOf, visitorHash, dailySalt, EVENTS } from '../api/_collect-core.js';
import { createMemoryStore, createPgStore, INSERT_SQL } from '../api/_collect-store.js';
import { collectOn, payload, attachCollect, hostOf } from '../src/collect.js';
import { eventsFromDb } from './analytics-report.mjs';
import { prune, pruneSql } from './analytics-prune.mjs';

const root = new URL('../', import.meta.url);
const IP = '203.0.113.77';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const NOW = Date.parse('2026-12-14T10:37:45Z');

function setup(opts = {}) {
  const store = createMemoryStore();
  const handler = createHandler({ getStore: () => store, env: { COLLECT_SECRET: 'test-secret' }, now: () => NOW, ...opts });
  return { store, handler };
}

async function call(handler, { method = 'POST', body, headers = {}, raw } = {}) {
  const req = {
    method,
    headers: { host: 'braga-3d.com', 'user-agent': UA, 'x-forwarded-for': IP, 'x-vercel-ip-country': 'PT', ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  };
  const res = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b = '') { this.body = b; } };
  await handler(req, res);
  return res;
}

const good = { name: 'landmark_selected', city: 'braga', stop: 'se-braga', lang: 'pt', platform: 'web', visit: 'abcdef12-3456', referrer: 'https://www.google.com/search?q=braga+3d&x=1' };

test('stores one clean record: no IP, no UA, referrer host only, country from the header', async () => {
  const { store, handler } = setup();
  const res = await call(handler, { body: good, headers: { 'content-type': 'text/plain;charset=UTF-8' } });
  assert.equal(res.statusCode, 204);
  assert.equal(res.body, '');
  assert.equal(store.records.length, 1);
  const r = store.records[0];
  assert.deepEqual(Object.keys(r), RECORD_KEYS, 'exactly the documented keys');
  assert.equal(r.ts, '2026-12-14T10:00:00.000Z', 'rounded down to the hour');
  assert.equal(r.referrer, 'google.com');
  assert.equal(r.country, 'PT');
  assert.equal(r.device, 'phone');
  assert.equal(r.is_bot, false);
  assert.equal(r.platform, 'web');
  assert.match(r.visitor, /^[0-9a-f]{16}$/);
  const dump = JSON.stringify(r);
  for (const s of [IP, 'Mozilla', 'iPhone', 'AppleWebKit', '/search', 'q=braga', 'test-secret']) assert.ok(!dump.includes(s), `record has ${s}`);
});

test('nothing is logged and no cookie is set or read', async () => {
  const logs = [];
  const keep = { log: console.log, info: console.info, warn: console.warn, error: console.error, debug: console.debug };
  for (const k of Object.keys(keep)) console[k] = (...a) => logs.push(a);
  let res;
  try {
    const { handler } = setup();
    res = await call(handler, { body: good, headers: { cookie: 'sid=secret' } });
    await call(handler, { body: { name: 'nope' } });
  } finally {
    Object.assign(console, keep);
  }
  assert.deepEqual(logs, []);
  assert.equal(res.headers['set-cookie'], undefined);
  assert.match(readFileSync(new URL('api/collect.js', root), 'utf8') + readFileSync(new URL('api/_collect-core.js', root), 'utf8'), /^(?![\s\S]*(console\.|headers\.cookie|'cookie'))/);
});

test('the visitor hash rotates daily, depends on the secret, and is stable within a day', () => {
  const base = { secret: 's1', day: '2026-12-14', ip: IP, ua: UA };
  assert.equal(visitorHash(base), visitorHash({ ...base }));
  assert.notEqual(visitorHash(base), visitorHash({ ...base, day: '2026-12-15' }));
  assert.notEqual(visitorHash(base), visitorHash({ ...base, secret: 's2' }));
  assert.notEqual(visitorHash(base), visitorHash({ ...base, ip: '203.0.113.78' }));
  assert.notEqual(dailySalt('s1', '2026-12-14'), dailySalt('s1', '2026-12-15'));
});

test('country comes from the header only, 2 letters or null', async () => {
  assert.equal(countryOf('pt'), 'PT');
  assert.equal(countryOf('PRT'), null);
  assert.equal(countryOf('XX'), null);
  assert.equal(countryOf(undefined), null);
  const { store, handler } = setup();
  await call(handler, { body: { ...good, country: 'US' }, headers: { 'x-vercel-ip-country': 'ES' } });
  await call(handler, { body: { ...good, country: 'US' }, headers: { 'x-vercel-ip-country': '' } });
  assert.deepEqual(store.records.map((r) => r.country), ['ES', null]);
});

test('referrer: host only, own host becomes null, junk becomes null', () => {
  assert.equal(referrerHost('https://news.example.org:8443/a/b?c=d#e'), 'news.example.org');
  assert.equal(referrerHost('https://user:pw@www.example.org/'), 'example.org');
  assert.equal(referrerHost('https://braga-3d.com/play?x=1'), null);
  assert.equal(referrerHost('https://www.braga-3d.com/'), null);
  assert.equal(referrerHost('https://braga-3d.vercel.app/'), null);
  assert.equal(referrerHost('google.com/x'), 'google.com');
  assert.equal(referrerHost('not a host at all'), null);
  assert.equal(referrerHost('javascript:alert(1)'), null);
  assert.equal(referrerHost(''), null);
  assert.equal(referrerHost(42), null);
});

test('bot flag from the UA, device class from the UA, bots still stored', async () => {
  const { store, handler } = setup();
  await call(handler, { body: good, headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' } });
  await call(handler, { body: good, headers: { 'user-agent': 'HeadlessChrome/120' } });
  await call(handler, { body: good, headers: { 'user-agent': '' } });
  assert.deepEqual(store.records.map((r) => r.is_bot), [true, true, true]);
  assert.equal(deviceOf('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), 'tablet');
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36'), 'phone');
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 13; SM-X900) Safari/537.36'), 'tablet');
  assert.equal(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120'), 'desktop');
});

test('allow-list: unknown events drop with 204, page_view and every events.js name pass', async () => {
  const { store, handler } = setup();
  assert.equal((await call(handler, { body: { name: 'mystery_event' } })).statusCode, 204);
  assert.equal((await call(handler, { body: { name: '__proto__' } })).statusCode, 204);
  assert.equal(store.records.length, 0);
  const header = readFileSync(new URL('src/events.js', root), 'utf8').split('//   name ')[1].split('//   city ')[0];
  const documented = [...header.matchAll(/'([a-z]+_[a-z_]+)'/g)].map((m) => m[1]); // event names all have an underscore here
  assert.ok(documented.length >= 14, `found ${documented.length} documented names`);
  for (const n of documented) assert.ok(EVENTS.includes(n), `${n} missing from the allow-list`);
  assert.ok(EVENTS.includes('page_view'));
});

test('field cleaning: ids, utm tags like campaign.js, platform list, lang list, visit id', async () => {
  const { store, handler } = setup();
  await call(handler, { body: { name: 'page_view', city: 'braga', route: 'Bad Route!', stop: '<script>', lang: 'xx', type: 'a'.repeat(100), utm_source: 'qr', utm_medium: 'someone@example.com', utm_campaign: 'ok_1.2-x', platform: 'android', visit: 'short', lat: 41.55, lon: -8.42, email: 'a@b.pt' } });
  const r = store.records[0];
  assert.equal(r.route, null);
  assert.equal(r.stop, null);
  assert.equal(r.lang, null);
  assert.equal(r.type, null);
  assert.equal(r.utm_source, 'qr');
  assert.equal(r.utm_medium, null);
  assert.equal(r.utm_campaign, 'ok_1.2-x');
  assert.equal(r.platform, 'web');
  assert.equal(r.visit, null);
  assert.ok(!('lat' in r) && !('email' in r));
  await call(handler, { body: { ...good, platform: 'ios-app' } });
  assert.equal(store.records[1].platform, 'ios-app');
});

test('size limit: over 2 KB is 413 and stores nothing', async () => {
  const { store, handler } = setup();
  const big = JSON.stringify({ ...good, pad: 'x'.repeat(2100) });
  assert.equal((await call(handler, { raw: big })).statusCode, 413);
  assert.equal(store.records.length, 0);
  const ok = JSON.stringify(good);
  assert.ok(ok.length < 2048);
  assert.equal((await call(handler, { raw: ok })).statusCode, 204);
  assert.equal((await call(handler, { raw: 'not json' })).statusCode, 400);
  assert.equal((await call(handler, { raw: '[1]' })).statusCode, 400);
});

test('rate limit: 60 per visitor hash per minute, then 429; another visitor is unaffected', async () => {
  const { store, handler } = setup();
  const codes = [];
  for (let i = 0; i < 62; i++) codes.push((await call(handler, { body: good })).statusCode);
  assert.equal(codes.filter((c) => c === 204).length, 60);
  assert.deepEqual(codes.slice(60), [429, 429]);
  assert.equal(store.records.length, 60);
  assert.equal((await call(handler, { body: good, headers: { 'x-forwarded-for': '198.51.100.5' } })).statusCode, 204);
});

test('CORS: site and Capacitor origins pass; others get 403; preflight is 204', async () => {
  const { store, handler } = setup();
  for (const origin of ['https://braga-3d.com', 'https://www.braga-3d.com', 'capacitor://localhost', 'https://localhost']) {
    const res = await call(handler, { body: good, headers: { origin } });
    assert.equal(res.statusCode, 204, origin);
    assert.equal(res.headers['access-control-allow-origin'], origin);
  }
  const bad = await call(handler, { body: good, headers: { origin: 'https://evil.example' } });
  assert.equal(bad.statusCode, 403);
  assert.equal(bad.headers['access-control-allow-origin'], undefined);
  assert.equal((await call(handler, { body: good, headers: { origin: 'http://localhost:5371' } })).statusCode, 403, 'a dev page is not an allowed origin');
  const pre = await call(handler, { method: 'OPTIONS', headers: { origin: 'capacitor://localhost' } });
  assert.equal(pre.statusCode, 204);
  assert.match(pre.headers['access-control-allow-methods'], /POST/);
  assert.equal(store.records.length, 4);
});

test('method: only POST (and OPTIONS)', async () => {
  const { store, handler } = setup();
  for (const method of ['GET', 'PUT', 'DELETE', 'HEAD']) {
    const res = await call(handler, { method, body: good });
    assert.equal(res.statusCode, 405, method);
    assert.match(res.headers.allow, /POST/);
  }
  assert.equal(store.records.length, 0);
});

test('no DATABASE_URL or no secret: 204 and the record is dropped', async () => {
  const none = createHandler({ getStore: () => null, env: { COLLECT_SECRET: 's' }, now: () => NOW });
  assert.equal((await call(none, { body: good })).statusCode, 204);
  const store = createMemoryStore();
  const nosecret = createHandler({ getStore: () => store, env: {}, now: () => NOW });
  assert.equal((await call(nosecret, { body: good })).statusCode, 204);
  assert.equal(store.records.length, 0);
  const { storeFromEnv } = await import('../api/_collect-store.js');
  assert.equal(await storeFromEnv({}), null);
});

test('a failing store still answers 204', async () => {
  const handler = createHandler({ getStore: () => ({ insert: async () => { throw new Error('db down'); } }), env: { COLLECT_SECRET: 's' }, now: () => NOW });
  assert.equal((await call(handler, { body: good })).statusCode, 204);
});

test('postgres store: one parameterised INSERT with the record keys in order', async () => {
  const calls = [];
  const store = createPgStore({ query: async (text, params) => calls.push({ text, params }) });
  const { store: mem, handler } = setup();
  await call(handler, { body: good });
  await store.insert(mem.records[0]);
  assert.equal(calls[0].text, INSERT_SQL);
  assert.equal(calls[0].params.length, RECORD_KEYS.length);
  assert.ok(!calls[0].text.includes(IP));
  assert.match(INSERT_SQL, /^INSERT INTO events \(ts, name, .*\) VALUES \(\$1, \$2, .*\$17\)$/);
});

test('migration: one events table, no IP or UA column, index on (city, ts)', () => {
  const sql = readFileSync(new URL('db/migrations/001_events.sql', root), 'utf8');
  const noComments = sql.replace(/--.*$/gm, '');
  assert.match(noComments, /CREATE TABLE IF NOT EXISTS events\s*\(/);
  for (const k of RECORD_KEYS) assert.match(noComments, new RegExp(`^\\s+${k}\\s`, 'm'), `column ${k}`);
  assert.ok(!/\b(ip|ip_address|user_agent|ua)\b\s+(text|inet|varchar)/i.test(noComments));
  assert.match(noComments, /CREATE INDEX IF NOT EXISTS \w+ ON events \(city, ts\)/);
  assert.equal((noComments.match(/CREATE TABLE/g) || []).length, 1);
  assert.equal((noComments.match(/;/g) || []).length, 3);
});

test('report --db reader: one parameterised query, Dates become ISO strings', async () => {
  const seen = [];
  const sql = { query: async (text, params) => { seen.push({ text, params }); return [{ ts: new Date('2026-12-02T09:00:00Z'), name: 'page_view', city: 'braga' }]; } };
  const rows = await eventsFromDb(sql, 'braga', '2026-12');
  assert.equal(rows[0].ts, '2026-12-02T09:00:00.000Z');
  assert.match(seen[0].text, /FROM events WHERE city = \$1 AND ts >= \$2 AND ts < \$3/);
  assert.deepEqual(seen[0].params, ['braga', '2026-11-30T00:00:00.000Z', '2027-01-02T00:00:00.000Z']);
});

test('prune: 13 months by default, dry run only counts', async () => {
  const seen = [];
  const sql = { query: async (text, params) => { seen.push({ text, params }); return [{ n: 7 }]; } };
  assert.equal(await prune(sql), 7);
  assert.deepEqual(seen[0].params, [13]);
  assert.match(seen[0].text, /DELETE FROM events/);
  assert.equal(await prune(sql, { dry: true, months: 12 }), 7);
  assert.ok(!/DELETE/.test(pruneSql(true)));
  await assert.rejects(() => prune(sql, { months: 0 }));
});

// ------------------------------------------------------------- client
function fakeWindow({ host = 'braga-3d.com', search = '', protocol = 'https:', dnt, gpc, referrer = '', beacon = true, Capacitor } = {}) {
  const sent = [];
  const fetched = [];
  const w = new EventTarget();
  Object.assign(w, {
    location: { hostname: host, search, protocol },
    navigator: { doNotTrack: dnt, globalPrivacyControl: gpc, sendBeacon: beacon ? (url, blob) => { sent.push({ url, blob }); return true; } : undefined },
    document: { referrer },
    crypto: { randomUUID: () => '11111111-2222-3333-4444-555555555555' },
    fetch: (url, init) => { fetched.push({ url, init }); return Promise.resolve(); },
    Capacitor,
  });
  return { w, sent, fetched };
}
const fire = (w, detail) => w.dispatchEvent(new CustomEvent('p3d:event', { detail }));

test('client: DNT, GPC and local hosts send nothing; ?collect=dev allows local', () => {
  assert.equal(collectOn(fakeWindow({ dnt: '1' }).w), false);
  assert.equal(collectOn(fakeWindow({ gpc: true }).w), false);
  assert.equal(collectOn(fakeWindow({ host: 'localhost' }).w), false);
  assert.equal(collectOn(fakeWindow({ host: '127.0.0.1', search: '?x=1' }).w), false);
  assert.equal(collectOn(fakeWindow({ host: 'localhost', search: '?collect=dev' }).w), true);
  assert.equal(collectOn(fakeWindow().w), true);
  const { w, sent } = fakeWindow({ dnt: '1' });
  assert.equal(attachCollect(w, 'braga'), false);
  fire(w, { name: 'city_opened' });
  assert.equal(sent.length, 0);
});

test('client: page_view once, then each event; sendBeacon, text/plain, in-memory visit id', async () => {
  const { w, sent } = fakeWindow({ referrer: 'https://www.google.com/search?q=x' });
  assert.equal(attachCollect(w, 'braga'), true);
  fire(w, { name: 'landmark_selected', city: 'braga', route: null, stop: 'se-braga', attempt: 3, type: null, lang: 'pt', utm_source: 'qr' });
  assert.equal(sent.length, 2);
  assert.equal(sent[0].url, '/api/collect');
  assert.equal(sent[0].blob.type, 'text/plain');
  const pv = JSON.parse(await sent[0].blob.text());
  const ev = JSON.parse(await sent[1].blob.text());
  assert.equal(pv.name, 'page_view');
  assert.equal(pv.city, 'braga');
  assert.equal(pv.platform, 'web');
  assert.equal(pv.referrer, 'www.google.com', 'host only, never the path');
  assert.equal(ev.visit, pv.visit);
  assert.equal(ev.stop, 'se-braga');
  assert.equal(ev.utm_source, 'qr');
  assert.ok(!('attempt' in ev), 'attempt is not sent');
});

test('client: fetch keepalive fallback, and the native app posts to the public site', async () => {
  const web = fakeWindow({ beacon: false });
  attachCollect(web.w, 'braga');
  assert.equal(web.fetched.length, 1);
  assert.equal(web.fetched[0].init.keepalive, true);
  assert.equal(web.fetched[0].init.credentials, 'omit');
  const app = fakeWindow({ host: 'localhost', protocol: 'capacitor:', referrer: 'https://x.example/p' });
  assert.equal(attachCollect(app.w, 'braga'), true);
  assert.equal(app.sent[0].url, 'https://braga-3d.com/api/collect');
  const pv = JSON.parse(await app.sent[0].blob.text());
  assert.equal(pv.platform, 'ios-app');
  assert.equal(pv.referrer, null);
});

test('client: payload keeps only the allowed keys; no storage is touched', () => {
  const p = payload({ name: 'x', city: 'braga', lat: 41.5, lon: -8.4, email: 'a@b.pt', text: 'hello' }, { visit: 'v', platform: 'web', referrer: null });
  assert.deepEqual(Object.keys(p).sort(), ['city', 'name', 'platform', 'referrer', 'visit']);
  const src = readFileSync(new URL('src/collect.js', root), 'utf8');
  assert.ok(!/localStorage|sessionStorage|document\.cookie|indexedDB/.test(src));
  assert.equal(hostOf('https://a.example/p?q=1'), 'a.example');
  assert.equal(hostOf('nope'), null);
});
