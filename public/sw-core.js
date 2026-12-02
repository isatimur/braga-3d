// Pure helpers of the service worker (public/sw.js loads this with importScripts).
// No caches, no fetch here, so node can test them: scripts/sw-core.test.mjs.
(function (root) {
  const PHOTO_MAX = 60; // entries kept in the photo cache, oldest first out

  // Which cache a same-origin path belongs to; null = not cached by the worker.
  function routeOf(pathname) {
    if (/^\/static\//.test(pathname)) return 'static';
    if (/^\/assets\/img\//.test(pathname)) return 'photos';
    if (/^\/(data|cities|assets|icons)\//.test(pathname)) return 'data';
    return null;
  }

  // The URLs a first visit should store: same origin, GET-able files, one per
  // URL, grouped by cache. The page posts what it loaded; anything else is dropped.
  function precacheTargets(urls, origin) {
    const out = { static: [], data: [], photos: [] };
    const seen = new Set();
    for (const raw of urls || []) {
      let u;
      try {
        u = new URL(raw, origin);
      } catch {
        continue;
      }
      if (u.origin !== origin || seen.has(u.href)) continue;
      seen.add(u.href);
      const r = routeOf(u.pathname);
      if (r) out[r].push(u.href);
    }
    return out;
  }

  // Cached static URLs that the current build does not name.
  function staleStatic(cachedUrls, currentUrls) {
    const keep = new Set(currentUrls);
    return cachedUrls.filter((u) => !keep.has(u));
  }

  // The entry scripts name a build: the same entries, the same build.
  function buildKey(entryUrls) {
    return [...new Set(entryUrls)].sort().join('|');
  }

  // Keys to delete so that at most max stay; keys come oldest first
  // (Cache.keys() lists in insertion order).
  function overflow(keys, max) {
    return keys.length > max ? keys.slice(0, keys.length - max) : [];
  }

  // Map tiles (/data/tiles/N.json, /data/tiles-ms/N.json) depend on where the
  // visitor looked, so they grow with every pan. The cache keeps the newest
  // TILE_MAX of them (about 16 KB each: ~11 MB at the cap). The index files and
  // every other data file are never counted here.
  const TILE_MAX = 700;
  const isTile = (pathname) => /^\/data\/tiles(-ms)?\/(?!index\.json$)[^/]+$/.test(pathname);

  // Tile keys to delete so that at most max stay (keys oldest first).
  function tileOverflow(keys, max = TILE_MAX) {
    const tiles = keys.filter((k) => isTile(new URL(typeof k === 'string' ? k : k.url, 'https://x').pathname));
    return overflow(tiles, max);
  }

  // Order a data download so a reload that comes early still has what the city
  // needs: the small core files first (buildings, roads, landmarks, panel
  // data), then the tile indexes, then the tiles. Stable inside each group.
  function orderData(urls) {
    const rank = (raw) => {
      const p = new URL(raw, 'https://x').pathname;
      if (isTile(p)) return 2;
      return /\/index\.json$/.test(p) ? 1 : 0;
    };
    return urls.map((u, i) => [rank(u), i, u]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  }

  root.swCore = { PHOTO_MAX, TILE_MAX, routeOf, precacheTargets, staleStatic, buildKey, overflow, isTile, tileOverflow, orderData };
})(typeof self !== 'undefined' ? self : globalThis);
