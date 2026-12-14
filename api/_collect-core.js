// The pure part of the traffic collector (api/collect.js). No I/O.
//
// toRecord() turns one request into the one record we store, or null when the
// event is dropped. The record has these keys and no others:
//   ts        UTC time, rounded down to the hour (ISO string)
//   name      event name, from EVENTS
//   city, route, stop, type   short ids (ID pattern) or null
//   lang      'pt' | 'en' | 'ru' or null
//   utm_source, utm_medium, utm_campaign   cleaned like src/campaign.js, or null
//   platform  'web' | 'ios-app'
//   device    'phone' | 'tablet' | 'desktop'
//   referrer  host only, or null (own host, none, or not a host)
//   country   2 letters from the x-vercel-ip-country header, or null
//   is_bot    UA looks like a bot (stored, left out of report totals)
//   visitor   daily-rotating hash, 16 hex (see visitorHash)
//   visit     random id of one page load, made in the browser memory, or null
// The IP address and the user agent are inputs to the hash and to device and
// is_bot. They are never part of the record.
import { createHash } from 'node:crypto';

// Every name src/events.js documents, plus the page view this collector adds.
export const EVENTS = [
  'page_view',
  'city_opened',
  'landmark_selected',
  'quest_started',
  'quest_step_completed',
  'quest_completed',
  'outbound_visit_clicked',
  'mission_start',
  'mission_pass',
  'mission_fail',
  'walk_start',
  'festa_find',
  'festa_set_done',
  'daily_done',
  'mochila_open',
  'place_visit',
  'locate_used',
];
export const PLATFORMS = ['web', 'ios-app'];
export const LANGS = ['pt', 'en', 'ru'];
export const MAX_BODY = 2048;

// Sites and app shells that may send. Same origin is always allowed too.
export const ORIGINS = [
  'https://braga-3d.com',
  'https://www.braga-3d.com',
  'https://braga-3d.vercel.app',
  'capacitor://localhost', // the iOS app (app/capacitor.config.json: no server.url, default scheme)
  'https://localhost', // Capacitor on Android, and iOS with a custom https scheme
];
const OWN_HOSTS = ['braga-3d.com', 'www.braga-3d.com', 'braga-3d.vercel.app'];

const ID = /^[a-z0-9][a-z0-9_.:-]{0,63}$/;
const TAG = /^[A-Za-z0-9_.-]{1,40}$/; // src/campaign.js
const VISIT = /^[A-Za-z0-9-]{8,40}$/;
const HOST = /^(?=.{1,100}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const BOT = /bot|crawl|spider|slurp|scrape|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|curl\/|wget|python|node-fetch|undici|axios|go-http|java\/|okhttp|httpclient|monitor|uptime|pingdom|vercel|phantom|selenium|puppeteer|playwright/i;

const id = (v) => (typeof v === 'string' && ID.test(v) ? v : null);
const tag = (v) => (typeof v === 'string' && TAG.test(v.trim()) ? v.trim() : null);

export function hourOf(now) {
  const t = new Date(now);
  t.setUTCMinutes(0, 0, 0);
  return t.toISOString();
}

export function deviceOf(ua = '') {
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
  if (/iPhone|iPod|Android|Mobile|Windows Phone/i.test(ua)) return 'phone';
  return 'desktop';
}

export const isBotUa = (ua = '') => !ua || BOT.test(ua);

// -> host only, or null. A path, query, port, user info or an own host never survives.
export function referrerHost(value, ownHosts = OWN_HOSTS) {
  if (typeof value !== 'string' || !value || value.length > 300) return null;
  let host;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`).hostname.toLowerCase();
  } catch {
    return null;
  }
  host = host.replace(/^www\./, '');
  if (!HOST.test(host)) return null;
  const own = new Set(ownHosts.map((h) => h.replace(/^www\./, '')));
  return own.has(host) ? null : host;
}

export const countryOf = (header) => {
  const v = Array.isArray(header) ? header[0] : header;
  return typeof v === 'string' && /^[A-Za-z]{2}$/.test(v.trim()) && v.trim().toUpperCase() !== 'XX' ? v.trim().toUpperCase() : null;
};

// The salt changes every UTC day and is derived from the secret, so a hash of
// one day cannot be linked to the next day, and nobody without the secret can
// rebuild a hash from an IP address and a user agent.
export function dailySalt(secret, day) {
  return createHash('sha256').update(`salt:${secret}:${day}`).digest('hex');
}

export function visitorHash({ secret, day, ip, ua }) {
  return createHash('sha256').update(`${dailySalt(secret, day)}|${day}|${ip}|${ua}`).digest('hex').slice(0, 16);
}

// Same-origin or an allowed origin. A request with no Origin header is not a browser page.
export function originAllowed(origin, host) {
  if (!origin) return true;
  if (ORIGINS.includes(origin)) return true;
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * @param {object} body     parsed JSON from the client
 * @param {object} ctx      { now, secret, ip, ua, country (header), host }
 * @returns {object|null}   the record to store, or null to drop
 */
export function toRecord(body, { now = Date.now(), secret, ip = '', ua = '', country = null, host = '' } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (!EVENTS.includes(body.name)) return null;
  if (!secret) return null;
  const day = new Date(now).toISOString().slice(0, 10);
  const platform = PLATFORMS.includes(body.platform) ? body.platform : 'web';
  return {
    ts: hourOf(now),
    name: body.name,
    city: id(body.city),
    route: id(body.route),
    stop: id(body.stop),
    lang: LANGS.includes(body.lang) ? body.lang : null,
    type: id(body.type),
    utm_source: tag(body.utm_source),
    utm_medium: tag(body.utm_medium),
    utm_campaign: tag(body.utm_campaign),
    platform,
    device: deviceOf(ua),
    referrer: referrerHost(body.referrer, [...OWN_HOSTS, host]),
    country: countryOf(country),
    is_bot: isBotUa(ua),
    visitor: visitorHash({ secret, day, ip, ua }),
    visit: typeof body.visit === 'string' && VISIT.test(body.visit) ? body.visit : null,
  };
}

export const RECORD_KEYS = ['ts', 'name', 'city', 'route', 'stop', 'lang', 'type', 'utm_source', 'utm_medium', 'utm_campaign', 'platform', 'device', 'referrer', 'country', 'is_bot', 'visitor', 'visit'];
