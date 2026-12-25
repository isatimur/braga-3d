// src/pack-fetch.js: where the iOS app reads a file that is not in its bundle.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/sw-core.js';

const core = globalThis.swCore;
const SITE = 'https://braga-3d.com';

// a capacitor:// page with a Cache API in memory
globalThis.location = new URL('capacitor://localhost/play');
const store = new Map();
globalThis.caches = {
  open: async () => ({
    match: async (k) => (store.has(String(k)) ? new Response(store.get(String(k)), { headers: { 'content-type': 'application/json' } }) : undefined),
    put: async (k, r) => void store.set(String(k), await r.text()),
  }),
};
// the bundle's own manifest: the core pack only
globalThis.fetch = async (u) => {
  assert.match(String(u), /pack-manifest\.json$/);
  return new Response(JSON.stringify({ schema: 1, packs: { core: { files: [['data/tiles/index.json', 10, 'aaa']] }, ring: { files: [] } } }));
};
const blobUrls = [];
URL.createObjectURL = (b) => (blobUrls.push(b), `blob:capacitor://localhost/${blobUrls.length}`);

const { resolveAsset, relOf, packChanged, NATIVE_SCOPE, setImgSrc } = await import('../src/pack-fetch.js');

test('the relative base of the real build still finds the path of a photo', () => {
  assert.equal(relOf(new URL('capacitor://localhost/assets/img/se-braga.jpg'), './'), 'assets/img/se-braga.jpg');
  assert.equal(relOf(new URL('https://i.ytimg.com/vi/x/hq.jpg'), './'), null);
});

test('a bundled file keeps its own url', async () => {
  const u = 'capacitor://localhost/data/tiles/index.json?v=1';
  assert.equal(await resolveAsset(u, { origin: SITE }), u);
});

test('a file with no pack copy comes from the site, query kept; with no site the url stays', async () => {
  assert.equal(await resolveAsset('capacitor://localhost/data/tiles/3_4.json?v=1', { origin: SITE }), `${SITE}/data/tiles/3_4.json?v=1`);
  assert.equal(await resolveAsset('capacitor://localhost/data/tiles/3_4.json', { origin: null }), 'capacitor://localhost/data/tiles/3_4.json');
});

test('a downloaded file answers from the pack as a blob: URL, read once', async () => {
  const cache = await caches.open(core.PACK_CACHE);
  await core.storeFile(cache, NATIVE_SCOPE, { hash: 'h1', path: 'data/tiles/3_4.json' }, new TextEncoder().encode('{"b":[],"o":[]}'));
  await core.writeState(cache, NATIVE_SCOPE, { version: 'x', installed: ['ring'], files: { 'data/tiles/3_4.json': ['h1'] } });
  packChanged(); // the pack client says the pack changed
  const a = await resolveAsset('capacitor://localhost/data/tiles/3_4.json', { origin: SITE });
  assert.match(a, /^blob:/);
  assert.equal(await blobUrls.at(-1).text(), '{"b":[],"o":[]}');
  assert.equal(await resolveAsset('capacitor://localhost/data/tiles/3_4.json', { origin: SITE }), a);
  assert.equal(blobUrls.length, 1);
});

test('a downloaded file opens when the website has a newer data version than the app', async () => {
  const cache = await caches.open(core.PACK_CACHE);
  const state = await core.readState(cache, NATIVE_SCOPE);
  await core.writeState(cache, NATIVE_SCOPE, { ...state, dataV: 'site' });
  packChanged();
  assert.match(await resolveAsset('capacitor://localhost/data/tiles/3_4.json?v=app', { origin: SITE }), /^blob:/);
});

test('other origins pass through', async () => {
  assert.equal(await resolveAsset('https://i.ytimg.com/vi/x/hq.jpg', { origin: SITE }), 'https://i.ytimg.com/vi/x/hq.jpg');
});

test('setImgSrc: the last call wins and the wanted url stays on the element', async () => {
  const img = { dataset: {}, src: '', getAttribute: () => null };
  setImgSrc(img, 'capacitor://localhost/data/tiles/3_4.json');
  setImgSrc(img, 'capacitor://localhost/data/tiles/index.json');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(img.src, 'capacitor://localhost/data/tiles/index.json');
  assert.equal(img.dataset.want, 'capacitor://localhost/data/tiles/index.json');
});
