// Monthly analytics report, the pure part. No I/O, no dependencies.
//
// Input: event records in the shape src/events.js emits (name, city, route,
// stop, attempt, type, lang, optional utm_*), plus `ts`, an ISO time that the
// collector adds when it stores the event (events.js itself adds none).
// Output: counts only. Every key in the output is a known place id, route id,
// language code or fixed label, so no free text from an event can reach the
// report. utm_* tags, attempt and type are read by nobody here.
//
// What is not here, because the events carry none of it:
//   - a visit id: "visits" = city_opened events (once per page load), and a
//     place open cannot be tied to the visit that made it. Dispersal is
//     therefore a share of place opens, not of visits.
//   - a country: not shown in this report.

export const LANGS = ['pt', 'en', 'ru'];
export const DEFAULT_HEADLINE_N = 5;

// 'YYYY-MM' of an instant in the city's own time zone.
// A string needs Z or a +hh:mm offset: a zone-less string would parse in the
// local time of the machine that runs the report. A number is epoch ms.
const ZONE = /(Z|[+-]\d{2}:?\d{2})$/i;

export function monthOf(ts, timeZone = 'Europe/Lisbon') {
  if (!((typeof ts === 'string' && ZONE.test(ts)) || typeof ts === 'number')) return null;
  const t = new Date(ts);
  if (Number.isNaN(t.getTime())) return null;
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

  let visits = 0;
  let routeCompletions = 0;
  const places = new Map();
  const routeStarts = new Map();
  const langs = new Map();
  let inMonth = 0;
  let ignored = 0;

  for (const e of Array.isArray(events) ? events : []) {
    if (!e || typeof e !== 'object' || e.city !== city || monthOf(e.ts, timeZone) !== month) continue;
    inMonth++;
    switch (e.name) {
      case 'city_opened':
        visits++;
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
    // 'other' holds visits with a missing or unknown language, so rows sum to visits.
    languages: [
      ...LANGS.map((id) => ({ id, name: id, count: langs.get(id) ?? 0 })),
      { id: 'other', name: 'other', count: visits - [...langs.values()].reduce((n, c) => n + c, 0) },
    ],
    countries: { collected: false },
    dispersal: {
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
