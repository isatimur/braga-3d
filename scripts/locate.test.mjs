// src/locate-core.js: the pure rules of "You are here".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S } from '../src/geo.js';
import { installLocate } from '../src/locate.js';
import { areaOf, distanceKm, distanceMessage, errorKind, isInside, kmFromCentre, ringRadius, step, OFF, text, watching } from '../src/locate-core.js';

const braga = JSON.parse(readFileSync(new URL('../cities/braga.json', import.meta.url), 'utf8'));
const area = areaOf(braga);

test('inside and outside the Braga area', () => {
  assert.equal(isInside(41.5498, -8.427, area), true); // Sé
  assert.equal(isInside(38.7223, -9.1393, area), false); // Lisboa
  assert.equal(isInside(41.47, -8.55, area), true); // corner is inside
  assert.equal(isInside(41.469, -8.4, area), false);
  assert.equal(isInside(NaN, -8.4, area), false);
  assert.equal(isInside(41.5, undefined, area), false);
  assert.equal(isInside(41.5, -8.4, null), false);
});

test('all four edges of the real wide_bbox: on the edge is inside, just past it is outside', () => {
  const { s, w, n, e } = braga.wide_bbox;
  const mid = { lat: (s + n) / 2, lon: (w + e) / 2 };
  const d = 0.0005;
  assert.equal(isInside(s, mid.lon, area), true);
  assert.equal(isInside(n, mid.lon, area), true);
  assert.equal(isInside(mid.lat, w, area), true);
  assert.equal(isInside(mid.lat, e, area), true);
  assert.equal(isInside(s - d, mid.lon, area), false);
  assert.equal(isInside(n + d, mid.lon, area), false);
  assert.equal(isInside(mid.lat, w - d, area), false);
  assert.equal(isInside(mid.lat, e + d, area), false);
});

test('areaOf prefers wide_bbox over core_bbox, then falls back', () => {
  assert.deepEqual(areaOf({ wide_bbox: { s: 2 }, core_bbox: { s: 1 } }), { s: 2 });
  assert.deepEqual(areaOf({ core_bbox: { s: 1 } }), { s: 1 });
  assert.equal(areaOf({}), null);
  assert.equal(areaOf(braga), braga.wide_bbox);
});

test('kmFromCentre rounds to whole km', () => {
  const o = braga.origin;
  const at = (km) => ({ lat: o.lat + km / 111.195, lon: o.lon });
  assert.equal(kmFromCentre(at(2.4).lat, at(2.4).lon, o), 2);
  assert.equal(kmFromCentre(at(2.6).lat, at(2.6).lon, o), 3);
  assert.equal(kmFromCentre(at(0.3).lat, at(0.3).lon, o), 1); // floor of 1
});

test('ring scale with the real S from geo.js', () => {
  assert.ok(S > 0 && Number.isFinite(S));
  assert.equal(ringRadius(40, S), 40 * S);
  assert.equal(ringRadius(1, S), 8 * S);
  assert.equal(ringRadius(99999, S), 800 * S);
});

test('step: locating + timeout is an error/timeout; error while outside', () => {
  assert.deepEqual(step({ phase: 'locating' }, { type: 'error', code: 3 }), { phase: 'error', kind: 'timeout' });
  assert.deepEqual(step({ phase: 'outside', km: 9 }, { type: 'error', code: 2 }), { phase: 'error', kind: 'unavailable' });
  // while on, a lost signal or a timeout keeps the session; only a denial ends it
  const on = { phase: 'on' };
  assert.equal(step(on, { type: 'error', code: 2 }), on);
  assert.equal(step(on, { type: 'error', code: 3 }), on);
  assert.deepEqual(step(on, { type: 'error', code: 1 }), { phase: 'error', kind: 'denied' });
});

test('distance to the city centre', () => {
  assert.ok(Math.abs(distanceKm({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }) - 111.19) < 0.1);
  const lisbon = kmFromCentre(38.7223, -9.1393, braga.origin);
  assert.ok(lisbon >= 315 && lisbon <= 325, `lisbon ${lisbon}`);
  assert.equal(kmFromCentre(braga.origin.lat, braga.origin.lon, braga.origin), 1); // never 0
});

test('accuracy ring: clamped and scaled', () => {
  const s = 0.25;
  assert.equal(ringRadius(40, s), 10);
  assert.equal(ringRadius(1, s), 8 * s); // floor
  assert.equal(ringRadius(50000, s), 800 * s); // ceiling
  assert.equal(ringRadius(undefined, s), 8 * s);
  assert.equal(ringRadius(NaN, s), 8 * s);
});

test('error codes map to three kinds', () => {
  assert.deepEqual([1, 2, 3, 0, undefined].map(errorKind), ['denied', 'unavailable', 'timeout', 'unavailable', 'unavailable']);
});

test('state machine: tap, fix inside, tap off', () => {
  let s = step(OFF, { type: 'tap' });
  assert.equal(s.phase, 'locating');
  assert.equal(watching(s), true);
  s = step(s, { type: 'fix', inside: true, km: 1 });
  assert.equal(s.phase, 'on');
  s = step(s, { type: 'fix', inside: true, km: 1 }); // a watch update
  assert.equal(s.phase, 'on');
  s = step(s, { type: 'tap' });
  assert.equal(s.phase, 'off');
  assert.equal(watching(s), false);
});

test('state machine: outside, errors, late answers', () => {
  let s = step(step(OFF, { type: 'tap' }), { type: 'fix', inside: false, km: 280 });
  assert.deepEqual(s, { phase: 'outside', km: 280 });
  assert.equal(watching(s), false);
  assert.equal(step(s, { type: 'tap' }).phase, 'locating'); // try again
  s = step(step(OFF, { type: 'tap' }), { type: 'error', code: 1 });
  assert.deepEqual(s, { phase: 'error', kind: 'denied' });
  assert.equal(step(s, { type: 'tap' }).phase, 'locating');
  // answers after the visitor turned it off are dropped
  assert.equal(step(OFF, { type: 'fix', inside: true, km: 1 }), OFF);
  assert.equal(step(OFF, { type: 'error', code: 2 }), OFF);
  // a timeout while the marker shows keeps it; a denial ends it
  const on = { phase: 'on' };
  assert.equal(step(on, { type: 'error', code: 3 }), on);
  assert.deepEqual(step(on, { type: 'error', code: 1 }), { phase: 'error', kind: 'denied' });
  // the visitor walks out of the area
  assert.equal(step(on, { type: 'fix', inside: false, km: 5 }).phase, 'outside');
});

test('texts exist in pt, en, ru; the distance message is correct', () => {
  for (const key of ['label', 'aria', 'denied', 'unavailable', 'timeout']) {
    for (const l of ['pt', 'en', 'ru']) assert.ok(text(key, l).length > 3, `${key} ${l}`);
    assert.notEqual(text(key, 'pt'), text(key, 'en'), `${key} pt differs from en`);
    assert.notEqual(text(key, 'ru'), text(key, 'en'), `${key} ru differs from en`);
  }
  assert.doesNotMatch(text('denied', 'en'), /browser/);
  assert.match(text('denied', 'pt'), /dispositivo/);
  assert.match(text('denied', 'ru'), /устройства/);
  // a city without name_ru_cases: the plain name is used
  assert.equal(distanceMessage(5, { name: { en: 'Faro', ru: 'Фару' } }, 'ru'), 'Вы в 5 км от Фару.');
  assert.equal(distanceMessage(280, braga, 'pt'), 'Estás a 280 km de Braga.');
  assert.equal(distanceMessage(280, braga, 'en'), 'You are 280 km from Braga.');
  assert.equal(distanceMessage(280, braga, 'ru'), 'Вы в 280 км от Браги.');
  assert.match(distanceMessage(1234, braga, 'en'), /1,234 km/);
});

// ---- wiring of src/locate.js, with stubs (no browser) ----
function makeEnv({ geo = true, lang = 'en' } = {}) {
  const listeners = {};
  const classes = new Set();
  const btn = {
    attrs: {},
    listeners: {},
    children: [],
    classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), has: (c) => classes.has(c) },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(t, f) { this.listeners[t] = f; },
    append(c) { this.children.push(c); },
  };
  const bodyClasses = new Set();
  const doc = {
    hidden: false,
    body: { classList: { contains: (c) => bodyClasses.has(c) } },
    createElement: (tag) => (tag === 'button' ? btn : { tag, className: '', textContent: '' }),
    querySelector: () => null,
    addEventListener: (t, f) => { listeners[t] = f; },
  };
  globalThis.document = doc;
  const geoCalls = { watch: 0, cleared: [], handlers: null };
  const geolocation = geo ? {
    watchPosition(ok, err) { geoCalls.watch += 1; geoCalls.handlers = { ok, err }; return 100 + geoCalls.watch; },
    clearWatch(id) { geoCalls.cleared.push(id); },
  } : undefined;
  const events = [];
  const toasts = [];
  const flights = [];
  const added = [];
  const scene = { add: (o) => added.push(o), remove: (o) => added.splice(added.indexOf(o), 1) };
  const camera = { position: { x: 0, y: 50, z: 50 } };
  const rig = { controls: { target: { x: 0, y: 0, z: 0 } }, flyTo: (...a) => flights.push(a) };
  const api = installLocate({
    scene, camera, rig, project: () => ({ x: 1, z: 2 }), heightAt: () => 0, city: braga, origin: braga.origin,
    toast: (m, ms) => toasts.push([m, ms]), lang, emit: (n, d) => events.push([n, { city: 'braga', ...d }]), geolocation,
  });
  const tap = () => btn.listeners.click();
  const fix = (lat, lon, accuracy = 20) => geoCalls.handlers.ok({ coords: { latitude: lat, longitude: lon, accuracy } });
  return { api, btn, classes, bodyClasses, doc, listeners, geoCalls, events, toasts, flights, added, tap, fix };
}

const SE = [41.5503, -8.427];

test('wiring: inside tap emits locate_used once with the type only; later fixes do not emit', () => {
  const e = makeEnv();
  e.tap();
  assert.equal(e.btn.attrs['aria-pressed'], 'true');
  assert.ok(e.classes.has('is-busy'));
  e.fix(...SE, 12);
  assert.equal(e.api.state.phase, 'on');
  assert.deepEqual(e.events, [['locate_used', { city: 'braga', type: 'inside' }]]);
  assert.deepEqual(Object.keys(e.events[0][1]).sort(), ['city', 'type']); // no lat, lon or accuracy
  assert.ok(e.classes.has('is-on') && !e.classes.has('is-busy'));
  assert.equal(e.added.length, 1);
  assert.equal(e.flights.length, 1);
  e.fix(41.551, -8.428, 9);
  e.fix(41.552, -8.428, 9);
  assert.equal(e.events.length, 1);
  assert.equal(e.flights.length, 1); // only the first fix flies
});

test('wiring: outside fix emits type outside, toasts the distance, clears the watch', () => {
  const e = makeEnv();
  e.tap();
  e.fix(38.7223, -9.1393, 30);
  assert.deepEqual(e.events, [['locate_used', { city: 'braga', type: 'outside' }]]);
  assert.match(e.toasts[0][0], /km from Braga/);
  assert.deepEqual(e.geoCalls.cleared, [101]);
  assert.equal(e.added.length, 0);
  assert.equal(e.btn.attrs['aria-pressed'], 'false');
});

test('wiring: second tap clears the watch and removes the marker; a late fix is ignored', () => {
  const e = makeEnv();
  e.tap();
  const { ok } = e.geoCalls.handlers;
  e.fix(...SE);
  e.tap();
  assert.deepEqual(e.geoCalls.cleared, [101]);
  assert.equal(e.api.state.phase, 'off');
  assert.equal(e.added.length, 0);
  assert.equal(e.btn.attrs['aria-pressed'], 'false');
  assert.ok(!e.classes.has('is-on'));
  ok({ coords: { latitude: SE[0], longitude: SE[1], accuracy: 5 } }); // late answer
  assert.equal(e.api.state.phase, 'off');
  assert.equal(e.added.length, 0);
  assert.equal(e.events.length, 1);
});

test('wiring: an error clears the watch and toasts the kind', () => {
  const e = makeEnv();
  e.tap();
  e.geoCalls.handlers.err({ code: 1 });
  assert.deepEqual(e.geoCalls.cleared, [101]);
  assert.equal(e.api.state.phase, 'error');
  assert.match(e.toasts[0][0], /device settings/);
  assert.equal(e.events.length, 0);
});

test('wiring: no geolocation API gives the unavailable toast and no watch', () => {
  const e = makeEnv({ geo: false });
  e.tap();
  assert.equal(e.api.state.phase, 'error');
  assert.equal(e.api.state.kind, 'unavailable');
  assert.equal(e.toasts.length, 1);
  assert.equal(e.geoCalls.watch, 0);
});

test('wiring: stop() (walk, cinema, story) clears the watch, the marker and the button', () => {
  const e = makeEnv();
  e.tap();
  e.fix(...SE);
  e.api.stop();
  assert.deepEqual(e.geoCalls.cleared, [101]);
  assert.equal(e.api.state.phase, 'off');
  assert.equal(e.added.length, 0);
  assert.equal(e.btn.attrs['aria-pressed'], 'false');
  assert.ok(!e.classes.has('is-on') && !e.classes.has('is-busy'));
  e.api.stop(); // harmless twice
  assert.deepEqual(e.geoCalls.cleared, [101]);
});

test('wiring: stop() while still locating drops the late first fix', () => {
  const e = makeEnv();
  e.tap();
  const { ok } = e.geoCalls.handlers;
  e.api.stop();
  assert.deepEqual(e.geoCalls.cleared, [101]);
  ok({ coords: { latitude: SE[0], longitude: SE[1], accuracy: 5 } });
  assert.equal(e.events.length, 0);
  assert.equal(e.flights.length, 0);
  assert.equal(e.added.length, 0);
});

test('wiring: the first fix never flies the camera in walk or cinema mode', () => {
  for (const cls of ['is-walk', 'is-cinema']) {
    const e = makeEnv();
    e.bodyClasses.add(cls);
    e.tap();
    e.fix(...SE);
    assert.equal(e.api.state.phase, 'on');
    assert.equal(e.flights.length, 0, cls);
  }
});

test('wiring: a hidden page pauses the watch; a visible page resumes it', () => {
  const e = makeEnv();
  e.tap();
  e.fix(...SE);
  e.doc.hidden = true;
  e.listeners.visibilitychange();
  assert.deepEqual(e.geoCalls.cleared, [101]);
  assert.equal(e.api.state.phase, 'on'); // the marker stays
  e.doc.hidden = false;
  e.listeners.visibilitychange();
  assert.equal(e.geoCalls.watch, 2);
  // when it is off, becoming visible starts nothing
  e.api.stop();
  e.listeners.visibilitychange();
  assert.equal(e.geoCalls.watch, 2);
});

test('wiring: the button label is text, not markup', () => {
  const e = makeEnv({ lang: 'pt' });
  const label = e.btn.children[0];
  assert.equal(label.textContent, 'Onde estou');
  assert.equal(label.className, 'hbtn-label');
});
