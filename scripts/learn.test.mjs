// Learning v1 (docs/specs/learn-v1.md 10): the core, gate, pick and speech
// cases always run; the data cases need data/learn.json, which only Braga has
// (the engine sync copies scripts/ into Porto and the town forks), so they
// skip without it, as scripts/quest.test.mjs does.
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  INTERVALS, SESSION_MAX, STORE_KEY, dayNo, learnAllowed, inHours, greetFor, nearestOnOutline,
  buildCandidates, byDistance, pickNearest, ltMask, coversWrong, migrateSave, createStore,
  feedWords, normPt, needsMark,
} from '../src/learn-core.js';
import { canSpeak, sameLang, pickVoice, speak, onVoices } from '../src/speech.js';
import { SIGN_ICON, FURNITURE_TYPES } from '../src/street-kinds.js';

const root = new URL('../', import.meta.url);
const HAS = existsSync(new URL('data/learn.json', root));
const test = nodeTest;
// the data cases use this
const dataTest = HAS ? nodeTest : (name) => nodeTest(name, { skip: 'no data/learn.json here' }, () => {});

// ---- street kinds
test('street kinds: the sign map and the furniture types in FURNITURE order', () => {
  assert.equal(SIGN_ICON.pharmacy, 6);
  assert.equal(SIGN_ICON.hotel, 13);
  assert.deepEqual(FURNITURE_TYPES, ['tall', 'lantern', 'bench', 'bollard', 'table', 'umbrella', 'tree']);
  // streetscape.js keeps its FURNITURE keys in the same order (the layer order)
  const src = readFileSync(new URL('src/streetscape.js', root), 'utf8');
  const body = src.slice(src.indexOf('const FURNITURE = {'), src.indexOf('};', src.indexOf('const FURNITURE = {')));
  const keys = [...body.matchAll(/^ {2}([a-z]+): /gm)].map((m) => m[1]);
  assert.deepEqual(keys, FURNITURE_TYPES);
});

// ---- gate
test('gate: reviewed, then local or dev, then unreviewed=1, else no start', () => {
  const none = new URLSearchParams('');
  assert.deepEqual(learnAllowed({ reviewed: true, dev: false, host: 'braga-3d.com', params: none }), { start: true, mark: false });
  assert.deepEqual(learnAllowed({ reviewed: true, dev: false, host: 'localhost', params: none }), { start: true, mark: false }); // the first row wins
  for (const host of ['localhost', '127.0.0.1', '[::1]']) assert.deepEqual(learnAllowed({ reviewed: false, dev: false, host, params: none }), { start: true, mark: true }, host);
  assert.deepEqual(learnAllowed({ reviewed: false, dev: true, host: 'braga-3d.com', params: none }), { start: true, mark: true });
  assert.deepEqual(learnAllowed({ reviewed: false, dev: false, host: 'braga-3d.com', params: new URLSearchParams('unreviewed=1') }), { start: true, mark: true });
  assert.deepEqual(learnAllowed({ reviewed: false, dev: false, host: 'braga-3d.com', params: new URLSearchParams('unreviewed=0') }), { start: false, mark: false });
  assert.deepEqual(learnAllowed({ reviewed: false, dev: false, host: 'braga-3d.com', params: none }), { start: false, mark: false });
  assert.deepEqual(learnAllowed({ reviewed: false, dev: false, host: 'braga-3d.com', params: none, open: true }), { start: true, mark: true });
  assert.deepEqual(learnAllowed({ reviewed: true, dev: false, host: 'braga-3d.com', params: none, open: true }), { start: true, mark: false });
  assert.deepEqual(learnAllowed({ reviewed: false, dev: false, host: 'braga-3d.com', params: new URLSearchParams('unreviewed=0'), open: true }), { start: false, mark: false });
});
test('gate: learn-core.js reads no import.meta', () => {
  const src = readFileSync(new URL('src/learn-core.js', root), 'utf8');
  assert.ok(!src.includes('import.meta'));
});

// ---- greetings
test('greetings: half-open hours, wrap past midnight, floor of the hour', () => {
  const greet = [
    { id: 'greet-morning', from_h: 6, to_h: 13 },
    { id: 'greet-afternoon', from_h: 13, to_h: 19 },
    { id: 'greet-evening', from_h: 19, to_h: 6 },
  ];
  for (let h = 0; h < 24; h++) assert.equal(greet.filter((g) => inHours(g.from_h, g.to_h, h)).length, 1, `hour ${h}`);
  assert.equal(greetFor(greet, 18.99).id, 'greet-afternoon');
  assert.equal(greetFor(greet, 19).id, 'greet-evening');
  assert.equal(greetFor(greet, 5.5).id, 'greet-evening');
  assert.equal(greetFor(greet, 6).id, 'greet-morning');
  assert.equal(greetFor([], 10), null);
});

// ---- mask and cover
test('ltMask: whole spans only, case-sensitive', () => {
  assert.equal(ltMask('«eu quer», não «eu quero»', ['eu quer']), '«isto», não «eu quero»');
  assert.equal(ltMask('não «uma galão»', ['uma galão']), 'não «isto»');
  assert.equal(ltMask('Uma galão', ['uma galão']), 'Uma galão');
  assert.equal(ltMask('a.b e a-b', ['a.b']), 'isto e a-b'); // the dot is not a wildcard
});
test('coversWrong: any overlap of at least one character', () => {
  const pt = 'Queria uma galão, por favor.';
  const at = (s) => ({ offset: pt.indexOf(s), length: s.length });
  assert.ok(coversWrong(at('uma'), pt, 'uma galão'));
  assert.ok(coversWrong(at('galão'), pt, 'uma galão'));
  assert.ok(coversWrong(at('uma galão, por'), pt, 'uma galão'));
  assert.ok(!coversWrong(at('por favor'), pt, 'uma galão'));
  assert.ok(!coversWrong({ offset: pt.indexOf('uma'), length: 0 }, pt, 'uma galão'));
  assert.ok(!coversWrong(at('uma'), pt, 'um galões')); // wrong not in the line
});

// ---- pick
// a walker at the origin facing yaw 0 looks along -z; 1 world unit is 4 m
const U = (m) => m / 4;
const at = (deg, m) => ({ x: Math.sin((deg * Math.PI) / 180) * U(m), z: -Math.cos((deg * Math.PI) / 180) * U(m) });
const cand = (o, g = 0, k = 0) => ({ id: `c${g}-${k}`, kind: 'sign', type: 'cafe', g, k, ...o });
const ME = { x: 0, z: 0, yaw: 0 };
test('pickNearest: 10 m, a 50° half-angle, nearest first, ties to the earlier entry', () => {
  assert.equal(pickNearest([cand(at(0, 9))], ME)?.id, 'c0-0');
  assert.equal(pickNearest([cand(at(0, 11))], ME), null);
  assert.ok(pickNearest([cand(at(49, 5))], ME));
  assert.equal(pickNearest([cand(at(51, 5))], ME), null);
  assert.ok(pickNearest([cand(at(-49, 5))], ME));
  assert.equal(pickNearest([cand(at(180, 3))], ME), null); // behind
  const p = pickNearest([cand(at(0, 6), 3, 0), cand(at(10, 6), 1, 1)], ME);
  assert.equal(p.g, 1); // equal distance: the earlier glossary entry
  assert.equal(pickNearest([cand(at(0, 6), 1, 5), cand(at(10, 6), 1, 2)], ME).k, 2);
  assert.ok(Math.abs(pickNearest([cand({ x: 2, z: -0.0001 })], { x: 0, z: 0, yaw: Math.PI / 2 }).d - 8) < 0.01); // 4 m per unit
  assert.equal(pickNearest([cand(at(0, 7)), cand(at(5, 4), 2, 1)], ME).g, 2); // nearest wins over entry order
});
test('byDistance: by distance, then g, then k', () => {
  const list = byDistance([cand(at(0, 8), 0, 0), cand(at(30, 3), 2, 1), cand(at(90, 3), 1, 2), cand(at(-90, 3), 1, 3)], ME);
  assert.deepEqual(list.map((c) => [c.g, c.k]), [[1, 2], [1, 3], [2, 1], [0, 0]]);
  assert.ok(Math.abs(list[3].d - 8) < 1e-9);
});

// ---- candidates
const GLOSS = [
  { id: 'cafe', bind: { poi: ['cafe'], furniture: [], landmark: [], terrace: false } },
  { id: 'banco', bind: { poi: ['bank'], furniture: ['bench'], landmark: [], terrace: false } },
  { id: 'esplanada', bind: { poi: [], furniture: [], landmark: [], terrace: true } },
  { id: 'guarda-sol', bind: { poi: [], furniture: ['umbrella'], landmark: [], terrace: false } },
  { id: 'arvore', bind: { poi: [], furniture: ['tree'], landmark: [], terrace: false } },
  { id: 'candeeiro', bind: { poi: [], furniture: ['tall', 'lantern'], landmark: [], terrace: false } },
  { id: 'se', bind: { poi: [], furniture: [], landmark: ['se-braga'], terrace: false } },
];
const BUILT = {
  signs: { items: [{ poi: { kind: 'cafe' }, x: 1, y: 0, z: 1 }, { poi: { kind: 'bank' }, x: 2, y: 0, z: 2 }, { poi: { kind: 'museum' }, x: 3, y: 0, z: 3 }] },
  furniture: {
    tall: [5, 0, 5, 0, 1, 0], lantern: [], bench: [6, 0, 6, 0, 1, 0], bollard: [], table: [7, 0, 7, 0, 1, 0],
    umbrella: [8, 0, 8, 0, 1, 0, 9, 0, 9, 0, 1, 0], tree: [10, 0, 10, 0, 1, 0],
  },
  terraces: [{ poi: {}, open: true, seats: [0, 1] }, { poi: {}, open: true, seats: [] }],
  spots: { x: [10, 12], z: [20, 24] },
};
const LANDMARKS = [{ id: 'se-braga', outline: [{ x: 100, z: 100 }, { x: 110, z: 100 }, { x: 110, z: 110 }, { x: 100, z: 110 }] }, { id: 'arco', outline: null }];
const LITE = new Set(['tall', 'lantern', 'table', 'umbrella']);
test('buildCandidates: only drawn furniture; signs, furniture, terraces, landmarks in order', () => {
  const c = buildCandidates({ glossary: GLOSS, built: BUILT, drawn: LITE, landmarks: LANDMARKS, pos: { x: 105, z: 90 } });
  assert.ok(!c.some((x) => x.type === 'tree' || x.type === 'bench'));
  assert.deepEqual(c.map((x) => x.kind), ['sign', 'sign', 'furniture', 'furniture', 'furniture', 'terrace', 'landmark']);
  assert.deepEqual(c.map((x) => x.k), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(c.slice(0, 2).map((x) => [x.id, x.type, x.g]), [['cafe', 'cafe', 0], ['banco', 'bank', 1]]);
  const terrace = c.find((x) => x.kind === 'terrace');
  assert.deepEqual([terrace.id, terrace.type, terrace.x, terrace.z], ['esplanada', null, 11, 22]); // the mean of its seats
  const se = c.find((x) => x.kind === 'landmark');
  assert.deepEqual([se.id, se.x, se.z], ['se', 105, 100]); // the wall, not the centre
  const p = nearestOnOutline(LANDMARKS[0].outline, 105, 90);
  assert.deepEqual(p, { x: 105, z: 100 });
  // the full set (not lite) adds bench and tree
  const full = buildCandidates({ glossary: GLOSS, built: BUILT, drawn: new Set(FURNITURE_TYPES), landmarks: LANDMARKS, pos: { x: 0, z: 0 } });
  assert.ok(full.some((x) => x.type === 'bench') && full.some((x) => x.type === 'tree'));
});
test('buildCandidates: night drops parasols; no table, no terrace; no street, landmarks only', () => {
  const night = new Set(['tall', 'lantern', 'table']);
  const c = buildCandidates({ glossary: GLOSS, built: BUILT, drawn: night, landmarks: LANDMARKS, pos: { x: 0, z: 0 } });
  assert.ok(!c.some((x) => x.type === 'umbrella'));
  assert.ok(c.some((x) => x.kind === 'terrace'));
  const noTable = buildCandidates({ glossary: GLOSS, built: BUILT, drawn: new Set(['umbrella']), landmarks: LANDMARKS, pos: { x: 0, z: 0 } });
  assert.ok(!noTable.some((x) => x.kind === 'terrace'));
  const off = buildCandidates({ glossary: GLOSS, built: null, drawn: new Set(), landmarks: LANDMARKS, pos: { x: 0, z: 0 } });
  assert.deepEqual(off.map((x) => x.kind), ['landmark']);
  assert.equal(nearestOnOutline(null, 0, 0), null);
  assert.equal(nearestOnOutline([], 0, 0), null);
});

// ---- phrase book
const KNOWN = new Set(['p:queria-galao', 'p:bom-dia', 'p:repetir', 'g:farmacia', 'g:cafe']);
const memStorage = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
test('dayNo: local calendar days', () => {
  assert.equal(dayNo(new Date(2026, 11, 2, 23, 59).getTime()) + 1, dayNo(new Date(2026, 11, 3, 0, 1).getTime()));
  assert.equal(dayNo(new Date(2026, 2, 29, 12).getTime()) + 1, dayNo(new Date(2026, 2, 30, 12).getTime())); // across summer time
  assert.ok(Number.isInteger(dayNo(Date.now())));
});
test('store: add, knew, did not, the boxes and intervals', () => {
  assert.deepEqual(INTERVALS, [1, 3, 7, 14, 30]);
  const s = createStore(memStorage(), KNOWN);
  const T = 20424;
  assert.ok(s.add('p:queria-galao', T));
  assert.deepEqual(s.data().items['p:queria-galao'], { box: 0, due: T + 1, added: T, n: 0, lapses: 0 });
  assert.ok(!s.add('p:queria-galao', T + 5)); // a re-add does not reset
  assert.equal(s.data().items['p:queria-galao'].added, T);
  assert.ok(!s.add('p:unknown', T)); // nothing else enters the store
  s.answer('p:queria-galao', true, T + 1);
  assert.deepEqual(s.data().items['p:queria-galao'], { box: 1, due: T + 4, added: T, n: 1, lapses: 0 });
  for (let i = 0; i < 5; i++) s.answer('p:queria-galao', true, T + 10);
  assert.deepEqual(s.data().items['p:queria-galao'], { box: 4, due: T + 40, added: T, n: 6, lapses: 0 }); // stays at box 4, +30
  s.answer('p:queria-galao', false, T + 40);
  assert.deepEqual(s.data().items['p:queria-galao'], { box: 0, due: T + 41, added: T, n: 7, lapses: 1 });
  assert.ok(!s.answer('g:cafe', true, T)); // absent
});
test('store: due order (due, added, key), at most 20, unknown keys left out', () => {
  const keys = Array.from({ length: 25 }, (_, i) => `p:k${String(i).padStart(2, '0')}`);
  const known = new Set([...keys, 'g:a', 'g:b']);
  const st = memStorage();
  // an unknown key in the stored save stays, but is never due or listed
  st.setItem(STORE_KEY, JSON.stringify({ v: 1, items: { 'p:gone': { box: 0, due: 1, added: 0, n: 0, lapses: 0 } } }));
  const s = createStore(st, known);
  s.add('g:b', 5); // due 6
  s.add('g:a', 5); // due 6, same added: key order
  for (const k of keys) s.add(k, 3); // due 4
  assert.deepEqual(s.due(10).slice(0, 3), ['p:k00', 'p:k01', 'p:k02']);
  assert.equal(s.due(10).length, SESSION_MAX);
  assert.equal(s.dueCount(10), 27);
  assert.deepEqual(s.due(6, 100).slice(-2), ['g:a', 'g:b']);
  assert.deepEqual(s.due(3), []);
  assert.equal(s.dueCount(4), 25); // the 25 added on day 3, not the two added on day 5
  assert.ok(!s.due(10, 100).includes('p:gone'));
  assert.ok(!s.list().some((x) => x.key === 'p:gone'));
  assert.ok(s.data().items['p:gone']); // kept in the save
  assert.equal(s.list().length, 27);
  assert.deepEqual(Object.keys(s.list()[0]).sort(), ['added', 'box', 'due', 'key', 'lapses', 'n']);
});
test('store: reads and writes braga-learn-v1; errand tries and passes', () => {
  const st = memStorage();
  const s = createStore(st, KNOWN);
  s.add('g:farmacia', 100);
  for (const k of ['error', 'impolite', 'right', 'nonsense']) s.tryKind(k, 'galao');
  s.pass('galao');
  const raw = JSON.parse(st.getItem(STORE_KEY));
  assert.equal(raw.v, 1);
  assert.deepEqual(raw.errands.galao, { tries: ['error', 'impolite', 'right'], passes: 1 });
  for (let i = 0; i < 30; i++) s.tryKind('right', 'galao');
  assert.equal(s.data().errands.galao.tries.length, 20);
  const again = createStore(st, KNOWN);
  assert.deepEqual(again.data(), s.data());
  assert.equal(again.dueCount(101), 1);
});
test('store: blocked storage and null work from memory', () => {
  const throwing = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  for (const storage of [throwing, null]) {
    const s = createStore(storage, KNOWN);
    assert.ok(s.add('p:bom-dia', 1));
    s.answer('p:bom-dia', true, 2);
    assert.equal(s.data().items['p:bom-dia'].box, 1);
  }
  // a setItem that throws later switches to memory for the rest of the page
  let calls = 0;
  const flaky = { getItem: () => null, setItem() { calls++; throw new Error('quota'); } };
  const s = createStore(flaky, KNOWN);
  s.add('p:bom-dia', 1);
  s.add('p:repetir', 1);
  assert.equal(calls, 1);
  assert.equal(s.dueCount(2), 2);
});
test('store: bad JSON and v 2 start empty and keep the raw string; bad items drop', () => {
  for (const raw of ['{not json', JSON.stringify({ v: 2, items: {} }), JSON.stringify({ v: 1, items: [] }), 'null']) {
    const st = memStorage();
    st.setItem(STORE_KEY, raw);
    const s = createStore(st, KNOWN);
    assert.deepEqual(s.data(), { v: 1, items: {}, errands: {} }, raw);
    assert.equal(st.getItem(`${STORE_KEY}-bad`), raw);
  }
  const good = { box: 1, due: 5, added: 2, n: 1, lapses: 0 };
  const { save, bad } = migrateSave(JSON.stringify({ v: 1, items: { 'p:a': good, 'p:b': { ...good, box: 7 }, 'p:c': { ...good, due: 1.5 }, 'p:d': { ...good, n: '1' } }, errands: { galao: { tries: ['right', 'x'], passes: -1 }, other: 3 } }), KNOWN);
  assert.equal(bad, null);
  assert.deepEqual(Object.keys(save.items), ['p:a']);
  assert.deepEqual(save.errands, { galao: { tries: ['right'], passes: 0 } });
  assert.deepEqual(migrateSave(JSON.stringify({ v: 1 }), KNOWN), { save: { v: 1, items: {}, errands: {} }, bad: null });
  assert.deepEqual(migrateSave(null, KNOWN), { save: { v: 1, items: {}, errands: {} }, bad: null });
});

// ---- the festas word feed (hud-one-v1, Phase 5)
const feedEnv = (storage = memStorage()) => {
  const known = new Set(KNOWN);
  const store = createStore(storage, known);
  const ptKeys = new Map([['o café', 'g:cafe'], ['bom dia', 'p:bom-dia']]);
  const fed = new Map();
  return { storage, known, store, ptKeys, fed, today: 100 };
};
const W = (key, pt, reviewed = false) => ({ key, line: { pt, en: pt, ru: pt, reviewed } });
test('feedWords: a fed key joins known, is stored at box 0 due tomorrow; a second call changes nothing', () => {
  const e = feedEnv();
  const words = [W('f:a/b', 'a rusga')];
  assert.equal(feedWords({ ...e, words }), 1);
  assert.ok(e.known.has('f:a/b'));
  assert.ok(e.fed.has('f:a/b'));
  assert.deepEqual(e.store.data().items['f:a/b'], { box: 0, due: 101, added: 100, n: 0, lapses: 0 });
  assert.equal(feedWords({ ...e, words }), 0);
});
test('feedWords: after a reload the key rejoins known and counts', () => {
  const e = feedEnv();
  feedWords({ ...e, words: [W('f:a/b', 'a rusga')] });
  const known = new Set(KNOWN); // as createLearn builds it
  const store = createStore(e.storage, known);
  const fed = new Map();
  assert.ok(!known.has('f:a/b'));
  assert.equal(store.add('f:a/b', 100), false); // not known yet
  assert.equal(feedWords({ words: [W('f:a/b', 'a rusga')], known, fed, store, ptKeys: e.ptKeys, today: 100 }), 1);
  assert.ok(known.has('f:a/b'));
  assert.equal(store.list().length, 1);
});
test('feedWords: a pt equal to a learn line adds that line own key, not the f: key; case and spaces ignored', () => {
  const e = feedEnv();
  assert.equal(feedWords({ ...e, words: [W('f:a/c', 'O Café ')] }), 1);
  assert.ok(e.store.data().items['g:cafe']);
  assert.ok(!e.store.data().items['f:a/c']);
  assert.ok(!e.fed.has('f:a/c'));
  assert.ok(!e.known.has('f:a/c'));
  assert.equal(normPt(' O Museu '), 'o museu');
});
test('feedWords: a word with no line.pt is skipped; an f: find and a w: word with one pt give the f: key', () => {
  const e = feedEnv();
  assert.equal(feedWords({ ...e, words: [{ key: 'f:x/y', line: { en: 'x' } }, { key: 'w:z', line: null }] }), 0);
  assert.equal(feedWords({ ...e, words: [W('f:s/a', 'a fonte'), W('w:fonte', 'a fonte')] }), 1);
  assert.deepEqual(Object.keys(e.store.data().items), ['f:s/a']);
});
test('feedWords: a save with f: keys and an empty feed keeps them in data() and out of list()', () => {
  const e = feedEnv();
  feedWords({ ...e, words: [W('f:a/b', 'a rusga')] });
  const store = createStore(e.storage, new Set(KNOWN));
  assert.ok(store.data().items['f:a/b']);
  assert.deepEqual(store.list(), []);
});
test('needsMark: the gate mark, a fed unreviewed line, learn keys only, the errand', () => {
  const fed = new Map([['f:a/b', { pt: 'x', reviewed: false }], ['w:r', { pt: 'y', reviewed: true }]]);
  assert.equal(needsMark({ mark: true, keys: [], fed }), true);
  assert.equal(needsMark({ mark: false, keys: ['f:a/b'], fed }), true);
  assert.equal(needsMark({ mark: false, keys: ['w:r'], fed }), false);
  assert.equal(needsMark({ mark: false, keys: ['g:cafe', 'p:bom-dia'], fed }), false);
  assert.equal(needsMark({ mark: false, keys: [], fed }), false);
});

// ---- speech
test('speech: exact language only; no speech in Node', () => {
  assert.equal(pickVoice([{ lang: 'pt-BR' }], 'pt-PT'), null);
  const pt = { lang: 'pt_PT' };
  assert.equal(pickVoice([{ lang: 'pt-BR' }, pt], 'pt-PT'), pt);
  assert.equal(pickVoice([{ lang: 'pt' }], 'pt-PT'), null);
  assert.equal(pickVoice(null, 'pt-PT'), null);
  assert.ok(sameLang({ lang: 'PT-pt' }, 'pt-PT'));
  assert.ok(!sameLang({}, 'pt-PT'));
  assert.equal(canSpeak(), false);
  assert.equal(speak('Bom dia', pt, 'pt-PT'), false);
  let called = false;
  const off = onVoices(() => { called = true; });
  off();
  assert.equal(called, false);
});

// ---- data/learn.json (skipped where the file does not exist)
const D = HAS ? JSON.parse(readFileSync(new URL('data/learn.json', root), 'utf8')) : null;
const LM = HAS ? JSON.parse(readFileSync(new URL('data/landmarks.json', root), 'utf8')) : [];
// every line { pt, ... } in the file, with its path
const allLines = (node, path = '', out = []) => {
  if (Array.isArray(node)) node.forEach((v, i) => allLines(v, `${path}[${i}]`, out));
  else if (node && typeof node === 'object') {
    if ('pt' in node) out.push({ path, line: node });
    for (const [k, v] of Object.entries(node)) allLines(v, `${path}.${k}`, out);
  }
  return out;
};
const allIds = (node, out = []) => {
  if (Array.isArray(node)) node.forEach((v) => allIds(v, out));
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) (k === 'id' ? out.push(v) : allIds(v, out));
  return out;
};
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const words = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const hasWord = (text, w) => new RegExp(`(?<![\\p{L}\\p{N}])${fold(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(fold(text));
const phraseById = (id) => D.phrases.find((p) => p.id === id);
const UI_KEYS = ['try_again', 'close', 'show', 'knew', 'did_not', 'book', 'review', 'due', 'box', 'empty', 'review_done', 'listen', 'your_reply', 'right_form', 'not_reviewed', 'badge_unreviewed'];
const isLine = (o) => !!o && typeof o.pt === 'string' && o.pt.trim() && typeof o.en === 'string' && o.en.trim() && typeof o.ru === 'string' && o.ru.trim() && typeof o.reviewed === 'boolean';

dataTest('data: every line has pt, en, ru and reviewed', () => {
  const ls = allLines(D);
  assert.ok(ls.length > 60, `${ls.length} lines`);
  for (const { path, line } of ls) assert.ok(isLine(line), path);
  assert.equal(D.v, 1);
  assert.equal(D.pt_variant, 'pt-PT');
  assert.ok(typeof D._about === 'string' && D._about.includes('NOT reviewed'));
});
dataTest('data: review state', () => {
  const r = D.review;
  assert.ok(['not-reviewed', 'reviewed'].includes(r.status));
  const ls = allLines(D);
  if (r.status === 'reviewed') {
    assert.ok(ls.every(({ line }) => line.reviewed === true));
    assert.ok(r.reviewer && r.reviewed_on);
  }
  if (ls.some(({ line }) => line.reviewed === false)) assert.equal(r.status, 'not-reviewed');
});
dataTest('data: ids are unique and kebab case', () => {
  const ids = allIds(D);
  assert.equal(new Set(ids).size, ids.length, `duplicates: ${ids.filter((x, i) => ids.indexOf(x) !== i)}`);
  for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});
dataTest('data: glossary entries and their binds', () => {
  const lm = new Set(LM.map((l) => l.id));
  assert.equal(D.glossary.length, 22);
  for (const e of D.glossary) {
    assert.ok(['o', 'a'].includes(e.article), e.id);
    assert.equal(e.line.pt, `${e.article} ${e.word}`, e.id);
    const b = e.bind;
    assert.ok(b.poi.length + b.furniture.length + b.landmark.length + (b.terrace ? 1 : 0) > 0, `${e.id}: no bind`);
    for (const k of b.poi) assert.ok(k in SIGN_ICON, `${e.id}: poi ${k}`);
    for (const t of b.furniture) assert.ok(FURNITURE_TYPES.includes(t), `${e.id}: furniture ${t}`);
    for (const l of b.landmark) assert.ok(lm.has(l), `${e.id}: landmark ${l}`);
    assert.equal(typeof b.terrace, 'boolean', e.id);
    assert.equal(typeof e.cognate, 'boolean', e.id);
    assert.ok(e.note === null || isLine(e.note), e.id);
  }
});
dataTest('data: references from the errand and the glossary', () => {
  const E = D.errand;
  const refs = [
    ...E.greet.map((g) => [g, g.line, 'phrase']),
    ...E.choices.flatMap((c) => [[c, c.say, 'phrase'], [c, c.reply, 'reply_phrase']]),
    ...E.thanks.map((t) => [t, t.say, 'phrase']),
    [E.farewell, E.farewell.line, 'phrase'],
  ];
  for (const [el, line, field] of refs) {
    const id = el[field];
    if (id === null) continue;
    const p = phraseById(id);
    assert.ok(p, `${el.id}.${field}: no phrase ${id}`);
    assert.ok(line.pt.includes(p.line.pt), `${el.id}: «${p.line.pt}» not in «${line.pt}»`);
  }
  for (const e of D.glossary) for (const id of e.phrases) assert.ok(phraseById(id), `${e.id}: no phrase ${id}`);
  const right = E.choices.find((c) => c.kind === 'right');
  const p = phraseById(right.phrase);
  for (const k of ['pt', 'en', 'ru']) assert.equal(right.say[k], p.line[k], k);
  assert.equal(E.speaker, 'pasteleira');
  assert.ok(isLine(E.thanks_note));
});
dataTest('data: one choice of each kind; the deliberate error and the masked spans', () => {
  const C = D.errand.choices;
  assert.deepEqual(C.map((c) => c.kind).sort(), ['error', 'impolite', 'right']);
  for (const c of C) {
    assert.equal(c.phrase, c.kind === 'right' ? 'queria-galao' : null, c.id);
    assert.equal(c.reply_phrase, c.kind === 'error' ? 'repetir' : null, c.id);
  }
  const withError = allLines(D).filter(({ line }) => line.deliberate_error);
  assert.deepEqual(withError.map(({ line }) => line), [C.find((c) => c.kind === 'error').say]);
  const de = withError[0].line.deliberate_error;
  const pt = withError[0].line.pt;
  assert.equal(pt.split(de.wrong).length - 1, 1, 'wrong occurs exactly once');
  assert.ok(!withError[0].line.lt_ignore);
  assert.ok(de.right && (de.rule === null || typeof de.rule === 'string'));
  for (const { path, line } of allLines(D).filter(({ line }) => line.lt_ignore)) {
    for (const s of line.lt_ignore) assert.notEqual(ltMask(line.pt, [s]), line.pt, `${path}: ${s} is not a whole span`);
    assert.doesNotMatch(ltMask(line.pt, line.lt_ignore), /\p{L}isto|isto\p{L}/u, path);
  }
});
dataTest('data: every hour has exactly one greeting', () => {
  const G = D.errand.greet;
  for (let h = 0; h < 24; h++) assert.equal(G.filter((g) => inHours(g.from_h, g.to_h, h)).length, 1, `hour ${h}`);
  for (const g of G) assert.ok(Number.isInteger(g.from_h) && Number.isInteger(g.to_h) && g.from_h >= 0 && g.to_h <= 24, g.id);
  assert.equal(greetFor(G, 18.99).id, 'greet-afternoon');
  assert.equal(greetFor(G, 19).id, 'greet-evening');
  assert.equal(greetFor(G, 10).line.pt, 'Bom dia! O que vai ser?');
});
dataTest('data: no gloss gives the answer away', () => {
  const glosses = [...D.glossary.map((e) => ({ id: e.id, line: e.line })), ...D.phrases.map((p) => ({ id: p.id, line: p.line }))];
  for (const { id, line } of glosses) for (const k of ['en', 'ru']) assert.doesNotMatch(line[k], /[«»()]/, `${id}.${k}`);
  for (const e of D.glossary) {
    if (e.cognate) continue;
    for (const k of ['en', 'ru']) assert.ok(!hasWord(e.line[k], e.word), `${e.id}.${k} holds «${e.word}»`);
  }
  for (const p of D.phrases) {
    const keep = new Set((p.keep || []).map(fold));
    const long = words(p.line.pt).filter((w) => w.length >= 4 && !keep.has(w));
    for (const k of ['en', 'ru']) for (const w of long) assert.ok(!hasWord(p.line[k], w), `${p.id}.${k} holds «${w}»`);
  }
});
dataTest('data: the UI labels', () => {
  for (const k of UI_KEYS) assert.ok(isLine(D.ui[k]), k);
});
dataTest('data: the mission', () => {
  const m = D.mission;
  assert.equal(m.id, 'galao');
  assert.equal(m.giver, 'musico');
  assert.deepEqual(m.stops, ['pasteleira', 'musico']);
  assert.equal(m.seconds, null);
  assert.ok(Number.isInteger(m.points) && m.points > 0);
  assert.ok(Number.isInteger(m.dialog_at) && m.dialog_at >= 0 && m.dialog_at < m.stops.length);
  for (const k of ['title', 'ask', 'goal', 'done', 'giveup', 'dropped']) assert.ok(isLine(m[k]), k);
});
const BR_WORDS = ['ônibus', 'banheiro', 'café da manhã', 'trem', 'celular', 'sorvete', 'você'];
const GERUND = /(?<!\p{L})(estou|está|estamos|estão|estava)\s+\p{L}+ndo(?!\p{L})/iu;
test('pt-BR guard: the gerund pattern', () => {
  assert.match('Ele está tocando', GERUND);
  assert.doesNotMatch('Estou a tocar', GERUND);
});
dataTest('data: no pt-BR word or gerund in any pt', () => {
  for (const { path, line } of allLines(D)) {
    for (const w of BR_WORDS) assert.doesNotMatch(line.pt, new RegExp('(?<!\\p{L})' + w + '(?!\\p{L})', 'iu'), `${path}: ${w}`);
    assert.doesNotMatch(line.pt, GERUND, path);
  }
});
