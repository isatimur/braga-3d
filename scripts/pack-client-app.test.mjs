import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import '../public/sw-core.js';

const SITE = 'https://braga-3d.com';
const pack = (files) => ({ files, count: files.length, bytes: files.reduce((sum, file) => sum + file[1], 0) });
const RING = [['data/tiles/3_4.json', 500, 'ring1']];
const manifest = (version, core, ring) => ({ schema: 1, version, packs: { core: pack(core), ring: pack(ring), photos: pack([]) } });
const SHIPPED = manifest('app', [['index.html', 10, 'page-app'], ['data/rodovia.json', 70, 'games-app'], ['data/roads.json', 30, 'roads']], []);
let site = null;

globalThis.location = new URL('capacitor://localhost/play');
globalThis.caches = { open: async () => ({ match: async () => undefined, keys: async () => [] }) };
globalThis.fetch = async (url) => Response.json(String(url).startsWith(SITE) ? site : SHIPPED);

const plainI18n = 'data:text/javascript,export const language = "en";';
registerHooks({ resolve: (name, context, next) => (name === './i18n.js' ? { url: plainI18n, shortCircuit: true } : next(name, context)) });
const { createPackClient } = await import('../src/pack-client.js');
const info = (core) => {
  site = manifest('site', core, RING);
  return createPackClient({ origin: SITE }).info();
};

test('a file that the app ships in its own version is not an update', async () => {
  const now = await info([['index.html', 12, 'page-site'], ['data/rodovia.json', 90, 'games-site'], ['data/roads.json', 30, 'roads']]);
  assert.equal(now.online, true);
  assert.equal(now.update, null);
  assert.equal(now.packs.core.missingCount, 0);
  assert.equal(now.packs.core.bytes, 100);
  assert.equal(now.packs.ring.missingCount, 1);
});

test('a data file that the app does not ship is still an update', async () => {
  const now = await info([['data/rodovia.json', 90, 'games-site'], ['data/new.json', 5, 'new']]);
  assert.deepEqual(now.update, { bytes: 5, count: 1 });
});
