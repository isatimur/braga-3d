// Festas rules (docs/specs/play-mobile-v2.md 6.3), pure: no DOM, no three, no
// import.meta, so node imports it (scripts/festas.test.mjs,
// scripts/check-festas.mjs). Every position here is metres; dates are
// integer Lisbon yyyymmdd, as in calendar-core.js.
//
//   festasErrors(doc, ctx)        -> [string]   (4.2; empty when valid)
//   festasWarnings(doc, ctx)      -> [string]   (4.2.10)
//   readFestasSave(raw)           -> { save, bad }   (5)
//   windowsAt(doc, entries, ymd)  -> { quiet, open: Map<calendarId, { year, start, end }> }
//   stampQuiz(save, quiz, token)  -> 'gold' | 'plain' | 'wrong' | null   (3.4)
//   quizOrder(quiz, ymd)          -> [token]   (3.4)
//   cadernetaModel({ doc, save, missions, missionSave, routes, game, ymd })   (3.7)
//   points, beamTarget, pickUp, spacingErrors   (3.2, 3.3, 3.9)
import { listAt, dateNum } from './calendar-core.js';

export const PICK_M = 2.5, ACTIVE_M = 400, VISIT_M = 40, PERSON_M = 12, FIND_GAP_M = 30, SACRED_M = 60, ANCHOR_M = 120;
export const RUN_PERSON_M = 8, RUN_SCOOTER_M = 6; // 3.2 run-time spacing
export const SAVE_KEY = 'braga-festas-v1';
export const FINDS_PER_SET = 5;
const MAX_FINDS = 12;
const START_M = 60; // bracara/cidade from the walk start
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAILY_KINDS = ['visit', 'mission', 'word', 'find'];

const isObj = (o) => o != null && typeof o === 'object' && !Array.isArray(o);
const isInt = (n) => Number.isInteger(n);
const dayUTC = (n) => Date.UTC(Math.floor(n / 10000), (Math.floor(n / 100) % 100) - 1, n % 100);
// days since 1970-01-01 of a yyyymmdd (3.6)
export const dayIndex = (ymd) => dayUTC(ymd) / 86400000;

// The Lisbon wall date of an instant: { ymd, weekday (Monday 0) }, as
// lisbonClock (traffic-model.js) gives them. A copy, because traffic-model.js
// imports city.js, and importing it from a festas chunk moves city.js into
// the main entry (+1.6 kB gzip, over the 1 kB budget of spec 11.4).
let dayFmt = null;
const WD = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
export function lisbonDay(date) {
  dayFmt ||= new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit' });
  const p = Object.fromEntries(dayFmt.formatToParts(date).map((x) => [x.type, x.value]));
  return { ymd: +p.year * 10000 + +p.month * 100 + +p.day, weekday: WD[p.weekday] ?? 0 };
}

// metres between [lat, lon] points on the plane of geo.js toMetres, lat0 fixed
export function planeM(a, b, lat0) {
  const dx = (b[1] - a[1]) * Math.cos((lat0 * Math.PI) / 180) * 111320;
  const dz = (b[0] - a[0]) * 110574;
  return Math.hypot(dx, dz);
}

// every line of the doc with its path (4.1 Line)
function docLines(doc) {
  const out = [];
  const add = (path, l) => out.push({ path, l });
  for (const s of doc.sets || []) {
    add(`set ${s?.id}.title`, s?.title);
    for (const f of s?.finds || []) { add(`find ${s?.id}/${f?.id}.word`, f?.word); add(`find ${s?.id}/${f?.id}.sentence`, f?.sentence); }
    for (const c of s?.cards || []) { add(`card ${c?.id}.title`, c?.title); add(`card ${c?.id}.text`, c?.text); }
    if (s?.quiz) {
      add(`quiz ${s.quiz.id}.question`, s.quiz.question);
      for (const o of s.quiz.options || []) add(`quiz ${s.quiz.id}.${o?.token}`, o?.text);
    }
  }
  for (const w of doc.words || []) { add(`word ${w?.id}.word`, w?.word); add(`word ${w?.id}.sentence`, w?.sentence); }
  for (const d of doc.daily || []) add(`daily ${d?.id}.line`, d?.line);
  return out;
}

// Rule 10 (3.5): quiet years. Returns { errors, warnings }.
function quietYears(doc, ctx) {
  const errors = [], warnings = [];
  if (!ctx.calendarYears || !DATE_RE.test(ctx.today || '')) return { errors, warnings };
  const y = +ctx.today.slice(0, 4), m = +ctx.today.slice(5, 7);
  for (const s of doc.sets || []) {
    if (s?.kind !== 'quiet' || !s.calendar_id) continue;
    const years = ctx.calendarYears.get(s.calendar_id) || new Set();
    if (!years.has(y)) {
      if (m >= 2) errors.push(`quiet set ${s.id}: calendar ${s.calendar_id} has no dated entry for ${y}, so all of ${y} is quiet`);
      else warnings.push(`quiet set ${s.id}: calendar ${s.calendar_id} has no dated entry for ${y}; add it before 1 February`);
    }
    if (m === 12 && !years.has(y + 1)) warnings.push(`quiet set ${s.id}: calendar ${s.calendar_id} has no dated entry for ${y + 1}; add it before 1 February ${y + 1}`);
  }
  return { errors, warnings };
}

export function festasWarnings(doc, ctx) {
  if (!isObj(doc)) return [];
  return quietYears(doc, ctx).warnings;
}

export function festasErrors(doc, ctx) {
  const errs = [];
  const err = (s) => errs.push(s);
  if (!isObj(doc)) return ['festas.json is not an object'];
  // 1
  if (doc.v !== 1) err(`v is ${JSON.stringify(doc.v)}, want 1`);
  const rv = doc.review;
  if (!isObj(rv) || !['not-reviewed', 'reviewed'].includes(rv.status)) err('review.status must be not-reviewed or reviewed');
  else if (rv.status === 'reviewed' && (!rv.reviewer || !rv.reviewed_on)) err('review: reviewed needs reviewer and reviewed_on');
  for (const k of ['sources', 'avoid', 'sets', 'words', 'daily']) if (!Array.isArray(doc[k])) { err(`${k} must be an array`); return errs; }

  // 2: ids kebab case, unique per kind
  const uniq = (kind, ids) => {
    const seen = new Set();
    for (const id of ids) {
      if (typeof id !== 'string' || !KEBAB.test(id)) err(`${kind} id ${JSON.stringify(id)} is not kebab case`);
      else if (seen.has(id)) err(`${kind} id ${id} is not unique`);
      seen.add(id);
    }
  };
  uniq('source', doc.sources.map((s) => s?.id));
  uniq('avoid', doc.avoid.map((a) => a?.id));
  uniq('set', doc.sets.map((s) => s?.id));
  uniq('card', doc.sets.flatMap((s) => (s?.cards || []).map((c) => c?.id)));
  uniq('quiz', doc.sets.filter((s) => s?.quiz).map((s) => s.quiz.id));
  uniq('word', doc.words.map((w) => w?.id));
  uniq('daily', doc.daily.map((d) => d?.id));
  const findKeys = new Set();
  for (const s of doc.sets) for (const f of s?.finds || []) {
    if (typeof f?.id !== 'string' || !KEBAB.test(f.id)) { err(`find id ${JSON.stringify(f?.id)} in ${s?.id} is not kebab case`); continue; }
    const key = `${s.id}/${f.id}`;
    if (findKeys.has(key)) err(`find key ${key} is not unique`);
    findKeys.add(key);
  }

  // 3: lines
  for (const { path, l } of docLines(doc)) {
    if (!isObj(l)) { err(`${path}: not a line`); continue; }
    if (typeof l.pt !== 'string' || !l.pt.trim()) err(`${path}: empty pt`);
    if (typeof l.en !== 'string' || !l.en.trim()) err(`${path}: empty en`);
    if (l.ru != null && typeof l.ru !== 'string') err(`${path}: ru is not a string`);
    if (typeof l.reviewed !== 'boolean') err(`${path}: reviewed is not a boolean`);
  }

  // 4: sources
  const sources = new Map(doc.sources.map((s) => [s?.id, s]));
  const cite = (what, id) => {
    const s = sources.get(id);
    if (!s) return err(`${what}: source ${JSON.stringify(id)} is not in sources`);
    if (s.status !== 'V') err(`${what}: source ${id} has status ${s.status}, want V`);
    if (typeof s.url !== 'string' || !s.url.startsWith('https://')) err(`${what}: source ${id} needs an https:// url`);
    if (!DATE_RE.test(s.read_on || '') || !(dateNum(s.read_on) > 0)) err(`${what}: source ${id} needs read_on YYYY-MM-DD`);
    else if (DATE_RE.test(ctx.today || '') && s.read_on > ctx.today) err(`${what}: source ${id} read_on ${s.read_on} is after today ${ctx.today}`);
  };
  for (const s of doc.sets) {
    for (const f of s?.finds || []) cite(`find ${s.id}/${f?.id}`, f?.source);
    for (const c of s?.cards || []) cite(`card ${c?.id}`, c?.source);
    if (s?.quiz) cite(`quiz ${s.quiz.id}`, s.quiz.source);
  }
  for (const w of doc.words) cite(`word ${w?.id}`, w?.source);

  // 5: set shapes
  for (const s of doc.sets) {
    if (s?.kind === 'festive') {
      if (!Array.isArray(s.finds) || s.finds.length !== FINDS_PER_SET) err(`set ${s.id}: a festive set has exactly ${FINDS_PER_SET} finds`);
      const q = s.quiz;
      const tokens = Array.isArray(q?.options) ? q.options.map((o) => o?.token) : [];
      if (!isObj(q) || tokens.length !== 3 || new Set(tokens).size !== 3 || !tokens.every((t) => typeof t === 'string' && KEBAB.test(t))) err(`set ${s.id}: a festive set has one quiz with 3 option tokens`);
      else if (!tokens.includes(q.answer)) err(`quiz ${q.id}: answer ${q.answer} is not an option`);
      else if (tokens[0] === q.answer) err(`quiz ${q.id}: the answer must not be the first option`);
    } else if (s?.kind === 'quiet') {
      if (!Array.isArray(s.finds) || s.finds.length) err(`set ${s.id}: a quiet set has finds: []`);
      if (s.quiz !== null) err(`set ${s.id}: a quiet set has quiz: null`);
      if (!Array.isArray(s.cards) || !s.cards.length) err(`set ${s.id}: a quiet set has at least one card`);
    } else err(`set ${s?.id}: kind must be festive or quiet`);
    if (!isInt(s?.lead_days) || s.lead_days < 0) err(`set ${s?.id}: lead_days must be an integer >= 0`);
  }

  // 6: find points
  const lat0 = ctx.start[0];
  const allFinds = doc.sets.flatMap((s) => (s?.finds || []).map((f) => ({ key: `${s.id}/${f?.id}`, f })));
  if (allFinds.length > MAX_FINDS) err(`${allFinds.length} finds, at most ${MAX_FINDS}`);
  const sacred = [...ctx.landmarks].filter(([, l]) => l.category === 'religious').map(([id, l]) => ({ id, at: [l.lat, l.lon] }));
  for (const a of doc.avoid) sacred.push({ id: `avoid ${a?.id}`, at: a?.at });
  for (const { key, f } of allFinds) {
    const at = f?.at;
    if (!Array.isArray(at) || at.length !== 2 || !at.every(Number.isFinite)) { err(`find ${key}: at must be [lat, lon]`); continue; }
    const an = ctx.landmarks.get(f.anchor);
    if (!an) err(`find ${key}: anchor ${f.anchor} is not a landmark`);
    else {
      const d = planeM(at, [an.lat, an.lon], lat0);
      if (d > ANCHOR_M) err(`find ${key}: ${d.toFixed(1)} m from its anchor ${f.anchor}, at most ${ANCHOR_M}`);
    }
    for (const o of allFinds) {
      if (o.key === key || !Array.isArray(o.f?.at)) continue;
      const d = planeM(at, o.f.at, lat0);
      if (d < FIND_GAP_M) err(`find ${key}: ${d.toFixed(1)} m from find ${o.key}, at least ${FIND_GAP_M}`);
    }
    for (const r of sacred) {
      if (!Array.isArray(r.at)) continue;
      const d = planeM(at, r.at, lat0);
      if (d < SACRED_M) err(`find ${key}: ${d.toFixed(1)} m from ${r.id}, at least ${SACRED_M}`);
    }
    for (const p of ctx.people) {
      const d = planeM(at, p.at, lat0);
      if (d < PERSON_M) err(`find ${key}: ${d.toFixed(1)} m from person ${p.id}, at least ${PERSON_M}`);
    }
    if (key === 'bracara/cidade') {
      const d = planeM(at, ctx.start, lat0);
      if (d > START_M) err(`find ${key}: ${d.toFixed(1)} m from the walk start, at most ${START_M}`);
    }
  }

  // 7: daily
  const wordIds = new Set(doc.words.map((w) => w?.id));
  for (const d of doc.daily) {
    if (!DAILY_KINDS.includes(d?.kind)) { err(`daily ${d?.id}: kind ${JSON.stringify(d?.kind)}`); continue; }
    const ok = d.kind === 'visit' ? ctx.landmarks.has(d.ref)
      : d.kind === 'mission' ? ctx.missionIds.has(d.ref)
        : d.kind === 'word' ? wordIds.has(d.ref) : findKeys.has(d.ref);
    if (!ok) err(`daily ${d.id}: ${d.kind} ref ${JSON.stringify(d.ref)} does not exist`);
    if (d.weekday !== null && !(isInt(d.weekday) && d.weekday >= 0 && d.weekday <= 6)) err(`daily ${d.id}: weekday must be null or 0-6 (Monday 0)`);
    if (d.calendar_id !== null && ctx.calendarIds && !ctx.calendarIds.has(d.calendar_id)) err(`daily ${d.id}: calendar_id ${d.calendar_id} is not in the calendar`);
  }
  // 8: every word has a word daily
  for (const w of doc.words) if (!doc.daily.some((d) => d?.kind === 'word' && d.ref === w?.id)) err(`word ${w?.id}: no daily entry with kind word`);
  // 9: set and word calendar ids
  if (ctx.calendarIds) {
    for (const s of doc.sets) if (s?.calendar_id != null && !ctx.calendarIds.has(s.calendar_id)) err(`set ${s.id}: calendar_id ${s.calendar_id} is not in the calendar`);
    for (const w of doc.words) if (w?.calendar_id != null && !ctx.calendarIds.has(w.calendar_id)) err(`word ${w.id}: calendar_id ${w.calendar_id} is not in the calendar`);
  }
  for (const w of doc.words) if (w?.window_year != null && (!isInt(w.window_year) || w.calendar_id == null)) err(`word ${w.id}: window_year needs an integer year and a calendar_id`);
  // 10
  errs.push(...quietYears(doc, ctx).errors);
  return errs;
}

// ---- the save (5)
export const emptySave = () => ({ v: 1, finds: {}, stamps: {}, quiz: {}, daily: {}, today: null, days: [] });
const isYmd = (n) => isInt(n) && n >= 19000101 && n <= 29991231;

export function readFestasSave(raw) {
  if (raw == null) return { save: emptySave(), bad: null };
  let o;
  try { o = JSON.parse(raw); } catch { return { save: emptySave(), bad: raw }; }
  if (!isObj(o) || o.v !== 1) return { save: emptySave(), bad: raw };
  const save = emptySave();
  if (isObj(o.finds)) for (const [k, v] of Object.entries(o.finds)) if (isYmd(v)) save.finds[k] = v;
  if (isObj(o.daily)) for (const [k, v] of Object.entries(o.daily)) if (isYmd(v)) save.daily[k] = v;
  if (isObj(o.stamps)) for (const [k, v] of Object.entries(o.stamps)) {
    if (!Array.isArray(v)) continue;
    const ys = [...new Set(v.filter(isInt))].sort((a, b) => a - b);
    if (ys.length) save.stamps[k] = ys;
  }
  if (isObj(o.quiz)) for (const [k, v] of Object.entries(o.quiz)) {
    if (!isObj(v)) continue;
    const tries = Array.isArray(v.tries) ? v.tries.filter((t) => typeof t === 'string') : [];
    const stamp = v.stamp === 'gold' || v.stamp === 'plain' ? v.stamp : null;
    save.quiz[k] = { tries, stamp };
  }
  const t = o.today;
  if (isObj(t) && isYmd(t.ymd) && (t.id === null || typeof t.id === 'string') && typeof t.done === 'boolean') save.today = { ymd: t.ymd, id: t.id, done: t.done };
  if (Array.isArray(o.days)) save.days = [...new Set(o.days.filter(isYmd))].slice(-14);
  return { save, bad: null };
}

// ---- windows (3.3, 3.5)
// open: every calendar id with a current entry, keyed to that entry's year.
// quiet: a quiet set's id is current, or its lead days before start cover
// ymd, or it has no dated entry for the year of ymd; also when the calendar
// is missing or empty (fail closed).
export function windowsAt(doc, entries, ymd) {
  const open = new Map();
  if (!Array.isArray(entries) || !entries.length) return { quiet: true, open };
  for (const e of listAt(entries, ymd).current) open.set(e.id, { year: e.year, start: e.start, end: e.end });
  const y = Math.floor(ymd / 10000);
  const day = dayIndex(ymd);
  let quiet = false;
  for (const s of doc?.sets || []) {
    if (s?.kind !== 'quiet' || !s.calendar_id) continue;
    if (open.has(s.calendar_id)) { quiet = true; break; }
    const dated = entries.filter((e) => e?.id === s.calendar_id && e.start && e.end);
    if (!dated.some((e) => e.year === y)) { quiet = true; break; }
    const lead = s.lead_days || 0;
    if (lead && dated.some((e) => { const d0 = dayIndex(dateNum(e.start)); return day < d0 && day >= d0 - lead; })) { quiet = true; break; }
  }
  return { quiet, open };
}

// ---- the set quiz (3.4), as quest-progress submit: one try per token; the
// first right try is gold, a later one plain; null when the quiz is stamped,
// the token was tried, or it is not an option. Changes save in place.
export function stampQuiz(save, quiz, token) {
  if (!quiz || typeof token !== 'string' || !(quiz.options || []).some((o) => o.token === token)) return null;
  const q = (save.quiz[quiz.id] ||= { tries: [], stamp: null });
  if (q.stamp || q.tries.includes(token)) return null;
  q.tries.push(token);
  if (token !== quiz.answer) return 'wrong';
  q.stamp = q.tries.length === 1 ? 'gold' : 'plain';
  return q.stamp;
}

// the option tokens in file order, rotated by dayIndex % 3: fixed for a day
export function quizOrder(quiz, ymd) {
  const tokens = (quiz?.options || []).map((o) => o.token);
  if (!tokens.length) return tokens;
  const k = dayIndex(ymd) % tokens.length;
  return [...tokens.slice(k), ...tokens.slice(0, k)];
}

// ---- the Caderneta (3.7): every save in one model; scores are never summed.
// doc null: festas, traditions and words are null. words holds find keys
// ('<set>/<find>') of found finds, then word ids whose word daily is done.
export function cadernetaModel({ doc, save, missions = [], missionSave = {}, routes = [], game = null, ymd = 0 }) {
  void ymd; // phase 4: week
  const s = save || emptySave();
  const festive = doc ? doc.sets.filter((x) => x.kind === 'festive') : null;
  const festas = festive && festive.map((set) => {
    const finds = set.finds.map((f) => ({ id: f.id, found: Number.isInteger(s.finds[`${set.id}/${f.id}`]) }));
    return { set: set.id, found: finds.filter((f) => f.found).length, stamps: [...(s.stamps[set.id] || [])], quiz: s.quiz[set.quiz?.id]?.stamp ?? null, finds };
  });
  const traditions = doc && doc.sets.flatMap((set) => (set.cards || []).map((c) => ({ set: set.id, id: c.id })));
  let words = null;
  if (doc) {
    words = [];
    for (const set of doc.sets) for (const f of set.finds || []) if (Number.isInteger(s.finds[`${set.id}/${f.id}`])) words.push(`${set.id}/${f.id}`);
    for (const w of doc.words) {
      const met = doc.daily.some((d) => d.kind === 'word' && d.ref === w.id && Number.isInteger(s.daily[d.id]));
      if (met) words.push(w.id);
    }
  }
  const ms = missionSave && typeof missionSave === 'object' ? missionSave : {};
  return {
    festas,
    traditions,
    words,
    week: null,
    missions: missions.map((m) => ({ id: m.id, best: Number.isFinite(ms[m.id]) ? ms[m.id] : null })),
    routes: routes.map((r) => ({ id: r.id, done: r.summary.done, total: r.summary.total, gold: r.summary.gold })),
    azulejo: { found: Object.keys(game?.found && typeof game.found === 'object' ? game.found : {}).length, best: Number.isFinite(game?.best) ? game.best : 0 },
  };
}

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
      const found = Number.isInteger(save.finds[`${set.id}/${f.id}`]);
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
  const count = () => set.finds.filter((f) => Number.isInteger(save.finds[`${set.id}/${f.id}`])).length;
  const before = count();
  const key = `${set.id}/${findId}`;
  let found = false;
  if (!Number.isInteger(save.finds[key])) {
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

// run-time spacing (3.2): pts, people, scooters in metres ({ id?, x, z })
export function spacingErrors(pts, people = [], scooters = []) {
  const out = [];
  for (const p of pts || []) {
    for (const q of people) {
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d < RUN_PERSON_M) out.push(`${p.set}/${p.find}: ${d.toFixed(1)} m from person ${q.id ?? '?'}, at least ${RUN_PERSON_M}`);
    }
    for (const q of scooters) {
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d < RUN_SCOOTER_M) out.push(`${p.set}/${p.find}: ${d.toFixed(1)} m from scooter ${q.id ?? '?'}, at least ${RUN_SCOOTER_M}`);
    }
  }
  return out;
}
