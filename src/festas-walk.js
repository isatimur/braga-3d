// Festas rules of walk play (docs/specs/play-mobile-v2.md 3.2, 3.3, 3.6,
// 3.9), pure like festas-core.js. Only festas.js uses them, so they live
// apart from festas-core.js: the Caderneta shares that module's chunk and
// has a 6 kB gzip budget (spec 11.4). Positions are metres.
//
//   points(doc, save, win, xy)  -> [{ set, find, x, z, kind: 'pick' | 'stamp' }]
//   beamTarget(pts, pos)        -> point | null
//   pickUp(save, set, findId, ymd, win) -> { found, stamped, complete }
//   dailyFor(doc, save, { ymd, weekday, win, play }) -> entry | null
//   markDaily(save, ymd)        -> boolean
import { dayIndex, emptySave, ACTIVE_M, FINDS_PER_SET } from './festas-core.js';

const isInt = (n) => Number.isInteger(n);
// 'YYYY-MM-DD' as yyyymmdd
const ymdOf = (s) => Number(String(s).replace(/-/g, ''));

// ---- walk play (phase 3). xy(lat, lon) -> { x, z } metres.
// The year of a set's open window, when the set has no stamp for it yet.
function stampYear(save, set, win) {
  const w = set.calendar_id ? win.open.get(set.calendar_id) : null;
  return w && !(save.stamps[set.id] || []).includes(w.year) ? w.year : null;
}
// Every point to draw: unfound finds of festive sets ('pick'), and every
// find of a set whose window is open and unstamped ('stamp', found or not).
// Nothing while quiet. Doc order of sets, then finds.
export function points(doc, save, win, xy) {
  const out = [];
  if (!doc || !win || win.quiet) return out;
  for (const set of doc.sets) {
    if (set.kind !== 'festive') continue;
    const stamp = stampYear(save, set, win) != null;
    for (const f of set.finds) {
      const found = isInt(save.finds[`${set.id}/${f.id}`]);
      if (found && !stamp) continue;
      const p = xy(f.at[0], f.at[1]);
      out.push({ set: set.id, find: f.id, x: p.x, z: p.z, kind: stamp ? 'stamp' : 'pick' });
    }
  }
  return out;
}

// the nearest point within ACTIVE_M of pos (metres); a tie keeps the earlier
export function beamTarget(pts, pos) {
  let best = null, bd = Infinity;
  for (const p of pts || []) {
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d <= ACTIVE_M && d < bd) { best = p; bd = d; }
  }
  return best;
}

// A pickup at a find point of the doc set. found: a new find (its date is
// stored once); stamped: the set's open window gave a year not yet stamped;
// complete: this call made the set 5/5. All false while quiet or for an
// unknown find. Changes save in place.
export function pickUp(save, set, findId, ymd, win) {
  const none = { found: false, stamped: false, complete: false };
  if (!set || !win || win.quiet || set.kind !== 'festive' || !set.finds.some((f) => f.id === findId)) return none;
  const count = () => set.finds.filter((f) => isInt(save.finds[`${set.id}/${f.id}`])).length;
  const before = count();
  const key = `${set.id}/${findId}`;
  let found = false;
  if (!isInt(save.finds[key])) {
    save.finds[key] = ymd;
    found = true;
  }
  let stamped = false;
  const y = stampYear(save, set, win);
  if (y != null) {
    save.stamps[set.id] = [...(save.stamps[set.id] || []), y].sort((a, b) => a - b);
    stamped = true;
  }
  return { found, stamped, complete: found && before === FINDS_PER_SET - 1 && count() === FINDS_PER_SET };
}

// ---- Tarefa do dia (3.6, phase 4)
// Today's task, or null. The stored today is reused for its own day, so
// finding the ref cannot change the task. Otherwise the candidates are the
// entries with an open or no calendar id and today's or no weekday, minus
// finds when quiet or found, missions off /play, seasonal entries done in
// the open window, and words of another window year. Then the first weekday
// entry, else the first seasonal one, else pool[dayIndex % pool.length].
// Writes nothing.
export function dailyFor(doc, save, { ymd, weekday, win, play = false }) {
  if (!doc) return null;
  const s = save || emptySave();
  if (s.today && s.today.ymd === ymd) return (s.today.id && doc.daily.find((d) => d.id === s.today.id)) || null;
  const w = win || { quiet: true, open: new Map() };
  const cands = doc.daily.filter((d) => {
    const o = d.calendar_id ? w.open.get(d.calendar_id) : null;
    if (d.calendar_id && !o) return false;
    if (d.weekday != null && d.weekday !== weekday) return false;
    if (d.kind === 'find' && (w.quiet || isInt(s.finds[d.ref]))) return false;
    if (d.kind === 'mission' && !play) return false;
    const last = s.daily[d.id];
    if (o && o.start && o.end && isInt(last) && last >= ymdOf(o.start) && last <= ymdOf(o.end)) return false;
    if (d.kind === 'word') {
      const word = doc.words.find((x) => x.id === d.ref);
      if (word?.window_year != null && w.open.get(word.calendar_id || d.calendar_id)?.year !== word.window_year) return false;
    }
    return true;
  });
  const pool = cands.filter((d) => d.calendar_id == null && d.weekday == null);
  return cands.find((d) => d.weekday != null) || cands.find((d) => d.calendar_id != null) || pool[dayIndex(ymd) % pool.length] || null;
}

// Marks today's task done: daily[id], today.done and days (unique, sorted,
// the last 14). True only when newly done. Changes save in place.
export function markDaily(save, ymd) {
  const td = save.today;
  if (!td || td.ymd !== ymd || !td.id || td.done) return false;
  td.done = true;
  save.daily[td.id] = ymd;
  save.days = [...new Set([...save.days, ymd])].sort((a, b) => a - b).slice(-14);
  return true;
}
