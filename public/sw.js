// Braga 3D service worker: the app opens offline after one visit.
//
// Three caches with three rules, so a release never wipes what a visitor
// already downloaded:
//
//   braga-shell-<SHELL_V>  the page, manifest, icons. Versioned: bump SHELL_V
//                          when this file's strategy or the shell list changes;
//                          the old shell cache goes, the other two stay.
//   braga-static-v1        /static/*: bundles named by content hash (Vite).
//                          Cache first. A new release adds new names.
//   braga-data-v1          /data, /cities, /assets, /icons. The app asks for
//                          data as <file>?v=<content hash of data/> (src/version.js):
//                          that URL never changes its content, so cache first.
//                          A data file without ?v= is stale-while-revalidate.
//                          Models and icons (/assets, /icons) are cache first too.
//   braga-photos-v1        /assets/img photos, cache first, newest 60 kept.
//
// First visit: the worker installs after the page began to load, so it missed
// those requests. When the worker takes control, the page posts the URLs it
// loaded (performance resource entries) and the worker stores them: an offline
// reload after one visit works. A new build's post also drops the static files
// of older builds. Pure helpers: sw-core.js (tested in scripts/sw-core.test.mjs).
//
// Pages are network first, with a short timeout when a copy exists, so a poor
// link opens the cached shell instead of waiting. Same origin only: fonts,
// Wikimedia and YouTube go straight to the network.
importScripts('./sw-core.js');
const { PHOTO_MAX, precacheTargets, staleStatic, buildKey, overflow, tileOverflow, orderData, PACK_CACHE, packKey, packHashFor, readState: readPackState } = self.swCore;
const SHELL_V = 'v5';
const SHELL_CACHE = `braga-shell-${SHELL_V}`;
const STATIC_CACHE = 'braga-static-v1';
const DATA_CACHE = 'braga-data-v1';
const PHOTO_CACHE = 'braga-photos-v1';
const BUILD_KEY_URL = './__build';
const SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
const NAV_TIMEOUT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      // one missing file must not stop the install
      .then((c) => Promise.allSettled(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // drop old shell caches and the single-cache layout of earlier releases
      // (braga-v3); keep the static and data caches
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== STATIC_CACHE && k !== DATA_CACHE && k !== PHOTO_CACHE && /^braga-(v\d+|shell-)/.test(k)).map((k) => caches.delete(k))))
      // photos left the data cache in v5: drop the old copies
      .then(() => caches.open(DATA_CACHE))
      .then(async (c) => {
        const ks = await c.keys();
        await Promise.all(ks.filter((k) => /^\/assets\/img\//.test(new URL(k.url).pathname)).map((k) => c.delete(k)));
      })
      .then(() => self.clients.claim()),
  );
});

async function trimPhotos() {
  const cache = await caches.open(PHOTO_CACHE);
  const drop = overflow(await cache.keys(), PHOTO_MAX);
  await Promise.all(drop.map((k) => cache.delete(k)));
}

// Map tiles grow with every pan: keep the newest TILE_MAX (sw-core.js).
let tilePuts = 0;
async function trimTiles() {
  const cache = await caches.open(DATA_CACHE);
  const drop = tileOverflow(await cache.keys());
  await Promise.all(drop.map((k) => cache.delete(k)));
}

// The page posts what it loaded; store it, and drop static files of old builds.
async function precacheLoaded({ urls, entries }) {
  const t = precacheTargets(urls, self.location.origin);
  const fill = async (cacheName, list) => {
    const cache = await caches.open(cacheName);
    for (let i = 0; i < list.length; i += 6) {
      await Promise.all(
        list.slice(i, i + 6).map(async (u) => {
          try {
            if (await cache.match(u)) return;
            const res = await fetch(u);
            await put(cache, u, res);
          } catch {
            // one miss must not stop the rest
          }
        }),
      );
    }
  };
  await fill(STATIC_CACHE, t.static);
  await fill(DATA_CACHE, orderData(t.data)); // core files first, tiles last
  await fill(PHOTO_CACHE, t.photos.slice(-PHOTO_MAX));
  await trimPhotos();
  await trimTiles();
  // a different entry script means a new build: keep only its static files
  const shell = await caches.open(SHELL_CACHE);
  const key = buildKey(precacheTargets(entries, self.location.origin).static);
  const old = await shell.match(BUILD_KEY_URL);
  if (key && (!old || (await old.text()) !== key)) {
    const st = await caches.open(STATIC_CACHE);
    const cached = (await st.keys()).map((k) => k.url);
    await Promise.all(staleStatic(cached, t.static).map((u) => st.delete(u)));
    await shell.put(BUILD_KEY_URL, new Response(key));
  }
}

self.addEventListener('message', (event) => {
  const d = event.data;
  if (!d || d.type !== 'braga-precache' || !Array.isArray(d.urls)) return;
  if (event.source && event.source.url && new URL(event.source.url).origin !== self.location.origin) return;
  const src = event.source;
  event.waitUntil(
    precacheLoaded({ urls: d.urls, entries: Array.isArray(d.entries) ? d.entries : [] })
      .catch(() => {})
      // tell the page the pass ended (tests wait for it)
      .then(() => src && src.postMessage({ type: 'braga-precached' })),
  );
});

const put = async (cache, request, res) => {
  if (res.ok && res.type === 'basic') await cache.put(request, res.clone());
};

// a new data version replaces the old copies of the same path
async function pruneOldVersions(cache, request) {
  const url = new URL(request.url);
  if (!url.searchParams.has('v')) return;
  const same = await cache.keys(new Request(url.origin + url.pathname), { ignoreSearch: true });
  await Promise.all(same.filter((k) => k.url !== request.url).map((k) => cache.delete(k)));
}

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  // ignoreVary: a stored copy has "Vary: Origin" on some hosts; a module script
  // (cors mode) sends Origin, the worker's own fetch does not, so a plain match misses
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') {
    await cache.put(request, res.clone());
    pruneOldVersions(cache, request).catch(() => {});
    if (cacheName === DATA_CACHE && ++tilePuts % 50 === 0) trimTiles().catch(() => {});
    if (cacheName === PHOTO_CACHE) trimPhotos().catch(() => {});
  }
  return res;
}

async function staleWhileRevalidate(cacheName, request) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request, { ignoreVary: true });
  const refresh = fetch(request).then(async (res) => {
    await put(cache, request, res);
    return res;
  });
  if (hit) {
    refresh.catch(() => {}); // offline: the copy stands
    return hit;
  }
  return refresh;
}

async function networkFirst(request, fallbackUrl, timeoutMs = 0) {
  const cache = await caches.open(SHELL_CACHE);
  const net = fetch(request).then(async (res) => {
    await put(cache, request, res);
    return res;
  });
  try {
    if (!timeoutMs) return await net;
    const hit = (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true })) || (fallbackUrl ? await cache.match(fallbackUrl) : null);
    if (!hit) return await net;
    // a copy exists: take the network answer if it comes in time
    return await Promise.race([net, new Promise((_, no) => setTimeout(no, timeoutMs))]).catch(() => hit);
  } catch (err) {
    const hit = (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true }));
    if (hit) return hit;
    if (fallbackUrl) {
      const shell = await cache.match(fallbackUrl);
      if (shell) return shell;
    }
    throw err;
  }
}

// The offline pack (sw-core.js): files the visitor downloaded with "Download
// Braga for offline" live in braga-pack-v1, each under its content hash. The
// page downloads them; the worker only reads. The state entry maps a path to
// its hash; it is read once and read again when the page says it changed.
const SCOPE = self.registration.scope;
const SCOPE_PATH = new URL(SCOPE).pathname;
let packState = null;
const loadPackState = () => (packState ||= caches.open(PACK_CACHE).then((c) => readPackState(c, SCOPE)).catch(() => null));

async function servePack(url) {
  const state = await loadPackState();
  if (!state) return null;
  const rel = url.pathname.startsWith(SCOPE_PATH) ? url.pathname.slice(SCOPE_PATH.length) : null;
  const hash = rel ? packHashFor(state, rel, url.searchParams.get('v')) : null;
  if (!hash) return null;
  const cache = await caches.open(PACK_CACHE);
  return (await cache.match(packKey(SCOPE, hash))) || null;
}

// the pack's copy of the page, when the network and the shell cache both fail
async function packPage() {
  const state = await loadPackState();
  const hash = state?.files?.['index.html']?.[0];
  if (!hash) return null;
  return (await caches.open(PACK_CACHE)).match(packKey(SCOPE, hash));
}

function route(request, url) {
  if (request.mode === 'navigate' && self.swCore.isOwnPage(url.pathname)) {
    return networkFirst(request);
  } else if (request.mode === 'navigate') {
    return networkFirst(request, './', NAV_TIMEOUT_MS).catch(async (err) => (await packPage()) || Promise.reject(err));
  } else if (/^\/static\//.test(url.pathname)) {
    return cacheFirst(STATIC_CACHE, request);
  } else if (/^\/(data|cities)\//.test(url.pathname)) {
    return url.searchParams.has('v') ? cacheFirst(DATA_CACHE, request) : staleWhileRevalidate(DATA_CACHE, request);
  } else if (/^\/assets\/img\//.test(url.pathname)) {
    return cacheFirst(PHOTO_CACHE, request);
  } else if (/^\/(assets|icons)\//.test(url.pathname)) {
    return cacheFirst(DATA_CACHE, request);
  }
  // the manifest, anything else on this origin
  return networkFirst(request);
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'braga-pack-state') packState = null; // the page changed the pack
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // live data: never cache
  if (request.headers.has('x-pack-dl')) return; // the pack downloader asks the network
  if (request.mode === 'navigate') return event.respondWith(route(request, url));
  // the pack first: a file the visitor downloaded answers even if the release moved on
  event.respondWith(servePack(url).then((hit) => hit || route(request, url), () => route(request, url)));
});
