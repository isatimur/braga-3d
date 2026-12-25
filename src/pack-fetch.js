// Where the native shell (iOS app) reads a file that is not in its bundle.
// docs/specs/mobile-app-v1.md, "Offline pack and iOS app".
//
// On the web the service worker answers from the offline pack, so this module
// changes nothing there. WKWebView has no service worker for capacitor://, and
// the app bundle holds only the core pack: a ring tile or a photo must come from
// somewhere else. resolveAsset(url) gives, in this order:
//   1. the url itself, when the file is in the bundle (the core pack);
//   2. a blob: URL of the downloaded pack's copy (src/pack-client.js stores it);
//   3. the same path on the public site (VITE_API_ORIGIN), when there is one;
//   4. the url itself (it fails as before: offline, nothing downloaded).
import { isNativeShell, apiOrigin } from './api-origin.js';

const BASE = import.meta.env?.BASE_URL ?? '/';
// the key prefix of the pack in the native shell (src/pack-client.js `root`)
export const NATIVE_SCOPE = 'https://pack.braga.invalid/';

let indexP = null;
const blobs = new Map(); // pack hash -> blob: URL (a file is read from the cache once)

// The pack changed (download, update, remove): read its state again.
export function packChanged() {
  indexP = null;
}

function index() {
  indexP ||= (async () => {
    const own = await fetch(`${BASE}pack-manifest.json`, { cache: 'no-store' })
      .then((r) => r.json())
      .catch(() => null);
    const local = new Set((own?.packs?.core?.files || []).map((f) => f[0]));
    let core = null;
    let state = null;
    try {
      core = globalThis.swCore || (await (await import('./pack-client.js')).loadSwCore()); // loaded only in the app
      state = await core.readState(await caches.open(core.PACK_CACHE), NATIVE_SCOPE);
    } catch {
      /* no Cache API or no pack: the bundle and the site only */
    }
    return { local, core, state };
  })();
  return indexP;
}

// The path under BASE with no query, or null for a file of another origin.
export function relOf(u, base = BASE) {
  const root = new URL(base, globalThis.document?.baseURI ?? location.href);
  if (u.host !== root.host || u.protocol !== root.protocol || !u.pathname.startsWith(root.pathname)) return null;
  return decodeURIComponent(u.pathname.slice(root.pathname.length));
}

export async function resolveAsset(url, { origin = apiOrigin() } = {}) {
  if (!url || !isNativeShell()) return url;
  let u;
  try {
    u = new URL(url, location.href);
  } catch {
    return url;
  }
  const rel = relOf(u);
  if (rel === null) return url;
  const { local, core, state } = await index();
  if (local.has(rel)) return url;
  const hash = core && state ? core.packHashFor(state, rel, null) : null;
  if (hash) {
    if (blobs.has(hash)) return blobs.get(hash);
    try {
      const hit = await (await caches.open(core.PACK_CACHE)).match(core.packKey(NATIVE_SCOPE, hash));
      if (hit) {
        const b = URL.createObjectURL(await hit.blob());
        blobs.set(hash, b);
        return b;
      }
    } catch {
      /* fall through to the site */
    }
  }
  return origin ? `${origin}/${rel}${u.search}` : url;
}

// img.src through resolveAsset. The wanted url stays on the element, so a later
// call wins over an earlier one that resolves late, and loadPhoto's error check
// compares against what was asked for, not the blob: URL.
export function setImgSrc(img, url) {
  if (!isNativeShell()) {
    img.src = url;
    return;
  }
  img.dataset.want = url;
  resolveAsset(url).then((r) => {
    if (img.dataset.want === url) img.src = r;
  });
}

// What img was asked to show (the url before resolveAsset).
export const wantedSrc = (img) => img.dataset?.want ?? img.getAttribute('src');
