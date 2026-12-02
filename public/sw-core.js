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

  root.swCore = { PHOTO_MAX, routeOf, precacheTargets, staleStatic, buildKey, overflow };
})(typeof self !== 'undefined' ? self : globalThis);
