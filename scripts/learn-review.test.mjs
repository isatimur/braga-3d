// The review packet (docs/learn-review.md): the tree walk, id stability, the
// apply logic and stale detection. The data cases skip without data/learn.json,
// as scripts/learn.test.mjs does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ANSWERS_FORMAT, scan, walkLines, buildRows, fingerprint, checkAnswers, applyAnswers, lineDiff, verifyApplied, parseArgs, hasProblems,
} from './learn-review-lib.mjs';
import { renderHtml, buildAnswers, seedReviewed } from './learn-review-page.mjs';
import { learnAllowed } from '../src/learn-core.js';

const L = (pt, reviewed = false) => ({ pt, en: `en ${pt}`, ru: `ru ${pt}`, reviewed });
const FIX = {
  v: 1,
  review: { status: 'not-reviewed', reviewer: null, reviewed_on: null },
  ui: { close: L('Fechar') },
  mission: { id: 'm1', giver: 'tiago', stops: ['a', 'b'], title: L('Um galão'), ask: L('Vais buscar?') },
  errand: {
    speaker: 'rosa',
    greet: [{ id: 'g-am', from_h: 6, to_h: 13, line: L('Bom dia!') }],
    choices: [{ id: 'c1', kind: 'error', say: { ...L('Uma galão'), deliberate_error: { wrong: 'uma galão', right: 'um galão', rule: 'X' } }, reply: L('Como?'), note: L('Masculino.') }],
  },
  glossary: [{ id: 'cafe', article: 'o', word: 'café', line: L('o café'), note: null }],
  phrases: [{ id: 'p1', line: L('Obrigado!'), hint: { en: 'a man' } }],
};
const text = () => `${JSON.stringify(FIX, null, 2)}\n`;
const ok = (id, pt) => ({ id, original_pt: pt, verdict: 'ok' });
const doc = (...answers) => ({ format: ANSWERS_FORMAT, answers });

test('walk: every pt line in file order, ids from item ids not indexes', () => {
  const ids = walkLines(FIX).map((r) => r.id);
  assert.deepEqual(ids, [
    'ui.close', 'mission.title', 'mission.ask', 'errand.greet.g-am.line',
    'errand.choices.c1.say', 'errand.choices.c1.reply', 'errand.choices.c1.note',
    'glossary.cafe.line', 'phrases.p1.line',
  ]);
});
test('ids: stable when items are reordered or text changes; fingerprint follows the text', () => {
  const swapped = structuredClone(FIX);
  swapped.glossary.unshift({ id: 'mesa', article: 'a', word: 'mesa', line: L('a mesa'), note: null });
  const before = walkLines(FIX).map((r) => r.id);
  const after = walkLines(swapped).map((r) => r.id);
  for (const id of before) assert.ok(after.includes(id), id);
  const edited = structuredClone(FIX);
  edited.ui.close.pt = 'Fechar!';
  assert.deepEqual(walkLines(edited).map((r) => r.id), before);
  assert.notEqual(fingerprint(walkLines(edited)), fingerprint(walkLines(FIX)));
  assert.equal(fingerprint(walkLines(FIX)), fingerprint(walkLines(structuredClone(FIX))));
});
test('walk: a duplicate id throws', () => {
  const twin = { phrases: [{ id: 'p', line: L('a') }, { id: 'p', line: L('b') }] };
  assert.throws(() => walkLines(twin), /duplicate line id/);
});
test('rows: who, where, when and the deliberate mistake', () => {
  const rows = Object.fromEntries(buildRows(FIX).map((r) => [r.id, r]));
  assert.match(rows['errand.greet.g-am.line'].who, /rosa/);
  assert.match(rows['errand.greet.g-am.line'].when, /06:00 to 13:00/);
  assert.match(rows['errand.choices.c1.say'].who, /player/i);
  assert.match(rows['errand.choices.c1.reply'].who, /rosa/);
  assert.match(rows['mission.ask'].who, /tiago/);
  assert.match(rows['mission.ask'].where, /a then b/);
  assert.deepEqual(rows['errand.choices.c1.say'].deliberate, { wrong: 'uma galão', right: 'um galão' });
  assert.equal(rows['ui.close'].en, 'en Fechar');
});
test('scan: spans cut the exact text of a value', () => {
  const t = '{ "a": [1, {"pt": "x\\"y"}], "b": true }';
  const root = scan(t);
  assert.equal(t.slice(root.props[1].node.start, root.props[1].node.end), 'true');
  assert.deepEqual(root.value, JSON.parse(t));
  assert.throws(() => scan('{ "a": }'), SyntaxError);
});

test('check: unknown ids, stale originals and bad entries are listed', () => {
  const rows = walkLines(FIX);
  const { problems, answers } = checkAnswers(doc(
    ok('ui.close', 'Fechar'), ok('nope', 'x'), ok('mission.title', 'OLD'),
    { id: 'mission.ask', original_pt: 'Vais buscar?', verdict: 'change', new_pt: '  ' },
    { id: 'phrases.p1.line', original_pt: 'Obrigado!', verdict: 'change', new_pt: 'Obrigado!' },
    ok('ui.close', 'Fechar'), { verdict: 'ok' },
  ), rows);
  assert.deepEqual(problems.unknown, ['nope']);
  assert.deepEqual(problems.stale, [{ id: 'mission.title', exported: 'OLD', now: 'Um galão' }]);
  assert.equal(problems.invalid.length, 4);
  assert.deepEqual(answers.map((a) => a.id), ['ui.close']);
  assert.equal(checkAnswers({ format: 'x' }, rows).problems.invalid.length, 1);
});

test('apply: OK flips reviewed, Change swaps pt and logs; a partial review stays not-reviewed', () => {
  const r = applyAnswers(text(), doc(
    ok('ui.close', 'Fechar'),
    { id: 'mission.title', original_pt: 'Um galão', verdict: 'change', new_pt: 'Um galão para o Tiago', reason: 'clearer' },
  ), { reviewer: 'Ana', today: '2026-12-14' });
  assert.equal(r.status, 'not-reviewed');
  assert.deepEqual([r.summary.ok, r.summary.changed, r.summary.left], [1, 1, 7]);
  const out = JSON.parse(r.text);
  assert.equal(out.ui.close.reviewed, true);
  assert.equal(out.mission.title.pt, 'Um galão para o Tiago');
  assert.equal(out.mission.title.reviewed, true);
  assert.equal(out.mission.ask.reviewed, false);
  // a partial import keeps the reviewer and the date out of review (D7)
  assert.deepEqual(out.review, { status: 'not-reviewed', reviewer: null, reviewed_on: null });
  assert.deepEqual(out.review_log, [{ id: 'mission.title', old: 'Um galão', new: 'Um galão para o Tiago', reason: 'clearer', reviewer: 'Ana', on: '2026-12-14' }]);
  // nothing else moved
  const expect = structuredClone(FIX);
  expect.ui.close.reviewed = true;
  expect.mission.title = { ...expect.mission.title, pt: 'Um galão para o Tiago', reviewed: true };
  assert.deepEqual({ ...out, review_log: undefined }, { ...expect, review_log: undefined });
});
test('apply: every line answered gives status reviewed; a second review appends to the log', () => {
  const all = walkLines(FIX).map((r) => ok(r.id, r.line.pt));
  const r1 = applyAnswers(text(), doc(...all), { reviewer: 'Ana', today: '2026-12-14' });
  assert.equal(r1.status, 'reviewed');
  const o1 = JSON.parse(r1.text);
  assert.deepEqual(o1.review, { status: 'reviewed', reviewer: 'Ana', reviewed_on: '2026-12-14' });
  assert.ok(walkLines(o1).every((r) => r.line.reviewed === true));
  assert.equal(o1.review_log, undefined, 'no change, no log');
  const r2 = applyAnswers(r1.text, doc({ id: 'ui.close', original_pt: 'Fechar', verdict: 'change', new_pt: 'Encerrar', reason: 'r' }), { reviewer: 'Rui', today: '2026-12-15' });
  const r3 = applyAnswers(r2.text, doc({ id: 'phrases.p1.line', original_pt: 'Obrigado!', verdict: 'change', new_pt: 'Obrigado.', reason: '' }), { reviewer: 'Rui', today: '2026-12-16' });
  assert.deepEqual(JSON.parse(r3.text).review_log.map((e) => e.id), ['ui.close', 'phrases.p1.line']);
  assert.equal(JSON.parse(r3.text).review.status, 'reviewed');
});
test('apply: a stale export is refused and the text stays', () => {
  const r = applyAnswers(text(), doc(ok('ui.close', 'Fechar'), ok('ui.gone', 'x'), ok('mission.ask', 'old text')), { reviewer: 'Ana', today: 'd' });
  assert.equal(r.text, text());
  assert.equal(r.problems.unknown.length + r.problems.stale.length, 2);
  assert.equal(r.status, null);
});
test('apply: only the touched text moves in a hand-laid-out file', () => {
  const hand = '{\n  "review": { "status": "not-reviewed", "reviewer": null, "reviewed_on": null },\n  "ui": {\n    "a": { "pt": "Um", "en": "One", "ru": "Раз", "reviewed": false },\n    "b": { "pt": "Dois", "en": "Two", "ru": "Два", "reviewed": false }\n  }\n}\n';
  const r = applyAnswers(hand, doc({ id: 'ui.a', original_pt: 'Um', verdict: 'change', new_pt: 'Uma', reason: 'fem' }), { reviewer: 'Ana', today: '2026-12-14' });
  const d = lineDiff(hand, r.text);
  assert.equal(d.filter((x) => x.startsWith('- ')).length, 1); // only ui.a; the review line keeps its text and gains the log after it
  assert.ok(r.text.includes('"ui.a"') && r.text.includes('"review_log": ['));
  assert.ok(r.text.includes('"b": { "pt": "Dois", "en": "Two", "ru": "Два", "reviewed": false }'));
});
test('lineDiff: marks changed lines with their numbers', () => {
  assert.deepEqual(lineDiff('a\nb\nc', 'a\nB\nc'), ['- 2: b', '+ 2: B']);
  assert.deepEqual(lineDiff('a', 'a'), []);
});

test('page: the data block cannot close the script element', () => {
  const rows = buildRows({ ui: { x: { ...L('</script><b>'), reviewed: false } } });
  const html = renderHtml(rows, { fingerprint: 'f', exported_on: 'd' });
  assert.equal(html.split('</script>').length, 3); // the data block and the client script only
  assert.ok(!/https?:\/\//.test(html.replace(/<title>.*<\/title>/, '')), 'no network URL');
});

const HAS = existsSync(new URL('../data/learn.json', import.meta.url));
const dataTest = HAS ? test : (name) => test(name, { skip: 'no data/learn.json here' }, () => {});
dataTest('data: every pt line of data/learn.json gets a unique id, and OK on all of them gives reviewed', () => {
  const t = readFileSync(new URL('../data/learn.json', import.meta.url), 'utf8');
  const data = JSON.parse(t);
  const rows = walkLines(data);
  assert.ok(rows.length > 60);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  const r = applyAnswers(t, doc(...rows.map((x) => ok(x.id, x.line.pt))), { reviewer: 'T', today: '2026-01-01' });
  assert.equal(r.status, 'reviewed');
  const out = JSON.parse(r.text);
  assert.ok(walkLines(out).every((x) => x.line.reviewed === true));
  assert.equal(lineDiff(t, r.text).filter((x) => x.startsWith('- ')).length, rows.length + 1);
});

// ---------------------------------------------------------------- review round 1
const NOW = { reviewer: 'Ana', today: '2026-12-14' };
const change = (id, original_pt, new_pt, reason = 'r') => ({ id, original_pt, verdict: 'change', new_pt, reason });
const REAL = fileURLToPath(new URL('../data/learn.json', import.meta.url));
const IMPORT = fileURLToPath(new URL('./learn-review-import.mjs', import.meta.url));
const tmp = () => mkdtempSync(join(tmpdir(), 'learn-review-'));

test('scan: a duplicate key in one object throws, __proto__ included; one __proto__ key stays own data', () => {
  assert.throws(() => scan('{ "a": 1, "a": 2 }'), /duplicate key "a"/);
  assert.throws(() => scan('{ "__proto__": 1, "__proto__": 2 }'), /duplicate key "__proto__"/);
  const one = scan('{ "__proto__": { "x": 1 } }');
  assert.equal(Object.getPrototypeOf(one.value), Object.prototype);
  assert.deepEqual(Object.keys(one.value), ['__proto__']);
  assert.doesNotThrow(() => scan('{ "a": { "k": 1 }, "b": { "k": 2 } }'), 'the same key in two objects is fine');
});

test('apply: a line without a reviewed key is a reported problem, nothing changes', () => {
  const noFlag = `${JSON.stringify({ ...FIX, ui: { close: { pt: 'Fechar', en: 'e', ru: 'r' } } }, null, 2)}\n`;
  const r = applyAnswers(noFlag, doc(ok('ui.close', 'Fechar')), NOW);
  assert.equal(r.text, noFlag);
  assert.ok(r.problems.invalid.some((m) => /ui\.close.*no "reviewed" key/.test(m)), r.problems.invalid.join('|'));
  assert.equal(r.status, null);
});
test('apply: a file without a review key is a reported problem', () => {
  const t = `${JSON.stringify({ ui: { close: L('Fechar') } }, null, 2)}\n`;
  const r = applyAnswers(t, doc(ok('ui.close', 'Fechar')), NOW);
  assert.equal(r.text, t);
  assert.ok(r.problems.invalid.some((m) => /no "review" key/.test(m)));
});

test('check: a corrected text with a control character is invalid (newline, tab, CR, NUL, U+2028, U+2029)', () => {
  const rows = walkLines(FIX);
  for (const bad of ['Um\nGalão', 'Um\tGalão', 'Um\rGalão', 'Um\u0000Galão', 'Um\u2028Galão', 'Um\u2029Galão']) {
    const { problems, answers } = checkAnswers(doc(change('mission.title', 'Um galão', bad)), rows);
    assert.equal(problems.invalid.length, 1, JSON.stringify(bad));
    assert.match(problems.invalid[0], /control character/);
    assert.equal(answers.length, 0);
  }
});
test('check: the {placeholders} of a change must equal the original (with and without placeholders)', () => {
  const data = { ui: { greet: L('Olá, {name}! Tens {n} pontos.'), plain: L('Fechar') } };
  const rows = walkLines(data);
  const good = checkAnswers(doc(change('ui.greet', 'Olá, {name}! Tens {n} pontos.', 'Bom dia, {n} {name}!')), rows);
  assert.equal(good.problems.invalid.length, 0, 'the same tokens in another order are fine');
  for (const next of ['Olá, {name}!', 'Olá, {nome}! Tens {n} pontos.', 'Olá! Tens {n} pontos.']) {
    const { problems } = checkAnswers(doc(change('ui.greet', 'Olá, {name}! Tens {n} pontos.', next)), rows);
    assert.match(problems.invalid[0] ?? '', /placeholders/, next);
  }
  const adds = checkAnswers(doc(change('ui.plain', 'Fechar', 'Fechar {x}')), rows);
  assert.match(adds.problems.invalid[0], /placeholders/);
  assert.equal(checkAnswers(doc(change('ui.plain', 'Fechar', 'Encerrar')), rows).problems.invalid.length, 0);
});

test('apply: a fingerprint that differs warns and still applies; a matching one is quiet', () => {
  const same = applyAnswers(text(), { ...doc(ok('ui.close', 'Fechar')), fingerprint: fingerprint(walkLines(FIX)) }, NOW);
  assert.deepEqual(same.warnings, []);
  const other = applyAnswers(text(), { ...doc(ok('ui.close', 'Fechar')), fingerprint: 'abc123abc123' }, NOW);
  assert.equal(other.warnings.length, 1);
  assert.match(other.warnings[0], /abc123abc123/);
  assert.equal(JSON.parse(other.text).ui.close.reviewed, true);
  assert.deepEqual(applyAnswers(text(), doc(ok('ui.close', 'Fechar')), NOW).warnings, [], 'no fingerprint, no warning');
});

test('parseArgs: positional path, --reviewer value, --dry-run, --file, and the usage errors', () => {
  const def = '/x/data/learn.json';
  assert.deepEqual(parseArgs(['a.json', '--reviewer', ' Ana Silva '], def), { answersPath: 'a.json', reviewer: 'Ana Silva', dry: false, file: def });
  assert.deepEqual(parseArgs(['--dry-run', '--reviewer', 'Ana', '--file', 'f.json', 'a.json'], def), { answersPath: 'a.json', reviewer: 'Ana', dry: true, file: 'f.json' });
  for (const argv of [
    [], ['a.json'], ['a.json', '--reviewer'], ['a.json', '--reviewer', '--dry-run'], ['a.json', '--reviewer', ''], ['a.json', '--reviewer', '  '],
    ['a.json', 'b.json', '--reviewer', 'Ana'], ['a.json', '--reviewer', 'Ana', '--file'], ['a.json', '--reviewer', 'Ana', '--bogus'],
    ['a.json', '--reviewer', 'x'.repeat(81)], ['a.json', '--reviewer', 'An\na'], ['--reviewer', 'Ana'],
  ]) assert.ok(parseArgs(argv, def).error, JSON.stringify(argv));
  assert.equal(parseArgs(['a.json', '--reviewer', 'x'.repeat(80)], def).error, undefined);
  // a value that equals the positional text is not mistaken for the path
  assert.equal(parseArgs(['--reviewer', 'a.json', 'a.json'], def).answersPath, 'a.json');
});

test('verifyApplied: a good result passes; each kind of damage is named', () => {
  const r = applyAnswers(text(), doc(ok('ui.close', 'Fechar'), change('mission.title', 'Um galão', 'Um galão novo')), NOW);
  assert.deepEqual(verifyApplied(text(), r.text, r), []);
  const wrongPt = r.text.replace('"Vais buscar?"', '"Vais buscar!"');
  assert.match(verifyApplied(text(), wrongPt, r).join('|'), /mission\.ask: pt is/);
  const extraFlag = r.text.replace(/("ask": \{[^}]*"reviewed": )false/, '$1true');
  assert.match(verifyApplied(text(), extraFlag, r).join('|'), /reviewed:true lines/);
  const wrongStatus = r.text.replace('"status": "not-reviewed"', '"status": "reviewed"');
  assert.match(verifyApplied(text(), wrongStatus, r).join('|'), /review\.status/);
  const noChange = r.text.replaceAll('Um galão novo', 'Um galão');
  assert.match(verifyApplied(text(), noChange, r).join('|'), /mission\.title/);
  assert.match(verifyApplied(text(), `${r.text}}`, r)[0], /does not parse/);
  assert.match(verifyApplied(text(), r.text.replace(/"id": "cafe",/, ''), r).join('|'), /./, 'a moved id is caught');
});

test('apply: a mixed good and bad batch applies nothing, the text is byte-identical, summary.ok is 0', () => {
  const r = applyAnswers(text(), doc(
    ok('ui.close', 'Fechar'), change('mission.title', 'Um galão', 'Um galão novo'),
    ok('mission.ask', 'stale text'), change('phrases.p1.line', 'Obrigado!', 'a\nb'),
  ), NOW);
  assert.equal(r.text, text());
  assert.equal(r.summary.ok, 0);
  assert.equal(r.summary.changed, 0);
  assert.equal(r.status, null);
  assert.ok(hasProblems(r.problems));
});
test('check: a null doc, a null answer, a trimmed new_pt', () => {
  const rows = walkLines(FIX);
  assert.equal(checkAnswers(null, rows).problems.invalid.length, 1);
  assert.equal(checkAnswers(undefined, rows).problems.invalid.length, 1);
  const withNull = checkAnswers(doc(null, ok('ui.close', 'Fechar')), rows);
  assert.equal(withNull.problems.invalid.length, 1);
  assert.match(withNull.problems.invalid[0], /without an id/);
  const trimmed = checkAnswers(doc(change('phrases.p1.line', 'Obrigado!', '  Obrigado.  ', '  why  ')), rows);
  assert.deepEqual(trimmed.answers, [{ id: 'phrases.p1.line', verdict: 'change', new_pt: 'Obrigado.', reason: 'why' }]);
});

test('apply: a hostile new_pt round-trips exactly, and a second apply on the output works', () => {
  const hostile = 'a "q" \\ b é 😀';
  const r1 = applyAnswers(text(), doc(change('ui.close', 'Fechar', hostile)), NOW);
  assert.equal(JSON.parse(r1.text).ui.close.pt, hostile);
  assert.deepEqual(verifyApplied(text(), r1.text, r1), []);
  const r2 = applyAnswers(r1.text, doc(change('ui.close', hostile, 'Fechar já')), { reviewer: 'Rui', today: '2026-12-15' });
  assert.equal(r2.problems.stale.length + r2.problems.invalid.length, 0);
  const o2 = JSON.parse(r2.text);
  assert.equal(o2.ui.close.pt, 'Fechar já');
  assert.deepEqual(o2.review_log.map((e) => [e.old, e.new]), [['Fechar', hostile], [hostile, 'Fechar já']]);
});
test('apply: the same pt on two lines, one Change, only that line changes', () => {
  const data = { review: { status: 'not-reviewed', reviewer: null, reviewed_on: null }, ui: { a: L('Fechar'), b: L('Fechar') } };
  const t = `${JSON.stringify(data, null, 2)}\n`;
  const r = applyAnswers(t, doc(change('ui.a', 'Fechar', 'Encerrar')), NOW);
  const o = JSON.parse(r.text);
  assert.equal(o.ui.a.pt, 'Encerrar');
  assert.equal(o.ui.b.pt, 'Fechar');
  assert.equal(o.ui.b.reviewed, false);
  assert.equal(o.ui.a.reviewed, true);
  assert.equal(r.summary.left, 1);
});

test('log: the exact key set, appending to a multi-line log, the comma and no-comma branches', () => {
  const r = applyAnswers(text(), doc(change('ui.close', 'Fechar', 'Encerrar')), NOW);
  const log = JSON.parse(r.text).review_log;
  assert.deepEqual(Object.keys(log[0]), ['id', 'old', 'new', 'reason', 'reviewer', 'on']);
  // review is followed by a comma: the log comes right after review
  assert.deepEqual(Object.keys(JSON.parse(r.text)).slice(0, 4), ['v', 'review', 'review_log', 'ui']);
  // review is the last key: no comma follows it
  const last = `${JSON.stringify({ ui: { close: L('Fechar') }, review: FIX.review }, null, 2)}\n`;
  const r2 = applyAnswers(last, doc(change('ui.close', 'Fechar', 'Encerrar')), NOW);
  assert.deepEqual(Object.keys(JSON.parse(r2.text)), ['ui', 'review', 'review_log']);
  assert.deepEqual(verifyApplied(last, r2.text, r2), []);
  // a hand-written multi-line log gets one more entry
  const e1 = { id: 'x.y', old: 'a', new: 'b', reason: '', reviewer: 'Z', on: '2026-01-01' };
  const e2 = { ...e1, id: 'x.z' };
  const hand = text().replace('  "ui": {', `  "review_log": [\n    ${JSON.stringify(e1)},\n    ${JSON.stringify(e2)}\n  ],\n  "ui": {`);
  assert.equal(JSON.parse(hand).review_log.length, 2);
  const r3 = applyAnswers(hand, doc(change('ui.close', 'Fechar', 'Encerrar')), NOW);
  const l3 = JSON.parse(r3.text).review_log;
  assert.deepEqual(l3.map((e) => e.id), ['x.y', 'x.z', 'ui.close']);
  assert.deepEqual(l3.slice(0, 2), [e1, e2]);
});

test('page: the answer builder is embedded in the page and its output passes checkAnswers', () => {
  const rows = buildRows(FIX);
  const a = {
    'ui.close': { verdict: 'ok' },
    'mission.title': { verdict: 'change', new_pt: '  Um galão novo ', reason: ' claro ' },
    'phrases.p1.line': { verdict: 'change', new_pt: 'Obrigado!' }, // same text
    'mission.ask': { verdict: 'change', new_pt: 'Vais\nbuscar?' }, // line break
    'glossary.cafe.line': { verdict: 'change', new_pt: '   ' }, // empty
    'errand.choices.c1.say': {}, // no verdict
  };
  const { out, bad } = buildAnswers(rows, a);
  assert.deepEqual(bad.sort(), ['glossary.cafe.line', 'mission.ask', 'phrases.p1.line']);
  assert.equal(out.length, 2);
  const { problems, answers } = checkAnswers({ format: ANSWERS_FORMAT, answers: out }, walkLines(FIX));
  assert.equal(hasProblems(problems), false, JSON.stringify(problems));
  assert.deepEqual(answers.map((x) => [x.id, x.verdict]), [['ui.close', 'ok'], ['mission.title', 'change']]);
  assert.equal(answers[1].new_pt, 'Um galão novo');
  const html = renderHtml(rows, { fingerprint: 'f', exported_on: 'd' });
  assert.ok(html.includes(buildAnswers.toString()), 'the page embeds the tested function');
  assert.ok(html.includes(seedReviewed.toString()));
  assert.ok(html.includes('buildAnswers(D.rows, S.a)'));
});
test('page: lines the file marks reviewed start as OK and show a mark; the reviewer answer wins', () => {
  const data = { ui: { a: L('Um', true), b: L('Dois', false), c: L('Três', true) } };
  const rows = buildRows(data);
  assert.deepEqual(rows.map((r) => r.reviewed), [true, false, true]);
  const a = seedReviewed(rows, { 'ui.c': { verdict: 'change', new_pt: 'Três!' } });
  assert.deepEqual(a, { 'ui.a': { verdict: 'ok' }, 'ui.c': { verdict: 'change', new_pt: 'Três!' } });
  const { out } = buildAnswers(rows, a);
  assert.deepEqual(out.map((x) => [x.id, x.verdict]), [['ui.a', 'ok'], ['ui.c', 'change']]);
  const html = renderHtml(rows, { fingerprint: 'f', exported_on: 'd' });
  assert.ok(html.includes('já revista'));
  assert.ok(html.includes('already reviewed'));
});
test('page: pt-PT is marked on the Portuguese parts', () => {
  const html = renderHtml(buildRows(FIX), { fingerprint: 'f', exported_on: 'd' });
  assert.ok(html.includes('<html lang="en">'));
  assert.ok(html.includes('<span lang="pt-PT">Revisão do português (pt-PT)</span>'));
  assert.ok(html.includes('<span lang="pt-PT">Instruções</span>'));
  assert.ok(html.includes("pt.lang = 'pt-PT'"));
});
test('page: hostile text in pt, en, ru, who and where stays inert in the data block', () => {
  const nasty = 'x <!-- & \u2028 \u2029 <img onerror=x> </script> "q" \\ é 😀';
  const rows = [{ id: 'ui.x', section: 'ui', who: nasty, where: nasty, when: '', field: 'f', pt: nasty, en: nasty, ru: nasty, reviewed: false }];
  const html = renderHtml(rows, { fingerprint: 'f', exported_on: 'd' });
  const m = html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(m, 'the data block is found');
  assert.ok(!m[1].includes('<'), 'no raw <');
  assert.ok(!/[\u2028\u2029]/.test(m[1]), 'no raw line separator');
  const parsed = JSON.parse(m[1]);
  assert.deepEqual(parsed.rows, rows);
  assert.equal(parsed.rows[0].pt, nasty);
  assert.equal(html.split('</script>').length, 3);
});

// ---- the CLI, on temp copies
const run = (...args) => spawnSync(process.execPath, [IMPORT, ...args], { encoding: 'utf8' });
function setup(content = text()) {
  const dir = tmp();
  const file = join(dir, 'learn.json');
  writeFileSync(file, content);
  const ans = join(dir, 'answers.json');
  const put = (d) => writeFileSync(ans, JSON.stringify(d));
  return { dir, file, ans, put };
}
test('cli: --dry-run leaves the bytes unchanged and exits 0', () => {
  const s = setup();
  s.put(doc(ok('ui.close', 'Fechar'), change('mission.title', 'Um galão', 'Um galão novo')));
  const r = run(s.ans, '--reviewer', 'Ana', '--file', s.file, '--dry-run');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /DRY RUN/);
  assert.equal(readFileSync(s.file, 'utf8'), text());
  assert.deepEqual(readdirSync(s.dir).sort(), ['answers.json', 'learn.json']);
});
test('cli: a stale import exits 1 and leaves the bytes unchanged', () => {
  const s = setup();
  s.put(doc(ok('ui.close', 'Fechar'), ok('mission.ask', 'old text')));
  const r = run(s.ans, '--reviewer', 'Ana', '--file', s.file);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /REFUSED/);
  assert.match(r.stdout, /stale/);
  assert.equal(readFileSync(s.file, 'utf8'), text());
});
test('cli: a duplicate key in the data file is reported, nothing is written', () => {
  const dup = text().replace('"v": 1,', '"v": 1,\n  "v": 2,');
  const s = setup(dup);
  s.put(doc(ok('ui.close', 'Fechar')));
  const r = run(s.ans, '--reviewer', 'Ana', '--file', s.file);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /duplicate key "v"/);
  assert.equal(readFileSync(s.file, 'utf8'), dup);
});
test('cli: a line without a reviewed key is reported, nothing is written', () => {
  const t = `${JSON.stringify({ review: FIX.review, ui: { close: { pt: 'Fechar', en: 'e', ru: 'r' } } }, null, 2)}\n`;
  const s = setup(t);
  s.put(doc(ok('ui.close', 'Fechar')));
  const r = run(s.ans, '--reviewer', 'Ana', '--file', s.file);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /no "reviewed" key/);
  assert.equal(readFileSync(s.file, 'utf8'), t);
});
test('cli: bad usage exits 2 and writes nothing', () => {
  const s = setup();
  s.put(doc(ok('ui.close', 'Fechar')));
  for (const args of [[], [s.ans], [s.ans, '--reviewer'], [s.ans, '--reviewer', '--dry-run', '--file', s.file], [s.ans, '--reviewer', 'Ana', '--nope', '--file', s.file]]) {
    const r = run(...args);
    assert.equal(r.status, 2, JSON.stringify(args));
    assert.match(r.stdout, /usage/);
  }
  assert.equal(run('/nonexistent/answers.json', '--reviewer', 'Ana', '--file', s.file).status, 2);
  assert.equal(readFileSync(s.file, 'utf8'), text());
});
test('cli: a real run changes the file, it parses, and no .tmp stays; a fingerprint mismatch warns', () => {
  const s = setup();
  s.put({ ...doc(ok('ui.close', 'Fechar'), change('mission.title', 'Um galão', 'Um galão novo')), fingerprint: 'deadbeef0000' });
  const r = run(s.ans, '--reviewer', 'Ana', '--file', s.file);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /WARNING: .*deadbeef0000/);
  const o = JSON.parse(readFileSync(s.file, 'utf8'));
  assert.equal(o.ui.close.reviewed, true);
  assert.equal(o.mission.title.pt, 'Um galão novo');
  assert.deepEqual(readdirSync(s.dir).sort(), ['answers.json', 'learn.json']);
});

// ---- the real file
const REAL_TEXT = HAS ? readFileSync(REAL, 'utf8') : '';
const REVIEW_SPAN = '"review": { "status": "not-reviewed", "reviewer": null, "reviewed_on": null }';
const FRESH = HAS && REAL_TEXT.includes(REVIEW_SPAN) && REAL_TEXT.split('"reviewed": false').length - 1 === walkLines(JSON.parse(REAL_TEXT)).length;
const realTest = FRESH ? test : (name) => test(name, { skip: 'no data/learn.json, or it is not in the unreviewed state' }, () => {});
// the same checks scripts/learn.test.mjs makes on the shape of the file
const lineOk = (o) => typeof o.pt === 'string' && o.pt.trim() && typeof o.en === 'string' && o.en.trim() && typeof o.ru === 'string' && o.ru.trim() && typeof o.reviewed === 'boolean';
function assertDataShape(out) {
  const ls = walkLines(out);
  for (const { id, line } of ls) assert.ok(lineOk(line), id);
  assert.ok(['not-reviewed', 'reviewed'].includes(out.review.status));
  if (out.review.status === 'reviewed') {
    assert.ok(ls.every(({ line }) => line.reviewed === true));
    assert.ok(out.review.reviewer && out.review.reviewed_on);
  }
  if (ls.some(({ line }) => line.reviewed === false)) assert.equal(out.review.status, 'not-reviewed');
}
const gateOpen = (out) => learnAllowed({ reviewed: out.review?.status === 'reviewed', dev: false, host: 'braga-3d.com', params: new URLSearchParams('') }).start;

realTest('real file: a full OK import is byte-exact, opens the gate and keeps the data shape', () => {
  const rows = walkLines(JSON.parse(REAL_TEXT));
  const r = applyAnswers(REAL_TEXT, doc(...rows.map((x) => ok(x.id, x.line.pt))), { reviewer: 'T', today: '2026-01-01' });
  const expected = REAL_TEXT.replaceAll('"reviewed": false', '"reviewed": true')
    .replace(REVIEW_SPAN, '"review": { "status": "reviewed", "reviewer": "T", "reviewed_on": "2026-01-01" }');
  assert.equal(r.text, expected);
  assert.deepEqual(verifyApplied(REAL_TEXT, r.text, r), []);
  const out = JSON.parse(r.text);
  assertDataShape(out);
  assert.equal(gateOpen(out), true);
});
realTest('real file: a partial import with one Change is byte-exact, keeps the gate closed and the data shape', () => {
  const first = walkLines(JSON.parse(REAL_TEXT))[0];
  const next = `${first.line.pt} (rev)`;
  const r = applyAnswers(REAL_TEXT, doc(change(first.id, first.line.pt, next, 'because')), { reviewer: 'T', today: '2026-01-01' });
  const oldLine = REAL_TEXT.split('\n').find((l) => l.includes(`"pt": ${JSON.stringify(first.line.pt)}`) && l.includes('"reviewed": false'));
  const newLine = oldLine.replace(`"pt": ${JSON.stringify(first.line.pt)}`, `"pt": ${JSON.stringify(next)}`).replace('"reviewed": false', '"reviewed": true');
  const entry = `{ "id": ${JSON.stringify(first.id)}, "old": ${JSON.stringify(first.line.pt)}, "new": ${JSON.stringify(next)}, "reason": "because", "reviewer": "T", "on": "2026-01-01" }`;
  const expected = REAL_TEXT.replace(oldLine, newLine).replace(`${REVIEW_SPAN},`, `${REVIEW_SPAN},\n  "review_log": [\n    ${entry}\n  ],`);
  assert.notEqual(expected, REAL_TEXT);
  assert.equal(r.text, expected);
  assert.deepEqual(verifyApplied(REAL_TEXT, r.text, r), []);
  const out = JSON.parse(r.text);
  assertDataShape(out);
  assert.equal(gateOpen(out), false);
  assert.deepEqual(out.review, { status: 'not-reviewed', reviewer: null, reviewed_on: null });
  // the page of that partial state shows the reviewed line as OK
  assert.equal(buildRows(out)[0].reviewed, true);
});
