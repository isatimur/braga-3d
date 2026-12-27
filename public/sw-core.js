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

  function isOwnPage(pathname) {
    return /^\/(maria-luisa|globe|corrida)(\/|$)/.test(pathname);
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

  // ---------------------------------------------------------------- offline pack
  // A pack is a list of files from pack-manifest.json (scripts/pack-manifest.mjs):
  // [path, size, hash]. The pack cache stores each file under its content hash
  // (<scope>__pack/<hash>), so a file that did not change between two releases
  // is stored once and never fetched again, and a release never wipes it.
  // Which paths are installed lives in one state entry (<scope>__pack/_state):
  // { version, dataV, installed: [pack names], files: { path: [hash, pack] } }.
  // The page downloads (public/sw.js only serves); the same engine runs in the
  // native shell, where there is no worker. No caches or fetch are touched here
  // unless the caller passes them in, so node can test it.
  const PACK_CACHE = 'braga-pack-v1';
  const PACK_DIR = '__pack/';
  const STATE_NAME = '_state';
  const PACK_NAMES = ['core', 'ring', 'photos', 'photosFull'];

  const TYPES = {
    json: 'application/json', glb: 'model/gltf-binary', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    png: 'image/png', js: 'text/javascript', css: 'text/css', html: 'text/html; charset=utf-8',
    webmanifest: 'application/manifest+json', md: 'text/markdown; charset=utf-8', gz: 'application/gzip',
    svg: 'image/svg+xml', ico: 'image/x-icon', mp3: 'audio/mpeg', woff2: 'font/woff2', bin: 'application/octet-stream',
  };
  // A stored file answers with a type from its extension, whatever the host sent:
  // the loaders check "json" in the content-type, and a file scheme sends none.
  function contentTypeOf(path) {
    const m = /\.([a-z0-9]+)$/i.exec(String(path).split('?')[0]);
    return (m && TYPES[m[1].toLowerCase()]) || 'application/octet-stream';
  }

  const packKey = (scope, hash) => `${scope}${PACK_DIR}${hash}`;
  const stateKey = (scope) => packKey(scope, STATE_NAME);

  function filesOf(manifest, names) {
    const out = [];
    for (const n of names) for (const [path, size, hash, alt] of manifest?.packs?.[n]?.files || []) out.push({ path, size, hash, alt, pack: n });
    return out;
  }

  // Size and count of the named packs (the number the page shows before a download).
  function sizeOf(manifest, names) {
    let bytes = 0;
    let count = 0;
    for (const n of names) {
      bytes += manifest?.packs?.[n]?.bytes || 0;
      count += manifest?.packs?.[n]?.count || 0;
    }
    return { bytes, count };
  }

  // What is left to fetch: the files whose hash is not in `have`, one per hash
  // (two paths with the same bytes cost one download). This is the resume rule
  // and the version-check rule in one: after an interruption, or after a
  // release, only the missing hashes come back.
  function planDownload(manifest, names, have) {
    const all = filesOf(manifest, names);
    const seen = new Set();
    const todo = [];
    let bytes = 0;
    for (const f of all) {
      if (have.has(f.hash) || seen.has(f.hash)) continue;
      seen.add(f.hash);
      todo.push(f);
      bytes += f.size;
    }
    const total = sizeOf(manifest, names);
    return { todo, bytes, count: todo.length, totalBytes: total.bytes, totalCount: total.count };
  }

  // The state after a pack set is installed from `manifest`: every path of the
  // installed packs maps to its hash in this release.
  function nextState(prev, manifest, names) {
    const installed = [...new Set([...(prev?.installed || []), ...names])].filter((n) => PACK_NAMES.includes(n));
    const files = {};
    for (const f of filesOf(manifest, installed)) files[f.path] = [f.hash, f.pack];
    return { version: manifest.version, dataV: manifest.dataV || '', installed, files };
  }

  // The state without some packs (remove one pack, keep the others).
  function withoutPacks(state, names) {
    const installed = (state?.installed || []).filter((n) => !names.includes(n));
    if (!installed.length) return null;
    const files = {};
    for (const [p, e] of Object.entries(state.files || {})) if (!names.includes(e[1])) files[p] = e;
    return { ...state, installed, files };
  }

  // The hash that answers a request path, or null. `rel` is the path under the
  // scope with no query; `v` the ?v= of the request. A data or city file whose
  // ?v= is not the installed data version belongs to a newer release than the
  // pack: the pack must not answer with old data.
  function packHashFor(state, rel, v) {
    const hash = state?.files?.[rel]?.[0];
    if (!hash) return null;
    if (/^(data|cities)\//.test(rel) && v && state.dataV && v !== state.dataV) return null;
    return hash;
  }

  // Hashes in the cache that no installed path names any more (after an update).
  function orphanHashes(cachedHashes, state) {
    const keep = new Set(Object.values(state?.files || {}).map((e) => e[0]));
    return cachedHashes.filter((h) => h !== STATE_NAME && !keep.has(h));
  }

  const hashOfBytes = async (buf) => {
    const d = await root.crypto.subtle.digest('SHA-256', buf);
    let s = '';
    for (const b of new Uint8Array(d)) s += b.toString(16).padStart(2, '0');
    return s.slice(0, 24);
  };

  async function readBody(res, onChunk, signal) {
    if (!res.body || !res.body.getReader) {
      const buf = new Uint8Array(await res.arrayBuffer());
      onChunk(buf.length);
      return buf;
    }
    const reader = res.body.getReader();
    const parts = [];
    let n = 0;
    for (;;) {
      if (signal?.aborted) {
        reader.cancel().catch(() => {});
        throw Object.assign(new Error('aborted'), { aborted: true });
      }
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      n += value.length;
      onChunk(value.length);
    }
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }

  // Download `todo` (from planDownload), `concurrency` files at once.
  //   fetchFile(file, attempt) -> Response   (the caller picks the URL and cache mode)
  //   store(file, bytes)                     (the caller writes it under its hash)
  //   onProgress({ bytes, count, totalBytes, totalCount })  bytes of this run, partial files included
  // Stops at once on signal abort (pause): the files stored so far stay. A file
  // whose bytes do not match its hash is fetched again (attempt 1 is "reload");
  // after `retries` extra tries it is counted as failed. Three failures in a
  // row stop the run (a dead line): the result says so, nothing is lost.
  async function runDownload({ todo, fetchFile, store, hashFn = hashOfBytes, concurrency = 6, retries = 2, signal, onProgress = () => {} }) {
    const totalBytes = todo.reduce((a, f) => a + f.size, 0);
    let bytes = 0;
    let count = 0;
    let streak = 0;
    let stopped = false;
    const failed = [];
    let next = 0;
    const tick = () => onProgress({ bytes: Math.min(bytes, totalBytes), count, totalBytes, totalCount: todo.length });
    const one = async (f) => {
      for (let attempt = 0; attempt <= retries; attempt++) {
        let got = 0;
        try {
          const res = await fetchFile(f, attempt);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = await readBody(res, (n) => { got += n; bytes += n; tick(); }, signal);
          // a .gz file may arrive unpacked (a host that sends Content-Encoding: gzip); its alt hash is the unpacked bytes
          const h = await hashFn(buf);
          if (h !== f.hash && h !== f.alt) throw new Error('hash mismatch');
          await store(f, buf);
          count++;
          streak = 0;
          tick();
          return;
        } catch (e) {
          bytes -= got;
          if (signal?.aborted || e?.aborted) {
            stopped = true;
            return;
          }
          if (attempt === retries) {
            failed.push({ path: f.path, error: String(e?.message || e) });
            streak++;
          }
        }
      }
    };
    const worker = async () => {
      while (!stopped && streak < 3 && next < todo.length) {
        if (signal?.aborted) {
          stopped = true;
          return;
        }
        await one(todo[next++]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
    tick();
    return { done: count, failed, aborted: !!signal?.aborted || stopped, dead: streak >= 3, complete: count === todo.length };
  }

  // Cache-backed helpers: `cache` is a Cache (caches.open(PACK_CACHE)).
  async function cachedHashes(cache, scope) {
    const prefix = scope + PACK_DIR;
    return (await cache.keys()).map((r) => r.url).filter((u) => u.startsWith(prefix)).map((u) => u.slice(prefix.length));
  }
  async function readState(cache, scope) {
    const hit = await cache.match(stateKey(scope));
    if (!hit) return null;
    try {
      return await hit.json();
    } catch {
      return null;
    }
  }
  const writeState = (cache, scope, state) =>
    state
      ? cache.put(stateKey(scope), new Response(JSON.stringify(state), { headers: { 'content-type': 'application/json' } }))
      : cache.delete(stateKey(scope));
  const storeFile = (cache, scope, f, bytes) =>
    cache.put(packKey(scope, f.hash), new Response(bytes, { headers: { 'content-type': contentTypeOf(f.path), 'content-length': String(bytes.length) } }));

  root.swCore = {
    PHOTO_MAX, TILE_MAX, routeOf, isOwnPage,precacheTargets, staleStatic, buildKey, overflow, isTile, tileOverflow, orderData,
    PACK_CACHE, PACK_DIR, PACK_NAMES, contentTypeOf, packKey, stateKey, filesOf, sizeOf, planDownload, nextState, withoutPacks,
    packHashFor, orphanHashes, hashOfBytes, runDownload, cachedHashes, readState, writeState, storeFile,
  };
})(typeof self !== 'undefined' ? self : globalThis);
