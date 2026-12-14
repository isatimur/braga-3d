import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  validateRoutesFile, parseImport, newDraft, addStop, removeStop, moveStop, moveUp, moveDown,
  setText, setStopNote, setStopField, toFile, toRoute, checkDrafts, normalizeState, normalizeDraft,
  slugify, uniqueId, nearestLandmark, previewRoute, fromRoute, buildLegs, loadState, LIMITS,
} from '../src/route-edit-core.js';
import { mergeRouteTr } from '../src/route-tr.js';

const landmarks = JSON.parse(readFileSync(new URL('../data/landmarks.json', import.meta.url), 'utf8'));
const lms = (landmarks.landmarks || landmarks).map((l) => ({ id: l.id, lat: l.lat, lon: l.lon }));
const byId = new Map(lms.map((l) => [l.id, l]));
const real = JSON.parse(readFileSync(new URL('../data/routes.json', import.meta.url), 'utf8'));
const bbox = JSON.parse(readFileSync(new URL('../cities/braga.json', import.meta.url), 'utf8')).wide_bbox;
const ctx = { landmarks: lms, bbox };

function threeStops() {
  let d = newDraft('test-walk');
  d = setText(d, 'pt', 'name', 'Passeio');
  d = setText(d, 'en', 'name', 'Walk');
  d = setText(d, 'es', 'name', 'Paseo');
  for (const l of lms.slice(0, 3)) d = addStop(d, l.id);
  d = setStopNote(d, 0, 'pt', 'Começar aqui');
  return d;
}

test('data/routes.json passes the shared validator', () => {
  assert.deepEqual(validateRoutesFile(real, ctx), []);
});

test('data/routes.json imports and exports without change', () => {
  const r = parseImport(JSON.stringify(real), ctx);
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.routes.length, real.routes.length);
  assert.deepEqual(toFile(r.routes, byId, real.attribution), real);
  assert.ok(r.warnings.some((w) => /has no pt, en or es text yet/.test(w)), r.warnings.join('\n'));
});

test('a new route has no stops and fails the check with clear paths', () => {
  const errs = checkDrafts([newDraft('x')], ctx);
  assert.ok(errs.some((e) => e.path === 'routes[0].stops'));
  assert.ok(errs.some((e) => e.path === 'routes[0].name_ru'));
});

test('three stops with pt, en and es text export a valid file', () => {
  const d = threeStops();
  assert.equal(d.stops.length, 3);
  let full = d;
  for (let i = 0; i < 3; i++) full = setStopNote(full, i, 'pt', `nota ${i}`);
  const file = toFile([full], byId);
  assert.deepEqual(validateRoutesFile(file, ctx), []);
  const r = file.routes[0];
  assert.equal(r.legs.length, 2);
  assert.equal(r.name_ru, 'Passeio');
  assert.deepEqual(Object.keys(r.translations), ['pt', 'en', 'es']);
  assert.equal(r.translations.es.name, 'Paseo');
  assert.equal(r.stops[0].time_ru, '09:30');
});

test('export then import gives the same file', () => {
  let d = threeStops();
  for (let i = 0; i < 3; i++) d = setStopNote(d, i, 'en', `note ${i}`);
  const file = toFile([d], byId);
  const back = parseImport(JSON.stringify(file), ctx);
  assert.ok(back.ok);
  assert.deepEqual(toFile(back.routes, byId), file);
});

test('moveStop, moveUp and moveDown reorder and clear derived times', () => {
  const d = threeStops();
  const ids = d.stops.map((s) => s.landmark_id);
  assert.deepEqual(moveStop(d, 0, 2).stops.map((s) => s.landmark_id), [ids[1], ids[2], ids[0]]);
  assert.deepEqual(moveDown(d, 0).stops.map((s) => s.landmark_id), [ids[1], ids[0], ids[2]]);
  assert.deepEqual(moveUp(d, 2).stops.map((s) => s.landmark_id), [ids[0], ids[2], ids[1]]);
  assert.equal(moveUp(d, 0), d);
  assert.equal(moveDown(d, 2), d);
  assert.equal(moveStop(d, 1, 1), d);
  assert.equal(moveStop(d, -1, 1), d);
  assert.equal(moveStop(d, 1.5, 0), d);
});

test('reorder keeps the notes with their stops and rebuilds the legs', () => {
  let d = threeStops();
  d = setStopNote(d, 0, 'pt', 'primeira');
  const m = moveDown(d, 0);
  assert.equal(m.stops[1].note.pt, 'primeira');
  const route = toRoute(m, byId);
  assert.equal(route.legs[0].from, m.stops[0].landmark_id);
  assert.equal(route.legs[1].to, m.stops[2].landmark_id);
});

test('addStop refuses the same stop twice in a row; removeStop checks the index', () => {
  const d = addStop(newDraft('a'), lms[0].id);
  assert.equal(addStop(d, lms[0].id), d);
  assert.equal(addStop(d, lms[1].id).stops.length, 2);
  assert.equal(removeStop(d, 5), d);
  assert.equal(removeStop(d, 0).stops.length, 0);
});

test('a move that would put equal stops side by side does nothing', () => {
  let d = newDraft('a');
  for (const i of [0, 1, 0]) d = addStop(d, lms[i].id);
  assert.equal(moveStop(d, 1, 2), d);
});

test('a stay change moves the later times', () => {
  const d = threeStops();
  const t0 = toRoute(d, byId).stops[2].time_ru;
  const t1 = toRoute(setStopField(d, 0, { stay_min: 90 }), byId).stops[2].time_ru;
  assert.notEqual(t0, t1);
  assert.equal(setStopField(d, 0, { stay_min: -4 }).stops[0].stay_min, d.stops[0].stay_min);
});

test('import rejects bad files with a message', () => {
  const bad = [
    ['', /empty/],
    ['not json {', /not a JSON/],
    ['[]', /valid routes file/],
    ['{"routes": 3}', /valid routes file/],
    ['{"routes": []}', /valid routes file/],
    [JSON.stringify({ routes: [{ id: 'A B' }] }), /valid routes file/],
  ];
  for (const [text, re] of bad) {
    const r = parseImport(text, ctx);
    assert.equal(r.ok, false, text);
    assert.match(r.message, re);
  }
  assert.equal(parseImport('x'.repeat(LIMITS.fileBytes + 1), ctx).ok, false);
});

test('import names the broken field', () => {
  const broken = structuredClone(real);
  broken.routes[0].stops[1].landmark_id = 'does-not-exist';
  broken.routes[1].color = 'red';
  broken.routes[2].legs[0].mode = 'rocket';
  const r = parseImport(JSON.stringify(broken), ctx);
  assert.equal(r.ok, false);
  const text = r.errors.join('\n');
  assert.match(text, /routes\[0\]\.stops\[1\].*does-not-exist/);
  assert.match(text, /routes\[1\]\.color/);
  assert.match(text, /routes\[2\]\.legs\[0\].*rocket/);
});

test('validator catches duplicate ids, bad times, bad translations, far points', () => {
  const f = structuredClone(real);
  f.routes[1].id = f.routes[0].id;
  f.routes[0].stops[0].time_ru = '25:99';
  f.routes[2].translations = { fr: {}, en: { stops: [{ note: 'x' }] } };
  f.routes[0].legs[0].pts[0] = [10, 10];
  const msgs = validateRoutesFile(f, ctx).map((e) => `${e.path} ${e.message}`).join('\n');
  assert.match(msgs, /used twice/);
  assert.match(msgs, /not HH:MM/);
  assert.match(msgs, /translations\.fr/);
  assert.match(msgs, /translations\.en\.stops/);
  assert.match(msgs, /outside the city area/);
});

test('text from a file stays text: markup and odd keys are copied as strings only', () => {
  const f = structuredClone(real);
  f.routes[0].name_ru = '<img src=x onerror=alert(1)>';
  f.routes[0].__proto__ = { polluted: true };
  const text = JSON.stringify(f).replace('"attribution"', '"__proto__":{"polluted":true},"attribution"');
  const r = parseImport(text, ctx);
  assert.ok(r.ok);
  assert.equal(r.routes[0].text.ru.name, '<img src=x onerror=alert(1)>');
  assert.equal({}.polluted, undefined);
  assert.equal(r.routes[0].polluted, undefined);
});

test('normalizeState repairs a damaged draft in storage', () => {
  assert.deepEqual(normalizeState(null), { routes: [], current: 0 });
  const s = normalizeState({ routes: [{ id: 'A!', color: 'zz', stops: [{ landmark_id: 5 }, { landmark_id: 'x', stay_min: -1 }], text: { pt: { name: 7 } } }, { id: 'route' }], current: 9 });
  assert.equal(s.routes.length, 2);
  assert.equal(s.current, 0);
  assert.notEqual(s.routes[0].id, s.routes[1].id);
  assert.equal(s.routes[0].stops.length, 1);
  assert.equal(s.routes[0].stops[0].stay_min, 20);
  assert.equal(s.routes[0].text.pt.name, '');
  assert.equal(normalizeDraft('junk').stops.length, 0);
});

test('slugify, uniqueId, nearestLandmark', () => {
  assert.equal(slugify('Sé & Câmara — Dia 1'), 'se-camara-dia-1');
  assert.equal(slugify('???'), 'route');
  assert.equal(uniqueId('a', ['a', 'a-2']), 'a-3');
  const l = lms[0];
  assert.equal(nearestLandmark(l.lat + 0.0002, l.lon, lms, 150).id, l.id);
  assert.equal(nearestLandmark(0, 0, lms), null);
});

test('previewRoute picks the language text and falls back to the source', () => {
  const d = setStopNote(threeStops(), 0, 'en', 'start here');
  const en = previewRoute(d, byId, 'en');
  assert.equal(en.name, 'Walk');
  assert.equal(en.stops[0].note, 'start here');
  const ru = previewRoute(d, byId, 'ru');
  assert.equal(ru.name, 'Passeio');
  assert.equal(fromRoute(toRoute(d, byId)).stops.length, 3);
});

// ---- the app shows the exported pt, en and es text (src/i18n.js, used by src/data.js)

test('a route with translations.en shows the EN name and stop note in the app', () => {
  let d = threeStops();
  d = setText(d, 'en', 'subtitle', 'A short walk');
  d = setStopNote(d, 0, 'en', 'Start here');
  const route = JSON.parse(JSON.stringify(toRoute(d, byId)));
  const localeEntry = { name: 'Locale name', stops: [{ time: '09:30', note: 'Locale note' }, { note: 'Locale note 2' }] };
  // src/data.js runs localizeRoute(r, mergeRouteTr(r, language, locale entry)); localizeRoute
  // (src/i18n.js, needs vite) takes tr.name and tr.stops[i].note first, so the merge decides the text
  const en = mergeRouteTr(route, 'en', localeEntry);
  assert.equal(en.name, 'Walk'); // the route's own text beats the locale file and *_ru
  assert.equal(en.subtitle, 'A short walk');
  assert.equal(en.stops[0].note, 'Start here');
  assert.equal(en.stops[1].note, 'Locale note 2'); // an empty field falls back to the locale file
  // no translation for the language: the locale file entry passes through unchanged
  assert.equal(mergeRouteTr(route, 'ru', localeEntry), localeEntry);
  assert.equal(mergeRouteTr(route, 'es', localeEntry).name, 'Paseo');
  assert.equal(mergeRouteTr({ ...route, translations: undefined }, 'en', localeEntry), localeEntry);
  assert.match(readFileSync(new URL('../src/data.js', import.meta.url), 'utf8'), /localizeRoute\(r, mergeRouteTr\(r, language,/);
});

// ---- legs

function busDraft() {
  let d = newDraft('bus');
  for (const l of lms.slice(0, 3)) d = addStop(d, l.id);
  const [a, b] = [byId.get(lms[0].id), byId.get(lms[1].id)];
  const pts = [0, 0.25, 0.5, 0.75, 1].map((f) => [Math.round((a.lat + (b.lat - a.lat) * f) * 1e5) / 1e5, Math.round((a.lon + (b.lon - a.lon) * f) * 1e5) / 1e5]);
  const note = { ru: '', pt: '', en: '', es: '' };
  return { ...d, legs: [{ from: lms[0].id, to: lms[1].id, mode: 'bus', distance_m: 900, duration_min: 7, pts, note }] };
}

test('a custom bus leg stays while its stops touch, is rebuilt as a foot leg after a move apart, and returns when moved back', () => {
  const d = busDraft();
  const kept = buildLegs(d, byId);
  assert.equal(kept[0].mode, 'bus');
  assert.equal(kept[0].pts.length, 5);
  assert.equal(kept[1].mode, 'foot');
  const apart = moveStop(d, 0, 1); // B, A, C: the A to B leg no longer joins two neighbours
  const legsApart = buildLegs(apart, byId);
  assert.ok(legsApart.every((g) => g.mode === 'foot' && g.pts.length === 2));
  const back = moveStop(apart, 1, 0);
  assert.equal(buildLegs(back, byId)[0].pts.length, 5);
  assert.equal(buildLegs(back, byId)[0].mode, 'bus');
});

test('removeStop rebuilds the leg that joins the new neighbours', () => {
  const d = removeStop(busDraft(), 1); // A, C
  const legs = buildLegs(d, byId);
  assert.equal(legs.length, 1);
  assert.deepEqual([legs[0].from, legs[0].to], [lms[0].id, lms[2].id]);
  assert.equal(legs[0].mode, 'foot');
});

test('removing the first or the last stop keeps a valid two-stop route', () => {
  let d = threeStops();
  for (let i = 0; i < 3; i++) d = setStopNote(d, i, 'pt', `nota ${i}`);
  const ids = d.stops.map((s) => s.landmark_id);
  const noFirst = removeStop(d, 0);
  assert.deepEqual(noFirst.stops.map((s) => s.landmark_id), [ids[1], ids[2]]);
  assert.deepEqual(toRoute(noFirst, byId).legs.map((g) => [g.from, g.to]), [[ids[1], ids[2]]]);
  const noLast = removeStop(d, 2);
  assert.deepEqual(noLast.stops.map((s) => s.landmark_id), [ids[0], ids[1]]);
  assert.deepEqual(validateRoutesFile(toFile([noLast], byId), ctx), []);
});

test('a pair that repeats keeps the geometry of its own position', () => {
  let d = newDraft('loop');
  for (const i of [0, 1, 0, 1]) d = addStop(d, lms[i].id);
  const mk = (from, to, n) => ({ from, to, mode: 'foot', distance_m: 100 * n, duration_min: n, pts: [[41, -8], [41 + n / 1000, -8]], note: { ru: '', pt: '', en: '', es: '' } });
  const [a, b] = [lms[0].id, lms[1].id];
  d = { ...d, legs: [mk(a, b, 1), mk(b, a, 2), mk(a, b, 3)] };
  assert.deepEqual(buildLegs(d, byId).map((g) => g.distance_m), [100, 200, 300]);
});

// ---- hostile and odd input

test('__proto__ and constructor keys in translations and notes never reach the draft or the export', () => {
  const f = structuredClone(real);
  const r = f.routes[0];
  const n = r.stops.length;
  const stops = r.stops.map(() => ({ note: 'x' }));
  const text = JSON.stringify({ ...f, routes: [{ ...r, translations: { en: { name: 'N', stops, legs: r.legs.map(() => ({ note: 'y' })) } } }, ...f.routes.slice(1)] })
    .replace('"note":"x"', '"__proto__":{"polluted":true},"constructor":{"polluted":true},"note":"x"');
  const ok = parseImport(text, ctx);
  assert.ok(ok.ok, JSON.stringify(ok));
  assert.equal(({}).polluted, undefined);
  const out = JSON.stringify(toFile(ok.routes, byId));
  assert.ok(!out.includes('__proto__') && !out.includes('constructor'));
  assert.equal(JSON.parse(out).routes[0].translations.en.stops.length, n);
  // a language key named __proto__ or constructor is refused, not copied
  for (const k of ['__proto__', 'constructor']) {
    const raw = JSON.stringify(f).replace(`"id":"${r.id}"`, `"id":"${r.id}","translations":{"${k}":{"name":"x"}}`);
    const res = parseImport(raw, ctx);
    assert.equal(res.ok, false, k);
    assert.equal(({}).polluted, undefined);
  }
});

test('import refuses odd shapes with a message and never throws', () => {
  const cases = {
    'a null route': '{"routes":[null]}',
    'stops as a string': JSON.stringify({ routes: [{ ...structuredClone(real.routes[0]), stops: 'abc' }] }),
    'translations as a list': JSON.stringify({ routes: [{ ...structuredClone(real.routes[0]), translations: [] }] }),
    'null pts': JSON.stringify({ routes: [{ ...structuredClone(real.routes[0]), legs: real.routes[0].legs.map((g) => ({ ...g, pts: [[null, null], [null, null]] })) }] }),
  };
  for (const [name, text] of Object.entries(cases)) {
    const r = parseImport(text, ctx);
    assert.equal(r.ok, false, name);
    assert.ok(r.message.length > 0, name);
  }
  // over-limit counts
  const many = structuredClone(real.routes[0]);
  const tooMany = { routes: Array.from({ length: LIMITS.routes + 1 }, (_, i) => ({ ...many, id: `r-${i}` })) };
  assert.match(parseImport(JSON.stringify(tooMany), ctx).errors.join('\n'), /more than 50 routes/);
  const longStops = { routes: [{ ...many, stops: Array.from({ length: LIMITS.stops + 1 }, () => many.stops[0]) }] };
  assert.match(parseImport(JSON.stringify(longStops), ctx).errors.join('\n'), /more than 60 stops/);
  const longText = { routes: [{ ...many, description_ru: 'x'.repeat(LIMITS.text + 1) }] };
  assert.match(parseImport(JSON.stringify(longText), ctx).errors.join('\n'), /longer than 4000/);
});

test('setText and setStopNote ignore an unknown language, key or index', () => {
  const d = threeStops();
  assert.equal(setText(d, 'fr', 'name', 'x'), d);
  assert.equal(setText(d, 'pt', 'colour', 'x'), d);
  assert.equal(setText(d, 'pt', '__proto__', 'x'), d);
  assert.equal(setStopNote(d, 3, 'pt', 'x'), d);
  assert.equal(setStopNote(d, -1, 'pt', 'x'), d);
  assert.equal(setStopNote(d, 0, 'fr', 'x'), d);
});

test('loadState returns null for bad storage and a state for a good draft', () => {
  assert.equal(loadState(() => null), null);
  assert.equal(loadState(() => '{bad'), null);
  assert.equal(loadState(() => 'null'), null);
  assert.equal(loadState(() => '[]'), null);
  assert.equal(loadState(() => '{"routes":[]}'), null);
  assert.equal(loadState(() => { throw new Error('blocked'); }), null);
  const good = loadState(() => JSON.stringify({ routes: [newDraft('a')], current: 0 }));
  assert.equal(good.routes[0].id, 'a');
});

// ---- scripts/check-routes.mjs

test('check-routes exits 1 with an error line for a bad file and 0 for a good one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'routes-'));
  const script = new URL('./check-routes.mjs', import.meta.url).pathname;
  const run = (obj) => {
    const file = join(dir, 'routes.json');
    writeFileSync(file, typeof obj === 'string' ? obj : JSON.stringify(obj));
    return spawnSync(process.execPath, [script, '--file', file], { encoding: 'utf8' });
  };
  const good = run(real);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /OK/);
  const broken = structuredClone(real);
  broken.routes[0].color = 'red';
  const bad = run(broken);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /routes\[0\]\.color/);
  assert.match(bad.stderr, /FAILED/);
  const junk = run('{nope');
  assert.equal(junk.status, 1);
  assert.match(junk.stderr, /not valid JSON/);
});
