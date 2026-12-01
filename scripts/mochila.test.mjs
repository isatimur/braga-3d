// The Mochila core, rules, store and data (docs/specs/play-mobile-v3-phase-2.md, Gates item 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SAVE_KEY, emptyMochila, readMochilaSave, levelOf, mochilaModel, badgesFor, normPt, souvenirWords } from '../src/mochila-core.js';
import { stroke, nightYmd, hash01, sorteTap, grant, visit } from '../src/mochila-rules.js';
import { store, setVisitGuard, resetStore } from '../src/mochila-store.js';
import { mochilaErrors, mochilaNotices } from '../src/mochila-check.js';
import { cadernetaModel, emptySave } from '../src/festas-core.js';
import { MISSIONS } from '../src/street-missions-data.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const DOC = read('data/mochila.json');
const FESTAS = read('data/festas.json');
const DRESSING = read('data/dressing.json');
const LANDMARKS = read('data/landmarks.json');
const clone = (x) => structuredClone(x);
const item = (id) => DOC.items.find((r) => r.id === id);
// the 22 glossary lines of data/learn.json at main 90ae44e, so a later glossary cannot change the result
const GLOSSARY = ['o café', 'a pastelaria', 'a padaria', 'o restaurante', 'a farmácia', 'o banco', 'o multibanco', 'a casa de banho', 'a geladaria', 'a livraria', 'o museu', 'o hotel', 'o posto de turismo', 'a loja de roupa', 'o supermercado', 'a esplanada', 'o candeeiro', 'o guarda-sol', 'a mesa', 'a árvore', 'a Sé', 'o arco'];
const GLOSSARY_PT = new Set(GLOSSARY.map(normPt));

test('readMochilaSave: whole-save cases', () => {
  assert.deepEqual(readMochilaSave(null), { save: emptyMochila(), bad: null });
  for (const raw of ['{not json', '[]', '{"v":2}', '"x"', 'null']) {
    const r = readMochilaSave(raw);
    assert.equal(r.bad, raw, raw);
    assert.deepEqual(r.save, emptyMochila());
  }
  assert.deepEqual(readMochilaSave('{"v":1}'), { save: emptyMochila(), bad: null });
});

test('readMochilaSave: each field, one bad and one good', () => {
  const R = (o) => readMochilaSave(JSON.stringify({ v: 1, ...o })).save;
  // items
  const it = R({ items: { a: { first: 20261203, years: [2027, 2026, 2026, 1999, 3000, 2026.5, 'x'] }, b: { first: 20261203 }, c: { first: 20261399 }, d: {}, e: 5, f: { first: 20240229, years: [] } } }).items;
  assert.deepEqual(it.a, { first: 20261203, years: [2026, 2027] });
  assert.deepEqual(it.b, { first: 20261203 });
  assert.deepEqual(it.f, { first: 20240229 });
  for (const k of ['c', 'd', 'e']) assert.equal(k in it, false, k);
  // pets
  const pets = R({ pets: { ok: { d: 3, last: 20261203, n: 9 }, low: { d: 5, last: 20261203, n: 2 }, neg: { d: -1, last: 20261203, n: 1 }, str: { d: 'x', last: 20261203, n: 1 }, day: { d: 1, last: 20261399, n: 1 } } }).pets;
  assert.deepEqual(pets.ok, { d: 3, last: 20261203, n: 9 });
  assert.equal(pets.low.n, 5);
  for (const k of ['neg', 'str', 'day']) assert.equal(k in pets, false, k);
  // places
  const pl = R({ places: { ok: 20261201, bad: 'x', old: 18991231 } }).places;
  assert.deepEqual(pl, { ok: 20261201 });
  // sorte
  assert.equal(R({ sorte: { off: true } }).sorte.off, true);
  assert.equal(R({ sorte: { off: 1 } }).sorte.off, false);
  assert.deepEqual(R({ sorte: { day: { ymd: 20270623, n: 9 } } }).sorte.day, { ymd: 20270623, n: 9 });
  for (const day of [{ ymd: 20270623, n: 16 }, { ymd: 20270623, n: -1 }, { ymd: 1, n: 1 }, 5, null]) assert.equal(R({ sorte: { day } }).sorte.day, null);
  const yrs = R({ sorte: { years: { 2027: { total: 12, best: 9 }, 27: { total: 1, best: 1 }, 2026: { total: 1, best: 16 }, 2025: { total: -1, best: 1 }, 1999: { total: 1, best: 1 }, '0000': { total: 1, best: 1 } } } }).sorte.years;
  assert.deepEqual(yrs, { 2027: { total: 12, best: 9 } });
  // seen
  assert.deepEqual(R({ seen: { sorte: true, visit: 'yes', other: true } }).seen, { sorte: true });
  // unknown ids kept, unknown top-level key dropped
  const s = R({ items: { zzz: { first: 20261203 } }, pets: { zzz: { d: 1, last: 20261203, n: 1 } }, places: { zzz: 20261203 }, extra: 1 });
  assert.ok('zzz' in s.items && 'zzz' in s.pets && 'zzz' in s.places);
  assert.equal('extra' in s, false);
  // a section that is not an object is empty and the rest is kept
  const r = readMochilaSave(JSON.stringify({ v: 1, items: [], pets: { a: { d: 1, last: 20261203, n: 1 } } }));
  assert.equal(r.bad, null);
  assert.deepEqual(r.save.items, {});
  assert.ok('a' in r.save.pets);
});

test('readMochilaSave: ymd validity, __proto__ and own ids', () => {
  const R = (o) => readMochilaSave(JSON.stringify({ v: 1, ...o })).save;
  assert.deepEqual(R({ places: { a: 20261399, b: 20240229, c: 20230229 } }).places, { b: 20240229 });
  const raw = '{"v":1,"items":{"__proto__":{"first":20261203,"polluted":true},"x":{"first":20261203}},"pets":{"__proto__":{"d":1,"last":20261203,"n":1}},"places":{"__proto__":20261203}}';
  const s = readMochilaSave(raw).save;
  assert.equal(Object.getPrototypeOf(s.items), Object.prototype);
  assert.equal(Object.keys(s.items).join(), 'x');
  assert.equal(Object.keys(s.pets).length + Object.keys(s.places).length, 0);
  assert.equal({}.polluted, undefined);
  // an own `constructor` is kept; an empty save has none
  const c = R({ items: { constructor: { first: 20261203 } }, pets: { constructor: { d: 1, last: 20261203, n: 1 } }, places: { constructor: 20261203 } });
  assert.ok(Object.hasOwn(c.items, 'constructor') && Object.hasOwn(c.pets, 'constructor') && Object.hasOwn(c.places, 'constructor'));
  const e = emptyMochila();
  assert.equal(Object.hasOwn(e.items, 'constructor'), false);
  const m = mochilaModel({ doc: DOC, save: e, landmarks: [{ id: 'constructor' }], petsDoc: { residents: [{ id: 'constructor' }] } });
  assert.equal(m.places[0].have, false);
  assert.equal(m.friends[0].met, false);
});

test('levelOf', () => {
  assert.deepEqual([0, 1, 2, 3, 6, 7, 8].map(levelOf), [0, 1, 1, 2, 2, 3, 3]);
});

test('stroke', () => {
  const s = emptyMochila();
  assert.deepEqual(stroke(s, 'constructor', 20261203), { point: true, level: 1, levelUp: true });
  assert.deepEqual(s.pets.constructor, { d: 1, last: 20261203, n: 1 });
  const t = emptyMochila();
  assert.deepEqual(stroke(t, 'tareco', 20261203), { point: true, level: 1, levelUp: true });
  assert.deepEqual(stroke(t, 'tareco', 20261203), { point: false, level: 1, levelUp: false });
  assert.equal(t.pets.tareco.n, 2);
  assert.deepEqual(stroke(t, 'tareco', 20261204), { point: true, level: 1, levelUp: false });
  assert.deepEqual(stroke(t, 'tareco', 20261205), { point: true, level: 2, levelUp: true }); // d = 3
  for (const d of [20261206, 20261207, 20261208]) stroke(t, 'tareco', d);
  assert.equal(t.pets.tareco.d, 6);
  assert.deepEqual(stroke(t, 'tareco', 20261209), { point: true, level: 3, levelUp: true }); // d = 7
  assert.deepEqual(stroke(t, 'tareco', 20261210), { point: true, level: 3, levelUp: false });
  // an earlier day: no point, last stays, n grows
  const n = t.pets.tareco.n;
  assert.deepEqual(stroke(t, 'tareco', 20261201), { point: false, level: 3, levelUp: false });
  assert.equal(t.pets.tareco.last, 20261210);
  assert.equal(t.pets.tareco.n, n + 1);
  // alternating days give 2 points, not 4
  const a = emptyMochila();
  let points = 0;
  for (const d of [20261203, 20261204, 20261203, 20261204]) points += stroke(a, 'x', d).point ? 1 : 0;
  assert.equal(points, 2);
});

test('nightYmd', () => {
  const at = (s) => new Date(s);
  // summer, UTC+1
  assert.equal(nightYmd(at('2027-06-23T22:00:00Z')), 20270623); // 23:00
  assert.equal(nightYmd(at('2027-06-24T00:00:00Z')), 20270623); // 01:00
  assert.equal(nightYmd(at('2027-06-24T06:59:00Z')), 20270623); // 07:59
  assert.equal(nightYmd(at('2027-06-24T07:00:00Z')), 20270624); // 08:00
  assert.equal(nightYmd(at('2027-06-24T08:00:00Z')), 20270624); // 09:00
  // winter, UTC+0
  assert.equal(nightYmd(at('2026-12-24T07:59:00Z')), 20261223);
  assert.equal(nightYmd(at('2026-12-24T08:00:00Z')), 20261224);
});

test('hash01', () => {
  assert.ok(Math.abs(hash01(0, 20260623) - 0.3053499434608966) < 1e-9);
  assert.ok(Math.abs(hash01(1, 20260623) - 0.7942745592445135) < 1e-9);
  assert.ok(Math.abs(hash01(7, 20270623) - 0.6048219206277281) < 1e-9);
  for (let i = 0; i < 1000; i++) {
    const v = hash01(i, 20260623 + i);
    assert.ok(v >= 0 && v < 1);
  }
});

test('sorteTap', () => {
  const s = emptyMochila();
  const N = 20270623, Y = 2027;
  const marks = [];
  for (let i = 1; i <= 16; i++) {
    const r = sorteTap(s, N, Y);
    assert.equal(r.gained, i <= 15, `tap ${i}`);
    if (r.milestone) marks.push(r.milestone);
    if (i === 15) assert.deepEqual(r, { gained: true, n: 15, best: 15, milestone: 15 });
    if (i === 16) assert.deepEqual(r, { gained: false, n: 15, best: 15, milestone: null });
  }
  assert.deepEqual(marks, [3, 7, 15]);
  assert.deepEqual(s.sorte.years[Y], { total: 15, best: 15 });
  // a later night resets n, best keeps the maximum, total adds
  for (let i = 0; i < 4; i++) sorteTap(s, N + 1, Y);
  assert.equal(s.sorte.day.n, 4);
  assert.deepEqual(s.sorte.years[Y], { total: 19, best: 15 });
  // after 15 taps on a night, an earlier night never reopens the cap
  const c = emptyMochila();
  for (let i = 0; i < 15; i++) sorteTap(c, 20270624, Y);
  assert.equal(sorteTap(c, 20270623, Y).gained, false);
  // at the cap with no entry for the year: best 0, nothing created
  const d = emptyMochila();
  for (let i = 0; i < 15; i++) sorteTap(d, N, Y);
  delete d.sorte.years[Y];
  assert.deepEqual(sorteTap(d, N, Y), { gained: false, n: 15, best: 0, milestone: null });
  assert.equal(Y in d.sorte.years, false);
  const e = emptyMochila();
  for (let i = 0; i < 15; i++) sorteTap(e, N, Y);
  assert.deepEqual(sorteTap(e, N, 2028), { gained: false, n: 15, best: 0, milestone: null });
  assert.equal(2028 in e.sorte.years, false);
  // a bad year changes nothing
  for (const y of [1999, 3000, 2026.5, '2027', null]) {
    const z = emptyMochila();
    sorteTap(z, N, Y);
    const copy = clone(z);
    const r = sorteTap(z, N, y);
    assert.equal(r.gained, false);
    assert.deepEqual(z, copy);
  }
});

test('grant', () => {
  const tree = item('natal-arvore'), fartura = item('fartura');
  const s = emptyMochila();
  assert.equal(grant(s, tree, 20261220, 2026), true);
  assert.equal(grant(s, tree, 20261221, 2026), false);
  assert.equal(grant(s, tree, 20270105, 2027), true);
  assert.deepEqual(s.items['natal-arvore'], { first: 20261220, years: [2026, 2027] });
  // a bad year writes nothing
  const t = emptyMochila();
  assert.equal(grant(t, tree, 20261220, 1999), false);
  assert.deepEqual(t, emptyMochila());
  // years: false keeps { first }
  assert.equal(grant(t, fartura, 20260622, 2026), true);
  assert.equal(grant(t, fartura, 20270622, 2027), false);
  assert.deepEqual(t.items.fartura, { first: 20260622 });
  // an id that is an inherited name
  const u = emptyMochila();
  assert.equal(grant(u, { id: 'constructor', how: 'look', years: false }, 20261220, 2026), true);
  assert.ok(Object.hasOwn(u.items, 'constructor'));
  // a how that is not look or taps
  const v = emptyMochila();
  assert.equal(grant(v, item('pastel'), 20261220, 2026), false);
  assert.deepEqual(v, emptyMochila());
  // CUJ 8: a Christmas across New Year, the season of the calendar row
  const w = emptyMochila();
  for (const [id, ymd] of [['natal-arvore', 20261220], ['natal-mercado', 20270103], ['natal-gelo', 20270105]]) assert.equal(grant(w, item(id), ymd, 2026), true);
  for (const id of ['natal-arvore', 'natal-mercado', 'natal-gelo']) assert.deepEqual(w.items[id].years, [2026]);
  const m = mochilaModel({ doc: DOC, save: w });
  assert.ok(m.badges.find((b) => b.id === 'natal-2026').have);
});

test('visit and normPt', () => {
  const s = emptyMochila();
  assert.equal(visit(s, 'se-braga', 20261201), true);
  assert.equal(visit(s, 'se-braga', 20261202), false);
  assert.equal(s.places['se-braga'], 20261201);
  assert.equal(visit(s, 'constructor', 20261201), true);
  assert.equal(normPt('o Bolo-Rei'), 'o bolo-rei');
});

const ALL_HELD = () => {
  const s = emptyMochila();
  for (const r of DOC.items) s.items[r.id] = { first: 20261203, ...(r.years ? { years: [2026] } : {}) };
  return s;
};

test('souvenirWords on the real festas.json and a fixed glossary', () => {
  const held = ALL_HELD();
  const all = mochilaModel({ doc: DOC, save: held, caderneta: { missions: DOC.items.filter((r) => r.how === 'mission').map((r) => ({ id: r.mission, best: 1 })), azulejo: { found: 1 }, words: ['bolo-rei'] }, learn: { total: 22, have: 0, due: 0, byCat: {}, errands: { galao: { passes: 1 } } }, festasDoc: FESTAS });
  assert.ok(all.items.every((x) => x.have));
  const out = souvenirWords({ doc: DOC, model: all, festasDoc: FESTAS, glossaryPt: GLOSSARY_PT });
  assert.equal(out.length, 10);
  const keys = out.map((o) => o.key);
  assert.ok(!keys.includes('m:martelinho') && !keys.includes('m:bolo-rei'));
  assert.ok(keys.includes('m:pastel'));
  assert.equal(out.find((o) => o.key === 'm:pastel').line, item('pastel').word);
  // a not held item is out; a held pastel is in
  const one = ALL_HELD();
  for (const k of Object.keys(one.items)) if (k !== 'natal-gelo') delete one.items[k];
  const m1 = mochilaModel({ doc: DOC, save: one });
  assert.deepEqual(souvenirWords({ doc: DOC, model: m1, festasDoc: FESTAS, glossaryPt: GLOSSARY_PT }).map((o) => o.key), ['m:natal-gelo']);
  // null inputs count as empty
  assert.equal(souvenirWords({ doc: DOC, model: m1, festasDoc: null, glossaryPt: null }).length, 1);
});

test('mochilaModel: empty sources', () => {
  assert.equal(mochilaModel({ doc: null }), null);
  const m = mochilaModel({ doc: { ...DOC, sights: [] }, save: null, caderneta: null, learn: null, petsDoc: null, festasDoc: null, landmarks: null });
  assert.deepEqual(m.books.map((b) => b.id), ['caderneta', 'guia', 'mapa']);
  assert.deepEqual(m.books.map((b) => b.id), DOC.books.map((b) => b.id));
  const by = (id) => m.books.find((b) => b.id === id);
  assert.equal(by('caderneta').avail, false);
  assert.equal(by('guia').avail, false);
  assert.equal(by('mapa').avail, true);
  assert.equal(m.stamps, null);
  assert.deepEqual(m.missions, { done: 0, total: 0 });
  assert.equal(m.words, null);
  assert.deepEqual(m.friends, []);
  assert.deepEqual(m.places, []);
  assert.equal(m.items.length, 12);
  assert.ok(m.items.every((x) => !x.have && x.n === 0));
  assert.equal(m.finds.length, 10);
  assert.ok(m.finds.every((f) => !f.have && f.icon));
  assert.equal(m.badges.length, 10);
  assert.ok(m.badges.every((b) => !b.have));
  // a caderneta whose parts are null or missing
  for (const cad of [{}, { festas: null, missions: null, routes: null, azulejo: null, words: null }]) {
    const x = mochilaModel({ doc: DOC, caderneta: cad });
    assert.deepEqual(x.stamps, { sets: [], routes: [], shards: 0 });
    assert.deepEqual(x.missions, { done: 0, total: 0 });
    assert.equal(x.books.find((b) => b.id === 'caderneta').avail, true);
  }
});

test('mochilaModel: festas null from the real cadernetaModel', () => {
  const cad = cadernetaModel({ doc: null, save: null, missions: MISSIONS, missionSave: {}, routes: [{ id: 'r1', summary: { done: 1, total: 3, gold: false } }], game: { found: { a: 1, b: 2 } }, ymd: 20261203 });
  assert.equal(cad.festas, null);
  const m = mochilaModel({ doc: DOC, caderneta: cad });
  assert.deepEqual(m.stamps, { sets: [], routes: [{ id: 'r1', gold: false, done: 1, total: 3 }], shards: 2 });
  assert.ok(m.finds.every((f) => !f.have));
  assert.equal(m.badges.find((b) => b.id === 'caderneta-cheia').have, false);
});

test('mochilaModel: sights, years and n', () => {
  const doc = clone(DOC);
  doc.sights = [{ id: 'x' }];
  const m = mochilaModel({ doc, landmarks: [{ id: 'a' }, { id: 'b' }] });
  assert.deepEqual(m.places.map((p) => [p.id, p.kind]), [['a', 'landmark'], ['b', 'landmark'], ['x', 'sight']]);
  const s = emptyMochila();
  s.items['natal-arvore'] = { first: 20261203, years: [2026, 2027] };
  s.items['natal-gelo'] = { first: 20261203 };
  const n = mochilaModel({ doc: DOC, save: s });
  const get = (id) => n.items.find((x) => x.id === id);
  assert.equal(get('natal-arvore').n, 2);
  assert.deepEqual(get('natal-arvore').years, [2026, 2027]);
  assert.equal(get('natal-gelo').n, 1);
  assert.equal(get('natal-gelo').from, 'save');
  assert.equal(get('natal-mercado').n, 0);
});

test('mochilaModel: full fixtures', () => {
  const fs = emptySave();
  fs.finds['sao-joao/alho-porro'] = 20260623;
  fs.finds['bracara/cidade'] = 20261201;
  fs.stamps['sao-joao'] = [2026];
  fs.quiz['sao-joao'] = { tries: ['a'], stamp: 'gold' };
  fs.daily['word-bolo-rei'] = 20261202;
  const doc = clone(FESTAS);
  const festive = doc.sets.filter((s) => s.kind === 'festive');
  for (const s of festive) if (s.quiz) fs.quiz[s.quiz.id] = fs.quiz[s.quiz.id] || { tries: [], stamp: s.id === 'sao-joao' ? 'gold' : null };
  const cad = cadernetaModel({ doc, save: fs, missions: MISSIONS, missionSave: { pasteis: 4200, guitarra: 100 }, routes: [{ id: 'r', summary: { done: 3, total: 3, gold: true } }], game: { found: { a: 1 }, best: 9 }, ymd: 20261203 });
  const save = emptyMochila();
  save.pets.tareco = { d: 7, last: 20261203, n: 12 };
  save.pets.zero = { d: 0, last: 20261203, n: 0 };
  save.pets.ghost = { d: 1, last: 20261203, n: 1 };
  save.places['se-braga'] = 20261201;
  save.places.a = 20261202;
  save.places.b = 20261203;
  save.items['martelinho'] = { first: 20260623, years: [2026] };
  save.items.ghost = { first: 20260623 };
  const learn = { total: 22, have: 30, due: 4, byCat: { rua: { have: 1, total: 2 } }, errands: { galao: { passes: 2 } } };
  const petsDoc = { residents: [{ id: 'tareco' }, { id: 'zero' }, { id: 'rex' }] };
  const m = mochilaModel({ doc: { ...DOC, sights: [] }, save, caderneta: cad, learn, petsDoc, festasDoc: FESTAS, landmarks: [{ id: 'se-braga' }, { id: 'a' }, { id: 'b' }] });
  const it = (id) => m.items.find((x) => x.id === id);
  assert.deepEqual([it('pastel').have, it('pastel').from, it('guitarra').have, it('chave').have], [true, 'missions', true, false]);
  assert.deepEqual([it('galao').have, it('galao').from], [true, 'learn']);
  assert.deepEqual([it('azulejo').have, it('azulejo').from], [true, 'game']);
  assert.deepEqual([it('bolo-rei').have, it('bolo-rei').from], [true, 'festas']);
  assert.deepEqual([it('martelinho').have, it('martelinho').n], [true, 1]);
  assert.equal(m.items.some((x) => x.id === 'ghost'), false);
  assert.deepEqual(m.finds.filter((f) => f.have).map((f) => `${f.set}/${f.id}`), ['sao-joao/alho-porro', 'bracara/cidade']);
  assert.equal(m.stamps.sets.find((s) => s.set === 'sao-joao').quiz, 'gold');
  assert.deepEqual(m.stamps.sets.find((s) => s.set === 'sao-joao').years, [2026]);
  assert.deepEqual(m.stamps.routes, [{ id: 'r', gold: true, done: 3, total: 3 }]);
  assert.equal(m.stamps.shards, 1);
  assert.deepEqual(m.friends.map((f) => [f.id, f.met, f.d, f.n, f.level]), [['tareco', true, 7, 12, 3], ['zero', false, 0, 0, 0], ['rex', false, 0, 0, 0]]);
  assert.deepEqual(m.places.map((p) => p.have), [true, true, true]);
  assert.deepEqual(m.words, { total: 22, have: 30, due: 4, byCat: learn.byCat });
  assert.deepEqual(m.missions, { done: 2, total: MISSIONS.length });
  assert.equal(m.books.find((b) => b.id === 'guia').count, 4);
  assert.equal(m.books.find((b) => b.id === 'guia').avail, true);
});

test('badgesFor', () => {
  const mk = (over = {}) => {
    const m = mochilaModel({ doc: DOC, save: over.save || emptyMochila(), petsDoc: over.petsDoc || null, landmarks: over.landmarks || null, learn: over.learn || null, caderneta: over.caderneta || null });
    return m;
  };
  const have = (m, id) => badgesFor(m, DOC).find((b) => b.id === id).have;
  const res = (n) => ({ residents: Array.from({ length: n }, (_, i) => ({ id: 'p' + i })) });
  const sv = (f) => { const s = emptyMochila(); f(s); return s; };
  // pets-met 5
  const met = (k) => sv((s) => { for (let i = 0; i < k; i++) s.pets['p' + i] = { d: 1, last: 20261203, n: 1 }; });
  assert.equal(have(mk({ petsDoc: res(6), save: met(5) }), 'amigo-dos-bichos'), true);
  assert.equal(have(mk({ petsDoc: res(6), save: met(4) }), 'amigo-dos-bichos'), false);
  // pet-level 3
  assert.equal(have(mk({ petsDoc: res(1), save: sv((s) => { s.pets.p0 = { d: 7, last: 20261203, n: 7 }; }) }), 'melhor-amigo'), true);
  assert.equal(have(mk({ petsDoc: res(1), save: sv((s) => { s.pets.p0 = { d: 6, last: 20261203, n: 6 }; }) }), 'melhor-amigo'), false);
  // places 10, places-all
  const lm = Array.from({ length: 10 }, (_, i) => ({ id: 'l' + i }));
  const seen = (k) => sv((s) => { for (let i = 0; i < k; i++) s.places['l' + i] = 20261203; });
  assert.equal(have(mk({ landmarks: lm, save: seen(10) }), 'passeante'), true);
  assert.equal(have(mk({ landmarks: lm, save: seen(9) }), 'passeante'), false);
  assert.equal(have(mk({ landmarks: lm, save: seen(10) }), 'conhece-braga'), true);
  assert.equal(have(mk({ landmarks: lm, save: seen(9) }), 'conhece-braga'), false);
  assert.equal(have(mk({ landmarks: [], save: seen(0) }), 'conhece-braga'), false);
  // words
  const lw = (n) => ({ total: 200, have: n, due: 0, byCat: {} });
  assert.equal(have(mk({ learn: lw(25) }), 'palavras-25'), true);
  assert.equal(have(mk({ learn: lw(24) }), 'palavras-25'), false);
  assert.equal(have(mk({ learn: lw(100) }), 'palavras-100'), true);
  assert.equal(have(mk({ learn: lw(99) }), 'palavras-100'), false);
  assert.equal(have(mk({ learn: null }), 'palavras-25'), false);
  // missions-all and stamps-all
  const ms = (b) => ({ missions: [{ id: 'a', best: 1 }, { id: 'b', best: b }] });
  assert.equal(have(mk({ caderneta: ms(2) }), 'todas-as-missoes'), true);
  assert.equal(have(mk({ caderneta: ms(null) }), 'todas-as-missoes'), false);
  const sets = (q) => ({ festas: [{ set: 'a', quiz: 'gold', stamps: [], finds: [] }, { set: 'b', quiz: q, stamps: [], finds: [] }] });
  assert.equal(have(mk({ caderneta: sets('plain') }), 'caderneta-cheia'), true);
  assert.equal(have(mk({ caderneta: sets(null) }), 'caderneta-cheia'), false);
  // order follows doc.badges
  const base = badgesFor(mk(), DOC);
  assert.deepEqual(base.map((b) => b.family), DOC.badges.map((b) => b.id));
  // no year: one unearned entry each
  assert.deepEqual(base.find((b) => b.family === 'natal'), { id: 'natal', family: 'natal', year: null, have: false });
  assert.deepEqual(base.find((b) => b.family === 'sao-joao'), { id: 'sao-joao', family: 'sao-joao', year: null, have: false });
  // natal-2026 from three items; two years give two entries, ascending
  const nat = sv((s) => { for (const id of ['natal-arvore', 'natal-mercado', 'natal-gelo']) s.items[id] = { first: 20261203, years: [2027, 2026] }; });
  const nb = badgesFor(mk({ save: nat }), DOC).filter((b) => b.family === 'natal');
  assert.deepEqual(nb, [{ id: 'natal-2026', family: 'natal', year: 2026, have: true }, { id: 'natal-2027', family: 'natal', year: 2027, have: true }]);
  const part = sv((s) => { s.items['natal-arvore'] = { first: 20261203, years: [2026] }; s.items['natal-mercado'] = { first: 20261203, years: [2026] }; });
  assert.equal(badgesFor(mk({ save: part }), DOC).find((b) => b.family === 'natal').have, false);
  // sao-joao-2027 from best 15, not from 14; the key "2027" becomes a number
  const sj = (best) => sv((s) => { s.sorte.years['2027'] = { total: best, best }; });
  assert.deepEqual(badgesFor(mk({ save: sj(15) }), DOC).find((b) => b.family === 'sao-joao'), { id: 'sao-joao-2027', family: 'sao-joao', year: 2027, have: true });
  assert.equal(badgesFor(mk({ save: sj(14) }), DOC).find((b) => b.family === 'sao-joao').have, false);
});

// ---- the store, on a stub localStorage
function stub(init = {}, opts = {}) {
  const data = { ...init };
  const ls = {
    data,
    getItem: (k) => { if (opts.getThrows) throw new Error('blocked'); return Object.hasOwn(data, k) ? data[k] : null; },
    setItem: (k, v) => { if (opts.setThrows) throw new Error('quota'); data[k] = String(v); },
  };
  Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true, writable: true });
  resetStore();
  return ls;
}
const BAD = SAVE_KEY + '-bad';

test('store: read, update, persist', () => {
  const ls = stub();
  assert.deepEqual(store.read(), emptyMochila());
  assert.equal(store.update((s) => { s.places.a = 20261203; return 'x'; }), 'x');
  assert.equal(JSON.parse(ls.data[SAVE_KEY]).places.a, 20261203);
  assert.equal(store.read().places.a, 20261203);
  assert.equal(BAD in ls.data, false);
});

test('store: a bad value is copied once and never overwritten', () => {
  const ls = stub({ [SAVE_KEY]: '{"v":2}' });
  assert.deepEqual(store.read(), emptyMochila());
  assert.equal(ls.data[BAD], '{"v":2}');
  ls.data[SAVE_KEY] = '{"v":3}';
  store.read();
  assert.equal(ls.data[BAD], '{"v":2}');
  // after a reset, the key already holds a text: the later, different text is not copied
  resetStore();
  store.read();
  assert.equal(ls.data[BAD], '{"v":2}');
  // the copy happens once per page load: remove the key, read again
  delete ls.data[BAD];
  store.read();
  assert.equal(BAD in ls.data, false);
});

test('store: blocked storage keeps a memory copy', () => {
  const ls = stub({}, { setThrows: true });
  assert.equal(store.update((s) => { s.places.a = 20261203; return 7; }), 7);
  assert.equal(store.read().places.a, 20261203);
  assert.equal(Object.keys(ls.data).length, 0);
  stub({}, { getThrows: true });
  assert.deepEqual(store.read(), emptyMochila());
  assert.equal(store.update((s) => { s.places.b = 20261203; return true; }), true);
  assert.equal(store.read().places.b, 20261203);
});

test('store: fn throws, nothing is written', () => {
  const ls = stub();
  assert.throws(() => store.update(() => { throw new Error('boom'); }), /boom/);
  assert.equal(SAVE_KEY in ls.data, false);
});

test('store: the visit guard', () => {
  const ls = stub({ [SAVE_KEY]: JSON.stringify({ v: 1, places: { a: 20261203 } }) });
  const before = ls.data[SAVE_KEY];
  let called = false;
  setVisitGuard(() => true);
  assert.equal(store.update(() => { called = true; return true; }), undefined);
  assert.equal(called, false);
  assert.equal(ls.data[SAVE_KEY], before);
  // a damaged value read in a visit: empty save, no -bad copy
  ls.data[SAVE_KEY] = '{"v":2}';
  assert.deepEqual(store.read(), emptyMochila());
  assert.equal(BAD in ls.data, false);
  assert.equal(ls.data[SAVE_KEY], '{"v":2}');
  // the first read outside a visit makes the copy once
  setVisitGuard(() => false);
  store.read();
  assert.equal(ls.data[BAD], '{"v":2}');
  // an fn that returns false gives false, not undefined
  assert.equal(store.update(() => false), false);
  // the second setVisitGuard wins
  setVisitGuard(() => true);
  setVisitGuard(() => false);
  assert.equal(store.update(() => 'ok'), 'ok');
  // resetStore clears the guard
  setVisitGuard(() => true);
  resetStore();
  assert.equal(store.update(() => 'ok'), 'ok');
});

test('localStorage appears only in mochila-store.js', () => {
  assert.match(src('src/mochila-store.js'), /localStorage/);
  for (const f of ['mochila-core', 'mochila-rules', 'mochila-check']) assert.doesNotMatch(src(`src/${f}.js`), /localStorage/, f);
});

// ---- the content check
const LAT0 = JSON.parse(readFileSync(new URL('../cities/braga.json', import.meta.url), 'utf8')).origin.lat;
const CTX = { festasDoc: FESTAS, missionIds: MISSIONS.map((m) => m.id), dressingDoc: DRESSING, landmarks: LANDMARKS, lat0: LAT0 };
const errs = (doc, ctx = CTX) => mochilaErrors(doc, ctx);
const fixture = (mut) => { const d = clone(DOC); mut(d); return d; };
function only(rule, doc, ctx) {
  const e = errs(doc, ctx);
  assert.ok(e.length >= 1, `${rule}: no error`);
  assert.ok(e.every((x) => x.startsWith(rule + ':')), `${rule}: ${e.join(' | ')}`);
}

test('mochilaErrors: the real file is clean', () => {
  assert.deepEqual(errs(DOC), []);
  assert.deepEqual(mochilaNotices(DOC, CTX), ['item fartura: set sao-joao is not in dressing.json yet (planned)']);
  assert.ok(DOC.sources.find((s) => s.id === 'natal-braga').quote.includes('Praça da República'));
  assert.deepEqual(errs(DOC, { ...CTX, dressingDoc: null }), []);
  assert.equal(mochilaNotices(DOC, { ...CTX, dressingDoc: null }).length, 4);
  assert.deepEqual(errs(DOC, { ...CTX, festasDoc: null }), ['festas.json is missing']);
});

test('mochilaErrors: one failing fixture per rule', () => {
  only('M1', fixture((d) => { d.v = 2; }));
  only('M1', fixture((d) => { delete d.review.reviewer; }));
  only('M1', fixture((d) => { d.icon_v = 0; }));
  only('M2', fixture((d) => { d.sources[0].url = 'http://x'; }));
  only('M2', fixture((d) => { d.sources[1].quote = ''; }));
  only('M2', fixture((d) => { d.sources[2].read_on = '30/11/2026'; }));
  only('M3', fixture((d) => { delete d.ui.empty; }));
  only('M3', fixture((d) => { d.ui.extra = clone(d.ui.empty); }));
  only('M3', fixture((d) => { delete d.items[0].gloss.ru; }));
  only('M3', fixture((d) => { d.badges[0].title.reviewed = 'no'; }));
  only('M4', fixture((d) => { d.ui.due.en = 'to review'; }));
  only('M4', fixture((d) => { d.badges[6].title.ru = 'Рождество'; }));
  only('M5', fixture((d) => { d.items.reverse(); }));
  only('M5', fixture((d) => { d.items[0].id = 'Pastel'; }));
  only('M5', fixture((d) => { d.books.pop(); }));
  only('M5', fixture((d) => { d.books[0].extra = 1; }));
  only('M6', fixture((d) => { d.items[0].how = 'swim'; }));
  only('M6', fixture((d) => { delete d.items[0].mission; }));
  only('M6', fixture((d) => { d.items[4].mission = 'pasteis'; }));
  only('M6', fixture((d) => { delete d.items[0].hint; }));
  only('M7', fixture((d) => { d.items[0].mission = 'nope'; }));
  only('M7', fixture((d) => { d.items[1].errand = 'cafe'; }));
  only('M7', fixture((d) => { d.items[11].daily = 'word-x'; }));
  only('M7', fixture((d) => { d.items[5].taps = 5; }));
  only('M7', fixture((d) => { d.items[8].set = ''; }));
  only('M7', fixture((d) => { d.items[0].years = 'no'; }));
  only('M8', fixture((d) => { d.items[5].source = 'nope'; }));
  only('M8', fixture((d) => { d.sources[1].status = 'P'; }));
  only('M9', fixture((d) => { d.items[0].word.pt = 'pastel'; }));
  only('M10', fixture((d) => { d.items[8].prop_kind = 'not-a-prop'; }));
  only('M11', fixture((d) => { d.icons.pop(); }));
  only('M11', fixture((d) => { d.icons[1] = d.icons[0]; }));
  only('M11', fixture((d) => { d.items[0].icon = 'nope'; }));
  only('M11', fixture((d) => { d.badges[0].icon = 'nope'; }));
  only('M12', fixture((d) => { d.badges.pop(); }));
  only('M12', fixture((d) => { d.badges[0].rule.n = 6; }));
  only('M12', fixture((d) => { d.badges[7].title.pt = 'São João'; d.badges[7].title.en = 'São João'; d.badges[7].title.ru = 'Сан-Жуан'; }));
  only('M13', fixture((d) => { d.finds.pop(); }));
  only('M13', fixture((d) => { d.finds.reverse(); }));
  // M10 notice case: a set the dressing doc lacks is a notice and no error
  const d = fixture((x) => { x.items[8].set = 'other'; });
  assert.deepEqual(errs(d), []);
  assert.ok(mochilaNotices(d, CTX).some((n) => n.includes('set other is not in dressing.json yet')));
});

// ---- Phase 4: the sights (S0 to S8), the postcard model, the Postais source
const planeM = (a, b) => Math.hypot((b[1] - a[1]) * Math.cos((LAT0 * Math.PI) / 180) * 111320, (b[0] - a[0]) * 110574);
const SE = LANDMARKS.find((l) => l.id === 'se-braga');
// the k-th point of a 50 m grid around se-braga, within 1 200 m of it, at least 60 m from every landmark and earlier point
function freePoint(k) {
  const out = [];
  const taken = LANDMARKS.map((l) => [l.lat, l.lon]);
  for (let r = -24; r <= 24; r++) {
    for (let c = -24; c <= 24; c++) {
      const p = [SE.lat - (r * 50) / 110574, SE.lon + (c * 50) / (Math.cos((LAT0 * Math.PI) / 180) * 111320)];
      if (planeM([SE.lat, SE.lon], p) > 1200 || taken.some((q) => planeM(q, p) < 60)) continue;
      taken.push(p);
      out.push(p);
      if (out.length > k) return out[k];
    }
  }
  throw new Error('no free point');
}
const sight = (k, id = `fx-${k}`) => ({ ...clone(DOC.sights[0] ?? { name: { pt: 'a', en: 'a', ru: 'а', reviewed: false }, osm: 'w1', religious: false, source: DOC.sources.find((s) => s.status === 'V').id, quote: 'q' }), id, at: freePoint(k) });

test('sights: the shipped file is clean and every row has an OSM id and a V source', () => {
  assert.ok(DOC.sights.length <= 12);
  for (const s of DOC.sights) {
    assert.match(s.osm, /^[nwr][1-9][0-9]*$/);
    assert.equal(DOC.sources.find((x) => x.id === s.source)?.status, 'V', s.id);
  }
  assert.deepEqual(errs(DOC), []);
});

test('S0 to S8 each fail on a fixture', () => {
  only('S0', DOC, { ...CTX, landmarks: undefined });
  only('S0', DOC, { ...CTX, landmarks: LANDMARKS.filter((l) => l.id !== 'se-braga') });
  only('S0', DOC, { ...CTX, lat0: NaN });
  only('S1', fixture((d) => { d.sights = [sight(0, 'Bad_Id')]; }));
  only('S1', fixture((d) => { d.sights = [sight(0, 'dup'), sight(1, 'dup')]; }));
  only('S1', fixture((d) => { d.sights = [sight(0, LANDMARKS[0].id)]; }));
  only('S2', fixture((d) => { d.sights = [{ ...sight(0), name: { pt: 'a', en: '', ru: 'а', reviewed: false } }]; }));
  only('S2', fixture((d) => { d.sights = [{ ...sight(0), name: { pt: 'a', en: 'a', ru: 'а' } }]; }));
  only('S3', fixture((d) => { d.sights = [{ ...sight(0), at: [1, 'x'] }]; }));
  const far = [SE.lat + 1600 / 110574, SE.lon];
  only('S3', fixture((d) => { d.sights = [{ ...sight(0), at: far }]; }));
  only('S4', fixture((d) => { d.sights = [{ ...sight(0), osm: 'x12' }]; }));
  only('S5', fixture((d) => { d.sights = [{ ...sight(0), source: 'nope' }]; }));
  only('S5', fixture((d) => { d.sights = [{ ...sight(0), quote: '' }]; }));
  only('S6', fixture((d) => { d.sights = [{ ...sight(0), r_m: 5 }]; }));
  only('S6', fixture((d) => { d.sights = [{ ...sight(0), r_m: 41 }]; }));
  only('S6', fixture((d) => { d.sights = [{ ...sight(0), religious: 'no' }]; }));
  only('S7', fixture((d) => { d.sights = Array.from({ length: 13 }, (_, k) => sight(k)); }));
  only('S9', fixture((d) => { d.landmark_r_m = { 'no-such-place': 100 }; }));
  only('S9', fixture((d) => { d.landmark_r_m = { [LANDMARKS[0].id]: 39 }; }));
  only('S9', fixture((d) => { d.landmark_r_m = [100]; }));
  const p = freePoint(0);
  only('S8', fixture((d) => { d.sights = [{ ...sight(0), at: p }, { ...sight(1), at: [p[0] + 30 / 110574, p[1]] }]; }));
  assert.deepEqual(errs(fixture((d) => { d.sights = Array.from({ length: 12 }, (_, k) => sight(k)); })), []);
});

test('sights: the model lists 30 + N places, sights gate passeante and not conhece-braga', () => {
  const n = DOC.sights.length;
  const m = mochilaModel({ doc: DOC, save: emptyMochila(), landmarks: LANDMARKS });
  assert.equal(m.places.length, LANDMARKS.length + n);
  const save = emptyMochila();
  for (const s of DOC.sights) save.places[s.id] = 20261014;
  for (const l of LANDMARKS.slice(0, 10 - n)) save.places[l.id] = 20261014;
  save.places['not-listed'] = 20261014;
  const held = (id) => badgesFor(mochilaModel({ doc: DOC, save, landmarks: LANDMARKS }), DOC).find((b) => b.id === id);
  assert.equal(held('passeante').have, true);
  const all = emptyMochila();
  for (const s of DOC.sights) all.places[s.id] = 20261014;
  assert.equal(badgesFor(mochilaModel({ doc: DOC, save: all, landmarks: LANDMARKS }), DOC).find((b) => b.id === 'conhece-braga').have, false);
});

test('mochila.js: Postais lists sights and links the source', () => {
  const s = src('src/mochila.js');
  assert.match(s, /sourceLink\(d, doc\.sources, sight\(p\.id\)\?\.source\)/);
  assert.match(s, /sight = \(id\) => doc\.sights\.find/);
});

// ---- Phase 3: strings, glyphs, source tests, the icon rule
test('ui.js: the 8 Mochila rows have pt and en, with equal placeholders', async () => {
  const { messages } = await import('../src/locales/ui.js');
  const rows = ['Рюкзак', 'Книги', 'Сувениры', 'Штампы', 'Открытки', 'Значки', '{have} из {total}', 'Друзья', 'Новая открытка: {name}'];
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const k of rows) {
    const [pt, en] = messages[k] || [];
    assert.ok(pt && en, `${k}: pt and en`);
    assert.equal(ph(pt), ph(k), `${k}: pt placeholders`);
    assert.equal(ph(en), ph(k), `${k}: en placeholders`);
  }
  for (const k of rows.slice(1, 6)) for (const v of messages[k]) assert.ok(v.length <= 12, `${k}: ${v} is at most 12 characters`);
  for (const k of ['Находки', 'Слова']) for (const v of messages[k]) assert.ok(v.length <= 12, `${k}: ${v}`);
});

test('glyphFor: every id of doc.icons maps to a glyph', async () => {
  const { GLYPHS, glyphFor } = await import('../src/mochila-icons.js');
  for (const id of DOC.icons) assert.ok(GLYPHS[glyphFor(id)], id);
});

test('mochila.js and mochila-icons.js: read-only, comments included', () => {
  for (const f of ['src/mochila.js', 'src/mochila-icons.js']) {
    const s = src(f);
    for (const w of ['localStorage', 'setItem', '.update(']) assert.ok(!s.includes(w), `${f} holds ${w}`);
  }
});

test('mochila.js: the visit guard is the first statement of installMochila', () => {
  const s = src('src/mochila.js');
  assert.equal(s.match(/setVisitGuard\(isVisit\)/g).length, 1);
  assert.match(s, /export function installMochila\(\{[^}]*\}\)\s*\{\s*setVisitGuard\(isVisit\);/);
  assert.doesNotMatch(s, /mochila-rules/);
});

test('check-play3 icon rule: nine cases', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const root = new URL('..', import.meta.url).pathname;
  const run = (dir) => spawnSync(process.execPath, ['scripts/check-play3.mjs', '--icons', dir, '--today', '2026-11-30', '--strict'], { cwd: root, encoding: 'utf8' });
  const head = (fmt, size = 4) => { const b = Buffer.alloc(size); b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(size - 8, 4); b.write('WEBP', 8, 'latin1'); b.write(fmt, 12, 'latin1'); return b; };
  const vp8x = (w, h, flags = 0x10, size = 120) => { const b = head('VP8X', size); b.writeUInt32LE(10, 16); b[20] = flags; b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); return b; };
  const vp8l = (w, h, alpha, size = 120) => {
    const b = head('VP8L', size);
    b[20] = 0x2f;
    b[21] = (w - 1) & 0xff;
    b[22] = (((w - 1) >> 8) & 0x3f) | (((h - 1) & 3) << 6);
    b[23] = ((h - 1) >> 2) & 0xff;
    b[24] = (((h - 1) >> 10) & 0x0f) | (alpha << 4);
    return b;
  };
  const dir = (files) => { const d = mkdtempSync(`${tmpdir()}/mo-icons-`); for (const [n, b] of Object.entries(files)) writeFileSync(`${d}/${n}`, b); return d; };
  const none = run(`${tmpdir()}/mo-no-such-dir`);
  assert.equal(none.status, 0);
  assert.match(none.stdout, /note: icons: 34 of 34/);
  const one = run(dir({ 'pastel.webp': vp8x(96, 96) }));
  assert.equal(one.status, 0);
  assert.match(one.stdout, /33 of 34/);
  assert.equal(run(dir({ 'pastel.webp': Buffer.alloc(120) })).status, 1, 'no RIFF');
  assert.equal(run(dir({ 'pastel.webp': head('VP8 ', 120) })).status, 1, 'plain VP8');
  assert.equal(run(dir({ 'pastel.webp': vp8x(96, 96, 0) })).status, 1, 'alpha flag clear');
  assert.equal(run(dir({ 'pastel.webp': vp8x(129, 96) })).status, 1, '129 wide');
  assert.equal(run(dir({ 'pastel.webp': vp8l(96, 96, 0) })).status, 1, 'VP8L alpha hint 0');
  assert.equal(run(dir({ 'stray.webp': vp8x(96, 96) })).status, 1, 'not in doc.icons');
  assert.equal(run(dir({ 'pastel.webp': vp8x(96, 96, 0x10, 4600) })).status, 1, 'over 4 500 B');
  assert.equal(run(dir({ 'pastel.webp': vp8l(96, 96, 1) })).status, 0, 'a valid VP8L file');
});
