// The calendar of traditions and events in the browser (docs/specs/calendar.md
// section 4): loads <data dir>/calendar.json once and answers the crowd
// question for streetscape.js. The rules live in calendar-core.js (pure).
//
//   loadCalendar()               -> Promise<Entry[]>, never rejects
//   calendarCrowdAt(ymd, hour)   -> 'festival-night' | null
import { crowdAt } from './calendar-core.js';
import { dataPath } from './city.js';
import { assetUrl } from './data.js';

let entries = [];
let load = null;

// Fetches once (as preloadQuest does); a missing file (404, or the SPA
// fallback's HTML), a rejected fetch or a bad body resolves to [].
export function loadCalendar() {
  load ??= (async () => {
    const file = dataPath('calendar.json');
    let res;
    try {
      res = await fetch(assetUrl(file), { cache: 'no-cache' });
    } catch (e) {
      console.info(`[braga] ${file} unavailable (${e.message}); no calendar.`);
      return [];
    }
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) {
      console.info(`[braga] ${file} unavailable (HTTP ${res.status}); no calendar.`);
      return [];
    }
    try {
      const doc = await res.json();
      if (!Array.isArray(doc?.entries)) {
        console.warn(`[braga] ${file}: no entries array; no calendar.`);
        return [];
      }
      entries = doc.entries;
      return entries;
    } catch (e) {
      console.warn(`[braga] ${file} does not parse (${e.message}); no calendar.`);
      return [];
    }
  })();
  return load;
}

// the crowd for the scene date and the crowd's hour; null before the load
export function calendarCrowdAt(ymd, hour) {
  return crowdAt(entries, ymd, hour);
}
