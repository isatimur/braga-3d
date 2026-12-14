// Route editor, the parts with no DOM and no three.js: the draft model, the
// reorder helpers, the validator for a routes file, and the import and export
// converters. main.js and src/route-editor.js use it in the browser; the unit
// test (scripts/route-edit-core.test.mjs) and scripts/check-routes.mjs use it
// in node.
//
// File format: exactly data/routes.json, { attribution, routes: [...] }, with
// the source text in the *_ru fields. A route may also carry an optional
// "translations" object, { pt, en, es }, in the same shape as the routes
// entries of src/locales/<lang>.js. The app reads it first for its own
// language (mergeRouteTr in src/route-tr.js), before the locale file and before
// the *_ru text. The app shows pt, en and ru; the es text is stored for later.

export const TEXT_LANGS = ['pt', 'en', 'es']; // the languages the editor offers
const ALL_LANGS = ['ru', ...TEXT_LANGS]; // ru is kept as it came, never edited
export const MODES = ['foot', 'bus', 'funicular', 'taxi'];
export const LIMITS = { fileBytes: 2_000_000, routes: 50, stops: 60, text: 4000, ptsPerLeg: 5000 };
export const DEFAULT_COLOR = '#e8b04b';
export const DEFAULT_START = '09:30';
export const DEFAULT_STAY_MIN = 20;
const WALK_M_PER_MIN = 80;
export const ATTRIBUTION = 'Routes © OpenStreetMap contributors (ODbL). Routing: OSRM (project-osrm.org, FOSSGIS routing.openstreetmap.de).';

const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isText = (v) => typeof v === 'string';
const round5 = (x) => Math.round(x * 1e5) / 1e5;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR = /^#[0-9a-f]{6}$/i;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function haversineM(a, b) {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ------------------------------------------------------------------ validate

// file: the parsed JSON. ctx (all optional):
//   landmarks: [{ id, lat, lon }]  stops must name one; legs must start and end near it
//   bbox: { s, w, n, e }           every leg point must lie inside it (plus 0.05 degrees)
// Returns a list of { path, message }; an empty list means the file is valid.
export function validateRoutesFile(file, ctx = {}) {
  const errors = [];
  const err = (path, message) => errors.push({ path, message });
  if (!file || typeof file !== 'object' || Array.isArray(file)) {
    err('file', 'the file must be a JSON object with a "routes" list');
    return errors;
  }
  if (file.attribution !== undefined && !isText(file.attribution)) err('attribution', 'must be text');
  if (!Array.isArray(file.routes)) {
    err('routes', 'must be a list');
    return errors;
  }
  if (!file.routes.length) err('routes', 'the list is empty');
  if (file.routes.length > LIMITS.routes) err('routes', `more than ${LIMITS.routes} routes`);
  const byId = ctx.landmarks ? new Map(ctx.landmarks.map((l) => [l.id, l])) : null;
  const seen = new Set();
  file.routes.slice(0, LIMITS.routes).forEach((r, ri) => checkRoute(r, `routes[${ri}]`, { err, byId, bbox: ctx.bbox, seen }));
  return errors;
}

function checkRoute(r, w, { err, byId, bbox, seen }) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return err(w, 'must be an object');
  if (typeof r.id !== 'string' || !ID.test(r.id)) err(`${w}.id`, 'must be lowercase letters, digits and hyphens');
  else if (seen.has(r.id)) err(`${w}.id`, `"${r.id}" is used twice`);
  else seen.add(r.id);
  for (const k of ['name_ru', 'subtitle_ru', 'duration_ru', 'description_ru']) {
    if (k === 'name_ru' ? !isStr(r[k]) : !isText(r[k])) err(`${w}.${k}`, k === 'name_ru' ? 'needs a title' : 'must be text');
    else if (r[k].length > LIMITS.text) err(`${w}.${k}`, `longer than ${LIMITS.text} characters`);
  }
  if (!COLOR.test(r.color || '')) err(`${w}.color`, 'must be #rrggbb');
  if (typeof r.distance_km !== 'number' || !(r.distance_km >= 0)) err(`${w}.distance_km`, 'must be a number');
  if (r.walk_km !== undefined && !(typeof r.walk_km === 'number' && r.walk_km >= 0)) err(`${w}.walk_km`, 'must be a number');
  if (!Array.isArray(r.stops) || r.stops.length < 2) return err(`${w}.stops`, 'needs at least 2 stops');
  if (r.stops.length > LIMITS.stops) return err(`${w}.stops`, `more than ${LIMITS.stops} stops`);
  r.stops.forEach((s, i) => {
    const sw = `${w}.stops[${i}]`;
    if (!s || typeof s !== 'object') return err(sw, 'must be an object');
    if (typeof s.landmark_id !== 'string' || !s.landmark_id) err(sw, 'landmark_id missing');
    else if (byId && !byId.has(s.landmark_id)) err(sw, `unknown landmark_id "${s.landmark_id}"`);
    if (!HHMM.test(s.time_ru || '')) err(sw, `time_ru "${s.time_ru}" is not HH:MM`);
    if (!Number.isInteger(s.stay_min) || s.stay_min <= 0) err(sw, 'stay_min must be a positive whole number');
    if (s.day !== undefined && (!Number.isInteger(s.day) || s.day < 1)) err(sw, 'day must be a whole number from 1');
    if (!isStr(s.note_ru)) err(sw, 'note_ru needs some text');
    else if (s.note_ru.length > LIMITS.text) err(sw, `note_ru longer than ${LIMITS.text} characters`);
  });
  if (!Array.isArray(r.legs) || r.legs.length !== r.stops.length - 1) return err(`${w}.legs`, 'must have one leg less than stops');
  let sum = 0;
  r.legs.forEach((g, i) => {
    const gw = `${w}.legs[${i}]`;
    if (!g || typeof g !== 'object') return err(gw, 'must be an object');
    if (g.from !== r.stops[i].landmark_id || g.to !== r.stops[i + 1].landmark_id) err(gw, `leg ${g.from} to ${g.to} does not join stop ${i + 1} and stop ${i + 2}`);
    if (!MODES.includes(g.mode)) err(gw, `mode "${g.mode}" is not one of ${MODES.join(', ')}`);
    if (!Number.isInteger(g.distance_m) || g.distance_m <= 0) err(gw, 'distance_m must be a positive whole number');
    if (!Number.isInteger(g.duration_min) || g.duration_min <= 0) err(gw, 'duration_min must be a positive whole number');
    if (g.note_ru !== undefined && !isText(g.note_ru)) err(gw, 'note_ru must be text');
    if (!Array.isArray(g.pts) || g.pts.length < 2) return err(gw, 'pts needs at least 2 points');
    if (g.pts.length > LIMITS.ptsPerLeg) return err(gw, `pts has more than ${LIMITS.ptsPerLeg} points`);
    if (g.pts.some((p) => !Array.isArray(p) || p.length !== 2 || p.some((x) => typeof x !== 'number' || !Number.isFinite(x) || round5(x) !== x))) {
      return err(gw, 'pts must be [lat, lon] numbers rounded to 5 decimals');
    }
    if (bbox) {
      const PAD = 0.05;
      if (g.pts.some(([la, lo]) => la < bbox.s - PAD || la > bbox.n + PAD || lo < bbox.w - PAD || lo > bbox.e + PAD)) err(gw, 'pts lie outside the city area');
    }
    if (byId) {
      const near = (p, l) => Math.hypot((p[0] - l.lat) * 111000, (p[1] - l.lon) * 83000);
      const a = byId.get(g.from);
      const b = byId.get(g.to);
      if (a && near(g.pts[0], a) > 400) err(gw, 'first point is far from the start landmark');
      if (b && near(g.pts.at(-1), b) > 400) err(gw, 'last point is far from the end landmark');
    }
    sum += g.distance_m;
  });
  if (typeof r.distance_km === 'number' && Math.abs(Math.round(sum / 100) / 10 - r.distance_km) > 0.05) {
    err(`${w}.distance_km`, `${r.distance_km} does not match the legs (${Math.round(sum / 100) / 10})`);
  }
  if (r.translations !== undefined) checkTranslations(r, w, err);
}

function checkTranslations(r, w, err) {
  const tw = `${w}.translations`;
  const tr = r.translations;
  if (!tr || typeof tr !== 'object' || Array.isArray(tr)) return err(tw, 'must be an object');
  for (const [lang, v] of Object.entries(tr)) {
    const lw = `${tw}.${lang}`;
    if (!TEXT_LANGS.includes(lang)) {
      err(lw, `language must be one of ${TEXT_LANGS.join(', ')}`);
      continue;
    }
    if (!v || typeof v !== 'object') {
      err(lw, 'must be an object');
      continue;
    }
    for (const k of ['name', 'subtitle', 'duration', 'description']) {
      if (v[k] !== undefined && (!isText(v[k]) || v[k].length > LIMITS.text)) err(`${lw}.${k}`, `must be text up to ${LIMITS.text} characters`);
    }
    for (const [key, list, field] of [['stops', r.stops, 'note'], ['legs', r.legs, 'note']]) {
      if (v[key] === undefined) continue;
      if (!Array.isArray(v[key]) || v[key].length !== list.length) {
        err(`${lw}.${key}`, `must be a list with ${list.length} entries`);
        continue;
      }
      v[key].forEach((e, i) => {
        if (!e || typeof e !== 'object' || (e[field] !== undefined && (!isText(e[field]) || e[field].length > LIMITS.text))) err(`${lw}.${key}[${i}]`, `${field} must be text up to ${LIMITS.text} characters`);
        if (key === 'stops' && e && e.time !== undefined && !isText(e.time)) err(`${lw}.${key}[${i}]`, 'time must be text');
      });
    }
  }
}

export function formatErrors(errors, max = 8) {
  const lines = errors.slice(0, max).map((e) => `${e.path}: ${e.message}`);
  if (errors.length > max) lines.push(`and ${errors.length - max} more`);
  return lines;
}

// ------------------------------------------------------------------ draft

const emptyText = () => ({ name: '', subtitle: '', description: '' });
const emptyTexts = () => Object.fromEntries(ALL_LANGS.map((l) => [l, emptyText()]));
const emptyNote = () => Object.fromEntries(ALL_LANGS.map((l) => [l, '']));

export function slugify(name) {
  const s = String(name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return s || 'route';
}

// An id no other route in the list uses.
export function uniqueId(base, taken) {
  const used = new Set(taken);
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  return id;
}

// Draft shape (what the editor holds):
//   { id, color, start, text: {ru,pt,en,es: {name,subtitle,description}},
//     stops: [{ landmark_id, stay_min, time|null, note: {ru,pt,en,es} }],
//     legs: [{ from, to, mode, distance_m, duration_min, pts, note: {ru,pt,en,es} }],
//     derived: null | { distance_km, walk_km, duration: {ru,pt,en,es} } }
// "legs" holds legs that came from an import, with their street geometry; a
// leg whose two stops are still next to each other is kept, any other hop
// gets a straight foot leg. "time" and "derived" are values an import
// brought; touch() clears them when the stops change, and then they are
// worked out again.
export function newDraft(id = 'new-route') {
  return { id, color: DEFAULT_COLOR, start: DEFAULT_START, text: emptyTexts(), stops: [], legs: [], derived: null };
}

export function normalizeDraft(raw) {
  const d = newDraft('route');
  if (!raw || typeof raw !== 'object') return d;
  const str = (v, max = LIMITS.text) => (typeof v === 'string' ? v.slice(0, max) : '');
  d.id = typeof raw.id === 'string' && ID.test(raw.id) ? raw.id : 'route';
  d.color = typeof raw.color === 'string' && COLOR.test(raw.color) ? raw.color.toLowerCase() : DEFAULT_COLOR;
  d.start = typeof raw.start === 'string' && HHMM.test(raw.start) ? raw.start : DEFAULT_START;
  for (const l of ALL_LANGS) for (const k of Object.keys(emptyText())) d.text[l][k] = str(raw.text?.[l]?.[k]);
  const noteOf = (n) => Object.fromEntries(ALL_LANGS.map((l) => [l, str(n?.[l])]));
  d.stops = (Array.isArray(raw.stops) ? raw.stops : []).slice(0, LIMITS.stops).filter((s) => s && typeof s.landmark_id === 'string' && s.landmark_id).map((s) => ({
    landmark_id: s.landmark_id,
    stay_min: Number.isInteger(s.stay_min) && s.stay_min > 0 && s.stay_min < 1440 ? s.stay_min : DEFAULT_STAY_MIN,
    time: typeof s.time === 'string' && HHMM.test(s.time) ? s.time : null,
    ...(Number.isInteger(s.day) && s.day >= 1 ? { day: s.day } : {}), // a multi-day route marks the first stop of a day
    note: noteOf(s.note),
  }));
  d.legs = (Array.isArray(raw.legs) ? raw.legs : []).filter((g) => g && typeof g.from === 'string' && typeof g.to === 'string' && MODES.includes(g.mode)
    && Number.isInteger(g.distance_m) && g.distance_m > 0 && Number.isInteger(g.duration_min) && g.duration_min > 0
    && Array.isArray(g.pts) && g.pts.length >= 2 && g.pts.length <= LIMITS.ptsPerLeg
    && g.pts.every((p) => Array.isArray(p) && p.length === 2 && p.every((x) => Number.isFinite(x)))).map((g) => ({
    from: g.from, to: g.to, mode: g.mode, distance_m: g.distance_m, duration_min: g.duration_min,
    pts: g.pts.map((p) => [round5(p[0]), round5(p[1])]), note: noteOf(g.note),
  }));
  const dv = raw.derived;
  if (dv && Number.isFinite(dv.distance_km) && dv.distance_km >= 0) {
    d.derived = { distance_km: dv.distance_km, walk_km: Number.isFinite(dv.walk_km) && dv.walk_km >= 0 ? dv.walk_km : null, duration: Object.fromEntries(ALL_LANGS.map((l) => [l, str(dv.duration?.[l])])) };
  }
  return d;
}

// What the editor keeps in localStorage and reads back.
export function normalizeState(raw) {
  const routes = (Array.isArray(raw?.routes) ? raw.routes : []).slice(0, LIMITS.routes).map(normalizeDraft);
  const taken = [];
  for (const r of routes) {
    r.id = uniqueId(r.id, taken);
    taken.push(r.id);
  }
  const current = Number.isInteger(raw?.current) && raw.current >= 0 && raw.current < routes.length ? raw.current : 0;
  return { routes, current };
}

// Reads the saved draft through getItem() (a function that returns the stored
// text or null, and may throw). Bad or missing data gives null, never an error.
export function loadState(getItem) {
  try {
    const raw = JSON.parse(getItem() || 'null');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const s = normalizeState(raw);
    return s.routes.length ? s : null;
  } catch {
    return null;
  }
}

const touch = (d) => ({ ...d, derived: null, stops: d.stops.map((s) => ({ ...s, time: null })) });

export function addStop(draft, landmarkId, stay = DEFAULT_STAY_MIN) {
  if (draft.stops.length >= LIMITS.stops) return draft;
  if (draft.stops.at(-1)?.landmark_id === landmarkId) return draft; // a leg needs two different places
  const t = touch(draft);
  return { ...t, stops: [...t.stops, { landmark_id: landmarkId, stay_min: stay, time: null, note: emptyNote() }] };
}

export function removeStop(draft, i) {
  if (!Number.isInteger(i) || i < 0 || i >= draft.stops.length) return draft;
  const t = touch(draft);
  return { ...t, stops: t.stops.filter((_, k) => k !== i) };
}

// Moves the stop at index "from" to index "to". A move that would put two
// equal stops side by side, or leaves the list, changes nothing.
export function moveStop(draft, from, to) {
  const n = draft.stops.length;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= n || to >= n || from === to) return draft;
  const stops = draft.stops.slice();
  const [s] = stops.splice(from, 1);
  stops.splice(to, 0, s);
  if (stops.some((x, k) => k && x.landmark_id === stops[k - 1].landmark_id)) return draft;
  return { ...touch(draft), stops };
}

export const moveUp = (d, i) => moveStop(d, i, i - 1);
export const moveDown = (d, i) => moveStop(d, i, i + 1);

export function setStopField(draft, i, patch) {
  if (i < 0 || i >= draft.stops.length) return draft;
  const stops = draft.stops.map((s, k) => (k === i ? { ...s, ...patch, ...(patch.stay_min !== undefined ? { stay_min: sanitizeStay(patch.stay_min, s.stay_min) } : {}) } : s));
  // a changed stay moves every later time
  return patch.stay_min !== undefined ? { ...touch(draft), stops } : { ...draft, stops };
}
function sanitizeStay(v, old) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n < 1440 ? n : old;
}

export function setStopNote(draft, i, lang, text) {
  if (i < 0 || i >= draft.stops.length || !ALL_LANGS.includes(lang)) return draft;
  const stops = draft.stops.map((s, k) => (k === i ? { ...s, note: { ...s.note, [lang]: String(text).slice(0, LIMITS.text) } } : s));
  return { ...draft, stops };
}

export function setText(draft, lang, key, text) {
  if (!ALL_LANGS.includes(lang) || !Object.hasOwn(emptyText(), key)) return draft;
  return { ...draft, text: { ...draft.text, [lang]: { ...draft.text[lang], [key]: String(text).slice(0, LIMITS.text) } } };
}

// ------------------------------------------------------------------ export

const addMin = (hhmm, m) => {
  const [h, mi] = hhmm.split(':').map(Number);
  const t = (((h * 60 + mi + m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

// Legs for the draft's stops: a kept leg when its two stops still touch, else
// a straight foot leg between the two landmarks. landmarksById: Map id -> { lat, lon }.
export function buildLegs(draft, landmarksById) {
  const legs = [];
  for (let i = 0; i < draft.stops.length - 1; i++) {
    const from = draft.stops[i].landmark_id;
    const to = draft.stops[i + 1].landmark_id;
    // the leg at the same position first, so a pair that repeats keeps its own geometry
    const same = (g) => g && g.from === from && g.to === to;
    const kept = same(draft.legs[i]) ? draft.legs[i] : draft.legs.find(same);
    if (kept) {
      legs.push(kept);
      continue;
    }
    const a = landmarksById.get(from);
    const b = landmarksById.get(to);
    const pa = a ? [round5(a.lat), round5(a.lon)] : [0, 0];
    const pb = b ? [round5(b.lat), round5(b.lon)] : [0, 0];
    const m = Math.max(1, Math.round(haversineM(pa, pb)));
    legs.push({ from, to, mode: 'foot', distance_m: m, duration_min: Math.max(1, Math.round(m / WALK_M_PER_MIN)), pts: [pa, pb], note: emptyNote() });
  }
  return legs;
}

const DURATION_WORDS = {
  ru: (h, m) => `≈ ${h ? `${h} ч` : ''}${h && m ? ' ' : ''}${m ? `${m} мин` : ''}`,
  pt: (h, m) => `≈ ${h ? `${h} h` : ''}${h && m ? ' ' : ''}${m ? `${m} min` : ''}`,
  en: (h, m) => `≈ ${h ? `${h} h` : ''}${h && m ? ' ' : ''}${m ? `${m} min` : ''}`,
  es: (h, m) => `≈ ${h ? `${h} h` : ''}${h && m ? ' ' : ''}${m ? `${m} min` : ''}`,
};

// Worked-out numbers for a draft: stop times, distances, duration texts.
export function derive(draft, legs) {
  const times = [];
  let at = draft.start;
  let total = 0;
  draft.stops.forEach((s, i) => {
    times.push(s.time || at);
    total += s.stay_min + (legs[i]?.duration_min || 0);
    at = addMin(s.time || at, s.stay_min + (legs[i]?.duration_min || 0));
  });
  const sum = legs.reduce((a, g) => a + g.distance_m, 0);
  const walk = legs.filter((g) => g.mode === 'foot').reduce((a, g) => a + g.distance_m, 0);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const dv = draft.derived;
  return {
    times,
    distance_km: dv ? dv.distance_km : Math.round(sum / 100) / 10,
    walk_km: dv ? dv.walk_km : Math.round(walk / 100) / 10,
    duration: Object.fromEntries(ALL_LANGS.map((l) => [l, dv?.duration[l] || DURATION_WORDS[l](h, m)])),
  };
}

const firstText = (d, key) => d.text.pt[key] || d.text.en[key] || d.text.es[key] || '';
const firstNote = (n) => n.pt || n.en || n.es || '';

// One draft as a routes.json entry (the key order of data/routes.json).
export function toRoute(draft, landmarksById) {
  const legs = buildLegs(draft, landmarksById);
  const dv = derive(draft, legs);
  const ru = (key) => draft.text.ru[key] || firstText(draft, key);
  const route = {
    id: draft.id,
    name_ru: ru('name'),
    subtitle_ru: ru('subtitle'),
    color: draft.color,
    duration_ru: dv.duration.ru,
    distance_km: dv.distance_km,
  };
  if (dv.walk_km !== null) route.walk_km = dv.walk_km;
  route.description_ru = ru('description');
  route.stops = draft.stops.map((s, i) => ({ landmark_id: s.landmark_id, time_ru: dv.times[i], stay_min: s.stay_min, note_ru: s.note.ru || firstNote(s.note), ...(s.day ? { day: s.day } : {}) }));
  route.legs = legs.map((g) => ({ from: g.from, to: g.to, mode: g.mode, distance_m: g.distance_m, duration_min: g.duration_min, note_ru: g.note.ru || firstNote(g.note), pts: g.pts }));
  const translations = {};
  for (const lang of TEXT_LANGS) {
    const tx = draft.text[lang];
    const has = tx.name || tx.subtitle || tx.description || draft.stops.some((s) => s.note[lang]) || legs.some((g) => g.note[lang]);
    if (!has) continue;
    translations[lang] = {
      name: tx.name,
      subtitle: tx.subtitle,
      duration: dv.duration[lang],
      description: tx.description,
      stops: draft.stops.map((s, i) => ({ time: dv.times[i], note: s.note[lang] })),
      legs: legs.map((g) => ({ note: g.note[lang] })),
    };
  }
  if (Object.keys(translations).length) route.translations = translations;
  return route;
}

export function toFile(drafts, landmarksById, attribution = ATTRIBUTION) {
  return { attribution, routes: drafts.map((d) => toRoute(d, landmarksById)) };
}

// The problems that stop an export, as a list of { path, message }.
export function checkDrafts(drafts, ctx = {}) {
  const byId = ctx.landmarks ? new Map(ctx.landmarks.map((l) => [l.id, l])) : new Map();
  return validateRoutesFile(toFile(drafts, byId), ctx);
}

// ------------------------------------------------------------------ import

// Turns the text of a file into drafts. Never runs anything from the file: it
// only reads JSON and copies known fields into new objects.
// Returns { ok: true, routes, warnings } or { ok: false, message, errors }.
export function parseImport(text, ctx = {}) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, message: 'The file is empty.', errors: [] };
  if (text.length > LIMITS.fileBytes) return { ok: false, message: `The file is larger than ${Math.round(LIMITS.fileBytes / 1e6)} MB.`, errors: [] };
  let file;
  try {
    file = JSON.parse(text);
  } catch (e) {
    return { ok: false, message: `This is not a JSON file (${String(e.message).slice(0, 80)}).`, errors: [] };
  }
  const errors = validateRoutesFile(file, ctx);
  if (errors.length) return { ok: false, message: `The file is not a valid routes file (${errors.length} problem${errors.length > 1 ? 's' : ''}).`, errors: formatErrors(errors) };
  const warnings = [];
  const routes = file.routes.map((r) => fromRoute(r, warnings));
  return { ok: true, routes, warnings };
}

export function fromRoute(r, warnings = []) {
  const tr = r.translations || {};
  const d = newDraft(r.id);
  d.color = r.color.toLowerCase();
  d.start = r.stops[0].time_ru;
  d.text.ru = { name: r.name_ru, subtitle: r.subtitle_ru, description: r.description_ru };
  for (const l of TEXT_LANGS) {
    if (tr[l]) d.text[l] = { name: tr[l].name || '', subtitle: tr[l].subtitle || '', description: tr[l].description || '' };
  }
  const noteAt = (list, i, lang) => (tr[lang]?.[list]?.[i]?.note) || '';
  d.stops = r.stops.map((s, i) => ({
    landmark_id: s.landmark_id,
    stay_min: s.stay_min,
    time: s.time_ru,
    ...(s.day ? { day: s.day } : {}),
    note: { ru: s.note_ru, pt: noteAt('stops', i, 'pt'), en: noteAt('stops', i, 'en'), es: noteAt('stops', i, 'es') },
  }));
  d.legs = r.legs.map((g, i) => ({
    from: g.from, to: g.to, mode: g.mode, distance_m: g.distance_m, duration_min: g.duration_min,
    pts: g.pts.map((p) => [p[0], p[1]]),
    note: { ru: g.note_ru || '', pt: noteAt('legs', i, 'pt'), en: noteAt('legs', i, 'en'), es: noteAt('legs', i, 'es') },
  }));
  d.derived = {
    distance_km: r.distance_km,
    walk_km: typeof r.walk_km === 'number' ? r.walk_km : null,
    duration: { ru: r.duration_ru, pt: tr.pt?.duration || '', en: tr.en?.duration || '', es: tr.es?.duration || '' },
  };
  if (!Object.keys(tr).length) warnings.push(`"${r.id}" has no pt, en or es text yet. Its source text stays in the file; write the pt, en and es text in the editor.`);
  return normalizeDraft(d);
}

// The route as the 3D scene shows it, for the app's own preview. language: the
// app language; the text falls back to the source text.
export function previewRoute(draft, landmarksById, lang) {
  const route = toRoute(draft, landmarksById);
  const tr = route.translations?.[lang] || {};
  return {
    ...route,
    name: tr.name || route.name_ru,
    subtitle: tr.subtitle || route.subtitle_ru,
    duration: tr.duration || route.duration_ru,
    description: tr.description || route.description_ru,
    stops: route.stops.map((s, i) => ({ ...s, time: s.time_ru, note: tr.stops?.[i]?.note || s.note_ru })),
    legs: route.legs.map((g, i) => ({ ...g, note: tr.legs?.[i]?.note || g.note_ru })),
  };
}

// The landmark nearest to a point, within maxM metres, or null.
export function nearestLandmark(lat, lon, landmarks, maxM = 150) {
  let best = null;
  let bd = maxM;
  for (const l of landmarks) {
    const d = haversineM([lat, lon], [l.lat, l.lon]);
    if (d <= bd) {
      bd = d;
      best = l;
    }
  }
  return best;
}
