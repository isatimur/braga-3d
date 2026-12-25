// "Download Braga for offline": the page side of the offline pack
// (docs/specs/mobile-app-v1.md, "Offline pack"). It reads pack-manifest.json,
// downloads the files of the chosen packs into the pack cache under their
// content hash (public/sw-core.js holds the engine, shared with the worker),
// and tells the worker when the set of installed files changes. The worker only
// reads. In the native shell there is no worker: the same engine runs here and
// src/pack-fetch.js answers fetches from the pack.
//
// Never starts by itself. The UI calls start() when the user taps.
import { language } from './i18n.js';
import { isNativeShell } from './api-origin.js';
import { packChanged } from './pack-fetch.js';

const BASE = import.meta.env?.BASE_URL ?? '/';
const MANIFEST_URL = 'pack-manifest.json';

let corePromise = null;
// The engine is a classic script (the worker imports it with importScripts).
export function loadSwCore() {
  if (globalThis.swCore) return Promise.resolve(globalThis.swCore);
  corePromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${BASE}sw-core.js`;
    s.onload = () => (globalThis.swCore ? resolve(globalThis.swCore) : reject(new Error('sw-core.js did not load')));
    s.onerror = () => {
      corePromise = null;
      reject(new Error('sw-core.js not found'));
    };
    document.head.append(s);
  });
  return corePromise;
}

const DEFAULT_PACKS = ['core', 'ring', 'photos'];

// origin: where the files come from ('' = this site). The native shell sets the
// public site, because its own bundle holds only the core pack.
export function createPackClient({ origin = '', scope = null } = {}) {
  const listeners = new Set();
  let core = null;
  let manifest = null;
  let ctl = null;
  let status = { phase: 'idle', bytes: 0, totalBytes: 0, count: 0, totalCount: 0, error: '' };
  // the Cache API takes only http(s) keys: the native shell (capacitor://) keys the pack under a made-up host
  const root = scope || (isNativeShell() ? 'https://pack.braga.invalid/' : new URL(BASE, location.href).href);
  const url = (p) => (origin ? new URL(p, origin.endsWith('/') ? origin : `${origin}/`).href : `${BASE}${p}`);

  // the header tells our worker to let the request through; a cross-origin site needs no worker and no preflight
  const dlHeaders = origin ? undefined : { 'x-pack-dl': '1' };

  const emit = (patch) => {
    status = { ...status, ...patch };
    for (const fn of listeners) fn(status, api);
  };
  const cacheOpen = async () => (await loadSwCore(), caches.open(core.PACK_CACHE));
  const tellWorker = async () => {
    packChanged(); // the app reads the pack itself (src/pack-fetch.js)
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      (reg?.active || navigator.serviceWorker?.controller)?.postMessage({ type: 'braga-pack-state' });
    } catch { /* no worker: nothing to tell */ }
  };

  async function fetchManifest() {
    const res = await fetch(url(MANIFEST_URL), { cache: 'no-store', headers: dlHeaders });
    if (!res.ok) throw new Error(`manifest HTTP ${res.status}`);
    const m = await res.json();
    if (m?.schema !== 1 || !m.packs) throw new Error('manifest schema');
    if (isNativeShell()) {
      // the app's own page and code come with the app, not with the site's release
      const keep = (f) => !/^(index\.html|manifest\.webmanifest|icons\/|static\/)/.test(f[0]);
      const shipped = (await bundled())?.core;
      const files = m.packs.core.files.filter(keep).map((f) => shipped?.get(f[0]) || f);
      m.packs.core = { files, count: files.length, bytes: files.reduce((a, f) => a + f[1], 0) };
    }
    return m;
  }

  // Everything the panel shows before a download: sizes per pack, what is
  // installed, what an update would fetch, the storage estimate.
  // The native app ships the core pack inside its bundle: its own manifest is the
  // list of what is already on the device. null on the web.
  let bundledP = null;
  const bundled = () => {
    if (!isNativeShell()) return Promise.resolve(null);
    bundledP ||= fetch(`${BASE}${MANIFEST_URL}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((m) => ({ version: m.version, core: new Map(m.packs.core.files.map((f) => [f[0], f])), hashes: new Set(Object.values(m.packs).flatMap((p) => p.files.flatMap((f) => [f[2], f[3]]).filter(Boolean))) }))
      .catch(() => null);
    return bundledP;
  };

  async function info() {
    core = await loadSwCore();
    const cache = await cacheOpen();
    const own = await bundled();
    const state = (await core.readState(cache, root)) || (own ? { version: own.version, installed: ['core'], files: {} } : null);
    let online = true;
    try {
      manifest = await fetchManifest();
    } catch (e) {
      online = false;
      manifest = null;
      if (!state) return { available: false, online, state: null, error: String(e.message || e), storage: await storage() };
    }
    const have = new Set([...(await core.cachedHashes(cache, root)), ...(own?.hashes || [])]);
    const packs = {};
    if (manifest) {
      for (const n of core.PACK_NAMES) {
        const plan = core.planDownload(manifest, [n], have);
        packs[n] = { ...core.sizeOf(manifest, [n]), missingBytes: plan.bytes, missingCount: plan.count, installed: !!state?.installed?.includes(n) };
      }
    }
    const installed = state?.installed || [];
    // an update: installed packs whose files changed since the installed release
    const upd = manifest && installed.length && state.version !== manifest.version ? core.planDownload(manifest, installed, have) : null;
    return {
      available: !!manifest || !!state,
      online,
      state,
      installed,
      packs,
      version: manifest?.version || state?.version || '',
      update: upd && upd.count > 0 ? { bytes: upd.bytes, count: upd.count } : null,
      storage: await storage(),
    };
  }

  async function storage() {
    try {
      const e = await navigator.storage?.estimate?.();
      const persisted = (await navigator.storage?.persisted?.()) ?? false;
      return { usage: e?.usage ?? null, quota: e?.quota ?? null, persisted };
    } catch {
      return { usage: null, quota: null, persisted: false };
    }
  }

  // Download (or resume, or update) the named packs.
  async function start(names = DEFAULT_PACKS) {
    if (status.phase === 'downloading') return status;
    core = await loadSwCore();
    ctl = new AbortController();
    const signal = ctl.signal;
    emit({ phase: 'checking', error: '', bytes: 0, count: 0 });
    try {
      // the browser may keep the pack through storage pressure; ask on the tap
      navigator.storage?.persist?.().catch(() => {});
      manifest = await fetchManifest();
      const cache = await cacheOpen();
      const prev = await core.readState(cache, root);
      const own = await bundled();
      const want = [...new Set([...(prev?.installed || []), ...(own ? ['core'] : []), ...names])];
      const have = new Set([...(await core.cachedHashes(cache, root)), ...(own?.hashes || [])]);
      const plan = core.planDownload(manifest, want, have);
      emit({ phase: 'downloading', bytes: 0, totalBytes: plan.bytes, count: 0, totalCount: plan.count });
      const out = await core.runDownload({
        todo: plan.todo,
        concurrency: 6,
        signal,
        // header x-pack-dl: the worker lets the request through to the network
        fetchFile: (f, attempt) => fetch(url(f.path), { signal, cache: attempt ? 'reload' : 'default', headers: dlHeaders }),
        store: (f, bytes) => core.storeFile(cache, root, f, bytes),
        onProgress: (p) => emit({ bytes: p.bytes, totalBytes: plan.bytes, count: p.count, totalCount: plan.count }),
      });
      if (out.aborted) {
        emit({ phase: 'paused' });
        return status;
      }
      if (!out.complete) {
        // three network failures in a row: the line is down. Any other failure shows its own words.
        const net = out.failed.length && out.failed.every((f) => /failed to fetch|load failed|network|timed out/i.test(f.error));
        if (!net) console.warn('[braga] pack download failed', out.failed.slice(0, 3));
        emit({ phase: 'error', error: out.dead && net ? 'offline' : `${out.failed.length} files failed: ${out.failed[0]?.path} ${out.failed[0]?.error}` });
        return status;
      }
      await core.writeState(cache, root, core.nextState(prev, manifest, want));
      // a file no installed path names any more is dropped (an update)
      const state = await core.readState(cache, root);
      for (const h of core.orphanHashes(await core.cachedHashes(cache, root), state)) await cache.delete(core.packKey(root, h));
      await tellWorker();
      emit({ phase: 'done', bytes: plan.bytes, count: plan.count });
    } catch (e) {
      if (signal.aborted) emit({ phase: 'paused' });
      else emit({ phase: 'error', error: String(e?.message || e) });
    }
    return status;
  }

  function pause() {
    if (status.phase === 'downloading' || status.phase === 'checking') ctl?.abort();
  }

  async function remove() {
    ctl?.abort();
    core = await loadSwCore();
    await caches.delete(core.PACK_CACHE);
    await tellWorker();
    emit({ phase: 'idle', bytes: 0, count: 0, totalBytes: 0, totalCount: 0, error: '' });
  }

  const api = {
    get status() {
      return status;
    },
    get manifest() {
      return manifest;
    },
    info,
    start,
    pause,
    remove,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return api;
}

// Sizes as people read them: 12.3 MB, 480 KB.
export function formatBytes(n, lang = language) {
  if (n == null) return '–';
  const dec = (x) => (lang === 'en' ? x.toFixed(1) : x.toFixed(1).replace('.', ','));
  if (n >= 1e9) return `${dec(n / 1e9)} GB`;
  if (n >= 1e6) return `${dec(n / 1e6)} MB`;
  return `${Math.max(1, Math.round(n / 1e3))} KB`;
}
