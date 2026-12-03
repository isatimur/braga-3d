// What each network class changes (docs/specs/mobile-app-v1.md, "Network
// adaptation"). One table, read by the loaders. Desktop on fast Wi-Fi gets the
// "fast" row, which is the engine's old behaviour.
import { getNet } from './net-quality.js';
import { photoPlan } from './photo-variant.js';
import { setImgSrc, wantedSrc } from './pack-fetch.js';

export const PROFILES = {
  // tileScale: multiplies the streamed ring radius. tiles: concurrent tile requests
  // (ring and MS ring each). nearOnly: only tiles in view or close, no prefetch ahead.
  // headersMs: wait for the first byte. retries: extra tries after a failure.
  // photos: 'auto' loads at once, 'tap' waits for a tap. models: character and vehicle GLBs.
  // extrasMs: delay before festas and pets extras start.
  fast: { tileScale: 1, tiles: 6, msFetch: 4, nearOnly: false, headersMs: 20000, retries: 2, photos: 'auto', models: true, ambient: true, extrasMs: 0 },
  medium: { tileScale: 0.8, tiles: 4, msFetch: 3, nearOnly: false, headersMs: 30000, retries: 3, photos: 'auto', models: true, ambient: true, extrasMs: 2000 },
  slow: { tileScale: 0.5, tiles: 2, msFetch: 2, nearOnly: true, headersMs: 60000, retries: 4, photos: 'tap', models: false, ambient: false, extrasMs: 8000 },
  // offline: the service worker answers from its cache or the request fails at once
  offline: { tileScale: 0.5, tiles: 2, msFetch: 1, nearOnly: true, headersMs: 8000, retries: 0, photos: 'auto', models: true, ambient: false, extrasMs: 0 },
};

export const profileOf = (cls) => PROFILES[cls] || PROFILES.medium;
export const netProfile = () => profileOf(getNet().cls);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// fetch with a first-byte timeout and retries with backoff (0.5 s, 1 s, 2 s ... plus jitter).
// Retries network errors, timeouts and 5xx; never a 4xx. Offline: no retries.
// fetchFn and prof are injectable for tests.
export async function netFetch(url, init = {}, { prof = null, fetchFn = globalThis.fetch, wait = sleep } = {}) {
  const p = prof || netProfile();
  const net = getNet();
  let lastErr;
  for (let attempt = 0; ; attempt++) {
    const ctl = new AbortController();
    const outer = init.signal;
    const onAbort = () => ctl.abort();
    outer?.addEventListener?.('abort', onAbort);
    const timer = setTimeout(() => ctl.abort(), p.headersMs);
    try {
      const res = await fetchFn(url, { ...init, signal: ctl.signal });
      clearTimeout(timer);
      outer?.removeEventListener?.('abort', onAbort);
      net.reportFetch(true);
      if (res.status >= 500 && attempt < p.retries && net.online) {
        lastErr = new Error(`HTTP ${res.status}`);
      } else return res;
    } catch (e) {
      clearTimeout(timer);
      outer?.removeEventListener?.('abort', onAbort);
      if (outer?.aborted) throw e;
      net.reportFetch(false);
      lastErr = e;
      if (attempt >= p.retries || !net.online) throw e;
    }
    await wait(500 * 2 ** attempt + Math.random() * 250);
  }
}

// Photos. fast and medium: the original at once. slow (and saveData): the small
// variant (photo.sm.webp) at once, plus a button that swaps in the original.
// A photo with no variant name, or whose variant fails to load, keeps the old
// rule: tap to load. `label` is the old button text, `fullLabel` the swap button.
// Returns true when the picture itself waits (no image shown yet).
export function loadPhoto(img, url, { host = img.parentElement, label = 'Load photo', fullLabel = 'Tap for full photo', force = false, prof = null, quiet = false } = {}) {
  host?.querySelector?.(':scope > .net-photo-btn')?.remove();
  const plan = force ? { mode: 'full', src: url, full: url } : photoPlan(url, prof || netProfile());
  if (plan.mode === 'full') {
    setImgSrc(img, url);
    return false;
  }
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'net-photo-btn';
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    b.remove();
    setImgSrc(img, plan.full);
  });
  if (plan.mode === 'small') {
    b.textContent = fullLabel;
    b.classList.add('is-corner');
    img.addEventListener('error', () => {
      if (wantedSrc(img) !== plan.src) return;
      img.removeAttribute('src'); // no variant on the server: tap to load the original
      b.textContent = label;
      b.classList.remove('is-corner');
    }, { once: true });
    setImgSrc(img, plan.src);
    if (quiet) { // a small picture on screen keeps the small file: no swap button
      b.remove();
      return false;
    }
  } else {
    b.textContent = label;
    img.removeAttribute('src');
  }
  host?.append(b);
  return plan.mode === 'tap';
}

// Hook for the later offline pack (a stage of its own). Never starts by itself:
// the UI may offer "Download Braga for offline" when this says yes, and the
// user decides.
export function canOfferOfflinePack() {
  return getNet().prefetchOk;
}
