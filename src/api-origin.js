// Where the server endpoints (/api/guide, /api/adsb, /api/route, /api/report,
// /api/coder, /api/news) live. On the web they sit on the page's own origin.
// In the native shell (Capacitor, page origin capacitor://localhost) there is
// no server on the page's origin: the build sets VITE_API_ORIGIN to the public
// site, or leaves it empty and every call becomes an offline no-op.
// Docs: docs/specs/mobile-app-v1.md, "iOS app".
const ENV_ORIGIN = (import.meta.env?.VITE_API_ORIGIN || '').replace(/\/+$/, '');

export const isNativeShell = () => typeof location !== 'undefined' && (location.protocol === 'capacitor:' || location.protocol === 'ionic:' || !!globalThis.Capacitor?.isNativePlatform?.());

// '' = the page's own origin; null = no server (native shell, none configured)
export function apiOrigin() {
  if (ENV_ORIGIN) return ENV_ORIGIN;
  return isNativeShell() ? null : '';
}

export const apiAvailable = () => apiOrigin() !== null;

// api('/api/guide') -> the URL, or null when there is no server.
export function apiUrl(path) {
  const o = apiOrigin();
  return o === null ? null : `${o}${path}`;
}

// A fetch that never reaches the network when there is no server: it rejects
// with a quiet error, which every caller already treats as "offline".
export function apiFetch(path, init) {
  const u = apiUrl(path);
  if (u === null) return Promise.reject(Object.assign(new Error('no api origin in this build'), { quiet: true, offline: true }));
  return fetch(u, init);
}
