// Monthly analytics report, the pure part. No I/O, no dependencies.
//
// Input: event records in the shape src/events.js emits (name, city, route,
// stop, attempt, type, lang, optional utm_*), plus `ts`, an ISO time that the
// collector adds when it stores the event (events.js itself adds none).
// Output: counts only. Every key in the output is a known place id, route id,
// language code or fixed label, so no free text from an event can reach the
// report. utm_* tags, attempt and type are read by nobody here.
//
// Records from the first-party collector (api/collect.js) also carry visit
// (random id of one page load), visitor (daily-rotating hash), platform,
// device, country (2 letters), referrer (host) and is_bot. Visits = distinct
// visit ids. Bot records are counted in botsExcluded and left out of the rest.
// Unique visitors are per day only: the hash rotates daily, so weekly and
// monthly uniques cannot be computed, by design.

export const LANGS = ['pt', 'en', 'ru'];
export const PLATFORMS = ['web', 'ios-app'];
export const DEVICES = ['phone', 'tablet', 'desktop'];
export const DEFAULT_HEADLINE_N = 5;

// 'YYYY-MM' of an instant in the city's own time zone.
export function monthOf(ts, timeZone = 'Europe/Lisbon') {
  const t = new Date(ts);
  if (!(typeof ts === 'string' || typeof ts === 'number') || Number.isNaN(t.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(t);
  const y = parts.find((p) => p.type === 'year').value;
  const m = parts.find((p) => p.type === 'month').value;
  return `${y}-${m}`;
}

function rows(map, names, order) {
  return [...map.entries()]
    .map(([id, count]) => ({ id, name: names.get(id) ?? id, count }))
    .sort((a, b) => b.count - a.count || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

/**
 * @param {object[]} events      records, any mix of cities, months and event names
 * @param {object}   o
 * @param {string}   o.city      city id, e.g. 'braga'
 * @param {string}   o.month     'YYYY-MM' in the city's time zone
 * @param {{id:string,name:string}[]} o.landmarks  every place of the city
 * @param {{id:string,name:string}[]} [o.routes]   every route of the city
 * @param {string}   [o.timeZone]
 * @param {number}   [o.headlineN]   how many of the most opened places count as well known
 * @param {string[]} [o.headline]    fixed list of well-known place ids; replaces the top-N rule
 */
export function buildReport(events, { city, month, landmarks, routes = [], timeZone = 'Europe/Lisbon', headlineN = DEFAULT_HEADLINE_N, headline = null }) {
  const placeNames = new Map(landmarks.map((l) => [l.id, l.name]));
  const routeNames = new Map(routes.map((r) => [r.id, r.name]));
  const order = new Map(landmarks.map((l, i) => [l.id, i]));
  for (const [i, r] of routes.entries()) order.set(r.id, i);

  let routeCompletions = 0;
  const places = new Map();
  const routeStarts = new Map();
  const langs = new Map();
  let inMonth = 0;
  let ignored = 0;
  let botsExcluded = 0;
  let pageViews = 0;
  const visitMap = new Map(); // visit id -> { platform, device, country, places:Set }
  const dayVisitors = new Map(); // 'YYYY-MM-DD' (UTC, the hash's own day) -> Set of hashes
  const referrers = new Map();
  const campaigns = new Map();

  for (const e of Array.isArray(events) ? events : []) {
    if (!e || typeof e !== 'object' || e.city !== city || monthOf(e.ts, timeZone) !== month) continue;
    if (e.is_bot === true) { botsExcluded++; continue; } // stored, never in the totals
    inMonth++;
    if (typeof e.visit === 'string' && e.visit) {
      let v = visitMap.get(e.visit);
      if (!v) {
        v = { platform: null, device: null, country: null, places: new Set() };
        visitMap.set(e.visit, v);
      }
      v.platform ??= PLATFORMS.includes(e.platform) ? e.platform : null;
      v.device ??= DEVICES.includes(e.device) ? e.device : null;
      v.country ??= /^[A-Z]{2}$/.test(e.country ?? '') ? e.country : null;
      if (e.name === 'landmark_selected' && placeNames.has(e.stop)) v.places.add(e.stop);
    }
    if (typeof e.visitor === 'string' && e.visitor && typeof e.ts === 'string') {
      const day = new Date(e.ts).toISOString().slice(0, 10);
      if (!dayVisitors.has(day)) dayVisitors.set(day, new Set());
      dayVisitors.get(day).add(e.visitor);
    }
    switch (e.name) {
      case 'page_view': {
        pageViews++;
        bump(referrers, /^[a-z0-9.-]{1,100}$/.test(e.referrer ?? '') ? e.referrer : '(direct)');
        const tags = ['utm_source', 'utm_medium', 'utm_campaign'].map((k) => (/^[A-Za-z0-9_.-]{1,40}$/.test(e[k] ?? '') ? e[k] : '-'));
        if (tags.some((t) => t !== '-')) bump(campaigns, tags.join(' / '));
        break;
      }
      case 'city_opened':
        if (LANGS.includes(e.lang)) bump(langs, e.lang);
        break;
      case 'landmark_selected':
        if (placeNames.has(e.stop)) bump(places, e.stop);
        else ignored++;
        break;
      case 'quest_started':
        if (routeNames.has(e.route)) bump(routeStarts, e.route);
        else ignored++;
        break;
      case 'quest_completed':
        if (routeNames.has(e.route)) routeCompletions++;
        else ignored++;
        break;
      default:
        ignored++; // an event this report does not use
    }
  }

  const placeRows = rows(places, placeNames, order);
  const placeOpens = placeRows.reduce((n, r) => n + r.count, 0);
  const wellKnown = new Set(
    Array.isArray(headline) ? headline.filter((id) => placeNames.has(id)) : placeRows.slice(0, headlineN).map((r) => r.id),
  );
  const lesserRows = placeRows.filter((r) => !wellKnown.has(r.id));
  const lesserOpens = lesserRows.reduce((n, r) => n + r.count, 0);
  const lesserTotal = landmarks.length - wellKnown.size;

  const visitList = [...visitMap.values()];
  const visits = visitList.length;
  const split = (key, ids) => {
    const m = new Map();
    for (const v of visitList) bump(m, ids.includes(v[key]) ? v[key] : 'unknown');
    return [...ids, 'unknown'].map((id) => ({ id, name: id, count: m.get(id) ?? 0 })).filter((r) => r.id !== 'unknown' || r.count);
  };
  const countryMap = new Map();
  for (const v of visitList) bump(countryMap, v.country ?? 'unknown');
  const plain = (map) => rows(map, new Map(), new Map());
  const withPlaces = visitList.filter((v) => v.places.size > 0);
  const withLesser = visitList.filter((v) => [...v.places].some((id) => !wellKnown.has(id)));
  const uniquePerDay = [...dayVisitors.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, set]) => ({ day, count: set.size }));

  return {
    city,
    month,
    timeZone,
    eventsInMonth: inMonth,
    eventsIgnored: ignored,
    visits,
    placeOpens,
    placesReached: placeRows.length,
    places: placeRows,
    routeStarts: rows(routeStarts, routeNames, order),
    routeStartsTotal: [...routeStarts.values()].reduce((n, c) => n + c, 0),
    routeCompletions,
    languages: LANGS.map((id) => ({ id, name: id, count: langs.get(id) ?? 0 })),
    botsExcluded,
    pageViews,
    // distinct daily hashes per UTC day. Weekly and monthly uniques are not
    // computed: the hash changes every day, by design, so days cannot be joined.
    uniqueVisitorsPerDay: uniquePerDay,
    uniqueVisitorsPeakDay: uniquePerDay.reduce((m, d) => (d.count > m ? d.count : m), 0),
    countries: { collected: true, rows: plain(countryMap) },
    referrers: plain(referrers),
    campaigns: plain(campaigns),
    platforms: split('platform', PLATFORMS),
    devices: split('device', DEVICES),
    dispersal: {
      perVisit: {
        visitsWithPlaceOpen: withPlaces.length,
        visitsWithLesserPlace: withLesser.length,
        shareWithPlaceOpen: visits ? withPlaces.length / visits : null,
        shareWithLesserPlace: withPlaces.length ? withLesser.length / withPlaces.length : null,
        avgPlacesPerVisit: withPlaces.length ? withPlaces.reduce((n, v) => n + v.places.size, 0) / withPlaces.length : null,
      },
      rule: Array.isArray(headline) ? 'list' : 'top-n',
      headlineN: Array.isArray(headline) ? null : headlineN,
      wellKnown: [...wellKnown].map((id) => ({ id, name: placeNames.get(id), count: places.get(id) ?? 0 })),
      lesserOpens,
      lesserShare: placeOpens ? lesserOpens / placeOpens : null,
      lesserPlacesReached: lesserRows.length,
      lesserPlacesTotal: lesserTotal,
      neverOpened: landmarks.filter((l) => !places.has(l.id)).map((l) => ({ id: l.id, name: l.name })),
    },
  };
}
