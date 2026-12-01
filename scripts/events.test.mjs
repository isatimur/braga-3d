// src/events.js: one CustomEvent on window with a stable payload, and
// nothing sent or kept anywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const SOURCE = readFileSync(new URL('src/events.js', root), 'utf8');
const KEYS = ['name', 'city', 'route', 'stop', 'attempt', 'type', 'lang'];

test('emit dispatches p3d:event with the seven documented keys', async () => {
  globalThis.window = new EventTarget();
  const { emit, EVENT } = await import('../src/events.js');
  assert.equal(EVENT, 'p3d:event');
  const got = [];
  window.addEventListener(EVENT, (e) => got.push(e.detail));
  emit('quest_step_completed', { city: 'braga', route: 'old-town-on-foot', stop: 'se-braga', attempt: 2, type: 'find_on_map', lang: 'pt', extra: 'dropped' });
  emit('quest_started');
  assert.deepEqual(got[0], { name: 'quest_step_completed', city: 'braga', route: 'old-town-on-foot', stop: 'se-braga', attempt: 2, type: 'find_on_map', lang: 'pt' });
  assert.deepEqual(Object.keys(got[1]), KEYS, 'always the same keys, in order');
  assert.deepEqual(got[1], { name: 'quest_started', city: null, route: null, stop: null, attempt: null, type: null, lang: null });
  assert.ok(Object.isFrozen(got[0]), 'a listener cannot change what the next one sees');
  delete globalThis.window;
});

test('mochila_open carries the section id in type, with route and stop null', async () => {
  globalThis.window = new EventTarget();
  const { emit, EVENT } = await import('../src/events.js');
  const got = [];
  window.addEventListener(EVENT, (e) => got.push(e.detail));
  emit('mochila_open', { type: 'postcards' });
  assert.equal(got[0].name, 'mochila_open');
  assert.equal(got[0].type, 'postcards');
  assert.equal(got[0].route, null);
  assert.equal(got[0].stop, null);
  assert.ok(SOURCE.includes("'mochila_open'"), 'schema comment: mochila_open');
  delete globalThis.window;
});

test('place_visit carries the place id in stop, with route, attempt and type null', async () => {
  globalThis.window = new EventTarget();
  const { emit, EVENT } = await import('../src/events.js');
  const got = [];
  window.addEventListener(EVENT, (e) => got.push(e.detail));
  // the mapping of main.js festasEmit, copied; the next test pins that main.js still has it
  const festasEmit = (name, d) => emit(name, { city: 'braga', route: d.set ?? d.daily ?? null, stop: d.find ?? null, attempt: d.attempt ?? null, type: d.type ?? null, lang: 'pt' });
  festasEmit('place_visit', { find: 'casa-crivos' });
  assert.deepEqual(got[0], { name: 'place_visit', city: 'braga', route: null, stop: 'casa-crivos', attempt: null, type: null, lang: 'pt' });
  assert.ok(Object.isFrozen(got[0]));
  assert.ok(SOURCE.includes("'place_visit'"), 'schema comment: place_visit');
  assert.match(SOURCE, /on place_visit the place id/, 'schema comment: the stop entry');
  delete globalThis.window;
});

test('main.js festasEmit maps find to stop, so place_visit { find } lands in stop', () => {
  const main = readFileSync(new URL('src/main.js', root), 'utf8');
  assert.match(main, /const festasEmit = \(name, d\) => emit\(name, \{[^}]*route: d\.set \?\? d\.daily \?\? null, stop: d\.find \?\? null, attempt: d\.attempt \?\? null, type: d\.type \?\? null/);
});

test('the module sends nothing, keeps nothing, reads no identity or location', () => {
  const code = SOURCE.replace(/\/\/.*$/gm, ''); // the header comment may name the listener
  for (const word of ['fetch', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie', 'navigator', 'geolocation', 'location', 'import(']) {
    assert.ok(!code.includes(word), `src/events.js uses ${word}`);
  }
  assert.doesNotMatch(SOURCE, /^import /m, 'no imports: the module stays standalone');
});

test('the schema comment documents every key and every event the route fires', () => {
  for (const k of KEYS) assert.match(SOURCE, new RegExp(`^//\\s+${k}\\s`, 'm'), `schema comment: ${k}`);
  const quest = readFileSync(new URL('src/quest.js', root), 'utf8');
  const fired = new Set([...quest.matchAll(/track\('([a-z_]+)'/g)].map((m) => m[1]));
  assert.deepEqual([...fired].sort(), ['outbound_visit_clicked', 'quest_completed', 'quest_started', 'quest_step_completed']);
  for (const name of fired) assert.ok(SOURCE.includes(`'${name}'`), `schema comment: ${name}`);
});

test('the schema comment lists every task type, and the step event carries it', async () => {
  const { TASK_TYPES } = await import('../src/quest-tasks.js');
  for (const type of TASK_TYPES) assert.ok(SOURCE.includes(`'${type}'`), `schema comment: ${type}`);
  const quest = readFileSync(new URL('src/quest.js', root), 'utf8');
  assert.match(quest, /track\('quest_step_completed', .*, task\.type\);/,'quest_step_completed passes the task type');
});
