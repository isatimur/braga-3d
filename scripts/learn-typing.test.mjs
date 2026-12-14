// Unit tests for src/learn-typing.js (docs/specs/learn-v1.md, "B5: typed answers"):
// the comparator, the word diff and the feedback model. node --test scripts/learn-typing.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareAnswer, feedback, distance, words, wordDiff, articleClass, FEEDBACK_KEYS } from '../src/learn-typing.js';

const D = JSON.parse(readFileSync(new URL('../data/learn.json', import.meta.url), 'utf8'));
const T = (lang) => (k) => D.ui[k]?.[lang] ?? `?${k}`;
const GALAO = ['Queria um galão, por favor.', 'Queria um galão, se faz favor.'];
const cmp = (input, accept) => compareAnswer(input, Array.isArray(accept) ? accept : [accept]);

// ---- right answers: [input, accept]
const RIGHT = [
  ['galão', 'galão'],
  ['Galão', 'galão'],
  ['GALÃO', 'galão'],
  ['  galão  ', 'galão'],
  ['galão.', 'galão'],
  ['galão!', 'galão'],
  ['galão?', 'galão'],
  ['galão...', 'galão'],
  ['galão…', 'galão'],
  ['o galão', 'o galão'],
  ['o  galão', 'o galão'],
  ['o\tgalão', 'o galão'],
  ['\n o galão \n', 'o galão'],
  ['galão'.replace('ã', 'ã'), 'galão'], // NFD input
  ['galão', 'galão'], // NFD data
  ['galão', 'galão'],
  ['cáfé'.replace('fé', 'fe') && 'café', 'café'],
  ['café'.normalize('NFD'), 'café'],
  ['galão', 'galão'.normalize('NFD')],
  ['galão'.normalize('NFD'), 'galão'],
  ['Café', 'café'],
  ['maçã', 'maçã'],
  ['MAÇÃ', 'maçã'],
  ['maçã', 'maçã'], // c + cedilla, a + tilde
  ['Queria um galão, por favor.', GALAO],
  ['queria um galão por favor', GALAO],
  ['Queria um galão por favor!', GALAO],
  ['QUERIA UM GALÃO, POR FAVOR', GALAO],
  ['Queria um galão,  por   favor.', GALAO],
  ['Queria um galão, se faz favor.', GALAO],
  ['queria um galão se faz favor?', GALAO],
  ['pequeno-almoço', 'pequeno-almoço'],
  ['Até à próxima!', 'Até à próxima!'],
  ['até à proxima'.replace('proxima', 'próxima'), 'Até à próxima!'],
  ['a que horas é o pequeno-almoço', 'A que horas é o pequeno-almoço?'],
  ['onde é a casa de banho', 'Onde é a casa de banho?'],
  ['“galão”', 'galão'],
  ['(galão)', 'galão'],
  ['o galão', ['o galão', 'um galão']],
  ['um galão', ['o galão', 'um galão']],
];
for (const [input, accept] of RIGHT) {
  test(`right: ${JSON.stringify(input)}`, () => {
    const r = cmp(input, accept);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.kind, 'exact');
  });
}
test('right: an alternative answer is flagged, the canonical one is not', () => {
  assert.equal(cmp('Queria um galão, por favor.', GALAO).alt, false);
  const r = cmp('Queria um galão, se faz favor.', GALAO);
  assert.equal(r.alt, true);
  assert.equal(r.canonical, GALAO[0]);
  assert.match(feedback(r, T('en')).text, /main answer is «Queria um galão, por favor\.»/);
});

// ---- accents
const ACCENT = [
  ['galao', 'galão', ['til']],
  ['GALAO', 'galão', ['til']],
  ['cafe', 'café', ['acute']],
  ['maca', 'maçã', ['cedil', 'til']],
  ['macã', 'maçã', ['cedil']],
  ['maça', 'maçã', ['til']],
  ['voce', 'você', ['circ']],
  ['a vo', 'à vo', ['grave']],
  ['farmacia', 'farmácia', ['acute']],
  ['arvore', 'árvore', ['acute']],
  ['Se', 'Sé', ['acute']],
];
for (const [input, accept, marks] of ACCENT) {
  test(`accent: ${input} -> ${accept}`, () => {
    const r = cmp(input, accept);
    assert.equal(r.ok, false);
    assert.equal(r.kind, 'accent');
    assert.equal(r.wrong, false);
    assert.deepEqual(r.marks.map((m) => m.mark), marks);
  });
}
test('accent feedback names the mark and the word, in en and pt', () => {
  const r = cmp('galao', 'galão');
  assert.equal(feedback(r, T('en')).text, 'Right word, but the mark is missing: the til (~) in «galão».');
  assert.equal(feedback(r, T('pt')).text, 'Palavra certa, mas falta o til (~) em «galão».');
  assert.match(feedback(r, T('ru')).text, /тильды \(~\) в «galão»/);
  assert.match(feedback(cmp('cafe', 'café'), T('pt')).text, /o acento agudo.*«café»/);
  assert.match(feedback(cmp('voce', 'você'), T('pt')).text, /circunflexo/);
  assert.match(feedback(cmp('Se', 'Sé'), T('en')).text, /acute accent/);
});
test('accent feedback with several marks lists them all', () => {
  const t = feedback(cmp('maca', 'maçã'), T('pt')).text;
  assert.match(t, /faltam acentos/);
  assert.match(t, /a cedilha/);
  assert.match(t, /o til/);
});
test('accent: a wrong mark is not "missing"', () => {
  for (const [input, accept] of [['galáo', 'galão'], ['galão', 'galáo'], ['cafè', 'café'], ['galâo', 'galão']]) {
    const r = cmp(input, accept);
    assert.equal(r.kind, 'accent', input);
    assert.equal(r.wrong, true, input);
    assert.match(feedback(r, T('en')).text, /accents are not right/);
  }
});
test('accent: an extra mark where the answer has none is wrong, not missing', () => {
  const r = cmp('hôtel', 'hotel');
  assert.equal(r.kind, 'accent');
  assert.equal(r.wrong, true);
});
test('accent: a phrase with one missing mark', () => {
  const r = cmp('Queria um galao, por favor.', GALAO);
  assert.equal(r.kind, 'accent');
  assert.deepEqual(r.marks, [{ mark: 'til', word: 'galão' }]);
  assert.match(feedback(r, T('en')).text, /the til \(~\) in «galão»/);
});

// ---- articles
test('article: o galão vs um galão (definite vs indefinite)', () => {
  const r = cmp('o galão', 'um galão');
  assert.equal(r.kind, 'article');
  assert.equal(r.cls, 'definite');
  assert.equal(feedback(r, T('en')).text, 'Wrong article: here it is the indefinite article «um», not «o».');
  assert.equal(feedback(r, T('pt')).text, 'Artigo errado: aqui pede-se o artigo indefinido «um», não «o».');
});
test('article: um galão vs o galão', () => {
  const r = cmp('um galão', 'o galão');
  assert.equal(r.kind, 'article');
  assert.match(feedback(r, T('en')).text, /definite article «o»/);
  assert.doesNotMatch(feedback(r, T('en')).text, /indefinite/);
});
test('article: uma galão -> gender, naming the noun', () => {
  const r = cmp('Queria uma galão, por favor.', GALAO);
  assert.equal(r.kind, 'article');
  assert.equal(r.cls, 'gender');
  assert.equal(feedback(r, T('en')).text, 'Wrong article: «galão» is masculine and takes «um», not «uma».');
  assert.equal(feedback(r, T('pt')).text, 'Artigo errado: «galão» é masculino e pede «um», não «uma».');
  assert.match(feedback(r, T('ru')).text, /мужского рода/);
});
test('article: o mesa -> a mesa is feminine', () => {
  const r = cmp('o mesa', 'a mesa');
  assert.equal(r.cls, 'gender');
  assert.match(feedback(r, T('en')).text, /«mesa» is feminine and takes «a», not «o»/);
});
test('article: number', () => {
  const r = cmp('os museu', 'o museu');
  assert.equal(r.kind, 'article');
  assert.equal(r.cls, 'number');
  assert.match(feedback(r, T('en')).text, /number does not agree/);
});
test('article: other (o vs uma)', () => {
  assert.equal(cmp('uma museu', 'o museu').cls, 'definite');
  assert.equal(articleClass('o', 'umas'), 'definite');
  assert.equal(articleClass('o', 'as'), 'other');
  assert.equal(articleClass('a', 'as'), 'number');
  assert.equal(articleClass('um', 'uma'), 'gender');
  assert.equal(articleClass('um', 'galão'), 'other');
});
test('article: a missing article is named', () => {
  const r = cmp('café', 'o café');
  assert.equal(r.kind, 'article_missing');
  assert.equal(feedback(r, T('en')).text, 'The article «o» is missing before «café».');
  assert.equal(feedback(r, T('pt')).text, 'Falta o artigo «o» antes de «café».');
});
test('article: an accent slip next to the article still reads as the article', () => {
  assert.equal(cmp('a galao', 'um galão').kind, 'article');
});

// ---- order, extra, missing
test('order: two-line diff', () => {
  const r = cmp('galão um queria', 'queria um galão');
  assert.equal(r.kind, 'order');
  const f = feedback(r, T('en'));
  assert.match(f.text, /order is not/);
  assert.ok(f.diff);
  assert.equal(f.diff.you.map((x) => x.w).join(' '), 'galão um queria');
  assert.equal(f.diff.right.map((x) => x.w).join(' '), 'queria um galão');
  assert.ok(f.diff.you.some((x) => !x.ok), 'a moved word is marked');
  assert.ok(f.diff.right.some((x) => !x.ok));
});
test('order: a swap of two words', () => {
  const r = cmp('Queria galão um, por favor.', GALAO);
  assert.equal(r.kind, 'order');
});
test('order: por favor first', () => {
  assert.equal(cmp('por favor queria um galão', GALAO[0]).kind, 'order');
});
test('extra word', () => {
  const r = cmp('Queria um galão grande, por favor.', GALAO);
  assert.equal(r.kind, 'extra');
  assert.deepEqual(r.extra, ['grande']);
  assert.equal(feedback(r, T('en')).text, 'Extra words: «grande».');
  assert.equal(feedback(r, T('pt')).text, 'Palavras a mais: «grande».');
  assert.ok(feedback(r, T('en')).diff);
});
test('missing word', () => {
  const r = cmp('Queria um galão.', GALAO[0]);
  assert.equal(r.kind, 'missing');
  assert.deepEqual(r.missing, ['por', 'favor']);
  assert.equal(feedback(r, T('en')).text, 'Missing words: «por», «favor».');
});
test('missing the only other word', () => {
  assert.equal(cmp('Pode?', 'Pode repetir?').kind, 'missing');
});
test('a hyphen or a space', () => {
  assert.equal(cmp('pequeno almoço', 'pequeno-almoço').kind, 'hyphen');
  assert.equal(cmp('guardasol', 'guarda-sol').kind, 'hyphen');
  assert.equal(cmp('guarda sol', 'guarda-sol').kind, 'hyphen');
  assert.equal(cmp('guarda sol', 'guarda-sol').ok, false);
});

// ---- typos (Damerau-Levenshtein <= 1, expected word of 5 letters or more)
test('distance', () => {
  assert.equal(distance('galao', 'galao'), 0);
  assert.equal(distance('galao', 'gallao'), 1);
  assert.equal(distance('galao', 'glaao'), 1); // swap
  assert.equal(distance('galao', 'gala'), 1);
  assert.equal(distance('galao', 'galeo'), 1);
  assert.equal(distance('galao', 'gelao'), 1);
  assert.equal(distance('abc', 'cba'), 2);
  assert.equal(distance('', 'abc'), 3);
});
const TYPO = [
  ['gallão', 'galão'],
  ['glaão', 'galão'],
  ['galã', 'galão'],
  ['padria', 'padaria'],
  ['padarai', 'padaria'],
  ['restaurnate', 'restaurante'],
  ['supermercao', 'supermercado'],
  ['Queria um galão, por favr.', GALAO[0]],
  ['Queria um galão, por fovor.', GALAO[0]],
  ['Querai um galão, por favor.', GALAO[0]],
];
for (const [input, accept] of TYPO) {
  test(`typo: ${input}`, () => {
    const r = cmp(input, accept);
    assert.equal(r.kind, 'typo', JSON.stringify(r));
    assert.equal(r.ok, false);
    assert.equal(feedback(r, T('en')).text, 'Almost! Check the spelling.');
    assert.equal(feedback(r, T('pt')).text, 'Quase! Verifica a ortografia.');
  });
}
test('typo: a short word is not forgiven', () => {
  assert.notEqual(cmp('mesa', 'mese').kind, 'typo');
  assert.notEqual(cmp('arco', 'arca').kind, 'typo'); // 4 letters
  assert.equal(cmp('hotal', 'hotel').kind, 'typo'); // 5 letters: forgiven
});
test('typo: two slips are wrong', () => {
  assert.notEqual(cmp('galeu', 'galão').kind, 'typo');
  assert.notEqual(cmp('padrai', 'padaria').kind, 'typo');
});
test('typo: two words wrong is not a typo', () => {
  assert.notEqual(cmp('Queria um galõ, por favr.', GALAO[0]).kind, 'typo');
});

// ---- wrong, empty, odd input
test('wrong: nothing alike', () => {
  const r = cmp('obrigado', 'Queria um galão, por favor.');
  assert.equal(r.kind, 'wrong');
  assert.equal(r.ok, false);
  const f = feedback(r, T('en'));
  assert.equal(f.text, 'Not yet. Compare the two lines.');
  assert.ok(f.diff);
  assert.equal(f.answer, 'Queria um galão, por favor.');
});
test('wrong: a different word', () => {
  assert.equal(cmp('café', 'galão').kind, 'wrong');
});
test('empty: nothing or only punctuation', () => {
  for (const s of ['', '   ', '...', '?!', null, undefined]) {
    const r = cmp(s, 'galão');
    assert.equal(r.kind, 'empty');
    assert.equal(r.ok, false);
  }
  assert.equal(feedback(cmp('', 'galão'), T('en')).text, 'Type your answer first.');
});
test('an empty accept list never throws and never passes', () => {
  assert.equal(compareAnswer('galão', []).ok, false);
  assert.equal(compareAnswer('galão', undefined).ok, false);
  assert.equal(compareAnswer('galão', ['', '  ']).ok, false);
});
test('the closest accepted answer is the one the feedback follows', () => {
  const r = cmp('Queria um galao, se faz favor.', GALAO);
  assert.equal(r.kind, 'accent');
  assert.equal(r.answer, GALAO[1]);
});
test('an exact hit on a later accept entry beats a near miss on the first', () => {
  assert.equal(cmp('um galão', ['o galão', 'um galão']).ok, true);
});

// ---- the pieces
test('words: punctuation and quotes around a word go, hyphens and apostrophes stay', () => {
  assert.deepEqual(words('  ¿Onde é a casa-de-banho?  '), ['Onde', 'é', 'a', 'casa-de-banho']);
  assert.deepEqual(words("d’água"), ["d'água"]);
  assert.deepEqual(words('a, b; c: d!'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(words('- , .'), []);
  assert.deepEqual(words(null), []);
});
test('words: NFC and NFD give the same word', () => {
  assert.deepEqual(words('galão'), words('galão'));
  assert.equal(words('galão')[0].length, 5);
});
test('wordDiff marks the words outside the common run', () => {
  const d = wordDiff(['a', 'b', 'x'], ['a', 'c', 'b']);
  assert.deepEqual(d.you.map((w) => w.ok), [true, true, false]);
  assert.deepEqual(d.right.map((w) => w.ok), [true, false, true]);
  assert.equal(d.common, 2);
});

// ---- the feedback keys are in the data, in all three languages
test('data: every feedback key is a line with pt, en and ru', () => {
  for (const k of FEEDBACK_KEYS) {
    const l = D.ui[k];
    assert.ok(l && l.pt?.trim() && l.en?.trim() && l.ru?.trim() && l.reviewed === false, k);
  }
});
test('data: the templates fill every hole the code can give', () => {
  const holes = new Set(['answer', 'marks', 'word', 'noun', 'gender', 'right', 'given', 'def', 'article', 'words', 'mark']);
  for (const k of FEEDBACK_KEYS) for (const lang of ['pt', 'en', 'ru']) {
    for (const m of D.ui[k][lang].matchAll(/\{(\w+)\}/g)) assert.ok(holes.has(m[1]), `${k}.${lang} {${m[1]}}`);
  }
});
test('data: no feedback text leaves a hole open', () => {
  const cases = [
    cmp('galao', 'galão'), cmp('maca', 'maçã'), cmp('galáo', 'galão'), cmp('o galão', 'um galão'), cmp('uma galão', 'um galão'),
    cmp('os museu', 'o museu'), cmp('café', 'o café'), cmp('galão um queria', 'queria um galão'), cmp('gallão', 'galão'),
    cmp('Queria um galão grande.', GALAO), cmp('Queria um galão.', GALAO[0]), cmp('xx', 'galão'), cmp('', 'galão'),
    cmp('pequeno almoço', 'pequeno-almoço'), cmp('Queria um galão, se faz favor.', GALAO), cmp('galão', 'galão'),
  ];
  for (const lang of ['pt', 'en', 'ru']) for (const r of cases) assert.doesNotMatch(feedback(r, T(lang)).text, /[{}]|\?fb_|\?mark_/, `${lang} ${r.kind}`);
});
test('data: accept, where present, starts with the canonical line', () => {
  for (const p of D.phrases) {
    if (!('accept' in p)) continue;
    assert.ok(Array.isArray(p.accept) && p.accept.length >= 1 && p.accept.every((s) => typeof s === 'string' && s.trim()), p.id);
    assert.equal(p.accept[0], p.line.pt, `${p.id}: accept[0] is line.pt`);
    assert.equal(new Set(p.accept.map((s) => words(s).join(' ').toLowerCase())).size, p.accept.length, `${p.id}: no duplicates`);
  }
  assert.deepEqual(D.phrases.find((p) => p.id === 'queria-galao').accept, GALAO);
});
test('data: every card line is answered by its own text', () => {
  for (const p of D.phrases) assert.equal(compareAnswer(p.line.pt, p.accept ?? [p.line.pt]).ok, true, p.id);
  for (const g of D.glossary) assert.equal(compareAnswer(g.line.pt, [g.line.pt]).ok, true, g.id);
  for (const g of D.glossary) assert.equal(compareAnswer(g.line.pt.toUpperCase() + '!', [g.line.pt]).ok, true, g.id);
});
