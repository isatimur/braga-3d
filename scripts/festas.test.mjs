// Unit tests for the festas rules (docs/specs/play-mobile-v2.md 11.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { festasErrors, festasWarnings, readFestasSave, windowsAt, planeM, stampQuiz, quizOrder, cadernetaModel, lisbonDay, spacingErrors, weekDays } from '../src/festas-core.js';
import { points, beamTarget, pickUp, dailyFor, markDaily } from '../src/festas-walk.js';
import { PEOPLE, MISSIONS } from '../src/street-missions-data.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const DOC = read('data/festas.json');
const CAL = read('data/calendar.json');
const LANDMARKS = read('data/landmarks.json');
const START = read('cities/braga.json').walk_districts[0].start;
const clone = (o) => JSON.parse(JSON.stringify(o));

function calCtx(entries) {
  const calendarIds = new Set(entries.map((e) => e.id));
  const calendarYears = new Map();
  for (const e of entries) {
    if (!e.start) continue;
    if (!calendarYears.has(e.id)) calendarYears.set(e.id, new Set());
    calendarYears.get(e.id).add(e.year);
  }
  return { calendarIds, calendarYears };
}
const latestReadOn = DOC.sources.map((s) => s.read_on).sort().at(-1);
const ctx = (over = {}) => ({
  landmarks: new Map(LANDMARKS.map((l) => [l.id, { lat: l.lat, lon: l.lon, category: l.category }])),
  people: PEOPLE.map((p) => ({ id: p.id, at: p.at })),
  missionIds: new Set(MISSIONS.map((m) => m.id)),
  start: START,
  ...calCtx(CAL.entries),
  today: latestReadOn,
  ...over,
});
// a point d metres east of p on the plane of festasErrors
const east = (p, d) => [p[0], p[1] + d / (Math.cos((START[0] * Math.PI) / 180) * 111320)];
const north = (p, d) => [p[0] + d / 110574, p[1]];
const find = (doc, key) => { const [s, f] = key.split('/'); return doc.sets.find((x) => x.id === s).finds.find((x) => x.id === f); };
const has = (errs, re) => errs.some((e) => re.test(e));

// ---- festasErrors
test('festasErrors: the real file and the real calendar give no error and no warning', () => {
  assert.deepEqual(festasErrors(DOC, ctx()), []);
  assert.deepEqual(festasWarnings(DOC, ctx()), []);
});
test('festasErrors: the content counts of section 9', () => {
  assert.equal(DOC.sets.length, 4);
  assert.equal(DOC.sets.flatMap((s) => s.finds).length, 10);
  assert.equal(DOC.words.length, 6);
  assert.equal(DOC.daily.length, 19);
  assert.equal(DOC.sources.length, 15);
  assert.equal(DOC.daily.find((d) => d.id === 'word-feira').weekday, 1);
});
test('festasErrors: a P source fails', () => {
  const d = clone(DOC);
  d.sources.find((s) => s.id === 'wiki-fonte').status = 'P';
  assert.ok(has(festasErrors(d, ctx()), /find bracara\/fonte: source wiki-fonte has status P/));
});
test('festasErrors: a source read after today fails', () => {
  assert.ok(has(festasErrors(DOC, ctx({ today: '2026-11-29' })), /read_on 2026-11-30 is after today/));
});
test('festasErrors: a find 59 m from a religious landmark fails', () => {
  const d = clone(DOC);
  const se = LANDMARKS.find((l) => l.id === 'congregados');
  const f = find(d, 'sao-joao/alho-porro');
  f.at = east([se.lat, se.lon], 59);
  assert.ok(has(festasErrors(d, ctx()), /alho-porro: 59\.0 m from congregados/));
});
test('festasErrors: a find within 60 m of an avoid point fails', () => {
  const d = clone(DOC);
  d.avoid[0].at = north(find(d, 'sao-joao/farnel').at, 50);
  assert.ok(has(festasErrors(d, ctx()), /farnel: 50\.0 m from avoid capela-sao-joao-ponte/));
});
test('festasErrors: a find 11 m from a person fails', () => {
  const d = clone(DOC);
  const p = PEOPLE.find((x) => x.id === 'taxista');
  find(d, 'sao-joao/martelinho').at = north(p.at, 11);
  assert.ok(has(festasErrors(d, ctx()), /martelinho: 11\.0 m from person taxista/));
});
test('festasErrors: a find 29 m from another find fails', () => {
  const d = clone(DOC);
  find(d, 'bracara/miliario').at = north(find(d, 'sao-joao/alho-porro').at, 29);
  assert.ok(has(festasErrors(d, ctx()), /miliario: 29\.0 m from find sao-joao\/alho-porro/));
});
test('festasErrors: cidade 61 m from the walk start fails', () => {
  const d = clone(DOC);
  find(d, 'bracara/cidade').at = east(START, -61);
  assert.ok(has(festasErrors(d, ctx()), /bracara\/cidade: 61\.0 m from the walk start/));
});
test('festasErrors: a find over 120 m from its anchor fails', () => {
  const d = clone(DOC);
  const a = LANDMARKS.find((l) => l.id === 'fonte-idolo');
  find(d, 'bracara/fonte').at = north([a.lat, a.lon], 125);
  assert.ok(has(festasErrors(d, ctx()), /bracara\/fonte: 125\.0 m from its anchor/));
});
test('festasErrors: a word without a daily fails', () => {
  const d = clone(DOC);
  d.daily = d.daily.filter((x) => x.id !== 'word-elevador');
  assert.ok(has(festasErrors(d, ctx()), /word elevador: no daily entry/));
});
test('festasErrors: weekday 7 fails', () => {
  const d = clone(DOC);
  d.daily.find((x) => x.id === 'word-feira').weekday = 7;
  assert.ok(has(festasErrors(d, ctx()), /daily word-feira: weekday/));
});
test('festasErrors: an unknown mission ref fails', () => {
  const d = clone(DOC);
  d.daily.find((x) => x.id === 'mission-chave').ref = 'galao';
  assert.ok(has(festasErrors(d, ctx()), /daily mission-chave: mission ref "galao"/));
});
test('festasErrors: shape rules (answer first, quiet set with finds, empty en, unknown calendar id)', () => {
  const d = clone(DOC);
  const q = d.sets[0].quiz;
  q.options.unshift(q.options.splice(1, 1)[0]);
  d.sets[2].finds = [clone(DOC.sets[0].finds[0])];
  d.words[0].word.en = '';
  d.sets[1].calendar_id = 'no-such';
  const e = festasErrors(d, ctx());
  assert.ok(has(e, /quiz sao-joao-noite: the answer must not be the first/));
  assert.ok(has(e, /set semana-santa: a quiet set has finds/));
  assert.ok(has(e, /word feira\.word: empty en/));
  assert.ok(has(e, /set bracara: calendar_id no-such/));
});
test('festasErrors: calendar ids are skipped when the calendar is missing', () => {
  assert.deepEqual(festasErrors(DOC, ctx({ calendarIds: null, calendarYears: null })), []);
});

// ---- rule 10
test('rule 10: a calendar with semana-santa 2026 only', () => {
  const only = CAL.entries.filter((e) => e.id !== 'semana-santa' || e.year === 2026);
  const c = (today) => ctx({ ...calCtx(only), today });
  assert.deepEqual(festasErrors(DOC, c('2026-11-30')), []);
  assert.deepEqual(festasWarnings(DOC, c('2026-11-30')), []);
  assert.equal(festasWarnings(DOC, c('2026-12-01')).length, 1);
  assert.match(festasWarnings(DOC, c('2026-12-01'))[0], /2027/);
  assert.deepEqual(festasErrors(DOC, c('2026-12-01')), []);
  assert.equal(festasWarnings(DOC, c('2027-01-15')).length, 1);
  assert.match(festasWarnings(DOC, c('2027-01-15'))[0], /2027/);
  assert.deepEqual(festasErrors(DOC, c('2027-01-15')), []);
  const e = festasErrors(DOC, c('2027-02-01'));
  assert.equal(e.length, 1);
  assert.match(e[0], /no dated entry for 2027/);
});

// ---- readFestasSave
test('readFestasSave: bad JSON and v 2 keep the raw string', () => {
  for (const raw of ['{not json', '{"v":2}', '[]']) {
    const r = readFestasSave(raw);
    assert.equal(r.bad, raw);
    assert.deepEqual(r.save.finds, {});
  }
  assert.equal(readFestasSave(null).bad, null);
});
test('readFestasSave: a good save and field cleaning', () => {
  const raw = JSON.stringify({
    v: 1, extra: 1,
    finds: { 'sao-joao/alho-porro': 20261130, bad: '20261130', x: 1.5 },
    stamps: { 'sao-joao': [2027, 2026, 2026, 'x'], bracara: 'no' },
    quiz: { 'sao-joao-noite': { tries: ['dezembro', 3, 'junho'], stamp: 'plain' }, q2: { tries: 'x', stamp: 'silver' } },
    daily: { 'word-feira': 20261013, w: null },
    today: { ymd: 20261201, id: 'word-feira', done: true },
    days: [20261130, 20261130, 'x', ...Array.from({ length: 20 }, (_, i) => 20261101 + i)],
  });
  const { save, bad } = readFestasSave(raw);
  assert.equal(bad, null);
  assert.deepEqual(save.finds, { 'sao-joao/alho-porro': 20261130 });
  assert.deepEqual(save.stamps, { 'sao-joao': [2026, 2027] });
  assert.deepEqual(save.quiz, { 'sao-joao-noite': { tries: ['dezembro', 'junho'], stamp: 'plain' }, q2: { tries: [], stamp: null } });
  assert.deepEqual(save.daily, { 'word-feira': 20261013 });
  assert.deepEqual(save.today, { ymd: 20261201, id: 'word-feira', done: true });
  assert.equal(save.days.length, 14);
  assert.equal(new Set(save.days).size, 14);
  assert.ok(!('extra' in save));
  assert.equal(readFestasSave(JSON.stringify({ v: 1, today: { ymd: 20261201, id: 3, done: true } })).save.today, null);
});

// ---- windowsAt
const E = (id, year, start, end) => ({ id, year, status: 'verified', start, end });
const FIX = [
  E('sao-joao', 2026, '2026-06-17', '2026-06-24'),
  E('semana-santa', 2026, '2026-03-29', '2026-04-05'),
  E('semana-santa', 2027, '2027-03-21', '2027-03-28'),
  E('braga-e-natal', 2026, '2026-12-01', '2027-01-10'),
];
test('windowsAt: open windows and quiet days', () => {
  let w = windowsAt(DOC, FIX, 20260620);
  assert.equal(w.quiet, false);
  assert.equal(w.open.get('sao-joao').year, 2026);
  w = windowsAt(DOC, FIX.filter((e) => !(e.id === 'semana-santa' && e.year === 2026)), 20260620);
  assert.equal(w.quiet, true);
  assert.ok(w.open.has('sao-joao'));
  assert.equal(windowsAt(DOC, FIX, 20270320).quiet, true); // the lead day
  assert.equal(windowsAt(DOC, FIX, 20270319).quiet, false);
  assert.equal(windowsAt(DOC, FIX, 20270321).quiet, true);
  assert.equal(windowsAt(DOC, null, 20260620).quiet, true);
  assert.equal(windowsAt(DOC, [], 20260620).quiet, true);
  assert.equal(windowsAt(DOC, FIX, 20280601).quiet, true); // no 2028 entry
  assert.equal(windowsAt(DOC, FIX, 20270105).open.get('braga-e-natal').year, 2026);
});
test('windowsAt: the real calendar on the probe date is not quiet and opens nothing festive', () => {
  const w = windowsAt(DOC, CAL.entries, 20260513);
  assert.equal(w.quiet, false);
  assert.ok(!w.open.has('braga-romana') && !w.open.has('sao-joao'));
});

test('planeM: the toMetres plane', () => {
  assert.ok(Math.abs(planeM(START, north(START, 100), START[0]) - 100) < 1e-6);
});

// ---- phase 2: the store (plain node, a stub localStorage and fetch)
function stubStorage({ throws = false } = {}) {
  const m = new Map();
  return {
    m,
    getItem: (k) => { if (throws) throw new Error('blocked'); return m.has(k) ? m.get(k) : null; },
    setItem: (k, v) => { if (throws) throw new Error('blocked'); m.set(k, String(v)); },
  };
}
test('festas-store: update returns the result and a later read sees the change', async () => {
  const { store, resetStore } = await import('../src/festas-store.js');
  resetStore();
  const ls = stubStorage();
  globalThis.localStorage = ls;
  const r = store.update((s) => { s.finds['bracara/cidade'] = 20261014; return 'yes'; });
  assert.equal(r, 'yes');
  assert.equal(store.read().finds['bracara/cidade'], 20261014);
  assert.equal(JSON.parse(ls.m.get('braga-festas-v1')).finds['bracara/cidade'], 20261014);
  // a bad save is copied once to -bad, and reads as empty
  ls.m.set('braga-festas-v1', '{oops');
  assert.deepEqual(store.read().finds, {});
  assert.equal(ls.m.get('braga-festas-v1-bad'), '{oops');
  ls.m.set('braga-festas-v1', '{oops2');
  store.read();
  assert.equal(ls.m.get('braga-festas-v1-bad'), '{oops'); // once per page load
  delete globalThis.localStorage;
});
test('festas-store: blocked storage keeps one memory copy', async () => {
  const { store, resetStore } = await import('../src/festas-store.js');
  resetStore();
  globalThis.localStorage = stubStorage({ throws: true });
  store.update((s) => { s.stamps['sao-joao'] = [2026]; });
  assert.deepEqual(store.read().stamps['sao-joao'], [2026]);
  store.update((s) => { s.quiz.q = { tries: ['a'], stamp: null }; });
  assert.deepEqual(store.read().stamps['sao-joao'], [2026]);
  assert.deepEqual(store.read().quiz.q.tries, ['a']);
  delete globalThis.localStorage;
  resetStore();
});
test('festas-store: loadFestasDoc follows the learn gate', async () => {
  const { loadFestasDoc } = await import('../src/festas-store.js');
  const realFetch = globalThis.fetch;
  const info = console.info;
  const said = [];
  console.info = (m) => said.push(m);
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => DOC });
    const none = await loadFestasDoc({ url: 'x', dev: false, host: 'example.com', params: new URLSearchParams('') });
    assert.deepEqual(none, { doc: null, mark: false });
    assert.ok(said.includes('[braga] festas: not reviewed'));
    const open = await loadFestasDoc({ url: 'x', dev: false, host: 'example.com', params: new URLSearchParams('unreviewed=1') });
    assert.equal(open.mark, true);
    assert.equal(open.doc.v, 1);
    const reviewed = await loadFestasDoc({ url: 'x', dev: false, host: 'example.com', params: new URLSearchParams('') });
    assert.equal(reviewed.doc, null);
    const cityOpen = await loadFestasDoc({ url: 'x', dev: false, host: 'example.com', params: new URLSearchParams(''), open: true });
    assert.equal(cityOpen.mark, true);
    assert.equal(cityOpen.doc.v, 1);
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ ...DOC, review: { status: 'reviewed', reviewer: 'r', reviewed_on: '2026-12-01' } }) });
    assert.equal((await loadFestasDoc({ url: 'x', dev: false, host: 'example.com', params: new URLSearchParams('') })).mark, false);
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    assert.deepEqual(await loadFestasDoc({ url: 'x', dev: true, host: 'localhost', params: new URLSearchParams('') }), { doc: null, mark: false });
    globalThis.fetch = async () => ({ ok: true, json: async () => { throw new SyntaxError('not JSON'); } });
    assert.deepEqual(await loadFestasDoc({ url: 'x', dev: true, host: 'localhost', params: new URLSearchParams('') }), { doc: null, mark: false });
  } finally {
    globalThis.fetch = realFetch;
    console.info = info;
  }
});
test('festas-store: imports only pure modules', () => {
  const src = readFileSync(new URL('src/festas-store.js', root), 'utf8');
  assert.deepEqual([...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]).sort(), ['./festas-core.js', './learn-core.js']);
  assert.ok(!src.includes('import.meta'));
});

// ---- phase 2: the quiz
const QUIZ = DOC.sets.find((s) => s.id === 'bracara').quiz;
test('stampQuiz: gold, wrong then plain, a repeat token null, after the stamp null', () => {
  let s = readFestasSave(null).save;
  assert.equal(stampQuiz(s, QUIZ, 'fim-seculo-i-ac'), 'gold');
  assert.equal(stampQuiz(s, QUIZ, 'seculo-xv'), null);
  s = readFestasSave(null).save;
  assert.equal(stampQuiz(s, QUIZ, 'seculo-xv'), 'wrong');
  assert.equal(stampQuiz(s, QUIZ, 'seculo-xv'), null);
  assert.equal(stampQuiz(s, QUIZ, 'not-an-option'), null);
  assert.equal(stampQuiz(s, QUIZ, 'fim-seculo-i-ac'), 'plain');
  assert.deepEqual(s.quiz['bracara-fundacao'], { tries: ['seculo-xv', 'fim-seculo-i-ac'], stamp: 'plain' });
  assert.equal(stampQuiz(s, QUIZ, 'seculo-xix'), null);
});
test('quizOrder: fixed for a day; three days put the answer at three places', () => {
  assert.deepEqual(quizOrder(QUIZ, 20261014), quizOrder(QUIZ, 20261014));
  const at = [20261013, 20261014, 20261015].map((d) => quizOrder(QUIZ, d).indexOf(QUIZ.answer));
  assert.equal(new Set(at).size, 3);
  for (const set of DOC.sets.filter((x) => x.quiz)) assert.notEqual(set.quiz.options[0].token, set.quiz.answer);
});

test('lisbonDay: the Lisbon wall date, Monday 0', () => {
  assert.deepEqual(lisbonDay(new Date('2026-10-13T12:00:00+01:00')), { ymd: 20261013, weekday: 1 });
  assert.deepEqual(lisbonDay(new Date('2026-06-23T23:30:00Z')), { ymd: 20260624, weekday: 2 }); // 00:30 in Lisbon (WEST)
  assert.deepEqual(lisbonDay(new Date('2027-03-20T22:00:00Z')), { ymd: 20270320, weekday: 5 });
});

// ---- phase 2: the Caderneta model
test('cadernetaModel: no doc gives null doc fields; counts equal the saves; nothing summed', () => {
  const routes = [{ id: 'two-thousand-years', summary: { done: 1, total: 5, gold: 1 } }, { id: 'old-town-on-foot', summary: { done: 0, total: 5, gold: 0 } }];
  const game = { found: { a: 1, b: 1 }, best: 900, score: 10 };
  const bare = cadernetaModel({ doc: null, save: null, missions: MISSIONS, missionSave: { pasteis: 450 }, routes, game, ymd: 20261014 });
  assert.equal(bare.festas, null);
  assert.equal(bare.traditions, null);
  assert.equal(bare.words, null);
  assert.equal(bare.week, null);
  assert.deepEqual(bare.missions.map((m) => m.best), [450, null, null, null]);
  assert.deepEqual(bare.routes[0], { id: 'two-thousand-years', done: 1, total: 5, gold: 1 });
  assert.deepEqual(bare.azulejo, { found: 2, best: 900 });
  assert.ok(!('total' in bare) && !('points' in bare));
  const s = readFestasSave(JSON.stringify({ v: 1, finds: { 'bracara/cidade': 20261014, 'bracara/fonte': 20261014 }, stamps: { bracara: [2026] }, quiz: { 'bracara-fundacao': { tries: ['x'], stamp: 'plain' } }, daily: { 'word-feira': 20261013, 'visit-termas': 20261012 } })).save;
  const m = cadernetaModel({ doc: DOC, save: s, missions: MISSIONS, missionSave: {}, routes: [], game: null, ymd: 20261014 });
  assert.deepEqual(m.festas.map((f) => [f.set, f.found]), [['sao-joao', 0], ['bracara', 2]]);
  assert.deepEqual(m.festas[1].stamps, [2026]);
  assert.equal(m.festas[1].quiz, 'plain');
  assert.equal(m.festas[1].finds.find((f) => f.id === 'cidade').found, true);
  assert.deepEqual(m.traditions.map((x) => x.id), ['rei-david', 'cascatas', 'enterro', 'ecce-homo', 'bom-jesus', 'sameiro']);
  assert.deepEqual(m.words, ['bracara/cidade', 'bracara/fonte', 'feira']);
  assert.deepEqual(m.azulejo, { found: 0, best: 0 });
  assert.deepEqual(m.week, { today: null, days: 0 });
});
test('cadernetaModel: week (phase 4); a stale today gives week.today null', () => {
  const s = readFestasSave(JSON.stringify({ v: 1, today: { ymd: 20261013, id: 'word-feira', done: true }, days: [20261011, 20261012, 20261013] })).save;
  assert.deepEqual(cadernetaModel({ doc: DOC, save: s, ymd: 20261013 }).week, { today: { id: 'word-feira', done: true }, days: 2 });
  assert.deepEqual(cadernetaModel({ doc: DOC, save: s, ymd: 20261014 }).week, { today: null, days: 2 });
  assert.deepEqual(cadernetaModel({ doc: DOC, save: s, ymd: 20261019 }).week, { today: null, days: 0 });
});

// ---- phase 4: dailyFor, markDaily, weekDays
const NOWIN = { quiet: false, open: new Map() };
const winOf = (ymd) => windowsAt(DOC, CAL.entries || CAL, ymd);
test('dailyFor: Tuesday 20261013 gives word-feira; same input, same output; the save is unchanged', () => {
  const s = readFestasSave(null).save;
  const before = JSON.stringify(s);
  const a = dailyFor(DOC, s, { ymd: 20261013, weekday: 1, win: winOf(20261013), play: false });
  const b = dailyFor(DOC, s, { ymd: 20261013, weekday: 1, win: winOf(20261013), play: false });
  assert.equal(a.id, 'word-feira');
  assert.equal(b, a);
  assert.equal(JSON.stringify(s), before);
});
test('dailyFor: the stored today is reused after its ref is found', () => {
  const s = readFestasSave(null).save;
  s.today = { ymd: 20261014, id: 'find-cidade', done: false };
  s.finds['bracara/cidade'] = 20261014;
  assert.equal(dailyFor(DOC, s, { ymd: 20261014, weekday: 2, win: NOWIN, play: false }).id, 'find-cidade');
  s.today = { ymd: 20261014, id: null, done: false };
  assert.equal(dailyFor(DOC, s, { ymd: 20261014, weekday: 2, win: NOWIN, play: false }), null);
});
test('dailyFor: find skipped when quiet or found; mission skipped off /play; pool by dayIndex', () => {
  const only = (kinds) => ({ ...DOC, daily: DOC.daily.filter((d) => kinds.includes(d.kind) && !d.calendar_id && d.weekday == null) });
  const s = readFestasSave(null).save;
  const fdoc = only(['find']);
  assert.equal(dailyFor(fdoc, s, { ymd: 20261014, weekday: 2, win: { quiet: true, open: new Map() } }), null);
  assert.ok(['find-cidade', 'find-fonte'].includes(dailyFor(fdoc, s, { ymd: 20261014, weekday: 2, win: NOWIN }).id));
  s.finds['bracara/cidade'] = 20261001;
  for (const ymd of [20261014, 20261015]) assert.equal(dailyFor(fdoc, s, { ymd, weekday: 2, win: NOWIN }).id, 'find-fonte');
  const mdoc = only(['mission']);
  assert.equal(dailyFor(mdoc, s, { ymd: 20261014, weekday: 2, win: NOWIN, play: false }), null);
  assert.equal(dailyFor(mdoc, s, { ymd: 20261014, weekday: 2, win: NOWIN, play: true }).kind, 'mission');
  // the pool walks in file order by day
  const vdoc = only(['visit']);
  const ids = [20261014, 20261015, 20261016].map((ymd) => dailyFor(vdoc, s, { ymd, weekday: 2, win: NOWIN }).id);
  assert.equal(new Set(ids).size, 3);
});
test('dailyFor: a seasonal entry once per window; a window_year 2026 word skipped in a 2027 window', () => {
  const natal = (year) => ({ quiet: false, open: new Map([['braga-e-natal', { year, start: `${year}-11-28`, end: `${year + 1}-01-06` }]]) });
  const s = readFestasSave(null).save;
  assert.equal(dailyFor(DOC, s, { ymd: 20261203, weekday: 3, win: natal(2026) }).id, 'word-bolo-rei');
  s.daily['word-bolo-rei'] = 20261203;
  assert.equal(dailyFor(DOC, s, { ymd: 20261204, weekday: 4, win: natal(2026) }).id, 'word-luzes');
  s.daily['word-luzes'] = 20261204;
  assert.equal(dailyFor(DOC, s, { ymd: 20261205, weekday: 5, win: natal(2026) }).calendar_id, null);
  const s2 = readFestasSave(null).save;
  assert.equal(dailyFor(DOC, s2, { ymd: 20271203, weekday: 4, win: natal(2027) }).calendar_id, null);
  // seasonal from the São João window: the find entries, unless found
  const sj = { quiet: false, open: new Map([['sao-joao', { year: 2026, start: '2026-06-01', end: '2026-06-24' }]]) };
  assert.equal(dailyFor(DOC, s2, { ymd: 20260620, weekday: 5, win: sj }).id, 'find-alho-porro');
});
test('markDaily: true once, then false; writes daily, today.done and days; days unique, last 14', () => {
  const s = readFestasSave(null).save;
  assert.equal(markDaily(s, 20261013), false); // no today
  s.today = { ymd: 20261013, id: 'word-feira', done: false };
  assert.equal(markDaily(s, 20261014), false); // another day
  assert.equal(markDaily(s, 20261013), true);
  assert.equal(markDaily(s, 20261013), false);
  assert.equal(s.daily['word-feira'], 20261013);
  assert.equal(s.today.done, true);
  assert.deepEqual(s.days, [20261013]);
  s.days = Array.from({ length: 14 }, (_, i) => 20261001 + i); // 1..14 October
  s.today = { ymd: 20261014, id: 'visit-termas', done: false };
  assert.equal(markDaily(s, 20261014), true);
  assert.equal(s.days.length, 14);
  s.today = { ymd: 20261015, id: 'visit-termas', done: false };
  assert.equal(markDaily(s, 20261015), true);
  assert.equal(s.days.length, 14);
  assert.equal(s.days[0], 20261002);
  assert.equal(s.days.at(-1), 20261015);
  assert.equal(new Set(s.days).size, 14);
});
test('weekDays: Sunday and the next Monday split the weeks', () => {
  const s = { days: [20261012, 20261014, 20261018, 20261019] }; // Mon, Wed, Sun, next Mon
  assert.equal(weekDays(s, 20261018), 3);
  assert.equal(weekDays(s, 20261012), 3);
  assert.equal(weekDays(s, 20261019), 1);
  assert.equal(weekDays(s, 20261025), 1);
  assert.equal(weekDays(s, 20261011), 0);
});

// ---- phase 3: points, beamTarget, pickUp, spacingErrors
const SJ = DOC.sets.find((s) => s.id === 'sao-joao');
const BR = DOC.sets.find((s) => s.id === 'bracara');
const openSJ = { quiet: false, open: new Map([['sao-joao', { year: 2026 }]]) };
const none = { quiet: false, open: new Map() };
// a flat plane: metres from START
const xyFlat = (lat, lon) => ({ x: (lon - START[1]) * Math.cos((START[0] * Math.PI) / 180) * 111320, z: (lat - START[0]) * 110574 });
test('points: tokens of unfound finds, stamp points of an open unstamped set, nothing while quiet', () => {
  const s = readFestasSave(null).save;
  s.finds['bracara/cidade'] = 20261014;
  let pts = points(DOC, s, none, xyFlat);
  assert.equal(pts.length, 9);
  assert.ok(pts.every((p) => p.kind === 'pick'));
  assert.ok(!pts.some((p) => p.find === 'cidade'));
  for (const f of SJ.finds) s.finds[`sao-joao/${f.id}`] = 20250623;
  pts = points(DOC, s, openSJ, xyFlat);
  assert.equal(pts.filter((p) => p.set === 'sao-joao' && p.kind === 'stamp').length, 5);
  s.stamps['sao-joao'] = [2026];
  assert.equal(points(DOC, s, openSJ, xyFlat).filter((p) => p.set === 'sao-joao').length, 0);
  assert.deepEqual(points(DOC, s, { quiet: true, open: new Map() }, xyFlat), []);
});
test('beamTarget: a nearer stamp point beats a token; nothing beyond 400 m; a tie keeps doc order', () => {
  const pts = [{ set: 'a', find: '1', x: 50, z: 0, kind: 'pick' }, { set: 'b', find: '2', x: 20, z: 0, kind: 'stamp' }, { set: 'b', find: '3', x: -20, z: 0, kind: 'stamp' }];
  assert.equal(beamTarget(pts, { x: 0, z: 0 }).find, '2');
  assert.equal(beamTarget([{ set: 'a', find: 'x', x: 401, z: 0 }], { x: 0, z: 0 }), null);
  assert.equal(beamTarget([{ set: 'a', find: 'x', x: 400, z: 0 }], { x: 0, z: 0 }).find, 'x');
  assert.equal(beamTarget([pts[1], pts[2]], { x: 0, z: 0 }).find, '2');
  assert.equal(beamTarget([pts[2], pts[1]], { x: 0, z: 0 }).find, '3');
});
test('pickUp: new find, a repeat keeps the date, the year once, find and stamp together, quiet, complete', () => {
  const s = readFestasSave(null).save;
  assert.deepEqual(pickUp(s, BR, 'cidade', 20261014, none), { found: true, stamped: false, complete: false });
  assert.deepEqual(pickUp(s, BR, 'cidade', 20261015, none), { found: false, stamped: false, complete: false });
  assert.equal(s.finds['bracara/cidade'], 20261014);
  assert.deepEqual(pickUp(s, SJ, 'farnel', 20260620, openSJ), { found: true, stamped: true, complete: false });
  assert.deepEqual(s.stamps['sao-joao'], [2026]);
  assert.deepEqual(pickUp(s, SJ, 'rusga', 20260620, openSJ), { found: true, stamped: false, complete: false });
  assert.deepEqual(s.stamps['sao-joao'], [2026]);
  assert.deepEqual(pickUp(s, SJ, 'farnel', 20260620, { quiet: true, open: openSJ.open }), { found: false, stamped: false, complete: false });
  assert.deepEqual(pickUp(s, SJ, 'nope', 20260620, openSJ), { found: false, stamped: false, complete: false });
  const t = readFestasSave(null).save;
  const res = BR.finds.map((f) => pickUp(t, BR, f.id, 20261014, none));
  assert.deepEqual(res.map((r) => r.complete), [false, false, false, false, true]);
  // a repeat at a found point in a later window adds only the year
  const u = readFestasSave(null).save;
  u.finds['sao-joao/farnel'] = 20250623;
  assert.deepEqual(pickUp(u, SJ, 'farnel', 20260620, openSJ), { found: false, stamped: true, complete: false });
  assert.equal(u.finds['sao-joao/farnel'], 20250623);
});
test('spacingErrors: a person at 7.9 m fails, 8 m passes; a scooter at 5.9 m fails, 6 m passes', () => {
  const p = [{ set: 's', find: 'f', x: 0, z: 0 }];
  assert.equal(spacingErrors(p, [{ id: 'a', x: 7.9, z: 0 }], []).length, 1);
  assert.equal(spacingErrors(p, [{ id: 'a', x: 8, z: 0 }], []).length, 0);
  assert.equal(spacingErrors(p, [], [{ id: 'b', x: 0, z: 5.9 }]).length, 1);
  assert.equal(spacingErrors(p, [], [{ id: 'b', x: 0, z: 6 }]).length, 0);
});
