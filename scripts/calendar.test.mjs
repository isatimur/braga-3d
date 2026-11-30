// The calendar of traditions and events: calendar-core.js (crowdAt, listAt,
// calendarErrors, freshnessWarnings) and the demand curves in demand.js.
// The schema of the real file is check-calendar.mjs's job; here the real
// entries only feed the list and crowd cases. Skips them without the file.
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { crowdAt, listAt, calendarErrors, freshnessWarnings, SEASON_KEYS, TIME_KEYS } from '../src/calendar-core.js';
import { pedestrianDemand, CROWD_CURVES } from '../src/demand.js';
import { messages } from '../src/locales/ui.js';

const root = new URL('../', import.meta.url);
const HAS = existsSync(new URL('data/calendar.json', root));
const dataTest = HAS ? nodeTest : (name) => nodeTest(name, { skip: 'no data/calendar.json here' }, () => {});
const test = nodeTest;
const E = HAS ? JSON.parse(readFileSync(new URL('data/calendar.json', root), 'utf8')).entries : [];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const ids = (rows) => rows.map((e) => `${e.id} ${e.year}`);
const src = (p) => readFileSync(new URL(p, root), 'utf8');

// ------------------------------------------------------------ crowdAt
dataTest('crowdAt: the São João night from the real entries', () => {
  assert.equal(crowdAt(E, 20260623, 21), 'festival-night');
  assert.equal(crowdAt(E, 20260622, 21), null);
  assert.equal(crowdAt(E, 20260624, 9), null);
  assert.equal(crowdAt([], 20260623, 21), null);
  assert.equal(crowdAt(E, 20260623, 12), 'festival-night'); // from: in
  assert.equal(crowdAt(E, 20260624, 8), null); // to: out
  assert.equal(crowdAt(E, 20260623, 11 + 59 / 60), null); // 11:59: out
  assert.equal(crowdAt(E, 20260623, 23.999), 'festival-night'); // 23:59: in
});

// ------------------------------------------------------------ listAt, real entries
dataTest('listAt on 20261127: Natal 2026, then Semana Santa 2027, coming soon', () => {
  const l = listAt(E, 20261127);
  assert.deepEqual(ids(l.current), []);
  assert.deepEqual(ids(l.upcoming).slice(0, 2), ['braga-e-natal 2026', 'semana-santa 2027']);
  // one row per id, and no ended 2026 entry anywhere
  const all = [...l.current, ...l.upcoming, ...l.toVerify];
  assert.equal(new Set(all.map((e) => e.id)).size, all.length);
  for (const e of all) if (e.end) assert.ok(Number(e.end.replaceAll('-', '')) >= 20261127, `${e.id} ${e.year} ended`);
  assert.ok(!ids(l.toVerify).includes('braga-e-natal 2027'));
});
dataTest('listAt on 20270105: Braga é Natal 2026 is current, and in no other group', () => {
  const l = listAt(E, 20270105);
  assert.ok(ids(l.current).includes('braga-e-natal 2026'));
  assert.ok(![...l.upcoming, ...l.toVerify].some((e) => e.id === 'braga-e-natal'));
});
dataTest('listAt on 20260625: São João shows only as its 2027 entry', () => {
  const l = listAt(E, 20260625);
  assert.ok(!l.current.some((e) => e.id === 'sao-joao'));
  const sj = [...l.upcoming, ...l.toVerify].filter((e) => e.id === 'sao-joao');
  assert.deepEqual(ids(sj), ['sao-joao 2027']);
});

// ------------------------------------------------------------ listAt, fixtures
const fx = (id, year, start, end, status = 'verified') => ({ id, year, start, end, status, visit: start ? {} : null });
test('listAt fixtures: the two-year horizon, dated beats to-verify, a year-crossing current, the earliest to-verify', () => {
  const a = listAt([fx('a', 2027, '2027-12-31', '2028-01-02'), fx('b', 2028, '2028-01-01', '2028-01-03')], 20261001);
  assert.deepEqual(ids(a.upcoming), ['a 2027']);
  const b = listAt([fx('c', 2027, '2027-05-01', '2027-05-03'), fx('c', 2027, null, null, 'to-verify')], 20261001);
  assert.deepEqual(ids(b.upcoming), ['c 2027']);
  assert.deepEqual(ids(b.toVerify), []);
  const c = listAt([fx('d', 2028, '2028-12-15', '2029-01-10')], 20290105);
  assert.deepEqual(ids(c.current), ['d 2028']);
  const d = listAt([fx('e', 2027, null, null, 'to-verify'), fx('e', 2026, null, null, 'to-verify')], 20261001);
  assert.deepEqual(ids(d.toVerify), ['e 2026']);
  const e = listAt([fx('f', 2026, '2026-03-01', '2026-03-02')], 20261001);
  assert.deepEqual([...e.current, ...e.upcoming, ...e.toVerify], []);
});

// ------------------------------------------------------------ calendarErrors
const CTX = {
  city: 'braga',
  landmarks: new Map([['avenida-central', { lat: 41.5517, lon: -8.4208 }], ['far', { lat: 40, lon: -8.4 }]]),
  bbox: { s: 41.52, w: -8.49, n: 41.575, e: -8.36 },
  seasons: SEASON_KEYS,
  times: TIME_KEYS,
  today: '2026-11-27',
};
const txt = () => ({ pt: 'x', en: 'x', ru: 'x', reviewed: false });
const good = () => ({
  id: 'sao-joao', year: 2026, name: txt(), blurb: txt(), status: 'press',
  start: '2026-06-17', end: '2026-06-24',
  peak: { from: '2026-06-23T12:00', to: '2026-06-24T08:00', basis: 'the feast' },
  place: { landmark: 'avenida-central', heading_deg: 257 },
  visit: { at: '2026-06-23T23:00', season: 'summer', time: 'night' },
  source_url: 'https://example.org/', source_note: 'note', verified_on: '2026-11-27',
});
const doc = (...entries) => ({ city: 'braga', entries });
test('calendarErrors: a valid entry passes', () => {
  assert.deepEqual(calendarErrors(doc(good()), CTX), []);
  const tv = { ...good(), year: 2027, status: 'to-verify', start: null, end: null, visit: null, peak: { from: '2027-06-23T12:00', to: '2027-06-24T08:00', basis: 'a fixed feast day' } };
  assert.deepEqual(calendarErrors(doc(good(), tv), CTX), []);
});
test('calendarErrors: one broken copy per rule gives an error', () => {
  const cases = {
    'duplicate (id, year)': () => doc(good(), good()),
    'bad status': () => doc({ ...good(), status: 'maybe' }),
    'start outside year': () => doc({ ...good(), start: '2025-12-31' }),
    'to-verify with a date': () => doc({ ...good(), status: 'to-verify', visit: null }),
    'visit.at outside start..end': () => doc({ ...good(), visit: { ...good().visit, at: '2026-06-25T10:00' } }),
    'unknown landmark': () => doc({ ...good(), place: { landmark: 'nowhere', heading_deg: 0 } }),
    'landmark outside core_bbox': () => doc({ ...good(), place: { landmark: 'far', heading_deg: 0 } }),
    'place.at more than 300 m away': () => doc({ ...good(), place: { landmark: 'avenida-central', at: [41.556, -8.4208], heading_deg: 0 } }),
    'http:// source': () => doc({ ...good(), source_url: 'http://example.org/' }),
    'verified_on after today': () => doc({ ...good(), verified_on: '2026-11-28' }),
    'wrong city': () => ({ ...doc(good()), city: 'porto' }),
    'not kebab case': () => doc({ ...good(), id: 'Sao_Joao' }),
    'start after end': () => doc({ ...good(), end: '2026-06-01' }),
    'bad date': () => doc({ ...good(), end: '2026-06-31' }),
    'heading out of range': () => doc({ ...good(), place: { landmark: 'avenida-central', heading_deg: 360 } }),
    'bad season': () => doc({ ...good(), visit: { ...good().visit, season: 'autumn' } }),
    'bad time': () => doc({ ...good(), visit: { ...good().visit, time: 'dusk' } }),
    'empty pt name': () => doc({ ...good(), name: { ...txt(), pt: '' } }),
    'reviewed not boolean': () => doc({ ...good(), blurb: { ...txt(), reviewed: 'no' } }),
    'peak from after to': () => doc({ ...good(), peak: { from: '2026-06-24T08:00', to: '2026-06-23T12:00', basis: 'x' } }),
    'peak without basis': () => doc({ ...good(), peak: { ...good().peak, basis: '' } }),
    'unknown key': () => doc({ ...good(), colour: 'red' }),
    'empty source_note': () => doc({ ...good(), source_note: ' ' }),
  };
  for (const [name, make] of Object.entries(cases)) assert.ok(calendarErrors(make(), CTX).length > 0, name);
});

// ------------------------------------------------------------ freshnessWarnings
test('freshnessWarnings: the one rule', () => {
  const soon = { ...good(), id: 'x', year: 2026, start: '2026-12-27', end: '2026-12-28', verified_on: '2026-10-01' };
  assert.equal(freshnessWarnings(doc(soon), '2026-11-27').length, 1); // press, 30 days ahead, old check
  assert.equal(freshnessWarnings(doc({ ...soon, status: 'verified' }), '2026-11-27').length, 0);
  assert.equal(freshnessWarnings(doc({ ...soon, verified_on: '2026-11-20' }), '2026-11-27').length, 0); // fresh check
  // a missing 2027 entry whose 2026 start shifts to 20 days ahead
  const last = { ...good(), id: 'y', year: 2026, start: '2026-01-20', end: '2026-01-22', status: 'verified' };
  const w = freshnessWarnings(doc(last), '2026-12-31');
  assert.equal(w.length, 1);
  assert.match(w[0], /no entry; last year's dates put it in 20 days/);
  // 29 February shifts to 28 February
  const leap = { ...good(), id: 'z', year: 2028, start: '2028-02-29', end: '2028-03-01', status: 'verified' };
  const lw = freshnessWarnings(doc(leap), '2029-02-18');
  assert.equal(lw.length, 1);
  assert.match(lw[0], /in 10 days/);
});
dataTest('freshnessWarnings: the real file has none on 2026-11-30, the day it was checked', () => {
  assert.deepEqual(freshnessWarnings({ entries: E }, '2026-11-30'), []);
});

// ------------------------------------------------------------ demand.js
test('demand: the moved curves', () => {
  near(pedestrianDemand(21, false, null), 0.73);
  const c = CROWD_CURVES['festival-night'];
  assert.equal(c.length, 24);
  assert.equal(c[0], 1.25);
  assert.equal(c[23], 1.42);
});
test('demand: a crowd name selects its curve', () => {
  near(pedestrianDemand(21, false, 'festival-night'), 1.475);
  near(pedestrianDemand(21, false, 'no-such-curve'), 0.73);
});

// ------------------------------------------------------------ source text
test('SEASON_KEYS and TIME_KEYS equal the source arrays', () => {
  const arr = (text, name) => JSON.parse(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`).exec(text)[1].replaceAll("'", '"'));
  assert.deepEqual(SEASON_KEYS, arr(src('src/seasons.js'), 'SEASONS'));
  assert.deepEqual(TIME_KEYS, arr(src('src/scene.js'), 'TIMES'));
});
test('the calendar strings (spec 4.4) have pt and en', () => {
  const keys = ['В городе', 'Праздники и события: {city}', 'Сейчас', 'Скоро', 'Даты уточняются', 'К списку', 'Закрыть', 'Перенестись туда',
    'Сцена показывает день события: {date}. Выход из прогулки вернёт сегодня.', 'Источник: {source}, проверено {date}',
    'Дата ещё не подтверждена на официальном сайте', 'Текст ещё не проверен носителем языка'];
  for (const k of keys) {
    const m = messages[k];
    assert.ok(Array.isArray(m) && m[0]?.trim() && m[1]?.trim(), `no pt / en for ${k}`);
    for (const ph of ['{city}', '{date}', '{source}']) if (k.includes(ph)) assert.ok(m[0].includes(ph) && m[1].includes(ph), `${k}: ${ph} missing in a translation`);
  }
});
test('source scan: people.js holds no festival date', () => {
  assert.ok(!/623|624/.test(src('src/people.js')));
});
test('source scan: demand.js holds no festival date; the engine imports no calendar', () => {
  assert.ok(!/623|624/.test(src('src/demand.js')));
  for (const f of ['src/streetscape.js', 'src/life.js']) {
    const imports = src(f).split('\n').filter((l) => /^\s*import\b|\bimport\(/.test(l));
    assert.ok(!imports.some((l) => /calendar/.test(l)), `${f} imports a calendar module`);
  }
});
