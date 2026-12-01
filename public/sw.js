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
//                          Photos and models (/assets) are cache first too.
//
// Pages are network first, with a short timeout when a copy exists, so a poor
// link opens the cached shell instead of waiting. Same origin only: fonts,
// Wikimedia and YouTube go straight to the network.
const SHELL_V = 'v4';
const SHELL_CACHE = `braga-shell-${SHELL_V}`;
const STATIC_CACHE = 'braga-static-v1';
const DATA_CACHE = 'braga-data-v1';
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
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== STATIC_CACHE && k !== DATA_CACHE && /^braga-(v\d+|shell-)/.test(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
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
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') {
    await cache.put(request, res.clone());
    pruneOldVersions(cache, request).catch(() => {});
  }
  return res;
}

async function staleWhileRevalidate(cacheName, request) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // live data: never cache
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, './', NAV_TIMEOUT_MS));
  } else if (/^\/static\//.test(url.pathname)) {
    event.respondWith(cacheFirst(STATIC_CACHE, request));
  } else if (/^\/(data|cities)\//.test(url.pathname)) {
    event.respondWith(url.searchParams.has('v') ? cacheFirst(DATA_CACHE, request) : staleWhileRevalidate(DATA_CACHE, request));
  } else if (/^\/(assets|icons)\//.test(url.pathname)) {
    event.respondWith(cacheFirst(DATA_CACHE, request));
  } else {
    // the manifest, anything else on this origin
    event.respondWith(networkFirst(request));
  }
});
