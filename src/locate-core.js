// "You are here": the pure rules, no DOM and no three.js (src/locate.js draws).
// The position stays on the device. Nothing here stores it or sends it.

const R_EARTH_KM = 6371;
const RING_MIN_M = 8; // a perfect fix still shows a ring, so the marker has a body
const RING_MAX_M = 800; // an IP-based fix (kilometres wide) must not paint the whole city

// Great-circle distance in km between two { lat, lon } points.
export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

// The city's area: its wide box when it has one (that is the part the map draws),
// else its core box. A fix with a missing or non-finite number is outside.
export function areaOf(city) {
  return city?.wide_bbox || city?.core_bbox || null;
}

export function isInside(lat, lon, bbox) {
  if (!bbox || !Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  return lat >= bbox.s && lat <= bbox.n && lon >= bbox.w && lon <= bbox.e;
}

// Whole km, at least 1, so "0 km from Braga" never shows for a fix just outside the box.
export function kmFromCentre(lat, lon, origin) {
  return Math.max(1, Math.round(distanceKm({ lat, lon }, origin)));
}

// Radius of the accuracy ring in world units. Metres in, units out (s = units per metre).
export function ringRadius(accuracyM, s) {
  const m = Number.isFinite(accuracyM) ? accuracyM : RING_MIN_M;
  return Math.min(RING_MAX_M, Math.max(RING_MIN_M, m)) * s;
}

// Geolocation error code (1 denied, 2 unavailable, 3 timeout) to our three kinds.
// Anything else, or no API at all, counts as unavailable.
export function errorKind(code) {
  return code === 1 ? 'denied' : code === 3 ? 'timeout' : 'unavailable';
}

// The state machine. State: { phase, kind?, km? }
//   off        no marker, no watch
//   locating   asked for the position, waiting for the first fix
//   on         the marker shows; the watch runs
//   outside    the fix is outside the area; message with km; no marker, no watch
//   error      denied | unavailable | timeout; no marker, no watch
// Events: { type: 'tap' } | { type: 'fix', inside, km } | { type: 'error', code }
export const OFF = Object.freeze({ phase: 'off' });

export function step(state, ev) {
  const phase = state.phase;
  if (ev.type === 'tap') {
    // a second tap while waiting or showing turns it off; from any resting state it starts
    return phase === 'locating' || phase === 'on' ? OFF : { phase: 'locating' };
  }
  // late answers after the visitor turned it off are dropped
  if (phase === 'off') return state;
  if (ev.type === 'fix') {
    if (ev.inside) return { phase: 'on' };
    return { phase: 'outside', km: ev.km };
  }
  if (ev.type === 'error') {
    // a timeout or a lost signal on a running watch is a gap, not a failure: the marker stays
    if (phase === 'on' && errorKind(ev.code) !== 'denied') return state;
    return { phase: 'error', kind: errorKind(ev.code) };
  }
  return state;
}

// The watch must run while we wait for a fix and while the marker is on.
export const watching = (state) => state.phase === 'locating' || state.phase === 'on';

// Texts. pt is pt-PT (tu form, "a" + infinitive style like the rest of the app).
// ruGen is the city name in the Russian genitive, for "от ...".
const TEXT = {
  label: { pt: 'Onde estou', en: 'You are here', ru: 'Я здесь' },
  aria: {
    pt: 'Mostrar a minha posição no mapa',
    en: 'Show my position on the map',
    ru: 'Показать моё положение на карте',
  },
  denied: {
    pt: 'Sem permissão para usar a localização. Ativa-a nas definições do dispositivo.',
    en: 'Location permission is off. Turn it on in your device settings.',
    ru: 'Нет доступа к геолокации. Включите его в настройках устройства.',
  },
  unavailable: {
    pt: 'Não foi possível obter a tua posição.',
    en: 'Your position is not available right now.',
    ru: 'Не удалось определить ваше положение.',
  },
  timeout: {
    pt: 'A localização demorou demasiado. Tenta outra vez.',
    en: 'Finding your position took too long. Try again.',
    ru: 'Определение положения заняло слишком много времени. Попробуйте ещё раз.',
  },
};

export function text(key, lang) {
  return TEXT[key]?.[lang] ?? TEXT[key]?.en ?? '';
}

// "You are N km from Braga". City is { name: {pt,en,ru}, name_ru_cases?: { gen } }.
export function distanceMessage(km, city, lang) {
  const n = km.toLocaleString({ pt: 'pt-PT', en: 'en-GB', ru: 'ru-RU' }[lang] || 'en-GB');
  const name = city?.name?.[lang] ?? city?.name?.en ?? '';
  if (lang === 'pt') return `Estás a ${n} km de ${name}.`;
  if (lang === 'ru') return `Вы в ${n} км от ${city?.name_ru_cases?.gen ?? name}.`;
  return `You are ${n} km from ${name}.`;
}
