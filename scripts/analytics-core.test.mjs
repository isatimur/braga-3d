// scripts/analytics-core.mjs and analytics-render.mjs: the monthly usage report.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildReport, monthOf } from './analytics-core.mjs';
import { renderReport } from './analytics-render.mjs';
import { parseEvents } from './analytics-report.mjs';

const root = new URL('../', import.meta.url);
const landmarks = JSON.parse(readFileSync(new URL('data/landmarks.json', root), 'utf8')).map((l) => ({ id: l.id, name: l.name_pt }));
const routes = ['classic-day', 'sacred', 'two-days'].map((id) => ({ id, name: id }));
const fixture = parseEvents(readFileSync(new URL('scripts/fixtures/events-braga-2026-12.ndjson', root), 'utf8'));
const run = (events, o = {}) => buildReport(events, { city: 'braga', month: '2026-12', landmarks, routes, ...o });
let seq = 0; // each helper event is its own visit unless the test names one
const ev = (name, ts, extra = {}) => ({ name, city: 'braga', route: null, stop: null, attempt: null, type: null, lang: 'pt', ts, visit: `t-${++seq}`, ...extra });

test('fixture: counts', () => {
  assert.equal(fixture.bad, 0);
  const r = run(fixture.events);
  assert.equal(r.visits, 9);
  assert.equal(r.placeOpens, 19);
  assert.equal(r.placesReached, 10);
  assert.deepEqual(r.places.slice(0, 2).map((p) => [p.id, p.count]), [['bom-jesus', 4], ['se-braga', 4]]);
  assert.equal(r.routeStartsTotal, 3);
  assert.deepEqual(r.routeStarts.map((p) => [p.id, p.count]), [['classic-day', 2], ['sacred', 1]]);
  assert.equal(r.routeCompletions, 1);
  assert.deepEqual(r.languages.map((l) => [l.id, l.count]), [['pt', 6], ['en', 2], ['ru', 1]]);
  assert.deepEqual(r.countries.rows.map((c) => [c.id, c.count]), [['PT', 4], ['GB', 1], ['ES', 1], ['DE', 1], ['US', 1], ['FR', 1]]);
});

test('fixture: visits, page views, bots, platform, device, referrers, campaigns', () => {
  const r = run(fixture.events);
  assert.equal(r.visits, 9, 'distinct visit ids; the bot visit, other months and the other city are out');
  assert.equal(r.pageViews, 9);
  assert.equal(r.botsExcluded, 3);
  assert.deepEqual(r.platforms.map((p) => [p.id, p.count]), [['web', 7], ['ios-app', 2]]);
  assert.deepEqual(r.devices.map((p) => [p.id, p.count]), [['phone', 5], ['tablet', 1], ['desktop', 3]]);
  assert.deepEqual(r.referrers.map((p) => [p.id, p.count]), [['(direct)', 5], ['google.com', 2], ['instagram.com', 1], ['bing.com', 1]]);
  assert.deepEqual(r.campaigns.map((p) => [p.id, p.count]), [['qr / print / braga-qr', 1]]);
});

test('fixture: unique visitors are per day only', () => {
  const r = run(fixture.events);
  const day = Object.fromEntries(r.uniqueVisitorsPerDay.map((d) => [d.day, d.count]));
  assert.equal(day['2026-12-02'], 1, 'two visits, one daily hash');
  assert.equal(day['2026-12-12'], 1);
  assert.equal(day['2026-12-10'], undefined, 'bot hash not counted');
  assert.equal(r.uniqueVisitorsPeakDay, 1);
  assert.ok(!('uniqueVisitorsMonth' in r) && !('uniqueVisitors' in r), 'no weekly or monthly unique count');
  assert.match(renderReport(r, { cityName: 'Braga' }), /cannot be computed, by design/);
});

test('fixture: dispersal per visit', () => {
  const p = run(fixture.events).dispersal.perVisit;
  assert.equal(p.visitsWithPlaceOpen, 8);
  assert.equal(p.shareWithPlaceOpen, 8 / 9);
  assert.equal(p.visitsWithLesserPlace, 4); // v3, v5, v7, v8 reach a lesser place; v1, v2, v4, v6 stay on the top 5
  assert.equal(p.avgPlacesPerVisit, 19 / 8); // distinct known places per visit; not-a-place and bot opens do not count
});

test('a bot record counts only in botsExcluded', () => {
  const r = run([ev('city_opened', '2026-12-02T10:00:00Z', { is_bot: true, visit: 'bot-1', visitor: 'x' }), ev('city_opened', '2026-12-02T10:00:00Z', { visit: 'h-1', visitor: 'y' })]);
  assert.equal(r.visits, 1);
  assert.equal(r.botsExcluded, 1);
  assert.equal(r.eventsInMonth, 1);
});

test('fixture: dispersal with the top-5 rule', () => {
  const d = run(fixture.events).dispersal;
  assert.deepEqual(d.wellKnown.map((p) => p.id), ['bom-jesus', 'se-braga', 'sameiro', 'arco-porta-nova', 'praca-republica']);
  assert.equal(d.lesserOpens, 5);
  assert.equal(d.lesserShare, 5 / 19);
  assert.equal(d.lesserPlacesReached, 5);
  assert.equal(d.lesserPlacesTotal, landmarks.length - 5);
  assert.equal(d.neverOpened.length, landmarks.length - 10);
});

test('dispersal with a fixed headline list, and with no opens', () => {
  const d = run(fixture.events, { headline: ['se-braga', 'nope'] }).dispersal;
  assert.equal(d.rule, 'list');
  assert.deepEqual(d.wellKnown.map((p) => p.id), ['se-braga']);
  assert.equal(d.lesserShare, 15 / 19);
  assert.equal(run([]).dispersal.lesserShare, null);
});

test('months follow city time, boundaries inclusive at the start', () => {
  assert.equal(monthOf('2026-12-01T00:00:00Z'), '2026-12');
  assert.equal(monthOf('2026-11-30T23:59:59Z'), '2026-11');
  assert.equal(monthOf('2026-12-31T23:59:59Z'), '2026-12'); // winter: Lisbon = UTC
  assert.equal(monthOf('2027-01-01T00:00:00Z'), '2027-01');
  // summer: 23:30Z on 30 June is 00:30 on 1 July in Lisbon
  assert.equal(monthOf('2026-06-30T23:30:00Z'), '2026-07');
  assert.equal(monthOf('2026-06-30T23:30:00Z', 'UTC'), '2026-06');
  assert.equal(monthOf('not a date'), null);
  assert.equal(monthOf(undefined), null);
  assert.equal(monthOf(null), null);
  const r = run([ev('city_opened', '2026-11-30T23:59:59Z'), ev('city_opened', '2026-12-01T00:00:00Z'), ev('city_opened', '2026-12-31T23:59:59Z'), ev('city_opened', '2027-01-01T00:00:00Z')]);
  assert.equal(r.visits, 2);
});

test('other cities and bad records are skipped', () => {
  const r = run([ev('city_opened', '2026-12-02T10:00:00Z', { city: 'porto' }), null, 'x', 7, {}, ev('city_opened', 'bad'), ev('city_opened', '2026-12-02T10:00:00Z')]);
  assert.equal(r.visits, 1);
  assert.equal(run('nope').visits, 0);
});

test('unknown events, places, routes and languages never count', () => {
  const r = run([
    ev('mystery', '2026-12-02T10:00:00Z'),
    ev('landmark_selected', '2026-12-02T10:00:00Z', { stop: 'nowhere' }),
    ev('quest_started', '2026-12-02T10:00:00Z', { route: 'nowhere' }),
    ev('quest_completed', '2026-12-02T10:00:00Z', { route: 'nowhere' }),
    ev('city_opened', '2026-12-02T10:00:00Z', { lang: 'xx' }),
  ]);
  assert.equal(r.placeOpens, 0);
  assert.equal(r.routeStartsTotal, 0);
  assert.equal(r.routeCompletions, 0);
  assert.equal(r.visits, 5, 'a visit is a distinct visit id, whatever its events');
  assert.equal(r.languages.reduce((n, l) => n + l.count, 0), 0);
  assert.equal(r.eventsIgnored, 4);
});

test('no personal or free-text field reaches the output or the HTML', () => {
  const dirty = [
    ev('city_opened', '2026-12-02T10:00:00Z', { email: 'a@b.pt', ip: '203.0.113.9', user: 'Zeferino', utm_source: 'secret-tag', lat: 41.55, lon: -8.42 }),
    ev('landmark_selected', '2026-12-02T10:00:00Z', { stop: 'se-braga', email: 'a@b.pt', ip: '203.0.113.9', utm_campaign: 'secret-tag' }),
  ];
  const r = run(dirty);
  const html = renderReport(r, { cityName: 'Braga' });
  for (const s of ['a@b.pt', '203.0.113.9', 'Zeferino', 'secret-tag', '41.55', 'utm_']) {
    assert.ok(!JSON.stringify(r).includes(s), `json has ${s}`);
    assert.ok(!html.includes(s), `html has ${s}`);
  }
  assert.deepEqual(Object.keys(r).sort(), ['botsExcluded', 'campaigns', 'city', 'countries', 'devices', 'dispersal', 'eventsIgnored', 'eventsInMonth', 'languages', 'month', 'pageViews', 'placeOpens', 'places', 'placesReached', 'platforms', 'referrers', 'routeCompletions', 'routeStarts', 'routeStartsTotal', 'timeZone', 'uniqueVisitorsPeakDay', 'uniqueVisitorsPerDay', 'visits']);
});

test('render: sample banner, noindex, both languages, no script, escaped names', () => {
  const r = run(fixture.events);
  const sample = renderReport(r, { cityName: 'Braga', sample: true });
  assert.match(sample, /SAMPLE DATA/);
  assert.match(sample, /DADOS DE EXEMPLO/);
  assert.match(sample, /noindex/);
  assert.match(sample, /No cookies/);
  assert.match(sample, /Sem cookies/);
  assert.match(sample, /Visits by country/);
  assert.ok(!/<script/i.test(sample));
  const real = renderReport(r, { cityName: 'Braga' });
  assert.ok(!/SAMPLE DATA/.test(real));
  const evil = renderReport(run([ev('landmark_selected', '2026-12-02T10:00:00Z', { stop: 'x' })], { landmarks: [{ id: 'x', name: '<img src=x onerror=1>' }] }), { cityName: 'B' });
  assert.ok(!evil.includes('<img src=x'));
});

test('parseEvents: ndjson with a bad line, and a JSON array', () => {
  assert.deepEqual(parseEvents('{"a":1}\n\nnot json\n{"b":2}\n'), { events: [{ a: 1 }, { b: 2 }], bad: 1 });
  assert.deepEqual(parseEvents('[{"a":1}]'), { events: [{ a: 1 }], bad: 0 });
});
