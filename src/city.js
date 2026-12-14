// The city this page shows: cities/<id>.json, loaded once before start().
//
// The id comes from, in order: VITE_CITY at build time (one Vercel project
// per city), ?city= in the query, the hostname (braga-3d.com -> braga, and
// any <id>-3d.com), else braga. The config is fetched from /cities/<id>.json
// (vite.config.js copies cities/ into the build).
//
// CITY is one shared object, filled by loadCity(): every module may import
// it, but must read it lazily (after loadCity() resolved), since ES imports
// evaluate before the fetch answers. main.js awaits loadCity() first.
import { language, t } from './i18n.js';
import { versioned } from './version.js';
import { applyBrand, brandName, resolveBrand } from './brand.js';

const HOSTS = { 'braga-3d.com': 'braga', 'www.braga-3d.com': 'braga', 'braga-3d.vercel.app': 'braga' };
const ID_RE = /^[a-z][a-z0-9-]*$/;

// City ids that have a config and data in THIS deploy. vite.config.js fills
// __KNOWN_CITIES__ (build: VITE_CITIES, else VITE_CITY, else braga; dev: every
// cities/*.json). An id outside the list falls back to Braga, so a stray
// ?city=guimaraes never loads a city without data.
const KNOWN = typeof __KNOWN_CITIES__ !== 'undefined' ? __KNOWN_CITIES__ : ['braga'];

export function resolveCityId(envId, search = '', hostname = '', known = KNOWN) {
  const ok = (id) => id && ID_RE.test(id) && known.includes(id);
  const q = new URLSearchParams(search).get('city');
  if (ok(q)) return q;
  if (ok(envId)) return envId;
  if (HOSTS[hostname]) return HOSTS[hostname];
  const m = /^(?:www\.)?([a-z][a-z0-9-]*)-3d\.(?:com|pt|app)$/.exec(hostname || '');
  if (m && ok(m[1])) return m[1];
  return 'braga';
}

export const CITY_ID = resolveCityId(import.meta.env.VITE_CITY, globalThis.location?.search, globalThis.location?.hostname);

// Filled by loadCity(); the shape is cities/README.md plus the derived keys
// below (data_dir, name_ru_cases, hostnames, og_image).
export const CITY = { id: CITY_ID, loaded: false };

function withDefaults(cfg) {
  const id = cfg.id || CITY_ID;
  const ru = cfg.name?.ru || cfg.name?.en || id;
  return {
    ...cfg,
    id,
    name: { pt: cfg.name?.pt || cfg.name?.en || id, en: cfg.name?.en || id, ru },
    name_ru_cases: { gen: ru, prep: ru, ins: ru, ...(cfg.name_ru_cases || {}) },
    data_dir: (cfg.data_dir || (id === 'braga' ? 'data' : `data/${id}`)).replace(/\/$/, ''),
    landmarks_file: cfg.landmarks_file || `${cfg.data_dir || (id === 'braga' ? 'data' : `data/${id}`)}/landmarks.json`,
    timezone: cfg.timezone || 'Europe/Lisbon',
    weather: cfg.weather || cfg.origin,
    aircraft: { radius_nm: 40, ...(cfg.aircraft || cfg.origin) },
    start_view: cfg.start_view || {},
    traffic: cfg.traffic || {},
    nature: cfg.nature || {},
    transit: cfg.transit || {},
    analytics: cfg.analytics || null, // analytics.js: 'vercel' or nothing
    loaded: true,
  };
}

export async function loadCity(id = CITY_ID) {
  const base = import.meta.env.BASE_URL;
  const res = await fetch(versioned(`${base}cities/${id}.json`));
  if (!res.ok) throw new Error(`cities/${id}.json: HTTP ${res.status}`);
  if (!(res.headers.get('content-type') || '').includes('json')) throw new Error(`cities/${id}.json is not JSON (unknown city?)`);
  const cfg = withDefaults(await res.json());
  cfg.brand = await resolveBrand(cfg.brand);
  Object.assign(CITY, cfg);
  return CITY;
}

// A path under the city's data directory: 'roads.json' -> 'data/roads.json'
// for Braga, 'data/guimaraes/roads.json' for Guimarães.
export const dataPath = (file) => `${CITY.data_dir}/${file}`;

// The city's name in the page language; the Russian edition needs cases.
export function cityName(lang = language, form = 'nom') {
  if (lang === 'ru' && form !== 'nom') return CITY.name_ru_cases?.[form] || CITY.name.ru;
  return CITY.name?.[lang] || CITY.name?.en || CITY.id;
}

// t() with the city filled in: '{city}', '{city_gen}' (Браги), '{city_prep}'
// (Браге), '{city_ins}' (Брагой). Non-Russian editions use the plain name.
export function cityT(source) {
  return t(source).replace(/\{city(?:_(gen|prep|ins))?\}/g, (_, form) => cityName(language, form || 'nom'));
}

// Query string to reach the API functions for this city ('' for Braga, so
// its CDN cache keys stay as they were).
export const cityQuery = () => (CITY.id === 'braga' ? '' : `city=${CITY.id}`);

// The static shell (index.html) is written for Braga so crawlers see a
// full page. Once the config is here, the visible city strings are set
// again from it: for Braga the same strings, for another city its own.
export function applyCityShell() {
  const lang = language;
  const name = brandName(CITY.brand, lang, cityName(lang));
  applyBrand(CITY.brand, lang);
  const set = (sel, attr, value) => {
    for (const el of document.querySelectorAll(sel)) if (value) el.setAttribute(attr, value);
  };
  document.title = cityT('{city} — 3D-карта достопримечательностей');
  set('meta[name="description"]', 'content', CITY.description?.[lang] || cityT('Интерактивная 3D-карта {city_gen}: соборы, сады, площади и святилища на холмах.'));
  set('#scene', 'aria-label', cityT('Трёхмерная карта {city_gen}'));
  set('#cinema-toggle', 'title', cityT('Фильм о {city_prep} с утра до ночи'));
  set('#story-toggle', 'title', CITY.id === 'braga' ? cityT('2000 лет истории {city_gen}') : cityT('История {city_gen}'));
  set('#story', 'aria-label', cityT('История {city_gen}'));
  for (const sel of ['.brand h1', '.loader-title']) {
    const el = document.querySelector(sel);
    if (el) el.textContent = name;
  }
  const brand = document.querySelector('.cinema-brand');
  if (brand?.firstChild?.nodeType === Node.TEXT_NODE) brand.firstChild.textContent = `${name} `;
  if (CITY.domain) {
    set('link[rel="canonical"]', 'href', `${CITY.domain}/`);
    set('meta[property="og:url"]', 'content', `${CITY.domain}/`);
    if (CITY.og_image) {
      set('meta[property="og:image"]', 'content', `${CITY.domain}${CITY.og_image}`);
      set('meta[name="twitter:image"]', 'content', `${CITY.domain}${CITY.og_image}`);
    }
  }
  const siteName = `${brandName(CITY.brand, 'en', CITY.name.en)} 3D`;
  set('meta[property="og:site_name"]', 'content', siteName);
  set('meta[name="apple-mobile-web-app-title"]', 'content', siteName);
}
