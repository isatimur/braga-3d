// The pure rules of the seasonal dressing (src/dressing-core.js,
// docs/specs/play-mobile-v3.md, Part `dress`, Phase 1 unit tests).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shapeHit } from '../src/walk-collide.js';
import { footprintPoints, levelBase, SITE_NEAR_M, SITE_FAR_M, SWAP_M, addDays, setsAt, dayOn, whenOn, propOn, lightsOn, onProps, propAt, sitesNear, M_LAT, M_LON } from '../src/dressing-core.js';
import { dressingErrors, dressingWarnings, dressingNotices, placementViolations, propShapes } from '../src/dressing-check.js';
import { loadDressingWorld } from './dressing-world.mjs';
import { planeM } from '../src/festas-core.js';
import { stampAt } from '../src/calendar-core.js';
import { KINDS } from '../src/dressing-kit-kinds.js';
import { PEOPLE } from '../src/street-missions-data.js';
import { Kit } from '../src/models/kit.js';
import { BUILD } from '../src/dressing-kit.js';
import { METRES_PER_UNIT } from '../src/geo.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const DOC = read('data/dressing.json');
// the polylines of the ways the garlands name, and the probe poses in metres on the plane
const WAYS = {};
for (const f of read('data/roads.json').features) if (['w22745037', 'w654254882'].includes(f.osm)) WAYS[f.osm] = [...(WAYS[f.osm] || []), ...f.pts];
const POSES = Object.fromEntries(Object.entries(read('perf/budgets.json').walk.sites).filter(([k]) => k !== '_doc').map(([k, p]) => [k, { x: p.x * METRES_PER_UNIT, z: p.z * METRES_PER_UNIT }]));
const CAL = read('data/calendar.json').entries;
const LANDMARKS = read('data/landmarks.json').map((l) => ({ id: l.id, lat: l.lat, lon: l.lon, category: l.category }));
const LAT0 = read('cities/braga.json').origin.lat;
const ctxOf = (over = {}) => ({
  calendarIds: new Set(CAL.map((e) => e.id)),
  landmarks: LANDMARKS,
  avoid: read('data/festas.json').avoid.map((a) => a.at),
  finds: read('data/festas.json').sets.flatMap((s) => (s.finds || []).map((f) => f.at)),
  people: PEOPLE.map((p) => p.at),
  ways: WAYS,
  poses: POSES,
  today: '2026-11-30',
  lat0: LAT0,
  lon0: read('cities/braga.json').origin.lon,
  ...over,
});
const clone = (x) => JSON.parse(JSON.stringify(x));
const NATAL = CAL.find((e) => e.id === 'braga-e-natal' && e.year === 2026);
const SJ = { id: 'sao-joao', year: 2026, start: '2026-06-17', end: '2026-06-24', peak: { from: '2026-06-23T12:00', to: '2026-06-24T08:00' } };

test('setsAt: Natal is on from 1 December 2026 to 10 January 2027 and off outside', () => {
  const ids = (ymd) => setsAt(DOC, CAL, ymd).map((x) => x.set.id);
  assert.deepEqual(ids(20261201), ['natal']);
  assert.deepEqual(ids(20270110), ['natal']);
  assert.deepEqual(ids(20261130), []);
  assert.deepEqual(ids(20270111), []);
  assert.deepEqual(ids(20260513), []);
  // the 2027 row has no dates (D19): nothing in December 2027
  assert.deepEqual(ids(20271210), []);
  assert.equal(setsAt(DOC, CAL, 20261210)[0].entry.year, 2026);
  assert.deepEqual(setsAt(DOC, null, 20261210), []);
  assert.deepEqual(setsAt(null, CAL, 20261210), []);
});

test('dayOn: all, peak, start, start+N, end, end-N', () => {
  assert.equal(dayOn('all', SJ, 20260619), true);
  assert.equal(dayOn(undefined, SJ, 20260619), true);
  // peak: an instant test on the real stamp, [peak.from, peak.to)
  assert.equal(dayOn('peak', SJ, 20260623, stampAt(20260623, 12)), true);
  assert.equal(dayOn('peak', SJ, 20260624, stampAt(20260624, 7.9)), true);
  assert.equal(dayOn('peak', SJ, 20260624, stampAt(20260624, 8)), false);
  assert.equal(dayOn('peak', SJ, 20260622, stampAt(20260622, 23)), false);
  assert.equal(dayOn('peak', NATAL, 20261210, stampAt(20261210, 23)), false); // peak: null is false
  assert.equal(dayOn('peak', { ...NATAL, peak: null }, 20261210, stampAt(20261210, 23)), false);
  assert.equal(dayOn('start', SJ, 20260617), true);
  assert.equal(dayOn('start', SJ, 20260618), false);
  assert.equal(dayOn('start+2', SJ, 20260619), true);
  assert.equal(dayOn('start+2', SJ, 20260618), false);
  assert.equal(dayOn('end', SJ, 20260624), true);
  assert.equal(dayOn('end-2', SJ, 20260622), true);
  assert.equal(dayOn('end-2', SJ, 20260623), false);
  // month ends: 30 November + 2 is 2 December
  assert.equal(dayOn('start+2', { start: '2026-11-30', end: '2026-12-05' }, 20261202), true);
  // a form that does not parse is off
  for (const bad of ['start-1', 'end+1', 'tomorrow', '2026-13-01', 7]) assert.equal(dayOn(bad, SJ, 20260617), false, String(bad));
});

test('dayOn: a full date, and a range with both ends inclusive', () => {
  assert.equal(dayOn('2026-12-12', NATAL, 20261212), true);
  assert.equal(dayOn('2026-12-12', NATAL, 20261213), false);
  // a date of another year never meets this year's day
  assert.equal(dayOn('2025-12-12', NATAL, 20261212), false);
  const range = { from: 'start', to: '2027-01-06' };
  assert.equal(dayOn(range, NATAL, 20261201), true);
  assert.equal(dayOn(range, NATAL, 20270106), true);
  assert.equal(dayOn(range, NATAL, 20270107), false);
  assert.equal(dayOn({ from: 'start+1', to: 'end-1' }, SJ, 20260617), false);
  assert.equal(dayOn({ from: 'start+1', to: 'end-1' }, SJ, 20260623), true);
  assert.equal(dayOn({ from: 'start', to: 'nonsense' }, SJ, 20260617), false);
});

test('propOn: a prop with a year belongs to the entry of that year', () => {
  const prop = { year: 2026, when: { day: '2026-12-12' } };
  assert.equal(propOn(prop, NATAL, 20261212, 13), true);
  assert.equal(propOn(prop, { ...NATAL, year: 2027, start: '2027-12-01', end: '2028-01-10' }, 20261212, 13), false);
  assert.equal(propOn({}, NATAL, 20261212, 13), true);
});

test('whenOn: from is inclusive, to is exclusive', () => {
  const w = { day: 'all', from: '17:00', to: '20:00' };
  assert.equal(whenOn(undefined, SJ, 20260620, 3), true);
  assert.equal(whenOn(w, SJ, 20260620, 16.99), false);
  assert.equal(whenOn(w, SJ, 20260620, 17), true);
  assert.equal(whenOn(w, SJ, 20260620, 19.99), true);
  assert.equal(whenOn(w, SJ, 20260620, 20), false);
  // one end only
  assert.equal(whenOn({ from: '17:00' }, SJ, 20260620, 23.9), true);
  assert.equal(whenOn({ to: '08:00' }, SJ, 20260620, 8), false);
  // hours that do not parse are off
  assert.equal(whenOn({ from: '5pm', to: '20:00' }, SJ, 20260620, 18), false);
});

test('whenOn: a span that wraps past midnight tests the day before', () => {
  const rusga = { day: 'start', from: '21:00', to: '02:00' };
  // the day held yesterday (17 June) and not today (18 June): on at 01:00
  assert.equal(whenOn(rusga, SJ, 20260618, 1), true);
  assert.equal(whenOn(rusga, SJ, 20260617, 22), true);
  assert.equal(whenOn(rusga, SJ, 20260617, 1), false); // the night of 16 June
  assert.equal(whenOn(rusga, SJ, 20260618, 22), false);
  assert.equal(whenOn(rusga, SJ, 20260618, 2), false); // to is exclusive
  assert.equal(whenOn(rusga, SJ, 20260617, 20.5), false);
});

test('whenOn: peak is an instant test on the scene stamp, never shifted by the wrap', () => {
  // the São João 2026 entry (peak 23 June 12:00 to 24 June 08:00), hours 21:00 to 02:00
  const w = { day: 'peak', from: '21:00', to: '02:00' };
  assert.equal(whenOn(w, SJ, 20260623, 21), true);
  assert.equal(whenOn(w, SJ, 20260624, 1), true);
  assert.equal(whenOn(w, SJ, 20260624, 21), false); // after the peak
  assert.equal(whenOn(w, SJ, 20260622, 23), false);
  assert.equal(whenOn(w, SJ, 20260623, 11), false); // the hours fail
  assert.equal(whenOn(w, { ...SJ, peak: null }, 20260623, 21), false);
});

test('whenOn: the wrap on the 1st of a month tests the last day of the month before', () => {
  const w = { day: '2026-11-30', from: '21:00', to: '02:00' };
  assert.equal(whenOn(w, NATAL, 20261201, 1), true);
  assert.equal(whenOn(w, NATAL, 20261130, 22), true);
  assert.equal(whenOn(w, NATAL, 20261201, 22), false);
  // a year end: 1 January 01:00 belongs to 31 December
  assert.equal(whenOn({ day: '2026-12-31', from: '21:00', to: '02:00' }, NATAL, 20270101, 1), true);
});

test('addDays: month, year and leap ends', () => {
  assert.equal(addDays(20261201, -1), 20261130);
  assert.equal(addDays(20270101, -1), 20261231);
  assert.equal(addDays(20261231, 1), 20270101);
  assert.equal(addDays(20240301, -1), 20240229);
  assert.equal(addDays(20230301, -1), 20230228);
  assert.equal(addDays(20270110, -4), 20270106);
  assert.equal(addDays(20261201, 0), 20261201);
});

test('whenOn: to 00:00 means until midnight', () => {
  const enterro = { day: 'end-2', from: '21:30', to: '00:00' };
  assert.equal(whenOn(enterro, SJ, 20260622, 21.5), true);
  assert.equal(whenOn(enterro, SJ, 20260622, 23.99), true);
  assert.equal(whenOn(enterro, SJ, 20260622, 21.49), false);
  assert.equal(whenOn(enterro, SJ, 20260623, 0), false);
  assert.equal(whenOn(enterro, SJ, 20260623, 0.5), false);
});

test('lightsOn: the Natal 2026 entry, 17:30 to 08:00', () => {
  const l = { from: '17:30', to: '08:00' };
  assert.equal(lightsOn(l, NATAL, 20261210, 13), false);
  assert.equal(lightsOn(l, NATAL, 20261210, 19), true);
  assert.equal(lightsOn(l, NATAL, 20261210, 23.5), true);
  assert.equal(lightsOn(l, NATAL, 20261210, 8.5), false);
  assert.equal(lightsOn(l, NATAL, 20261210, 17.5), true);
  assert.equal(lightsOn(l, NATAL, 20261210, 17.49), false);
  assert.equal(lightsOn(l, NATAL, 20261210, 7.99), true);
  assert.equal(lightsOn(l, NATAL, 20261210, 8), false);
  // the hours after midnight belong to the evening before: no evening of the window yet on 1 December
  assert.equal(lightsOn(l, NATAL, 20261201, 2), false);
  assert.equal(lightsOn(l, NATAL, 20261201, 18), true);
  assert.equal(lightsOn(l, NATAL, 20261202, 2), true);
  assert.equal(lightsOn(undefined, NATAL, 20261210, 23), false);
});

test('onProps: the indices of the props that are on', () => {
  const sites = Object.fromEntries(DOC.sets[0].sites.map((s) => [s.id, s]));
  const avenida = sites['natal/avenida'], municipal = sites['natal/municipal'];
  assert.deepEqual(onProps(avenida, NATAL, 20270106, 13), avenida.props.map((_, i) => i));
  assert.deepEqual(onProps(avenida, NATAL, 20270107, 13), []);
  assert.deepEqual(onProps(municipal, NATAL, 20261212, 13), [0, 1]); // the bolo-rei table that day, the rink every day
  assert.deepEqual(onProps(municipal, NATAL, 20261210, 13), [1]);
  const all = sites['natal/republica'].props.map((_, i) => i);
  assert.deepEqual(onProps(sites['natal/republica'], NATAL, 20261210, 3), all); // the tree and the stage (no when), the rest on the market window
  assert.equal(all.length, 24); // the tree, the stage, the carousel, the gate, then (dream round) the wheel, 8 stalls and 5 festoons on the promenade, then (round 11) six runs of the light tunnel
  assert.deepEqual(onProps(sites['natal/republica'], NATAL, 20270107, 3), [0, 1]); // the carousel and the gate end with the market window
});

test('propAt: dx and dz move right and forward by the given metres', () => {
  const at = [41.5513, -8.423];
  const north = (ll) => (ll[0] - at[0]) * 110574;
  const east = (ll) => (ll[1] - at[1]) * Math.cos((LAT0 * Math.PI) / 180) * 111320;
  const near = (a, b) => assert.ok(Math.abs(a - b) <= 0.1, `${a} is not within 0.1 m of ${b}`);
  // heading 0: +z is north, +x is east
  let p = propAt({ at, heading_deg: 0 }, { dx: 0, dz: 30 }, LAT0);
  near(north(p), 30); near(east(p), 0);
  p = propAt({ at, heading_deg: 0 }, { dx: 12, dz: 0 }, LAT0);
  near(north(p), 0); near(east(p), 12);
  // heading 90: +z is east, +x is south
  p = propAt({ at, heading_deg: 90 }, { dx: 0, dz: 30 }, LAT0);
  near(north(p), 0); near(east(p), 30);
  p = propAt({ at, heading_deg: 90 }, { dx: 12, dz: 0 }, LAT0);
  near(north(p), -12); near(east(p), 0);
  // the distance on the plane of planeM is the length of (dx, dz)
  p = propAt({ at, heading_deg: 82 }, { dx: -6, dz: 20 }, LAT0);
  near(planeM(at, p, LAT0), Math.hypot(6, 20));
  // headings 0, 82 and 90 for (0, 10) and (10, 0): the planeM round trip is within 0.05 m
  for (const H of [0, 82, 90]) {
    for (const [dx, dz] of [[0, 10], [10, 0]]) {
      const q = propAt({ at, heading_deg: H }, { dx, dz }, LAT0);
      assert.ok(Math.abs(planeM(at, q, LAT0) - 10) <= 0.05, `heading ${H} (${dx}, ${dz}): ${planeM(at, q, LAT0)}`);
      const h = (H * Math.PI) / 180;
      near(east(q), dz * Math.sin(h) + dx * Math.cos(h));
      near(north(q), dz * Math.cos(h) - dx * Math.sin(h));
    }
  }
  assert.equal(M_LAT, 110574);
  assert.equal(M_LON, 111320);
  assert.deepEqual(propAt({ at, heading_deg: 82 }, { dx: 0, dz: 0 }, LAT0), at);
});

test('sitesNear: nearest first, the cap, the near radius', () => {
  const s = (id, xm, zm = 0) => ({ site: { id }, xm, zm });
  const sites = [s('c', 300), s('a', 100), s('b', 200), s('far', SITE_NEAR_M + 1)];
  const ids = (shown, max, pos = { x: 0, z: 0 }, list = sites) => sitesNear(list, pos, shown, { max }).map((x) => x.id);
  assert.deepEqual(ids([], 2), ['a', 'b']);
  assert.deepEqual(ids([], 1), ['a']);
  assert.deepEqual(ids([], 9), ['a', 'b', 'c']);
  assert.deepEqual(ids([], 2, { x: SITE_NEAR_M + 2, z: 0 }), ['far', 'c']);
  assert.deepEqual(sitesNear([], { x: 0, z: 0 }, []), []);
});

test('sitesNear: hysteresis', () => {
  const s = (id, xm) => ({ site: { id }, xm, zm: 0 });
  const ids = (list, shown, max = 1) => sitesNear(list, { x: 0, z: 0 }, shown, { max }).map((x) => x.id);
  // a shown site stays at 400 m (inside SITE_FAR_M), and leaves past it
  assert.deepEqual(ids([s('old', 400)], ['old']), ['old']);
  assert.deepEqual(ids([s('old', 400)], []), []);
  assert.deepEqual(ids([s('old', 460)], ['old']), []);
  assert.deepEqual(ids([s('old', SITE_FAR_M + 1)], ['old']), []);
  // the cap is full: a site 70 m nearer replaces the shown one, 50 m nearer does not
  assert.deepEqual(ids([s('old', 300), s('new', 230)], ['old']), ['new']);
  assert.deepEqual(ids([s('old', 300), s('new', 250)], ['old']), ['old']);
  assert.deepEqual(ids([s('old', 300), s('new', 300 - SWAP_M)], ['old']), ['new']);
  // with room under the cap both show
  assert.deepEqual(ids([s('old', 300), s('new', 250)], ['old'], 2), ['new', 'old']);
  // two shown, the farthest leaves for a much nearer one
  assert.deepEqual(ids([s('a', 200), s('b', 320), s('c', 100)], ['a', 'b'], 2), ['c', 'a']);
  // a walk between two sites 250 m apart swaps once: at the middle nothing changes
  assert.deepEqual(ids([s('west', 125), s('east', 125)], ['west']), ['west']);
  // a shown site that is no longer in the list (it has no on prop) leaves
  assert.deepEqual(ids([s('b', 100)], ['gone']), ['b']);
  assert.deepEqual(ids([], ['gone']), []);
});

// ------------------------------------------------------------ dressingErrors
const errorsOf = (edit, over) => {
  const doc = clone(DOC);
  edit(doc, doc.sets[0]);
  return dressingErrors(doc, ctxOf(over));
};
const has = (errors, re) => assert.ok(errors.some((e) => re.test(e)), `no error matches ${re}: ${JSON.stringify(errors)}`);
const CORTEJO = { id: 'natal/parada', kind: 'parada', route: [[41.55156, -8.4200], [41.55170, -8.4188]], roles: [{ role: 'figura', n: 8, n_lite: 4 }], speed_ms: 1, claim: true, source: 'natal-braga', route_basis: 'look', sound: true };

test('dressingErrors: the real data/dressing.json has no error', () => {
  assert.deepEqual(dressingErrors(DOC, ctxOf()), []);
  assert.deepEqual(dressingWarnings(DOC, { today: '2026-11-30', calendarYears: new Map([['braga-e-natal', new Set([2026])]]) }), []);
});

test('dressingErrors rule 1: v and unique ids', () => {
  assert.deepEqual(dressingErrors({ v: 2 }, ctxOf()), ['[1] dressing.json: v must be 1']);
  has(errorsOf((d, s) => { s.sites[1].id = 'natal/republica'; }), /^\[1\] id "natal\/republica" is used twice/);
  has(errorsOf((d) => { d.points[0].id = 'natal-braga'; }), /^\[1\] id "natal-braga" is used twice/);
  has(errorsOf((d, s) => { delete s.sites[0].id; }), /^\[1\] site of natal: no id/);
});

test('dressingErrors rule 2: calendar_id and usual_from', () => {
  has(errorsOf((d, s) => { s.calendar_id = 'natal-de-braga'; }), /^\[2\] set natal: calendar_id/);
  has(errorsOf((d, s) => { s.usual_from = '13-01'; }), /^\[2\] set natal: usual_from/);
  has(errorsOf((d, s) => { s.usual_from = '1 December'; }), /^\[2\] set natal: usual_from/);
});

test('dressingErrors rule 3: anchors, sky places and points', () => {
  has(errorsOf((d, s) => { s.sites[0].anchor = 'praca-da-alegria'; }), /^\[3\] site natal\/republica: anchor/);
  has(errorsOf((d) => { delete d.points[0].osm; }), /^\[3\] point campo-da-vinha/);
  has(errorsOf((d, s) => { s.sky = [{ id: 'natal/fogo', kind: 'fireworks', at: 'nowhere', source: 'natal-braga' }]; }), /^\[3\] sky natal\/fogo: at/);
});

test('dressingErrors rule 4: a site within 200 m of its anchor', () => {
  has(errorsOf((d, s) => { s.sites[0].at = [41.5535, -8.42297]; }), /^\[4\] site natal\/republica: at is 24\d m from its anchor/);
  has(errorsOf((d, s) => { s.sites[0].at = [41.55131]; }), /^\[4\] site natal\/republica: at must be/);
});

test('dressingErrors rule 5: a claim needs a V source read on or before today', () => {
  has(errorsOf((d) => { d.sources[0].status = 'P'; }), /^\[5\] site natal\/republica prop 0 \(arvore-natal\): claim needs a source/);
  has(errorsOf((d, s) => { delete s.sites[0].props[0].source; }), /^\[5\] site natal\/republica prop 0/);
  has(errorsOf((d) => { d.sources[0].read_on = '2026-12-01'; }), /^\[5\] /);
  has(errorsOf((d, s) => { delete s.sites[0].props[0].claim; }), /^\[5\] .*claim must be true or false/);
  // plain decoration rests on sources_for_streets
  has(errorsOf((d, s) => { delete s.sources_for_streets; }), /^\[5\] set natal: claim:false props need sources_for_streets/);
  // a source row with an empty quote is an error, and it no longer backs anything
  has(errorsOf((d) => { d.sources[0].quote = ''; }), /^\[5\] source natal-braga: quote is empty/);
  has(errorsOf((d) => { d.sources[0].quote = '  '; }), /^\[5\] set natal: claim:false props need sources_for_streets/);
  has(errorsOf((d) => { delete d.sources[0].quote; }), /^\[5\] site natal\/republica prop 0 \(arvore-natal\): claim needs a source/);
});

test('dressingErrors rule 6: when', () => {
  const bolo = (s) => s.sites[2].props[0];
  has(errorsOf((d, s) => { delete bolo(s).year; }), /^\[6\] site natal\/municipal prop 0 \(bolo-rei-gigante\): a full date in when\.day needs year and source/);
  has(errorsOf((d, s) => { s.sites[1].props[0].when.day = { from: 'start', to: 'end+1' }; }), /^\[6\] .*when\.day does not parse/);
  has(errorsOf((d, s) => { bolo(s).when = { day: 'first' }; }), /^\[6\] .*when\.day does not parse/);
  has(errorsOf((d, s) => { bolo(s).when.from = '17h'; }), /^\[6\] .*when\.from must be HH:MM/);
  has(errorsOf((d, s) => { s.lights = { from: '17:30' }; }), /^\[6\] set natal: lights/);
});

test('dressingErrors rule 7: a prop has no word field', () => {
  has(errorsOf((d, s) => { s.sites[0].props[0].word = 'arvore'; }), /^\[7\] .*a prop has no word field/);
  has(errorsOf((d, s) => { s.sites[0].props[0].word = 'no-such-word'; }), /^\[7\] /);
});

test('dressingErrors rule 8: a quiet set', () => {
  const quiet = (edit) => errorsOf((d, s) => { s.quiet = true; delete s.lights; edit?.(s); });
  assert.deepEqual(quiet(), []);
  has(errorsOf((d, s) => { s.quiet = true; }), /^\[8\] set natal: a quiet set has no lights/);
  has(quiet((s) => { s.sky = [{ id: 'natal/fogo', kind: 'fireworks', at: 'avenida-central', source: 'natal-braga' }]; }), /^\[8\] set natal: a quiet set has no sky/);
  has(quiet((s) => { s.cortejos = [CORTEJO]; }), /^\[8\] cortejo natal\/parada: a quiet set needs sound: false/);
  has(quiet((s) => { s.sites[0].props[0].item = 'natal-arvore'; }), /^\[8\] .*a quiet set gives no item/);
});

test('dressingErrors rule 9: 60 m from religious landmarks and avoid points', () => {
  // the rink stood at Campo da Vinha, 24 m from the Pópulo church: it passed only through a near_ok.
  // It now stands on the Praça do Município, clear of every church, and needs none.
  const kx = Math.cos((41.5503 * Math.PI) / 180) * 111320;
  const atVinha = (d, s) => { // the rink prop (site natal/municipal prop 1) back at the old Campo da Vinha point
    s.sites[2].props[1].dx = ((-8.428701 + 8.427766) * kx);
    s.sites[2].props[1].dz = (41.55178 - 41.551108) * 110574;
  };
  assert.ok(!errorsOf(() => {}).some((e) => /^\[9\]/.test(e)));
  has(errorsOf(atVinha), /^\[9\] site natal\/municipal prop 1 \(pista-gelo\): under 60 m from populo \(2\d m\)/);
  assert.ok(!errorsOf((d, s) => { atVinha(d, s); s.sites[2].near_ok = [{ landmark: 'populo', source: 'natal-braga' }]; }).some((e) => /^\[9\]/.test(e)));
  has(errorsOf((d, s) => { atVinha(d, s); s.sites[2].near_ok = [{ landmark: 'populo', source: 'no-source' }]; }), /^\[9\] site natal\/municipal: near_ok needs/);
  // The spec (Phase 1 unit tests) says the market on the avenida landmark
  // point fails rule 9. On the real data its nearest stall is 60.9 m from the
  // Congregados centre, so it passes by 0.9 m (a deviation, in the evidence);
  // 5 m nearer it fails.
  const avenida = LANDMARKS.find((l) => l.id === 'avenida-central');
  const church = LANDMARKS.find((l) => l.id === 'congregados');
  assert.deepEqual(errorsOf((d, s) => { s.sites[1].at = [avenida.lat, avenida.lon]; }).filter((e) => /^\[9\]/.test(e)), []);
  has(errorsOf((d, s) => { s.sites[1].at = [avenida.lat - 5 / 110574, avenida.lon]; }), /^\[9\] site natal\/avenida prop \d+ \(.*\): under 60 m from congregados/);
  // where the site stands, the nearest prop keeps 143 m (the spec's measure)
  const real = Math.min(...DOC.sets[0].sites[1].props.map((p) => planeM(propAt(DOC.sets[0].sites[1], p, LAT0), [church.lat, church.lon], LAT0)));
  assert.ok(real > 90, `nearest prop ${real.toFixed(1)} m`);
  // an avoid point
  has(errorsOf(() => {}, { avoid: [[41.551283, -8.422872]] }), /^\[9\] site natal\/republica prop 0 \(arvore-natal\): under 60 m from an avoid point \(2\d m\)/); // the tree stands 20 m from the site origin since the dream round
  // a cortejo route is sampled every 5 m
  has(errorsOf((d, s) => { s.cortejos = [{ ...CORTEJO, route: [[41.55156, -8.4200], [41.55111, -8.4222]] }]; }), /^\[9\] cortejo natal\/parada: the route passes under 60 m from congregados/);
  // a quiet set may stand by a church
  assert.deepEqual(errorsOf((d, s) => { s.quiet = true; delete s.lights; }), []);
});

test('dressingErrors rule 10: route length and pool sizes', () => {
  assert.deepEqual(errorsOf((d, s) => { s.cortejos = [CORTEJO]; }), []);
  has(errorsOf((d, s) => { s.cortejos = [{ ...CORTEJO, route: [[41.55156, -8.4200], [41.55158, -8.4198]] }]; }), /^\[10\] cortejo natal\/parada: route is \d+ m/);
  has(errorsOf((d, s) => { s.cortejos = [{ ...CORTEJO, roles: [{ role: 'figura', n: 25, n_lite: 4 }] }]; }), /^\[10\] cortejo natal\/parada: roles sum to 25/);
  has(errorsOf((d, s) => { s.cortejos = [{ ...CORTEJO, roles: [{ role: 'figura', n: 8, n_lite: 13 }] }]; }), /^\[10\] .*13 lite/);
});

test('dressingErrors rule 11: prop kinds are in KINDS', () => {
  has(errorsOf((d, s) => { s.sites[0].props[0].kind = 'no-such-kind'; }), /^\[11\] site natal\/republica prop 0 \(no-such-kind\): kind is not in KINDS/);
  has(errorsOf((d, s) => { s.cortejos = [{ ...CORTEJO, roles: [{ role: 'figura', n: 8, n_lite: 4, prop: 'tambor' }] }]; }), /^\[11\] cortejo natal\/parada: role prop "tambor"/);
  has(errorsOf((d, s) => { delete s.sites[0].props[0].dz; }), /^\[11\] .*dz must be a number/);
  // every kind of the data is a kit kind
  for (const set of DOC.sets) for (const site of set.sites) for (const p of site.props) assert.ok(KINDS.includes(p.kind), p.kind);
});

test('dressingErrors rule 12: a prop with on_way stands within 3 m of that way', () => {
  const souto = (s) => s.sites[3];
  // 10 m north of the street: the garlands leave the way
  has(errorsOf((d, s) => { souto(s).at = [souto(s).at[0] + 10 / 110574, souto(s).at[1]]; }), /^\[12\] site natal\/souto prop \d+ \(grinalda\): centre is \d+\.\d m from way/);
  has(errorsOf((d, s) => { souto(s).props[0].on_way = 'w0'; }), /^\[12\] .*way "w0" is not in ctx\.ways/);
  assert.equal(DOC.sets[0].sites[3].props.filter((p) => p.on_way).length, 13);
});

test('dressingErrors rule 13: a probe pose keeps the extent + 1 m from every solid prop', () => {
  // the tree stands on the Praça fountain (dream round), not at the site origin; a pose 2 m from it is inside 7 + 1 m
  const tree = project(propAt(DOC.sets[0].sites[0], DOC.sets[0].sites[0].props[0], LAT0));
  has(dressingErrors(DOC, ctxOf({ poses: { bad: { x: tree.x + 2, z: tree.z } } })), /^\[13\] pose bad is 2\.0 m from natal\/republica arvore-natal/);
  // the stage (solid_r 11.4) needs 11.4 + 1 = 12.4 m
  has(dressingErrors(DOC, ctxOf({ poses: { bad: { x: tree.x + 12, z: tree.z } } })), /^\[13\] pose bad is 12\.0 m from natal\/republica palco-arvore \(needs 12\.4 m\)/);
  assert.deepEqual(dressingErrors(DOC, ctxOf({ poses: { ok: { x: tree.x + 13, z: tree.z } } })), []);
});

test('dressingErrors rule 14: a solid prop keeps PICK_M + extent from a find and 12 m from a person', () => {
  const [lat, lon] = propAt(DOC.sets[0].sites[0], DOC.sets[0].sites[0].props[0], LAT0); // the tree, on the fountain
  has(dressingErrors(DOC, ctxOf({ finds: [[lat + 5 / 110574, lon]] })), /^\[14\] natal\/republica arvore-natal: 5\.0 m from a festas find \(needs 9\.5 m\)/);
  // the stage needs 2.5 + 11.4 = 13.9 m; the martelinho find moved to 14.2 m for it (data/festas.json)
  has(dressingErrors(DOC, ctxOf({ finds: [[lat + 10 / 110574, lon]] })), /^\[14\] natal\/republica palco-arvore: 10\.0 m from a festas find \(needs 13\.9 m\)/);
  has(dressingErrors(DOC, ctxOf({ finds: [[lat + 13.6 / 110574, lon]] })), /^\[14\] natal\/republica palco-arvore: 13\.6 m from a festas find \(needs 13\.9 m\)/);
  assert.deepEqual(dressingErrors(DOC, ctxOf({ finds: [[lat + 14 / 110574, lon]] })), []);
  assert.deepEqual(dressingErrors(DOC, ctxOf({ finds: [[lat + 14.2 / 110574, lon]] })), []);
  has(dressingErrors(DOC, ctxOf({ people: [[lat + 11 / 110574, lon]] })), /^\[14\] natal\/republica arvore-natal: .* from a mission person \(needs 12 m\)/);
});

test('dressingErrors rule 15: at most one of solid_r and solid_wd', () => {
  has(errorsOf((d, s) => { s.sites[2].props[1].solid_r = 6; }), /^\[15\] site natal\/municipal prop 1 \(pista-gelo\): at most one of solid_r and solid_wd/);
  // the rink is a rectangle, with no solid_r
  assert.deepEqual(DOC.sets[0].sites[2].props[1].solid_wd, [12, 20]);
  assert.equal(DOC.sets[0].sites[2].props[1].solid_r, undefined);
});

test('data/dressing.json: the Natal table of the spec', () => {
  const sites = Object.fromEntries(DOC.sets[0].sites.map((s) => [s.id, s]));
  // the rink of natal/vinha moved to natal/municipal (the Praça do Município): two sites 13 m apart never both show on a phone
  // natal/mercado is appended, so the indices of the older sites stay valid (Natal v2)
  assert.deepEqual(Object.keys(sites), ['natal/republica', 'natal/avenida', 'natal/municipal', 'natal/souto', 'natal/porta-nova', 'natal/mercado']);
  assert.deepEqual(sites['natal/municipal'].props.map((p) => p.kind), ['bolo-rei-gigante', 'pista-gelo']);
  assert.ok(sites['natal/avenida'].props.every((p) => p.year === 2026 && p.when.day.from === 'start' && p.when.day.to === '2027-01-06'));
  // the market: 14 stalls, 12 tunnel strings (six X pairs), 2 festoons; the avenida keeps its 8 stalls and gains 6 festoons
  const count = (s, kind) => sites[s].props.filter((p) => p.kind === kind).length;
  assert.deepEqual(['banca', 'festao'].map((k) => count('natal/mercado', k)), [14, 14]);
  assert.deepEqual(['banca', 'festao', 'roda-gigante', 'casa-pai-natal'].map((k) => count('natal/avenida', k)), [8, 6, 0, 0], 'the house moved out of the avenida, the wheel into the republica site (dream round: it shows from the praça)');
  assert.equal(count('natal/republica', 'roda-gigante'), 1);
  // v2c: the nativity scene, the house and four reindeer stand in the north garden (dx < 0), claim:false with a green_ok reason
  assert.deepEqual(['presepio', 'casa-pai-natal', 'rena'].map((k) => count('natal/mercado', k)), [1, 1, 4]);
  const garden = sites['natal/mercado'].props.filter((p) => ['presepio', 'casa-pai-natal', 'rena'].includes(p.kind));
  for (const p of garden) assert.ok(p.dx < 0 && p.claim === false && p.green_ok.length > 20 && p.ry === 90, `${p.kind} in the garden with its reason`);
  assert.deepEqual(garden.filter((p) => p.kind === 'rena').map((p) => p.coat), ['white', 'brown', 'white', 'brown']);
  const tunnel = sites['natal/mercado'].props.filter((p) => p.kind === 'festao' && p.dz2 !== p.dz);
  assert.equal(tunnel.length, 12);
  for (const p of tunnel) assert.ok(Math.abs(p.dx2 - p.dx) < 10.3, 'a tunnel row spans the paved walkway, not the lawns');
  assert.deepEqual([...new Set(tunnel.map((p) => Math.min(p.dz, p.dz2)))], [-52, -38, -24, -10, 4, 18]);
  // every new row: claim:false on the festival source, with the market window
  for (const p of [...sites['natal/mercado'].props, ...sites['natal/avenida'].props.filter((q) => q.kind === 'festao')]) {
    assert.deepEqual([p.claim, p.source, p.year, p.when.day.to], [false, 'natal-braga', 2026, '2027-01-06']);
  }
  assert.deepEqual(sites['natal/municipal'].props[0].when, { day: '2026-12-12' });
  assert.equal(sites['natal/municipal'].props[0].year, 2026);
  // the bolo-rei stands 8 m east of the municipal origin (the Kit and the table agree)
  assert.deepEqual([sites['natal/municipal'].props[0].dx, sites['natal/municipal'].props[0].dz], [8, 0]);
  assert.ok(DOC.sources.find((s) => s.id === 'natal-braga').quote.trim().length > 0);
  assert.equal(DOC.sets[0].sources_for_streets, 'natal-braga');
  for (const p of sites['natal/souto'].props) assert.equal(p.on_way, p.dz < 0 ? 'w22745037' : 'w654254882');
  assert.ok(!JSON.stringify(DOC).includes('"word"'));
});

// the equirectangular metres of the plane of geo.js, for the pose rule
function project([lat, lon]) {
  return { x: (lon - read('cities/braga.json').origin.lon) * Math.cos((LAT0 * Math.PI) / 180) * 111320, z: -(lat - LAT0) * 110574 };
}

// ------------------------------------------------------------ the kit
// the per-kind table of the spec (Part `dress`): body + bulbs, desktop / lite
// [body desktop, body lite, bulbs desktop, bulbs lite] in bulbs (8 triangles each); the total row is the sum
const TABLE = {
  // dream round (2026-12-03): the tree gains ten wire spheres (rings in the lights mesh), the stage a rail and a lit side, the gate garlanded posts
  'arvore-natal': [3200, 1300, 1180, 394], 'contorno-porta-nova': [300, 300, 536, 268], grinalda: [60, 40, 16, 8], banca: [390, 240, 12, 6], 'casa-pai-natal': [600, 400, 0, 0],
  carrossel: [2500, 1200, 48, 24], 'roda-gigante': [4000, 2000, 0, 0], 'pista-gelo': [400, 300, 8, 4], 'bolo-rei-gigante': [800, 400, 0, 0],
  // dream round 10: +172 desktop / +178 lite triangles of gold script "Mercado de Natal" and two snowflakes (one lit piece in the bulbs kit)
  'palco-arvore': [630, 400, 24, 12], 'portico-mercado': [500, 380, 16, 8], festao: [170, 100, 22, 11], 'tunel-luz': [64, 48, 120, 60],
  presepio: [800, 480, 12, 6], rena: [110, 84, 0, 0],
};
const tris = (k) => {
  if (!k.parts.length) return { n: 0, minY: Infinity };
  const g = k.build();
  return { n: (g.index ? g.index.count : g.attributes.position.count) / 3, minY: g.boundingBox.min.y };
};
const built = (kind, lite) => {
  const body = new Kit(7), bulbs = new Kit(8);
  let octa = 0; // the bulbs drawn: octahedra of the lights Kit
  const add = bulbs.add.bind(bulbs);
  bulbs.add = (geo, ...rest) => { if (geo.type === 'OctahedronGeometry') octa++; return add(geo, ...rest); };
  BUILD[kind](body, bulbs, { kind, size: { w_m: 8 } }, { lite });
  return { body: tris(body), bulbs: tris(bulbs), octa };
};

test('the kit: every kind of KINDS has a builder, and each stays at or under its row', () => {
  assert.deepEqual(Object.keys(BUILD).sort(), [...KINDS].sort());
  for (const kind of KINDS) {
    const desk = built(kind, false), lite = built(kind, true), [bd, bl, nd, nl] = TABLE[kind];
    assert.ok(desk.body.n <= bd, `${kind} desktop body ${desk.body.n} over ${bd}`);
    assert.ok(lite.body.n <= bl, `${kind} lite body ${lite.body.n} over ${bl}`);
    assert.ok(desk.body.n + desk.bulbs.n <= bd + nd * 8, `${kind} desktop ${desk.body.n + desk.bulbs.n} over its row`);
    assert.ok(lite.body.n + lite.bulbs.n <= bl + nl * 8, `${kind} lite ${lite.body.n + lite.bulbs.n} over its row`);
    // the bulb count of the table, desktop and lite: 1200, 536, 16, 12, 0, 48, 64, 8, 0 on desktop
    assert.equal(desk.octa, nd, `${kind} desktop bulbs`);
    assert.equal(lite.octa, nl, `${kind} lite bulbs`);
    assert.ok(desk.bulbs.n >= nd * 8, `${kind} desktop bulbs mesh`); // the stalls add lit panels beside the bulbs
  }
  assert.deepEqual(KINDS.map((kind) => built(kind, false).octa).sort((a, b) => a - b), [0, 0, 0, 0, 8, 12, 12, 16, 16, 22, 24, 48, 120, 536, 1180]); // the tree: 1 180 helix bulbs, no gate
});

test('the kit: a 0.6 m skirt under y = 0 (not the hanging grinalda), and lite draws half the bulbs (the tree a third)', () => {
  for (const kind of KINDS) {
    const desk = built(kind, false), lite = built(kind, true);
    if (kind !== 'grinalda') assert.ok(desk.body.minY <= -0.6 + 1e-6 && lite.body.minY <= -0.6 + 1e-6, `${kind} has no 0.6 m skirt (${desk.body.minY})`);
    const want = kind === 'arvore-natal' ? Math.ceil(desk.octa / 3) : desk.octa / 2;
    assert.equal(lite.octa, want, `${kind} lite bulbs ${lite.octa} of ${desk.octa}`);
  }
});

test('the kit: bulbs are octahedra of 8 triangles with emit 1, and no gold or glass body part glows', () => {
  const k = new Kit(8);
  const body = new Kit(7);
  BUILD.grinalda(body, k, { size: { w_m: 8 } }, { lite: false });
  assert.equal(tris(k).n, 16 * 8); // 16 bulbs
  assert.ok(k.parts.every((g) => g.attributes.aEmit.array.every((e) => e === 1)));
  assert.equal(built('casa-pai-natal', false).bulbs.n, 0);
  assert.equal(built('bolo-rei-gigante', false).bulbs.n, 0);
  // the body mesh is not hour-gated: every vertex of a body part in `gold` or `glass` has emit 0
  for (const kind of KINDS) {
    const b = new Kit(7), l = new Kit(8);
    BUILD[kind](b, l, { kind, size: { w_m: 8 } }, { lite: false });
    for (const g of b.parts) assert.ok(g.attributes.aEmit.array.every((e) => e === 0), `${kind}: a body part glows`);
  }
});

test('dressing-core imports calendar-core only, and no integer date arithmetic stays outside addDays', () => {
  const src = readFileSync(new URL('../src/dressing-core.js', import.meta.url), 'utf8');
  assert.deepEqual([...src.matchAll(/^import .* from '(.*)';/gm)].map((m) => m[1]), ['./calendar-core.js']);
  assert.equal(/ymd ?[-+] ?[0-9]/.test(src), false);
});

test('dressingNotices and the warn rule on pinned dates (D19)', () => {
  const quiet = { sets: [{ id: 'semana-santa', calendar_id: 'semana-santa', usual_from: '03-20', quiet: true, hours_basis: '2026 programme' }] };
  const dated = new Map([['semana-santa', new Set([2027])]]);
  const note = (today) => dressingNotices(quiet, { today });
  // the notice prints from 60 days before the next start, with or without a dated row
  assert.deepEqual(note('2027-01-10'), []);
  assert.deepEqual(note('2027-02-01'), ['semana-santa hours repeat the 2026 programme; no programme of 2027 read']);
  assert.equal(note('2027-01-19').length, 1);
  assert.deepEqual(note('2027-01-18'), []);
  // a notice is never a warning
  assert.deepEqual(dressingWarnings(quiet, { today: '2027-02-01', calendarYears: dated }), []);
  assert.deepEqual(dressingNotices(quiet, { today: '2027-02-01', calendarYears: dated }).length, 1);
  // the year of the basis: no notice once hours_basis names the year
  quiet.sets[0].hours_basis = '2027 programme';
  assert.deepEqual(note('2027-02-01'), []);
  // no notice for a set without hours_basis (natal)
  assert.deepEqual(dressingNotices(DOC, { today: '2027-10-02' }), []);
});

test('check-play3 on pinned dates: warn and notice, --strict ignores the notice', async () => {
  const { spawnSync } = await import('node:child_process');
  const run = (...a) => spawnSync(process.execPath, ['scripts/check-play3.mjs', ...a], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  assert.equal(run('--today', '2027-10-01', '--strict').status, 0); // natal does not warn yet
  const warned = run('--today', '2027-10-02');
  assert.equal(warned.status, 0);
  assert.match(warned.stdout, /WARN {2}dressing\.json: set natal: 60 day\(s\)/);
  assert.equal(run('--today', '2027-10-02', '--strict').status, 1);
  assert.equal(run('--today', '2026-11-30', '--strict').status, 0);
});

test('dressingWarnings: the one warn rule (D19)', () => {
  const sj = { sets: [{ id: 'sao-joao', calendar_id: 'sao-joao', usual_from: '06-17' }] };
  const years = new Map([['sao-joao', new Set([2026])]]);
  // 60 days before 17 June 2027 is 18 April 2027
  assert.deepEqual(dressingWarnings(sj, { today: '2027-04-17', calendarYears: years }), []);
  assert.match(dressingWarnings(sj, { today: '2027-04-18', calendarYears: years })[0], /^set sao-joao: 60 day\(s\) to its usual start \(06-17\) and the calendar has no dated 2027 row/);
  assert.deepEqual(dressingWarnings(sj, { today: '2027-04-18', calendarYears: new Map([['sao-joao', new Set([2026, 2027])]]) }), []);
  // Natal 2027: no dated row, warned from 2 October 2027
  const natal = new Map([['braga-e-natal', new Set([2026])]]);
  assert.deepEqual(dressingWarnings(DOC, { today: '2027-10-01', calendarYears: natal }), []);
  assert.equal(dressingWarnings(DOC, { today: '2027-10-02', calendarYears: natal }).length, 1);
  // a quiet set with hours_basis never warns for its hours (a notice does that)
  const ss = { sets: [{ id: 'semana-santa', calendar_id: 'semana-santa', usual_from: '03-20', quiet: true, hours_basis: '2026 programme' }] };
  assert.deepEqual(dressingWarnings(ss, { today: '2027-02-01', calendarYears: new Map([['semana-santa', new Set([2026, 2027])]]) }), []);
});

// A flat base on sloping ground: one sample under the centre left the rink
// partly buried and partly in the air (the Campo da Vinha rink, 0.9 m of
// ground over its 12 x 20 m). The base stands at the highest ground under the
// footprint and its skirt reaches the lowest.
test('footprintPoints: the centre and eight points round the blocker outline', () => {
  assert.deepEqual(footprintPoints(null, { x: 3, z: 4 }), [[3, 4]]);
  const c = footprintPoints({ x: 0, z: 0, r: 2 }, null);
  assert.equal(c.length, 9);
  for (const [x, z] of c.slice(1)) assert.ok(Math.abs(Math.hypot(x, z) - 2) < 1e-9);
  // the rink, 12 x 20, ry 0: corners at (+-6, +-10)
  const r0 = footprintPoints({ x: 10, z: 20, w: 12, d: 20, ry: 0 }, null);
  assert.equal(r0.length, 9);
  assert.ok(r0.some(([x, z]) => Math.abs(x - 4) < 1e-9 && Math.abs(z - 10) < 1e-9));
  assert.ok(r0.some(([x, z]) => Math.abs(x - 16) < 1e-9 && Math.abs(z - 30) < 1e-9));
  // turned a quarter: the long side lies along x, the frame of walk-collide.js shapeHit
  const shape = { x: 0, z: 0, w: 12, d: 20, ry: Math.PI / 2 };
  for (const [x, z] of footprintPoints(shape, null)) assert.ok(shapeHit(shape, x, z, 1e-6), `(${x}, ${z}) is on the outline`);
});

test('levelBase: the highest ground is the base, the spread is the extra skirt', () => {
  const S = 0.25; // scene units per metre
  assert.deepEqual(levelBase([-1.63, -1.63], S), { top: -1.63, dropM: 0 });
  const b = levelBase([-1.75, -1.63, -1.51], S);
  assert.equal(b.top, -1.51);
  assert.ok(Math.abs(b.dropM - 0.96) < 1e-9, 'a 0.24 unit spread is 0.96 m');
});

test('the kit: a prop on a slope reaches down to the lowest ground and keeps its top', () => {
  for (const kind of ['pista-gelo', 'banca', 'casa-pai-natal', 'carrossel', 'roda-gigante', 'arvore-natal', 'bolo-rei-gigante', 'palco-arvore', 'portico-mercado', 'festao', 'presepio', 'rena']) {
    const at = (drop) => {
      const body = new Kit(7), bulbs = new Kit(8);
      BUILD[kind](body, bulbs, { kind, size: { w_m: 8 } }, { lite: false, drop });
      const g = body.build();
      return { minY: g.boundingBox.min.y, maxY: g.boundingBox.max.y };
    };
    const flat = at(0), slope = at(1.5);
    assert.ok(Math.abs(slope.minY - (flat.minY - 1.5)) < 1e-6, `${kind}: the base goes 1.5 m lower`);
    assert.ok(Math.abs(slope.maxY - flat.maxY) < 1e-6, `${kind}: the top stays`);
  }
});

test('the kit: a two-anchor prop drops B by its own skirt and keeps its top', () => {
  for (const kind of ['portico-mercado', 'festao']) {
    const at = (dropB, dy = 0) => {
      const body = new Kit(7), bulbs = new Kit(8);
      BUILD[kind](body, bulbs, { kind }, { lite: false, span: { len: 12, dy, dropB } });
      const g = body.build();
      return { minY: g.boundingBox.min.y, maxY: g.boundingBox.max.y };
    };
    const flat = at(0), slope = at(1.5);
    assert.ok(Math.abs(slope.minY - (flat.minY - 1.5)) < 1e-6, `${kind}: the pole or posts of B go 1.5 m lower`);
    assert.ok(Math.abs(slope.maxY - flat.maxY) < 1e-6, `${kind}: the top stays`);
    // B on higher ground: the gate truss stays level; a festao pole top rises with B
    if (kind === 'portico-mercado') assert.ok(Math.abs(at(0, 1).maxY - flat.maxY) < 1e-6);
    else assert.ok(Math.abs(at(0, 1).maxY - (flat.maxY + 1)) < 0.05, `festao: ${at(0, 1).maxY} vs ${flat.maxY} + 1`);
  }
});

test('festao: n = 2 * round(len / 1.6) bulbs on a 0.6 m sag, half on lite, 8 (4) wire boxes', () => {
  for (const len of [4, 12, 17, 18.39, 20]) {
    const n = 2 * Math.round(len / 1.6);
    for (const lite of [false, true]) {
      const body = new Kit(7), bulbs = new Kit(8);
      let octa = 0;
      const add = bulbs.add.bind(bulbs);
      bulbs.add = (geo, ...rest) => { if (geo.type === 'OctahedronGeometry') octa++; return add(geo, ...rest); };
      BUILD.festao(body, bulbs, { kind: 'festao' }, { lite, span: { len, dy: 0, dropB: 0 } });
      assert.equal(octa, lite ? n / 2 : n, `${len} m${lite ? ' lite' : ''}`);
    }
  }
  const body = new Kit(7), bulbs = new Kit(8);
  BUILD.festao(body, bulbs, { kind: 'festao' }, { lite: false, span: { len: 18.39, dy: 0, dropB: 0 } });
  assert.ok(Math.abs(body.build().boundingBox.max.y - 6.0) < 0.05, 'the pole tops are at 6.0 m');
});

test('the kit: below 2.5 m every vertex of a solid kind lies within solid_r of its nearest anchor', () => {
  const SPAN = { len: 18, dy: 0, dropB: 0 };
  const radius = Object.fromEntries(DOC.sets.flatMap((s) => s.sites.flatMap((x) => x.props.map((p) => [p.kind, p.solid_r]))));
  for (const kind of ['palco-arvore', 'portico-mercado', 'festao', 'presepio', 'rena']) {
    for (const lite of [false, true]) {
      const body = new Kit(7), bulbs = new Kit(8);
      BUILD[kind](body, bulbs, { kind }, { lite, span: SPAN });
      const two = kind === 'portico-mercado' || kind === 'festao';
      for (const g of [...body.parts, ...bulbs.parts]) {
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          if (p.getY(i) >= 2.5) continue;
          const d = Math.min(Math.hypot(p.getX(i), p.getZ(i)), two ? Math.hypot(p.getX(i) - SPAN.len, p.getZ(i)) : Infinity);
          assert.ok(d <= radius[kind] + 1e-6, `${kind}${lite ? ' lite' : ''}: a vertex at ${d.toFixed(2)} m, solid_r ${radius[kind]}`);
        }
      }
    }
  }
});

// ------------------------------------------------------------ rule 19 (two anchors)
test('dressingErrors rule 19: dx2 and dz2 on festao and portico-mercado only, ry 0, span 4 to 20 m', () => {
  const gate = (s) => s.sites[0].props[3];
  assert.equal(gate(DOC.sets[0]).kind, 'portico-mercado');
  assert.deepEqual(errorsOf(() => {}), []);
  has(errorsOf((d, s) => { gate(s).ry = 90; }), /^\[19\] site natal\/republica prop 3 \(portico-mercado\): a two-anchor prop has ry 0/);
  has(errorsOf((d, s) => { s.sites[1].props[0].dx2 = 3; s.sites[1].props[0].dz2 = 3; }), /^\[19\] site natal\/avenida prop 0 \(banca\): dx2 and dz2 are for festao and portico-mercado and tunel-luz only/);
  has(errorsOf((d, s) => { gate(s).dx2 = gate(s).dx + 3; }), /^\[19\] .*the span A-B is 3\.0 m \(want 4 to 20 m\)/);
  has(errorsOf((d, s) => { gate(s).dx2 = gate(s).dx + 21; }), /^\[19\] .*the span A-B is 21\.0 m \(want 4 to 20 m\)/);
  has(errorsOf((d, s) => { delete gate(s).dz2; }), /^\[19\] .*dx2 and dz2 must both be numbers/);
  has(errorsOf((d, s) => { delete gate(s).dx2; s.sites[0].props[3].dz2 = 49; }), /^\[19\] .*dx2 and dz2 must both be numbers/);
});

test('dressingErrors rule 19 (v2c): coat is white or brown, on rena only', () => {
  const mercado = (s) => s.sites.find((x) => x.id === 'natal/mercado');
  const rena = (s) => mercado(s).props.find((p) => p.kind === 'rena');
  assert.deepEqual(errorsOf(() => {}), []);
  assert.deepEqual(errorsOf((d, s) => { rena(s).coat = 'white'; }), []);
  assert.deepEqual(errorsOf((d, s) => { rena(s).coat = 'brown'; }), []);
  assert.deepEqual(errorsOf((d, s) => { delete rena(s).coat; }), [], 'no coat is the default (white)');
  has(errorsOf((d, s) => { rena(s).coat = 'red'; }), /^\[19\] site natal\/mercado prop \d+ \(rena\): coat is "white" or "brown" and only on rena/);
  has(errorsOf((d, s) => { mercado(s).props[0].coat = 'white'; }), /^\[19\] site natal\/mercado prop 0 \(banca\): coat is "white" or "brown" and only on rena/);
});

test('the kit: a rena reads both coats, and a presepio has 8 figures, 6 sheep and 4 red bows (half on lite)', () => {
  const colours = (prop) => {
    const body = new Kit(7), bulbs = new Kit(8);
    BUILD.rena(body, bulbs, { kind: 'rena', ...prop }, { lite: false });
    return [...new Set(body.parts.map((g) => { const c = g.attributes.color; return [c.getX(0), c.getY(0), c.getZ(0)].map((v) => v.toFixed(1)).join(); }))].sort();
  };
  assert.notDeepEqual(colours({ coat: 'white' }), colours({ coat: 'brown' }), 'the two coats differ');
  assert.deepEqual(colours({}), colours({ coat: 'white' }), 'white is the default');
  const heads = (lite) => {
    const body = new Kit(7), bulbs = new Kit(8);
    BUILD.presepio(body, bulbs, { kind: 'presepio' }, { lite });
    return body.parts.filter((g) => g.attributes.position.count === 60).length; // an icosahedron of detail 0: 20 triangles
  };
  assert.equal(heads(false), 14, '8 heads and 6 sheep heads');
  assert.equal(heads(true), 7, '4 heads and 3 sheep heads');
});

test('rule 20 (v2c): the nativity scene and the reindeer take green_ok on claim:false; a banca does not', () => {
  const mercado = (s) => s.sites.find((x) => x.id === 'natal/mercado');
  assert.deepEqual(errorsOf((d, s) => { mercado(s).props.find((p) => p.kind === 'presepio').green_ok = 'the garden'; }), []);
  assert.deepEqual(errorsOf((d, s) => { mercado(s).props.find((p) => p.kind === 'rena').green_ok = 'the garden'; }), []);
  has(errorsOf((d, s) => { mercado(s).props.find((p) => p.kind === 'presepio').green_ok = ''; }), /^\[20\] site natal\/mercado prop \d+ \(presepio\): green_ok is a reason string/);
  has(errorsOf((d, s) => { mercado(s).props[0].green_ok = 'the garden'; }), /^\[20\] site natal\/mercado prop 0 \(banca\): green_ok is a reason string/);
});

test('rule 19 and the stage: the second anchor is a solid for rules 13 and 14, and the stage keeps 11.4 m', () => {
  const gate = DOC.sets[0].sites[0].props[3];
  const [lat, lon] = DOC.sets[0].sites[0].at;
  const b = propAt(DOC.sets[0].sites[0], { dx: gate.dx2, dz: gate.dz2 }, LAT0);
  const m = project(b);
  has(dressingErrors(DOC, ctxOf({ poses: { bad: { x: m.x + 1, z: m.z } } })), /^\[13\] pose bad is 1\.0 m from natal\/republica portico-mercado anchor B \(needs 2\.6 m\)/);
  has(dressingErrors(DOC, ctxOf({ finds: [[b[0] + 1 / 110574, b[1]]] })), /^\[14\] natal\/republica portico-mercado anchor B: 1\.0 m from a festas find/);
  assert.equal(DOC.sets[0].sites[0].props[1].solid_r, 11.4);
  assert.ok(lat && lon);
});

test('placement: propShapes returns two circles for a gate row, and an anchor B violation names it', () => {
  const gateRow = { kind: 'portico-mercado', dx: 0, dz: 0, dx2: 12, dz2: 0, ry: 0, solid_r: 1.6 };
  const shapes = propShapes(SITE, gateRow, 41.5503, toPlane);
  assert.equal(shapes.length, 2);
  assert.ok(Math.abs(Math.hypot(shapes[1].cx - shapes[0].cx, shapes[1].cy - shapes[0].cy) - 12) < 0.01);
  assert.equal(propShapes(SITE, { kind: 'banca', dx: 0, dz: 0, solid_r: 1.8 }, 41.5503, toPlane).length, 1);
  assert.equal(propShapes(SITE, { kind: 'grinalda', dx: 0, dz: 0 }, 41.5503, toPlane).length, 0);
  // heading 0: +x is east. A pole on a road (y 12..16), on a tree, in a building: once per anchor
  const row = (o) => ({ ...gateRow, dx: 0, dz: 0, dx2: 0, dz2: 8, ...o });
  const at = (prop, world) => placeOf(prop, world);
  const road = at(row({ dz: -5, dz2: 13 }), worldOf());
  assert.deepEqual(road.map((v) => [v.rule, v.id.endsWith('anchor B')]), [[16, true]], 'only B reaches the carriageway');
  const tree = at(row(), worldOf({ trees: [[0, 8.5]] }));
  assert.deepEqual(tree.map((v) => [v.rule, v.id.endsWith('anchor B')]), [[17, true]]);
  const bld = at(row(), worldOf({ polys: [{ id: 'osm#9', xy: [[-1, -1], [1, -1], [1, 1], [-1, 1]] }] }));
  assert.deepEqual(bld.map((v) => [v.rule, v.id.endsWith('anchor B')]), [[18, false]], 'A stands in the building');
});

test('the real data/dressing.json passes rules 1-20 (the world, finds, people and poses)', async () => {
  const world = await loadDressingWorld();
  assert.deepEqual(dressingErrors(DOC, ctxOf({ world })), []);
});

// ------------------------------------------------------------ rules 16-18 (placement)
// A small world on the plane of the site: x east, y north, metres from the site
// point. A carriageway lies along y 12..16 (a footprint whose y span reaches it counts).
const SITE = { id: 't/site', at: [41.5503, -8.42], heading_deg: 0 };
const toPlane = ([lat, lon]) => [(lon + 8.42) * Math.cos((41.5503 * Math.PI) / 180) * M_LON, (lat - 41.5503) * M_LAT];
const worldOf = (over = {}) => ({
  toXY: toPlane,
  overlap: (ring) => ({ road: Math.min(...ring.map((p) => p[1])) <= 16 && Math.max(...ring.map((p) => p[1])) >= 12 ? 5 : 0, street: 'Rua T' }),
  trees: [],
  polys: [],
  ...over,
});
const placeOf = (prop, world) => placementViolations({ sets: [{ sites: [{ ...SITE, props: [{ dx: 0, dz: 0, ry: 0, ...prop }] }] }] }, world, 41.5503);
const rink = { kind: 'pista-gelo', solid_wd: [12, 20] };

test('placement: a prop on clear ground has no violation', () => {
  assert.deepEqual(placeOf(rink, worldOf()), []);
  assert.deepEqual(placeOf({ kind: 'grinalda' }, worldOf({ trees: [[0, 0]] })), [], 'a prop with no solid shape is not tested');
});

test('placement rule 16: a footprint on a carriageway', () => {
  const v = placeOf({ ...rink, dz: 14 }, worldOf()); // the rink spans y 4..24, over the road at 12..16
  assert.equal(v.length, 1);
  assert.equal(v[0].rule, 16);
  assert.match(v[0].id, /t\/site prop 0 \(pista-gelo\)/);
  assert.match(v[0].reason, /carriageway \(Rua T\)/);
  assert.deepEqual(placeOf({ ...rink, dz: -20 }, worldOf()), [], 'clear of the road');
});

test('placement rule 17: a tree trunk within the footprint plus 0.5 m', () => {
  const at = (x, y) => placeOf(rink, worldOf({ trees: [[x, y]] }));
  assert.equal(at(0, 0)[0].rule, 17, 'inside');
  assert.equal(at(6.4, 0)[0].rule, 17, '0.4 m off the long side');
  assert.deepEqual(at(6.6, 0), [], '0.6 m off the long side');
  assert.equal(at(0, 10.4)[0].rule, 17, '0.4 m off the short side');
  // a turned prop: the rink with its long side along x
  const turned = (x, y) => placeOf({ ...rink, ry: 90 }, worldOf({ trees: [[x, y]] }));
  assert.equal(turned(9, 0)[0].rule, 17, 'inside the turned rink');
  assert.deepEqual(turned(0, 9), [], 'beyond the 6 m half width of the turned rink');
  // a round prop
  const tree = { kind: 'arvore-natal', solid_r: 7 };
  assert.equal(placeOf(tree, worldOf({ trees: [[7.4, 0]] }))[0].rule, 17);
  assert.deepEqual(placeOf(tree, worldOf({ trees: [[7.6, 0]] })), []);
});

test('placement rule 18: a footprint over a building or landmark outline', () => {
  const box = (x0, y0, x1, y1) => ({ id: 'osm#7', xy: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
  const hit = (poly) => placeOf(rink, worldOf({ polys: [poly] }));
  assert.equal(hit(box(5, 5, 9, 9))[0].rule, 18, 'a corner over the rink');
  assert.match(hit(box(5, 5, 9, 9))[0].reason, /osm#7/);
  assert.equal(hit(box(-30, -30, 30, 30))[0].rule, 18, 'the rink inside a big outline');
  assert.equal(hit(box(-1, -30, 1, 30))[0].rule, 18, 'an outline that crosses it with no vertex inside');
  assert.deepEqual(hit(box(7, -5, 12, 5)), [], 'next to the rink, not over it');
});

test('sitesNear on the real data: which natal sites show at the two probe poses (Natal v2 spec, Budgets)', () => {
  const list = DOC.sets[0].sites.map((s) => { const m = project(s.at); return { site: s, xm: m.x, zm: m.z }; });
  const budget = read('perf/budgets.json').walk.sites;
  const at = (id) => ({ x: budget[id].x * METRES_PER_UNIT, z: budget[id].z * METRES_PER_UNIT });
  const ids = (id, max) => sitesNear(list, at(id), [], { max }).map((s) => s.id);
  assert.deepEqual(ids('praca-republica', 2), ['natal/republica', 'natal/mercado']);
  assert.deepEqual(ids('avenida-central', 2), ['natal/avenida', 'natal/mercado']);
  assert.deepEqual(ids('praca-republica', 1), ['natal/republica']);
  assert.deepEqual(ids('avenida-central', 1), ['natal/avenida']);
});

test('rule 20: green_ok is for a claim:true row of a large kind, with a reason', () => {
  const lawn = { area: 1, id: 'w1', kind: 'grass', xy: [[-30, -30], [30, -30], [30, 30], [-30, 30]] };
  const row = (over) => ({ kind: 'roda-gigante', solid_r: 6, claim: true, ...over });
  assert.equal(placeOf(row(), worldOf({ green: [lawn] }))[0].rule, 20, 'no reason, no waiver');
  assert.deepEqual(placeOf(row({ green_ok: 'the source puts it here' }), worldOf({ green: [lawn] })), []);
  assert.equal(placeOf(row({ claim: false, green_ok: 'a look choice' }), worldOf({ green: [lawn] }))[0].rule, 20, 'a claim:false row has no waiver');
  const doc = (p) => ({ v: 1, sets: [{ id: 's', calendar_id: 'c', usual_from: '12-01', sites: [{ ...SITE, anchor: 'x', props: [{ dx: 0, dz: 0, ry: 0, source: 'x', ...p }] }] }] });
  has(dressingErrors(doc(row({ claim: false, green_ok: 'x' })), { lat0: 41.5503 }), /^\[20\] .*green_ok is a reason string on a claim:true row/);
  has(dressingErrors(doc(row({ green_ok: '' })), { lat0: 41.5503 }), /^\[20\] .*green_ok is a reason string/);
  has(dressingErrors(doc({ kind: 'banca', solid_r: 1.8, claim: true, green_ok: 'x' }), { lat0: 41.5503 }), /^\[20\] .*green_ok is a reason string/);
});

test('rule 20 (v2c): green_ok also waives a claim:false row of casa-pai-natal, and nothing else that is claim:false', () => {
  const lawn = { area: 1, id: 'w1', kind: 'grass', xy: [[-30, -30], [30, -30], [30, 30], [-30, 30]] };
  const house = (over) => ({ kind: 'casa-pai-natal', solid_r: 2.5, claim: false, ...over });
  assert.equal(placeOf(house(), worldOf({ green: [lawn] }))[0].rule, 20, 'no reason, no waiver');
  assert.deepEqual(placeOf(house({ green_ok: 'the real house stands in the garden' }), worldOf({ green: [lawn] })), []);
  assert.equal(placeOf(house({ green_ok: '  ' }), worldOf({ green: [lawn] }))[0].rule, 20, 'a blank reason is no reason');
  assert.equal(placeOf({ kind: 'carrossel', solid_r: 4.5, claim: false, green_ok: 'x' }, worldOf({ green: [lawn] }))[0].rule, 20, 'a claim:false carousel has no waiver');
  const doc = (p) => ({ v: 1, sets: [{ id: 's', calendar_id: 'c', usual_from: '12-01', sites: [{ ...SITE, anchor: 'x', props: [{ dx: 0, dz: 0, ry: 0, source: 'x', ...p }] }] }] });
  assert.ok(!dressingErrors(doc(house({ green_ok: 'the real house stands in the garden' })), { lat0: 41.5503 }).some((m) => m.startsWith('[20]')));
  has(dressingErrors(doc(house({ green_ok: '' })), { lat0: 41.5503 }), /^\[20\] .*green_ok is a reason string/);
  has(dressingErrors(doc({ kind: 'banca', solid_r: 1.8, claim: false, green_ok: 'x' }), { lat0: 41.5503 }), /^\[20\] .*green_ok is a reason string/);
  has(dressingErrors(doc({ kind: 'carrossel', solid_r: 4.5, claim: false, green_ok: 'x' }), { lat0: 41.5503 }), /^\[20\] .*green_ok is a reason string/);
});

test('placement rule 20: a large solid prop keeps 10 % or less of its footprint on OSM grass, garden or park', () => {
  const lawn = (x0, y0, x1, y1, area = 1) => ({ area, id: 'w1', kind: 'grass', xy: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
  const hit = (g, prop = rink) => placeOf(prop, worldOf({ green: g }));
  assert.equal(hit([lawn(-30, -30, 30, 30)])[0].rule, 20, 'the rink on a lawn');
  assert.match(hit([lawn(-30, -30, 30, 30)])[0].reason, /100 % of the footprint on an OSM grass/);
  assert.equal(hit([lawn(-30, -30, 30, 0)])[0].rule, 20, 'half on a lawn');
  assert.deepEqual(hit([lawn(7, -30, 30, 30)]), [], 'next to the lawn, not on it');
  // the rink spans y -10..10 (20 m): a strip 1.5 m deep is 7.5 %, a strip 3 m deep is 15 %
  assert.deepEqual(hit([lawn(-30, 8.5, 30, 30)]), [], '7.5 % passes');
  assert.equal(hit([lawn(-30, 7, 30, 30)])[0].rule, 20, '15 % fails');
  // a hole in the area (a second ring of the same area) is open ground
  assert.deepEqual(hit([lawn(-30, -30, 30, 30, 1), lawn(-8, -12, 8, 12, 1)]), [], 'the rink stands in the hole');
  // two separate areas do not cancel each other
  assert.equal(hit([lawn(-30, -30, 30, 30, 1), lawn(-8, -12, 8, 12, 2)])[0].rule, 20);
  assert.deepEqual(hit([lawn(-30, -30, 30, 30)], { kind: 'rena', solid_r: 0.9 }), []);
  const stall = { kind: 'banca', solid_wd: [2, 3] }, string = { kind: 'festao', solid_r: 0.35, dx: 0, dz: 0, dx2: 9, dz2: 0 };
  assert.equal(hit([lawn(-30, -30, 30, 30)], stall)[0].rule, 20, 'a stall on the lawn');
  assert.deepEqual(hit([lawn(1, -30, 30, 30)], stall), [], 'a stall with its back at the kerb');
  assert.deepEqual(hit([lawn(8, -30, 30, 30)], string).map((x) => x.id.endsWith('anchor B')), [true], 'one pole of a string on the lawn');
  assert.deepEqual(hit([lawn(9.5, -30, 30, 30)], string), [], 'both poles inside the kerb');
  // each anchor of the gate is tested: only B on the lawn names anchor B
  const gate = { kind: 'portico-mercado', solid_r: 1.6, dx: 0, dz: 0, dx2: 12, dz2: 0 };
  const v = hit([lawn(8, -5, 30, 5)], gate);
  assert.deepEqual(v.map((x) => [x.rule, x.id.endsWith('anchor B')]), [[20, true]]);
  assert.deepEqual(hit([], rink), [], 'no green, no hit');
  const doc = { v: 1, sets: [{ id: 's', calendar_id: 'c', usual_from: '12-01', sites: [{ ...SITE, anchor: 'x', props: [{ kind: 'carrossel', dx: 0, dz: 0, ry: 0, solid_r: 4.5, claim: false }] }] }] };
  assert.ok(dressingErrors(doc, { world: worldOf({ green: [lawn(-30, -30, 30, 30)] }), lat0: 41.5503 }).some((e) => /^\[20\] t\/site prop 0 \(carrossel\): 100 %/.test(e)));
});

test('rule 20 on the real data: the carousel, the gate, the stage and the wheel stand on paving', async () => {
  const world = await loadDressingWorld();
  assert.ok(world.green.length > 500, 'the OSM green areas loaded');
  const bad = placementViolations(DOC, world, LAT0).filter((v) => v.rule === 20);
  assert.deepEqual(bad, []);
  const market = clone(DOC);
  const stalls = market.sets[0].sites.find((s) => s.id === 'natal/mercado').props;
  [stalls[1].dx, stalls[1].dz] = [6, -42];
  assert.deepEqual(placementViolations(market, world, LAT0).map((v) => [v.rule, v.id]), [[20, 'natal/mercado prop 1 (banca)']], 'the lawn spot of the owner screenshot of 2026-12-22');
  // the old carousel spot (dx 14, dz 39) stood on a garden bed
  const old = clone(DOC);
  const car = old.sets[0].sites[0].props.find((p) => p.kind === 'carrossel');
  [car.dx, car.dz] = [14, 39];
  assert.deepEqual(placementViolations(old, world, LAT0).filter((v) => v.rule === 20).map((v) => v.id), ['natal/republica prop 2 (carrossel)']);
});

test('rule 18 (dream round): over_fountain waives the water part of a landmark outline for the tree and its stage only', () => {
  const water = { id: 'landmark praca-republica water#1', xy: [[-9, -9], [9, -9], [9, 9], [-9, 9]] };
  const wall = { id: 'landmark praca-republica building#2', xy: [[-9, -9], [9, -9], [9, 9], [-9, 9]] };
  const stage = (over) => ({ kind: 'palco-arvore', solid_r: 11.4, claim: false, ...over });
  assert.equal(placeOf(stage(), worldOf({ polys: [water] }))[0].rule, 18, 'no reason, no waiver');
  assert.deepEqual(placeOf(stage({ over_fountain: 'the stage covers the fountain' }), worldOf({ polys: [water] })), []);
  assert.equal(placeOf(stage({ over_fountain: 'the stage covers the fountain' }), worldOf({ polys: [wall] }))[0].rule, 18, 'a building is never waived');
  const doc = (p) => ({ v: 1, sets: [{ id: 's', calendar_id: 'c', usual_from: '12-01', sites: [{ ...SITE, anchor: 'x', props: [{ dx: 0, dz: 0, ry: 0, source: 'x', claim: false, ...p }] }] }] });
  has(dressingErrors(doc({ kind: 'banca', solid_r: 1.8, over_fountain: 'x' }), { lat0: 41.5503 }), /^\[18\] .*over_fountain is a reason string on arvore-natal and palco-arvore only/);
});

test('placement: dressingErrors reports each violation as [rule] with the prop id', () => {
  const doc = { v: 1, sets: [{ id: 's', calendar_id: 'c', usual_from: '12-01', sites: [{ ...SITE, anchor: 'x', props: [{ kind: 'pista-gelo', dx: 0, dz: 14, ry: 0, solid_wd: [12, 20], claim: false }] }] }] };
  const errs = dressingErrors(doc, { world: worldOf({ trees: [[0, 14]] }), lat0: 41.5503 });
  assert.ok(errs.some((e) => /^\[16\] t\/site prop 0 \(pista-gelo\): .*carriageway/.test(e)), JSON.stringify(errs));
  assert.ok(errs.some((e) => /^\[17\] t\/site prop 0 \(pista-gelo\): .*tree trunk/.test(e)), JSON.stringify(errs));
  assert.ok(!dressingErrors(doc, { lat0: 41.5503 }).some((e) => /^\[1[678]\]/.test(e)), 'no world, no placement rules');
});

test('placement: the real data/dressing.json has 0 violations against the real world', async () => {
  const world = await loadDressingWorld();
  assert.ok(world.trees.length > 1000 && world.polys.length > 10000, 'the world loaded');
  assert.deepEqual(placementViolations(DOC, world, LAT0), []);
  // the old rink spot at Campo da Vinha is on a carriageway and among the plane trees
  const old = clone(DOC);
  const site = old.sets[0].sites.find((s) => s.id === 'natal/municipal');
  site.props[1].dx = (-8.428701 + 8.427766) * Math.cos((LAT0 * Math.PI) / 180) * M_LON;
  site.props[1].dz = (41.55178 - 41.551108) * M_LAT;
  site.props[1].ry = 0;
  const v = placementViolations(old, world, LAT0).filter((x) => /pista-gelo/.test(x.id));
  assert.deepEqual(v.map((x) => x.rule).sort(), [16, 17, 20]); // the old spot is also on an OSM lawn (rule 20)
});

test('constants of the spec', () => {
  assert.deepEqual([SITE_NEAR_M, SITE_FAR_M, SWAP_M], [350, 450, 60]);
});
