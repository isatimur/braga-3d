import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEAT_S, CLAPS, COUNT_IN, SAVE_KEY, TUNE, clapsOnBeat, cleanSave, createKeepUps, createStore, fill, flightS, metCount, wayTo } from '../src/locals-core.js';
import { PEOPLE } from '../src/street-missions-data.js';
import { findPtBr, lines, mixedLine } from './pt-markers.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const doc = read('data/locals.json');
const landmarks = read('data/landmarks.json');
const city = read('cities/braga.json');
const pets = read('data/pets.json');
const ids = doc.people.map((p) => p.id);
const PRACA = [41.551283, -8.422872];
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 111320 * Math.cos((41.55 * Math.PI) / 180));
const all = lines(doc, 'locals');

test('every line has pt, en and ru, and none is marked as reviewed', () => {
  assert.equal(doc.review.status, 'unreviewed');
  assert.ok(all.length > 60);
  for (const { path, line } of all) {
    for (const lang of ['pt', 'en', 'ru']) assert.ok(typeof line[lang] === 'string' && line[lang].trim(), `${path}.${lang}`);
    assert.equal(line.reviewed, false, path);
  }
});

test('the three languages of a line use the same placeholders', () => {
  const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  for (const { path, line } of all) {
    assert.equal(holes(line.en), holes(line.pt), path);
    assert.equal(holes(line.ru), holes(line.pt), path);
  }
});

test('the Portuguese is European and says tu', () => {
  for (const { path, line } of all) {
    assert.deepEqual(findPtBr(line.pt), [], path);
    assert.equal(mixedLine(line.pt), null, path);
  }
});

test('six people, each with a place, a hail, four lines and one small game', () => {
  assert.equal(doc.fiction, true);
  assert.equal(new Set(ids).size, 6);
  assert.deepEqual(doc.people.map((p) => p.play.kind).sort(), ['clap', 'cone', 'keepups', 'proverb', 'quiz', 'way']);
  for (const p of doc.people) {
    assert.ok(p.lines.length >= 4, p.id);
    for (const { pt } of p.lines) assert.ok(pt.length <= 90, `${p.id}: ${pt}`);
    assert.ok(p.hail.pt && Number.isFinite(p.face_deg), p.id);
  }
});

test('the people stand near the centre, apart from each other and from the Praça', () => {
  for (const p of doc.people) {
    assert.ok(metres(p.at, city.locals.centre) < 300, p.id);
    assert.ok(metres(p.at, PRACA) > 60, `${p.id} is ${metres(p.at, PRACA).toFixed(0)} m from the Praça`);
    for (const q of doc.people) if (q !== p) assert.ok(metres(p.at, q.at) > 40, `${p.id} and ${q.id}`);
    for (const m of PEOPLE) assert.ok(metres(p.at, m.at) > 12, `${p.id} and ${m.id}`);
    for (const r of pets.residents) assert.ok(metres(p.at, r.at) > 5, `${p.id} and ${r.name}`);
  }
});

test('the names are not the names of the mission people', () => {
  const taken = PEOPLE.map((m) => m.name);
  for (const p of doc.people) assert.ok(!taken.includes(p.name.pt), p.name.pt);
});

test('each quiz answer is a fact of its landmark', () => {
  const { questions } = doc.people.find((p) => p.id === 'estudante').play;
  assert.ok(questions.length >= 1);
  for (const q of questions) {
    const place = landmarks.find((l) => l.id === q.fact);
    assert.equal(q.choices.length, 3, q.id);
    assert.equal(new Set(q.choices).size, 3, q.id);
    assert.ok([place.year, ...place.facts_ru].join(' ').includes(q.choices[q.answer]), q.id);
  }
});

test('the directions lead to landmarks of the map', () => {
  const { places } = doc.people.find((p) => p.id === 'vizinha').play;
  assert.equal(places.length, 3);
  for (const { landmark } of places) assert.ok(landmarks.some((l) => l.id === landmark), landmark);
});

test('a broken, old or foreign save reads as a clean one', () => {
  const empty = { v: 1, met: {}, keepups: 0, asked: 0, told: 0, party: false };
  for (const raw of [null, '', '{', '[]', '7', 'null', '{"v":2,"met":{"avo":20261223}}']) assert.deepEqual(cleanSave(raw, ids), empty);
  const mixed = JSON.stringify({ v: 1, met: { avo: 20261223, stranger: 20261223, bola: 'yes' }, keepups: -4, asked: 2, told: 1.5, party: 'true' });
  assert.deepEqual(cleanSave(mixed, ids), { ...empty, met: { avo: 20261223 }, asked: 2 });
});

test('the store saves under its own key', () => {
  const box = new Map();
  const store = createStore(ids, () => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }));
  store.update((s) => { s.met.avo = 20261223; });
  assert.deepEqual([...box.keys()], [SAVE_KEY]);
  assert.equal(metCount(store.read()), 1);
});

test('blocked storage keeps the save in memory', () => {
  const blockedRead = createStore(ids, () => { throw new Error('blocked'); });
  blockedRead.update((s) => { s.met.bola = 20261223; });
  assert.equal(blockedRead.read().met.bola, 20261223);
  const full = createStore(ids, () => ({ getItem: () => null, setItem: () => { throw new Error('full'); } }));
  full.update((s) => { s.met.avo = 20261223; });
  full.update((s) => { s.met.bola = 20261223; });
  assert.equal(metCount(full.read()), 2);
});

test('wayTo gives the distance and the side as the walker sees it', () => {
  const from = { x: 0, z: 0, yaw: 0 };
  assert.deepEqual(wayTo(from, { x: 0, z: -25 }, 0.25), { metres: 100, side: 'ahead' });
  assert.equal(wayTo(from, { x: 25, z: 0 }, 0.25).side, 'right');
  assert.equal(wayTo(from, { x: -25, z: 0 }, 0.25).side, 'left');
  assert.equal(wayTo(from, { x: 0, z: 25 }, 0.25).side, 'behind');
  assert.equal(wayTo({ ...from, yaw: Math.PI / 2 }, { x: 25, z: 0 }, 0.25).side, 'ahead');
  assert.equal(wayTo({ ...from, yaw: 7 * Math.PI }, { x: 0, z: 25 }, 0.25).side, 'ahead');
});

test('claps count on the beat, once each, and mashing the button does not win', () => {
  const perfect = Array.from({ length: CLAPS }, (_, k) => (COUNT_IN + k) * BEAT_S);
  assert.equal(clapsOnBeat(perfect), CLAPS);
  assert.equal(clapsOnBeat(perfect.map((s) => s + 0.1)), CLAPS);
  assert.equal(clapsOnBeat(perfect.map((s) => s + BEAT_S / 2)), 0);
  const fromTheStart = Array.from({ length: COUNT_IN + CLAPS }, (_, k) => k * BEAT_S);
  assert.equal(clapsOnBeat(fromTheStart), CLAPS);
  assert.equal(clapsOnBeat(perfect.map((s) => s + 0.2)), 0);
  assert.equal(clapsOnBeat(perfect.map((s) => s + 0.2), 0.2), CLAPS);
  assert.equal(clapsOnBeat([]), 0);
  assert.equal(clapsOnBeat(Array.from({ length: 80 }, (_, k) => k * 0.08)), 0);
});

test('the tune is in order and fits the game', () => {
  TUNE.forEach(([beat], k) => assert.ok(k === 0 || beat > TUNE[k - 1][0]));
  assert.ok(TUNE.at(-1)[0] < COUNT_IN + CLAPS);
});

const run = (game, seconds) => { for (let s = 0; s < seconds - 1e-9; s += 0.01) game.update(0.01); };

test('keep-ups: a kick on the line counts, an early one ends the game', () => {
  const game = createKeepUps();
  run(game, flightS(0));
  assert.ok(game.ready);
  assert.equal(game.tap(), true);
  run(game, flightS(1));
  assert.equal(game.tap(), true);
  assert.equal(game.count, 2);
  run(game, 0.2);
  assert.equal(game.tap(), false);
  assert.equal(game.over, true);
  assert.equal(game.tap(), false);
  assert.equal(game.count, 2);
});

test('keep-ups: a missed ball falls, and the flight gets shorter only at full motion', () => {
  const game = createKeepUps();
  run(game, flightS(0) + 0.3);
  assert.equal(game.over, true);
  assert.ok(flightS(5) < flightS(0));
  assert.ok(flightS(500) > 0.5);
  assert.equal(flightS(20, true), flightS(0, true));
});

test('fill puts values in and leaves no holes', () => {
  assert.equal(fill('{n} de {total}', { n: 2, total: 6 }), '2 de 6');
  assert.equal(fill('{gone}'), '');
});
