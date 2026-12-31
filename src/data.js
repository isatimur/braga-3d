import { PLACEHOLDER_LANDMARKS, PLACEHOLDER_ROADS, PLACEHOLDER_ENRICH, PLACEHOLDER_ROUTES } from './placeholder-data.js';
import { language, loadTranslations, localizeLandmark, localizeRoute } from './i18n.js';
import { mergeRouteTr } from './route-tr.js';
import { CITY, dataPath } from './city.js';
import { setDims } from './fit.js';
import { unpackBuildings } from './buildings-pack.js';
import { erasOf } from './eras.js';
import { versioned } from './version.js';
import { netFetch } from './net-adapt.js';

const BASE = import.meta.env.BASE_URL;

export function assetUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  return versioned(BASE + String(path).replace(/^\.?\//, ''));
}

// The Vite dev server answers a missing file with index.html and status 200,
// so a 200 alone proves nothing. Require JSON content and a clean parse.
async function fetchJSON(path, init) {
  const res = await netFetch(assetUrl(path), init); // first-byte timeout, retries with backoff (net-adapt.js)
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get('content-type') || '';
  if (!type.includes('json')) throw new Error(`content-type "${type}" is not JSON`);
  return JSON.parse(await res.text());
}

function cleanLandmarks(raw) {
  if (!Array.isArray(raw)) throw new Error('landmarks.json is not an array');
  const out = [];
  for (const l of raw) {
    const lat = Number(l?.lat);
    const lon = Number(l?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      console.warn('[braga] landmark skipped, bad coordinates:', l?.id);
      continue;
    }
    out.push({
      ...l,
      id: String(l.id ?? `landmark-${out.length}`),
      name_ru: l.name_ru || l.name_pt || String(l.id),
      name_pt: l.name_pt || '',
      category: l.category ? String(l.category) : 'other',
      year: l.year == null ? '' : String(l.year),
      eras: erasOf(l.year), // from the source text, before i18n replaces `year`
      lat,
      lon,
    });
  }
  if (!out.length) throw new Error('landmarks.json has no usable entries');
  return out;
}

function cleanRoads(raw) {
  if (!raw || !Array.isArray(raw.features) || !raw.origin) throw new Error('roads.json has no origin/features');
  return raw;
}

// ------------------------------------------------------------ rich fields
// All optional. After this pass the UI can rely on: strings are strings
// (maybe empty), lists are arrays (maybe empty), panorama is object or null.
const RICH_KEYS = ['history_ru', 'facts_ru', 'sources', 'tip_ru', 'gallery', 'panorama', 'videos'];
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isUrl = (u) => typeof u === 'string' && /^https?:\/\//.test(u);
const cleanCredit = (c) => (c && typeof c === 'object' ? { author: str(c.author), license: str(c.license), source_url: isUrl(c.source_url) ? c.source_url : '' } : null);
const GALLERY_KINDS = new Set(['interior', 'exterior', 'detail']);
const YT_ID = /^[\w-]{6,20}$/;

function cleanRich(l) {
  l.history_ru = str(l.history_ru);
  l.tip_ru = str(l.tip_ru);
  l.facts_ru = (Array.isArray(l.facts_ru) ? l.facts_ru : []).map(str).filter(Boolean);
  l.sources = (Array.isArray(l.sources) ? l.sources : [])
    .filter((s) => s && isUrl(s.url))
    .map((s) => ({ title: str(s.title) || s.url, url: s.url }));
  l.gallery = (Array.isArray(l.gallery) ? l.gallery : [])
    .filter((g) => g && str(g.src))
    .map((g) => ({ src: g.src, kind: GALLERY_KINDS.has(g.kind) ? g.kind : '', caption_ru: str(g.caption_ru), credit: cleanCredit(g.credit) }));
  // two shapes: an equirectangular image {src}, or a 360° YouTube video
  // {type:'youtube', youtube_id} when no free panorama photo exists
  const p = l.panorama;
  if (p && p.type === 'youtube' && YT_ID.test(String(p.youtube_id || ''))) {
    l.panorama = { type: 'youtube', youtube_id: String(p.youtube_id), title: str(p.title), channel: str(p.channel), caption_ru: str(p.caption_ru), credit: cleanCredit(p.credit) };
  } else if (p && str(p.src)) {
    l.panorama = { type: 'image', src: p.src, caption_ru: str(p.caption_ru), credit: cleanCredit(p.credit) };
  } else {
    l.panorama = null;
  }
  l.videos = (Array.isArray(l.videos) ? l.videos : [])
    .filter((v) => v && YT_ID.test(String(v.youtube_id || '')))
    .map((v) => ({ youtube_id: String(v.youtube_id), title: str(v.title), channel: str(v.channel), lang: str(v.lang) }));
  return l;
}

// Fill placeholder rich fields only while the real data has none of them.
// There a key the real data sets, even to [] or null, wins. The explicit
// ?demo switch also fills empty values (null, '', []), so a demo can show
// e.g. the 360° viewer before any real panorama exists.
const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
function enrich(landmarks, force) {
  const hasReal = landmarks.some((l) => RICH_KEYS.some((k) => l[k] !== undefined));
  if (hasReal && !force) return [];
  const used = [];
  for (const l of landmarks) {
    const extra = PLACEHOLDER_ENRICH[l.id];
    if (!extra) continue;
    let any = false;
    for (const [k, v] of Object.entries(extra)) {
      if (force ? isEmpty(l[k]) : l[k] === undefined) {
        l[k] = v;
        any = true;
      }
    }
    if (any) used.push(l.id);
  }
  return used;
}

// ------------------------------------------------------------ routes
const MODES = new Set(['foot', 'bus', 'funicular', 'taxi']);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

function cleanRoutes(raw, landmarks) {
  const list = Array.isArray(raw) ? raw : raw?.routes;
  if (!Array.isArray(list)) throw new Error('routes.json has no routes[]');
  const byId = new Map(landmarks.map((l) => [l.id, l]));
  const out = [];
  for (const r of list) {
    if (!r || !r.id) continue;
    const stops = (Array.isArray(r.stops) ? r.stops : [])
      .filter((s) => {
        if (byId.has(s?.landmark_id)) return true;
        console.warn(`[braga] route "${r.id}": stop skipped, unknown landmark "${s?.landmark_id}"`);
        return false;
      })
      .map((s) => ({ landmark_id: s.landmark_id, time_ru: str(s.time_ru), stay_min: num(s.stay_min), note_ru: str(s.note_ru) }));
    if (stops.length < 2) {
      console.warn(`[braga] route "${r.id}" skipped: fewer than two known stops`);
      continue;
    }
    const legs = [];
    for (const g of Array.isArray(r.legs) ? r.legs : []) {
      const a = byId.get(g?.from);
      const b = byId.get(g?.to);
      if (!a || !b) continue;
      let pts = (Array.isArray(g.pts) ? g.pts : []).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).map((p) => [+p[0], +p[1]]);
      if (pts.length < 2) pts = [[a.lat, a.lon], [b.lat, b.lon]]; // no geometry: straight line
      legs.push({
        from: g.from,
        to: g.to,
        mode: MODES.has(g.mode) ? g.mode : 'foot',
        distance_m: num(g.distance_m),
        duration_min: num(g.duration_min),
        note_ru: str(g.note_ru),
        pts,
      });
    }
    out.push({
      id: String(r.id),
      name_ru: str(r.name_ru) || String(r.id),
      subtitle_ru: str(r.subtitle_ru),
      color: /^#[0-9a-f]{3,8}$/i.test(r.color || '') ? r.color : '#e0a948',
      duration_ru: str(r.duration_ru),
      distance_km: num(r.distance_km),
      walk_km: num(r.walk_km),
      description_ru: str(r.description_ru),
      attribution: str(raw?.attribution),
      // the route editor's own pt, en and es text (mergeRouteTr in route-tr.js reads it)
      translations: r.translations && typeof r.translations === 'object' && !Array.isArray(r.translations) ? r.translations : undefined,
      stops,
      legs,
    });
  }
  return out;
}

// Story mode text (<data_dir>/story.json), fetched when the story first opens.
export async function loadStory() {
  return fetchJSON(dataPath('story.json'));
}

// Small per-city tables the modules used to import statically. Optional:
// a city without them gets an empty object.
async function fetchTable(file, key, status, init) {
  try {
    const v = await fetchJSON(dataPath(file), init);
    status[key] = 'real';
    return v;
  } catch (e) {
    status[key] = 'missing';
    console.info(`[braga] ${dataPath(file)} unavailable (${e.message}); ${key} empty.`);
    return {};
  }
}

// The core buildings: data/buildings.bin.gz (buildings-pack.js, a fifteenth of
// the JSON's size, no JSON parse), unpacked with the browser's own
// DecompressionStream. The JSON file stays the fallback for a browser without
// it, and for a city that has no packed file. A dev server (or a host) that
// sends the .gz with Content-Encoding: gzip has unpacked it already: the first
// bytes tell (1f 8b = still gzip). Ported from porto-3d.
async function fetchBuildings(init) {
  if (typeof DecompressionStream !== 'undefined' && new URLSearchParams(location.search).get('packed') !== '0') {
    try {
      const res = await netFetch(assetUrl(dataPath('buildings.bin.gz')), init);
      const type = res.headers.get('content-type') || '';
      if (res.ok && !/html|json/.test(type)) {
        const raw = await res.arrayBuffer();
        const b = new Uint8Array(raw, 0, 2);
        const buf = b[0] === 0x1f && b[1] === 0x8b
          ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
          : raw;
        return unpackBuildings(buf);
      }
    } catch (e) {
      console.warn(`[braga] ${dataPath('buildings.bin.gz')} unavailable (${e.message}); falling back to buildings.json`);
    }
  }
  return fetchJSON(dataPath('buildings.json'), init);
}

// Two stages (Stage 4). `core` is what the ground, the landmark fits and the
// pads need: landmarks, terrain, footprints, dimensions, translations, fits.
// `all` adds the rest (roads, buildings, nature, tables) and holds the core's
// fields too. The rest is fetched at low priority, so the core arrives first
// and the boot builds the ground while the big files still download.
export function startData(onStep = () => {}) {
  const status = { landmarks: 'real', roads: 'real', routes: 'real', enriched: [] };
  const force = new URLSearchParams(location.search).has('demo');
  const D = CITY.data_dir;
  const braga = CITY.id === 'braga';
  // the precomputed landmark fits (fit-pre.js, scripts/precompute-fits.mjs):
  // Braga only, optional, and used only when its hash is this build's
  const fitsLoad = braga && typeof __FITS_V__ === 'string' && new URLSearchParams(location.search).get('fits') !== '0'
    ? fetchJSON(dataPath('landmark-fits.json')).catch(() => null)
    : Promise.resolve(null);
  // the precomputed tunnel cuttings (network-pre.js): same rules, 23 KB
  const netLoad = braga && typeof __NET_V__ === 'string' && new URLSearchParams(location.search).get('netpre') !== '0'
    ? fetchJSON(dataPath('network-pre.json')).catch(() => null)
    : Promise.resolve(null);

  // priority:'low' keeps the big files behind the core on a shared line
  const LOW = new URLSearchParams(location.search).get('early') === '0' ? undefined : { priority: 'low' };
  const corePromise = Promise.allSettled([
    fetchJSON(CITY.landmarks_file).then(cleanLandmarks),
    fetchJSON(dataPath('terrain.json')),
    fetchJSON(dataPath('footprints.json')),
    loadTranslations(language, CITY.id),
    fetchTable('dimensions.json', 'dimensions', status),
  ]);
  const restPromise = Promise.allSettled([
    fetchJSON(dataPath('roads.json'), LOW).then(cleanRoads),
    fetchJSON(dataPath('routes.json'), LOW),
    fetchBuildings(LOW),
    fetchJSON(dataPath('nature.json'), LOW),
    fetchTable('life.json', 'life', status, LOW),
    fetchTable('traffic-axes.json', 'trafficAxes', status, LOW),
    // the free-standing walls (scripts/fetch-walls.mjs, src/walls.js)
    fetchTable('walls.json', 'walls', status, LOW),
    // the school grounds (scripts/fetch-schools.mjs, src/schools.js)
    fetchTable('schools.json', 'schools', status, LOW),
    // the wayside crosses and shrines (scripts/fetch-churches.mjs, src/wayside.js)
    fetchTable('churches.json', 'churches', status, LOW),
    // the passages through houses (scripts/fetch-passages.mjs, src/passages.js)
    fetchTable('passages.json', 'passages', status, LOW),
    // towers, masts, chimneys, tanks, memorials (scripts/fetch-structures.mjs, src/structures.js)
    fetchTable('structures.json', 'structures', status, LOW),
  ]);
  const core = (async () => {
  const [lmRes, trRes, fpRes, locRes, dims] = await corePromise;
  onStep();
  setDims(dims.value || {});

  // Geodata for the real-scale scene. Each one is optional: without it the
  // scene degrades (flat ground, no city mass, model-sized landmarks) and
  // says so in the console.
  const geo = {};
  for (const [key, res, file] of [['terrain', trRes, 'terrain.json'], ['footprints', fpRes, 'footprints.json']]) {
    if (res.status === 'fulfilled') {
      geo[key] = res.value;
      status[key] = 'real';
    } else {
      console.warn(`[braga] ${D}/${file} unavailable (${res.reason?.message}). ${key} layer disabled.`);
      geo[key] = null;
      status[key] = 'missing';
    }
  }

  let landmarks;
  if (lmRes.status === 'fulfilled') {
    landmarks = lmRes.value;
  } else if (braga) {
    console.warn(`[braga] ${CITY.landmarks_file} unavailable (${lmRes.reason?.message}). Using placeholder landmarks.`);
    landmarks = cleanLandmarks(PLACEHOLDER_LANDMARKS);
    status.landmarks = 'placeholder';
  } else {
    // a new city: the map draws the terrain and the city fabric it has;
    // the landmark list comes from the landmark agents later
    console.info(`[braga] ${CITY.name.en}: no landmarks yet (${CITY.landmarks_file}: ${lmRes.reason?.message}). Empty list.`);
    landmarks = [];
    status.landmarks = 'none';
  }

  status.enriched = enrich(landmarks, force);
  if (status.enriched.length) {
    const why = force ? '?demo: empty rich fields filled' : 'no rich fields in landmarks.json';
    console.warn(`[braga] ${why}. Placeholder values used for: ${status.enriched.join(', ')}`);
  }
  for (const l of landmarks) cleanRich(l);
  const tr = locRes.status === 'fulfilled' ? locRes.value : null;
  const localized = landmarks.map((l) => localizeLandmark(l, tr?.landmarks?.[l.id]));
  return { landmarks: localized, plain: landmarks, tr, status, dims: dims.value || {}, fits: await fitsLoad, ...geo };
  })();

  const all = (async () => {
  const c = await core;
  const { landmarks, plain, tr } = c; // `landmarks`: the localized list the core returned
  const [rdRes, rtRes, bdRes, ntRes, life, axes, walls, schools, churches, passages, structures] = await restPromise;
  const geo = {};
  for (const [key, res, file] of [['buildings', bdRes, 'buildings.json'], ['nature', ntRes, 'nature.json']]) {
    if (res.status === 'fulfilled') {
      geo[key] = res.value;
      status[key] = 'real';
    } else {
      console.warn(`[braga] ${D}/${file} unavailable (${res.reason?.message}). ${key} layer disabled.`);
      geo[key] = null;
      status[key] = 'missing';
    }
  }
  let roads;
  if (rdRes.status === 'fulfilled') {
    roads = rdRes.value;
  } else {
    console.warn(`[braga] ${D}/roads.json unavailable (${rdRes.reason?.message}). Using placeholder roads.`);
    // the placeholder streets are Braga's; another city gets its own frame and no streets
    roads = braga ? PLACEHOLDER_ROADS : { origin: CITY.origin, bbox: CITY.core_bbox, features: [] };
    status.roads = 'placeholder';
  }

  let routes = [];
  let routeErr = rtRes.status === 'rejected' ? rtRes.reason : null;
  if (!routeErr) {
    try {
      routes = cleanRoutes(rtRes.value, plain);
    } catch (e) {
      routeErr = e;
    }
  }
  if (routeErr || force) {
    if (routeErr) console.warn(`[braga] ${D}/routes.json unavailable (${routeErr.message}). ${braga ? 'Using placeholder routes.' : 'No routes.'}`);
    if ((routeErr || !routes.length) && braga) {
      routes = cleanRoutes(PLACEHOLDER_ROUTES, plain);
      status.routes = 'placeholder';
    } else if (routeErr) {
      routes = [];
      status.routes = 'none';
    }
  }

  routes = routes.map((r) => localizeRoute(r, mergeRouteTr(r, language, tr?.routes?.[r.id])));

  const { plain: _p, tr: _t, ...coreFields } = c;
  return { ...coreFields, landmarks, roads, routes, status, life: life.value || {}, trafficAxes: axes.value || {}, walls: walls.value || {}, schools: schools.value || {}, churches: churches.value || {}, passages: passages.value || {}, structures: structures.value || {}, netPre: await netLoad, ...geo };
  })();
  return { core, all };
}

export const loadData = (onStep) => startData(onStep).all;

