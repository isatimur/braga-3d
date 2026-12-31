import { campaignQuery, readCampaign } from '../campaign.js';
import { CITY_GAMES, FESTIVE_GAME, PARK_GAMES } from '../game-list.js';

export const SKIES = ['morning', 'day', 'sunset', 'night'];
export const PHONE = '(max-width: 600px)';
export const LAST_KEY = 'braga-home-last';
export const OPENING = { eye: [-238, 24, 22], look: [-160, 4, 5] };
export const CATHEDRAL_STREET = { eye: [-208.9, 20, 32.8], look: [-168.9, 0, 16.8], yaw: 1.19, pitch: 0.24 };
const PARK_START = { walk: '41.55187,-8.40510,0', nearM: 500, park: true };
const NEIGHBOURS_START = { walk: '41.55060,-8.42610,0', street: true };
export const STARTS = {
  walk: { street: true },
  map: { nearM: 900 },
  ...Object.fromEntries(PARK_GAMES.map((id) => [id, PARK_START])),
  castanhas: NEIGHBOURS_START,
  neighbours: NEIGHBOURS_START,
  aneis: { walk: '41.55094,-8.42325,0', street: true },
};
export const startOf = ({ kind, game }) => STARTS[kind === 'play' ? game : kind] ?? null;
export const needsWholeCity = ({ kind, game }) => kind === 'play' && !STARTS[game];
export const NEW_WORDS = 5;
export const MARKS = ['data', 'firstFrame', 'fits', 'pads', 'network', 'roads', 'buildings', 'landmarks', 'interactive'];
export const STREET_MARKS = [...MARKS, 'street'];
export const FULL_MARKS = [...MARKS, 'nature', 'life', 'ready'];

const QUIET_PARAM = /^(utm_[a-z]+|lang)$/;
const LATITUDE = (41.55 * Math.PI) / 180;
const LONGITUDE_H = -8.43 / 15;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export function opensHome({ pathname, search, hash, phone, embedded, city = 'braga' }) {
  if (!phone || embedded || city !== 'braga') return false;
  if (!/^\/(index\.html)?$/.test(pathname) || hash.replace(/^#/, '')) return false;
  return [...new URLSearchParams(search).keys()].every((key) => QUIET_PARAM.test(key));
}

export function sunHours(date) {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(date).split('-').map(Number);
  const day = (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000 + 1;
  const tilt = -0.4093 * Math.cos((2 * Math.PI * (day + 10)) / 365);
  const half = (Math.acos(clamp(-Math.tan(LATITUDE) * Math.tan(tilt), -1, 1)) * 12) / Math.PI;
  const noonUtc = 12 - LONGITUDE_H;
  const summer = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', hourCycle: 'h23' }).format(new Date(Date.UTC(y, m - 1, d, 12)))) - 12;
  return { rise: noonUtc - half + summer, noon: noonUtc + summer, set: noonUtc + half + summer };
}

export function lisbonHour(date) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date).split(':').map(Number);
  return h + m / 60;
}

export function skyAt(hour, { rise, noon, set }) {
  if (hour < rise - 0.5) return 1;
  const stops = [[rise + 1, 0], [noon, 1 / 3], [set - 0.5, 2 / 3], [set + 1, 1]];
  if (hour <= stops[0][0]) return 0;
  for (let i = 1; i < stops.length; i++) {
    const [from, a] = stops[i - 1];
    const [to, b] = stops[i];
    if (hour <= to) return a + ((b - a) * (hour - from)) / (to - from);
  }
  return 1;
}

export const skyName = (at) => SKIES[Math.round(clamp(at) * (SKIES.length - 1))];

export function skyLayers(at) {
  const place = clamp(at) * (SKIES.length - 1);
  return SKIES.map((_, i) => (i === 0 ? 1 : clamp(place - i + 1)));
}

export function greeting(hour) {
  if (hour >= 5 && hour < 12) return 'Доброе утро, Брага';
  if (hour >= 12 && hour < 20) return 'Добрый день, Брага';
  return 'Добрый вечер, Брага';
}

export function startAddress({ kind, game = null, sky = null, search = '' }) {
  const campaign = campaignQuery(readCampaign(search));
  const own = { history: 'quest', azulejo: 'game' }[game];
  const place = startOf({ kind, game })?.walk;
  const hash = kind === 'map' ? '' : own ?? (place ? `walk=${place}` : 'walk');
  const parts = [hash, sky ? `time=${sky}` : ''].filter(Boolean);
  return `?view=city${campaign ? `&${campaign}` : ''}${parts.length ? `#${parts.join('&')}` : ''}`;
}

export function readLast(storage) {
  try {
    const saved = JSON.parse(storage.getItem(LAST_KEY));
    if (saved?.kind === 'walk' || saved?.kind === 'map') return { kind: saved.kind };
    if (saved?.kind === 'play' && [...PARK_GAMES, ...CITY_GAMES, FESTIVE_GAME].includes(saved.game)) return { kind: 'play', game: saved.game };
  } catch {
    return null;
  }
  return null;
}

export function saveLast(storage, { kind, game }) {
  try {
    storage.setItem(LAST_KEY, JSON.stringify(game ? { kind, game } : { kind }));
  } catch {
    return false;
  }
  return true;
}

export function wordRound({ due, known, all, addedToday = 0, max = 20 }) {
  const fresh = all.filter((key) => !known.has(key)).slice(0, Math.max(0, NEW_WORDS - addedToday));
  return [...due.slice(0, max).map((key) => ({ key, fresh: false })), ...fresh.map((key) => ({ key, fresh: true }))];
}

export function progressOf(timing, start) {
  const marks = needsWholeCity(start) ? FULL_MARKS : startOf(start)?.street ? STREET_MARKS : MARKS;
  return marks.filter((name) => timing?.[name] !== undefined).length / marks.length;
}
