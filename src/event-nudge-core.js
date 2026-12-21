import { listAt } from './calendar-core.js';

export const nudgeKey = (cityId, entry) => `${cityId}-nudge-${entry.id}-${entry.year}`;

export function nudgeEvent(entries, ymd) {
  return listAt(entries, ymd).current.find((e) => e.visit && e.place?.landmark) ?? null;
}

export function shouldNudge({ storage, key, hash = '', kiosk = false, play = false, automated = false }) {
  if (kiosk || play || hash || automated || !storage || !key) return false;
  try {
    return storage.getItem(key) == null;
  } catch {
    return false;
  }
}

export function markNudged(storage, key, now = Date.now()) {
  try {
    storage.setItem(key, String(now));
    return true;
  } catch {
    return false;
  }
}
