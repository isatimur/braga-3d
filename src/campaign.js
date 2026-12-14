// Campaign tags: utm_source, utm_medium and utm_campaign from the page URL.
// A printed QR (scripts/qr-sheet.mjs) carries them, and events.js attaches
// them to every product event, so a campaign can be counted.
//
// Pure functions, no window access. A tag is a short label: letters, digits,
// "_", "-" and "." up to 40 characters. Anything else (an e-mail, a name, a
// sentence, a URL) is dropped, so a personal detail cannot ride along.
export const CAMPAIGN_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'];
const TAG = /^[A-Za-z0-9_.-]{1,40}$/;

export function cleanTag(value) {
  const v = String(value ?? '').trim();
  return TAG.test(v) ? v : null;
}

// -> { utm_source?, utm_medium?, utm_campaign? }: the valid tags only
export function readCampaign(search = '') {
  const q = new URLSearchParams(search);
  const out = {};
  for (const k of CAMPAIGN_KEYS) {
    const v = cleanTag(q.get(k));
    if (v) out[k] = v;
  }
  return out;
}

// -> 'utm_source=qr&utm_medium=print' (no leading "?"), the valid tags in key order
export function campaignQuery(tags = {}) {
  const q = new URLSearchParams();
  for (const k of CAMPAIGN_KEYS) {
    const v = cleanTag(tags[k]);
    if (v) q.set(k, v);
  }
  return q.toString();
}

// -> the same URL without utm_source, utm_medium and utm_campaign. Other
// params and the hash stay. A visitor who opened a printed QR must not pass
// the tags on when they share or copy the address.
export function stripCampaign(href) {
  const u = new URL(href, 'http://localhost');
  for (const k of CAMPAIGN_KEYS) u.searchParams.delete(k);
  const out = u.pathname + u.search + u.hash;
  return /^[a-z][a-z0-9+.-]*:/i.test(href) ? u.href.replace(/\?(?=#|$)/, '') : out;
}

// Boot wiring, called once from main.js before any emit: hand the valid tags
// to the event module (setTags), then take them out of the address bar.
export function initCampaign(win, setTags) {
  const { location, history } = win;
  const tags = readCampaign(location.search);
  setTags(tags);
  const clean = stripCampaign(location.pathname + location.search + location.hash);
  if (clean !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', clean);
  return tags;
}
