// src/net-adapt.js: the profile table, retries with backoff, and the stall rule of src/net-quality.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNetQuality } from '../src/net-quality.js';
import { PROFILES, profileOf, netFetch } from '../src/net-adapt.js';

const noWait = async () => {};
const ok = (status = 200) => ({ status, ok: status < 400 });

test('three network failures in a row count as offline, a success ends it', () => {
  const net = createNetQuality({ nav: { onLine: true }, perf: { getEntriesByType: () => [], now: () => 0 }, win: {}, search: '' });
  net.reportFetch(false);
  net.reportFetch(false);
  assert.equal(net.online, true);
  net.reportFetch(false);
  assert.equal(net.cls, 'offline');
  net.reportFetch(true);
  assert.notEqual(net.cls, 'offline');
});

test('profiles: fast is the old behaviour, slow is near-only with no models', () => {
  assert.equal(PROFILES.fast.tileScale, 1);
  assert.equal(PROFILES.fast.tiles, 6);
  assert.equal(PROFILES.slow.nearOnly, true);
  assert.equal(PROFILES.slow.models, false);
  assert.equal(PROFILES.slow.photos, 'tap');
  assert.equal(PROFILES.slow.ambient, false);
  assert.ok(PROFILES.slow.tileScale < PROFILES.medium.tileScale && PROFILES.medium.tileScale < PROFILES.fast.tileScale);
  assert.equal(profileOf('nonsense'), PROFILES.medium);
});

test('netFetch retries a network error with backoff, then succeeds', async () => {
  let n = 0;
  const waits = [];
  const fetchFn = async () => {
    if (++n < 3) throw new TypeError('Failed to fetch');
    return ok();
  };
  const res = await netFetch('/x', {}, { prof: { headersMs: 1000, retries: 3 }, fetchFn, wait: async (ms) => waits.push(ms) });
  assert.equal(res.status, 200);
  assert.equal(n, 3);
  assert.equal(waits.length, 2);
  assert.ok(waits[1] > waits[0], 'backoff grows');
});

test('netFetch retries a 5xx, never a 4xx', async () => {
  let n = 0;
  const r5 = await netFetch('/x', {}, { prof: { headersMs: 1000, retries: 2 }, fetchFn: async () => ok(++n < 2 ? 503 : 200), wait: noWait });
  assert.equal(r5.status, 200);
  assert.equal(n, 2);
  n = 0;
  const r4 = await netFetch('/x', {}, { prof: { headersMs: 1000, retries: 2 }, fetchFn: async () => (n++, ok(404)), wait: noWait });
  assert.equal(r4.status, 404);
  assert.equal(n, 1);
});

test('netFetch gives up after the retries and throws', async () => {
  let n = 0;
  await assert.rejects(netFetch('/x', {}, { prof: { headersMs: 1000, retries: 1 }, fetchFn: async () => { n++; throw new TypeError('down'); }, wait: noWait }));
  assert.equal(n, 2);
});

test('netFetch aborts on the first-byte timeout', async () => {
  const fetchFn = (url, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted'))));
  await assert.rejects(netFetch('/x', {}, { prof: { headersMs: 20, retries: 0 }, fetchFn, wait: noWait }), /aborted/);
});
