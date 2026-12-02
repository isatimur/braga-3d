import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../public/sw-core.js';

const { routeOf, precacheTargets, staleStatic, buildKey, overflow, PHOTO_MAX } = globalThis.swCore;
const O = 'https://braga-3d.com';

test('routeOf sorts same-origin paths into caches', () => {
  assert.equal(routeOf('/static/index-abc.js'), 'static');
  assert.equal(routeOf('/assets/img/foto.jpg'), 'photos');
  assert.equal(routeOf('/assets/characters/a.glb'), 'data');
  assert.equal(routeOf('/data/tiles/1.json'), 'data');
  assert.equal(routeOf('/cities/braga.json'), 'data');
  assert.equal(routeOf('/api/news'), null);
  assert.equal(routeOf('/'), null);
});

test('precacheTargets keeps same-origin files once, grouped', () => {
  const t = precacheTargets(
    [`${O}/static/a.js`, `${O}/static/a.js`, `${O}/data/x.json?v=1`, `${O}/assets/img/p.jpg`, 'https://fonts.gstatic.com/f.woff2', `${O}/api/news`, 'not a url ::', '/static/b.css'],
    O,
  );
  assert.deepEqual(t.static, [`${O}/static/a.js`, `${O}/static/b.css`]);
  assert.deepEqual(t.data, [`${O}/data/x.json?v=1`]);
  assert.deepEqual(t.photos, [`${O}/assets/img/p.jpg`]);
  assert.deepEqual(precacheTargets(undefined, O), { static: [], data: [], photos: [] });
});

test('staleStatic returns only files the current build does not name', () => {
  assert.deepEqual(staleStatic(['/static/old.js', '/static/new.js', '/static/old.css'], ['/static/new.js']), ['/static/old.js', '/static/old.css']);
  assert.deepEqual(staleStatic([], ['/static/new.js']), []);
});

test('buildKey ignores order and duplicates', () => {
  assert.equal(buildKey(['b', 'a', 'a']), buildKey(['a', 'b']));
  assert.notEqual(buildKey(['a']), buildKey(['b']));
  assert.equal(buildKey([]), '');
});

test('overflow drops the oldest keys beyond the cap', () => {
  const keys = Array.from({ length: 65 }, (_, i) => `k${i}`);
  assert.deepEqual(overflow(keys, PHOTO_MAX), ['k0', 'k1', 'k2', 'k3', 'k4']);
  assert.deepEqual(overflow(['a', 'b'], 60), []);
  assert.equal(PHOTO_MAX, 60);
});

test('orderData puts core files before tile indexes before tiles, stably', () => {
  const { orderData } = globalThis.swCore;
  const u = [`${O}/data/tiles/3.json?v=1`, `${O}/data/tiles/index.json?v=1`, `${O}/data/roads.json?v=1`, `${O}/data/tiles-ms/9.json?v=1`, `${O}/data/buildings.bin.gz?v=1`, `${O}/data/tiles-ms/index.json?v=1`];
  assert.deepEqual(orderData(u), [u[2], u[4], u[1], u[5], u[0], u[3]]);
  assert.deepEqual(orderData([]), []);
});

test('isTile and tileOverflow count only tile files, oldest out', () => {
  const { isTile, tileOverflow } = globalThis.swCore;
  assert.equal(isTile('/data/tiles/12.json'), true);
  assert.equal(isTile('/data/tiles-ms/12.json'), true);
  assert.equal(isTile('/data/tiles/index.json'), false);
  assert.equal(isTile('/data/roads.json'), false);
  const keys = [`${O}/data/roads.json`, `${O}/data/tiles/1.json?v=1`, `${O}/data/tiles/index.json`, `${O}/data/tiles/2.json?v=1`, `${O}/data/tiles-ms/3.json?v=1`];
  assert.deepEqual(tileOverflow(keys, 2), [`${O}/data/tiles/1.json?v=1`]);
  assert.deepEqual(tileOverflow(keys, 5), []);
  assert.equal(tileOverflow(keys.map((k) => ({ url: k })), 1).length, 2);
});

// Vercel applies every matching header rule; the last one wins per header name.
test('vercel.json: an immutable ?v= data URL is not overridden by a later rule', () => {
  const rules = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers;
  const cacheControl = (path, query) => {
    let value = null;
    for (const r of rules) {
      if (!new RegExp(`^${r.source}$`).test(path)) continue;
      if (r.has && !r.has.every((h) => h.type === 'query' && query.has(h.key))) continue;
      for (const h of r.headers) if (h.key === 'Cache-Control') value = h.value;
    }
    return value;
  };
  const v = new URLSearchParams('v=abc');
  const none = new URLSearchParams();
  for (const p of ['/data/tiles/12.json', '/data/tiles-ms/3.bin', '/data/landmarks.json', '/cities/braga.json']) {
    assert.match(cacheControl(p, v), /immutable/, `${p}?v=`);
  }
  assert.match(cacheControl('/data/tiles/12.json', none), /stale-while-revalidate=86400/);
  assert.match(cacheControl('/data/landmarks.json', none), /max-age=300/);
});
