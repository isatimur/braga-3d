// Learning v1, the pure part (docs/specs/learn-v1.md 1, 2, 3, 5, 7): the review
// gate, the greeting hours, the glossary candidates and the pick, the
// LanguageTool mask and cover rules, and the phrase book with its guarded
// save. No DOM, no browser global, no build-time env: every input is an argument,
// so Node imports this (scripts/learn.test.mjs, scripts/check-pt.mjs).
// World units in, metres where a name says so.
import { METRES_PER_UNIT } from './geo.js';

export const INTERVALS = [1, 3, 7, 14, 30]; // days until the next review, per box 0..4
export const SESSION_MAX = 20; // cards per press of "Review"
export const STORE_KEY = 'braga-learn-v1';
const BAD_KEY = `${STORE_KEY}-bad`;
const KINDS = ['right', 'impolite', 'error'];
const TRIES_MAX = 20;

// ---- day number (7): the device's local calendar day, safe across summer time
export function dayNo(ms) {
  const d = new Date(ms);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

// ---- the review gate (1): the first matching row wins
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
export function learnAllowed({ reviewed, dev, host, params, open = false }) {
  if (reviewed === true) return { start: true, mark: false };
  if (open && params?.get?.('unreviewed') !== '0') return { start: true, mark: true };
  if (LOCAL_HOSTS.has(host) || dev === true) return { start: true, mark: true };
  if (params?.get?.('unreviewed') === '1') return { start: true, mark: true };
  return { start: false, mark: false };
}

// ---- greetings (2): whole Lisbon hours, half-open, wrapping past midnight when from > to
export function inHours(fromH, toH, hour) {
  if (fromH < toH) return hour >= fromH && hour < toH;
  if (fromH > toH) return hour >= fromH || hour < toH;
  return false;
}
// floors the fractional hour; the first entry that matches
export function greetFor(greet, hour) {
  const h = Math.floor(hour);
  return (greet || []).find((g) => inHours(g.from_h, g.to_h, h)) ?? null;
}

// ---- glossary (5)
// the closest point to (x, z) on the edges of a closed outline [{ x, z }]
export function nearestOnOutline(outline, x, z) {
  if (!Array.isArray(outline) || !outline.length) return null;
  let best = null, bd = Infinity;
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const a = outline[i], b = outline[(i + 1) % n];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2)) : 0;
    const px = a.x + t * dx, pz = a.z + t * dz;
    const d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < bd) { bd = d; best = { x: px, z: pz }; }
  }
  return best;
}

// every bound object as a candidate { id, kind, type, x, z, g, k }, in the order
// signs, furniture, terraces, landmarks. built: street() or null; drawn: the Set
// of furniture types on screen (only those count); landmarks: [{ id, outline }].
// g: the entry's index in glossary[]; k: the candidate's index in this list.
export function buildCandidates({ glossary, built, drawn, landmarks, pos }) {
  const out = [];
  const push = (e, g, kind, type, x, z) => {
    if (Number.isFinite(x) && Number.isFinite(z)) out.push({ id: e.id, kind, type, x, z, g, k: out.length });
  };
  const entries = (glossary || []).map((e, g) => ({ e, g, b: e.bind || {} }));
  const has = (t) => !!drawn && drawn.has(t);
  if (built) {
    for (const s of built.signs?.items || []) {
      const kind = s.poi?.kind;
      for (const { e, g, b } of entries) if (kind && b.poi?.includes(kind)) push(e, g, 'sign', kind, s.x, s.z);
    }
    for (const { e, g, b } of entries) {
      for (const type of b.furniture || []) {
        if (!has(type)) continue;
        const a = built.furniture?.[type] || [];
        for (let k = 0; k + 2 < a.length; k += 6) push(e, g, 'furniture', type, a[k], a[k + 2]);
      }
    }
    if (has('table')) {
      for (const { e, g, b } of entries) {
        if (b.terrace !== true) continue;
        for (const t of built.terraces || []) {
          const seats = t.seats || [];
          if (!seats.length) continue;
          let sx = 0, sz = 0;
          for (const s of seats) { sx += built.spots.x[s]; sz += built.spots.z[s]; }
          push(e, g, 'terrace', null, sx / seats.length, sz / seats.length);
        }
      }
    }
  }
  for (const { e, g, b } of entries) {
    for (const l of landmarks || []) {
      if (!b.landmark?.includes(l.id) || !l.outline) continue;
      const p = nearestOnOutline(l.outline, pos.x, pos.z);
      if (p) push(e, g, 'landmark', null, p.x, p.z);
    }
  }
  return out;
}

// distance in metres; ties (the same centimetre) go to the earlier glossary
// entry, then the earlier candidate. Rounding to whole centimetres keeps the
// order transitive, where "within 0.01 m" would not be.
const distM = (c, pos) => Math.hypot(c.x - pos.x, c.z - pos.z) * METRES_PER_UNIT;
const cmp = (a, b) => Math.round(a.d * 100) - Math.round(b.d * 100) || a.g - b.g || a.k - b.k;
export function byDistance(cands, pos) {
  return cands.map((c) => ({ ...c, d: distM(c, pos) })).sort(cmp);
}
// the nearest candidate within maxM metres and halfDeg of the facing (sin yaw, -cos yaw)
export function pickNearest(cands, pos, { maxM = 10, halfDeg = 50 } = {}) {
  const fx = Math.sin(pos.yaw), fz = -Math.cos(pos.yaw);
  let best = null;
  for (const c of cands) {
    const d = distM(c, pos);
    if (d > maxM) continue;
    const dx = c.x - pos.x, dz = c.z - pos.z;
    const len = Math.hypot(dx, dz);
    if (len > 0) {
      const cos = Math.max(-1, Math.min(1, (dx * fx + dz * fz) / len));
      if ((Math.acos(cos) * 180) / Math.PI > halfDeg) continue;
    }
    const cand = { ...c, d };
    if (!best || cmp(cand, best) < 0) best = cand;
  }
  return best;
}

// ---- LanguageTool helpers (2)
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// each span as a whole span (no letter or digit right before or after) becomes "isto"
export function ltMask(pt, ignore) {
  for (const s of ignore || []) {
    pt = pt.replace(new RegExp('(?<![\\p{L}\\p{N}])' + escapeRe(s) + '(?![\\p{L}\\p{N}])', 'gu'), 'isto');
  }
  return pt;
}
// a match { offset, length } covers wrong when it overlaps wrong's span by a character or more
export function coversWrong(match, pt, wrong) {
  const ws = pt.indexOf(wrong);
  if (!wrong || ws < 0) return false;
  const we = ws + wrong.length;
  return match.length > 0 && match.offset < we && match.offset + match.length > ws;
}

// ---- the save (7)
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const isInt = (n) => Number.isInteger(n);
const emptySave = () => ({ v: 1, items: {}, errands: {} });
function cleanItem(it) {
  if (!isObj(it)) return null;
  const { box, due, added, n, lapses } = it;
  if (!isInt(box) || box < 0 || box > 4) return null;
  if (![due, added, n, lapses].every(isInt)) return null;
  return { box, due, added, n, lapses };
}
function cleanErrand(e) {
  if (!isObj(e)) return null;
  const tries = Array.isArray(e.tries) ? e.tries.filter((k) => KINDS.includes(k)).slice(-TRIES_MAX) : [];
  const passes = isInt(e.passes) && e.passes >= 0 ? e.passes : 0;
  return { tries, passes };
}
// raw: the stored string or null. JSON that does not parse, a v other than 1,
// or items / errands that are present but not an object: an empty save, and
// bad holds the raw string to keep. Bad items are dropped; keys not in known
// stay (the data may change) and only drop out of the counts and lists, so
// known is not used here; it is in the signature for the caller's symmetry.
export function migrateSave(raw, known) {
  if (raw == null) return { save: emptySave(), bad: null };
  let o;
  try { o = JSON.parse(raw); } catch { return { save: emptySave(), bad: raw }; }
  if (!isObj(o) || o.v !== 1 || ('items' in o && !isObj(o.items)) || ('errands' in o && !isObj(o.errands))) return { save: emptySave(), bad: raw };
  const save = emptySave();
  for (const [key, it] of Object.entries(o.items || {})) {
    const c = cleanItem(it);
    if (c) save.items[key] = c;
  }
  for (const [id, e] of Object.entries(o.errands || {})) {
    const c = cleanErrand(e);
    if (c) save.errands[id] = c;
  }
  return { save, bad: null };
}

// ---- the festas word feed (hud-one-v1, Content joins)
export const normPt = (s) => s.trim().toLocaleLowerCase('pt-PT');

// words: [{ key, line }] (festas.words()); known: the Set createStore holds;
// fed: Map key -> line; ptKeys: Map normPt -> 'g:…' | 'p:…' (learn's own lines);
// store: createStore(...). Returns the number of changed words: a card added,
// or a fed key that (re)joined `known`.
export function feedWords({ words, known, fed, store, ptKeys, today }) {
  let changed = 0;
  const seen = new Set(); // normPt values fed in this call
  for (const { key, line } of words) {
    if (!key || typeof line?.pt !== 'string') continue;
    const pt = normPt(line.pt);
    const own = ptKeys.get(pt);
    if (own) { if (store.add(own, today)) changed++; continue; } // one card per word
    if (seen.has(pt)) continue; // two festas sources, one word
    seen.add(pt);
    const fresh = !known.has(key);
    known.add(key);
    fed.set(key, line);
    if (store.add(key, today) || fresh) changed++;
  }
  return changed;
}

// the review mark rule (hud-one-v1, Review mark): the gate's mark, or a shown
// fed line that is not reviewed
export const needsMark = ({ mark, keys, fed }) => !!mark || keys.some((k) => fed.has(k) && fed.get(k).reviewed !== true);

// storage: { getItem, setItem } or null; any throw switches to memory for the
// rest of the page. known: the Set of valid keys (p:<phrase id>, g:<glossary id>).
export function createStore(storage, known) {
  let store = storage || null;
  const get = (k) => {
    if (!store) return null;
    try { return store.getItem(k); } catch { store = null; return null; }
  };
  const set = (k, v) => {
    if (!store) return;
    try { store.setItem(k, v); } catch { store = null; }
  };
  const { save, bad } = migrateSave(get(STORE_KEY), known);
  if (bad != null) set(BAD_KEY, bad); // one copy, overwritten
  const write = () => set(STORE_KEY, JSON.stringify(save));
  const isKnown = (k) => known.has(k);
  const order = (a, b) => {
    const x = save.items[a], y = save.items[b];
    return x.due - y.due || x.added - y.added || (a < b ? -1 : a > b ? 1 : 0);
  };
  const dueKeys = (today) => Object.keys(save.items).filter((k) => isKnown(k) && save.items[k].due <= today).sort(order);
  const errand = (id) => (save.errands[id] ||= { tries: [], passes: 0 });
  return {
    // a copy of the stored object
    data: () => JSON.parse(JSON.stringify(save)),
    // a known key, once: box 0, due tomorrow; meeting it again changes nothing
    add(key, today) {
      if (!isKnown(key) || save.items[key]) return false;
      save.items[key] = { box: 0, due: today + 1, added: today, n: 0, lapses: 0 };
      write();
      return true;
    },
    // knew: one box up (at most 4), due after its interval; did not: box 0, due tomorrow
    answer(key, knew, today) {
      const it = save.items[key];
      if (!it || !isKnown(key)) return false;
      if (knew) it.box = Math.min(it.box + 1, 4);
      else { it.box = 0; it.lapses++; }
      it.due = today + INTERVALS[it.box];
      it.n++;
      write();
      return true;
    },
    // the keys due today in review order (due, added, key), at most max
    due: (today, max = SESSION_MAX) => dueKeys(today).slice(0, max),
    dueCount: (today) => dueKeys(today).length,
    // every known item, in the order it was added: [{ key, box, due, added, n, lapses }]
    list: () => Object.keys(save.items).filter(isKnown).sort((a, b) => save.items[a].added - save.items[b].added || (a < b ? -1 : a > b ? 1 : 0)).map((key) => ({ key, ...save.items[key] })),
    // a reply click of the errand errandId: its kind, the last 20 kept
    tryKind(kind, errandId) {
      if (!KINDS.includes(kind) || !errandId) return;
      const e = errand(errandId);
      e.tries.push(kind);
      if (e.tries.length > TRIES_MAX) e.tries.splice(0, e.tries.length - TRIES_MAX);
      write();
    },
    pass(errandId) {
      if (!errandId) return;
      errand(errandId).passes++;
      write();
    },
  };
}
