// First-party traffic counter, client side. Sends one small JSON message to
// /api/collect (api/collect.js) for the page view and for every product event
// (events.js). Docs: docs/analytics-report.md.
//
// What it sends: the event name, city, route, stop, type, lang, the utm_*
// tags, platform ('web' or 'ios-app'), the referrer HOST, and `visit`, a
// random id made for this page load. `visit` lives in memory only: it is never
// written to storage or a cookie, so a reload is a new visit.
// What it never sends: a coordinate, a text the visitor typed, an e-mail.
// It sends nothing when the browser says Do Not Track or Global Privacy
// Control, and nothing from a local host unless the address has ?collect=dev.
import { EVENT, campaignTags } from './events.js';

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$|\.test$/;
export const SITE_ENDPOINT = 'https://braga-3d.com/api/collect';
const KEYS = ['name', 'city', 'route', 'stop', 'type', 'lang', 'utm_source', 'utm_medium', 'utm_campaign'];

export const isNative = (win) => win.location.protocol === 'capacitor:' || win.location.protocol === 'ionic:' || !!win.Capacitor?.isNativePlatform?.();

export function collectOn(win = window) {
  const nav = win.navigator || {};
  if (nav.doNotTrack === '1' || win.doNotTrack === '1' || nav.globalPrivacyControl === true) return false;
  if (isNative(win)) return true;
  if (LOCAL.test(win.location.hostname)) return new URLSearchParams(win.location.search).get('collect') === 'dev';
  return true;
}

export function newVisitId(win = window) {
  const c = win.crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  c?.getRandomValues?.(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

// -> the host of a referrer URL, or null
export function hostOf(url) {
  try {
    return url ? new URL(url).hostname || null : null;
  } catch {
    return null;
  }
}

export function payload(detail, { visit, platform, referrer }) {
  const out = { visit, platform, referrer };
  for (const k of KEYS) if (detail?.[k] != null) out[k] = detail[k];
  return out;
}

export function attachCollect(win = window, city = null) {
  if (!collectOn(win)) return false;
  const native = isNative(win);
  const url = native ? SITE_ENDPOINT : '/api/collect';
  const ctx = {
    visit: newVisitId(win),
    platform: native ? 'ios-app' : 'web',
    referrer: native ? null : hostOf(win.document?.referrer),
  };
  const send = (detail) => {
    const body = JSON.stringify(payload(detail, ctx));
    try {
      // text/plain keeps it a simple request: no preflight, and sendBeacon accepts it
      if (win.navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }))) return;
    } catch { /* fall through to fetch */ }
    try {
      win.fetch?.(url, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, keepalive: true, credentials: 'omit' })?.catch?.(() => {});
    } catch { /* counting must never break the page */ }
  };
  win.addEventListener(EVENT, (e) => send(e.detail));
  send({ name: 'page_view', city, ...campaignTags() });
  return true;
}
