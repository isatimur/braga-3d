import test from 'node:test';
import assert from 'node:assert/strict';
import { PTBR_RULES, findPtBr, excusedPtBr, badOptOuts, lines, registerOf, mixedLine, mixedSpeakers, isFramed } from './pt-markers.mjs';

const ids = (pt) => findPtBr(pt).map((h) => h.rule);

// one row per rule: bad lines must hit exactly that rule, ok lines must hit nothing
const TABLE = [
  { rule: 'estar-gerund',
    bad: ['Estou tocando no parque.', 'Ela está fazendo café.', 'Eles estavam comendo.', 'Estou indo embora.', 'Ela está indo.', 'Estou vindo já.', 'ESTOU TOCANDO.', 'Esteve cantando.', 'Se estiverem dormindo.', 'Estando chovendo.', 'Estou pondo a mesa.'],
    ok: ['Estou a tocar desde as nove.', 'O parque está lindo.', 'Está quando?', 'O tempo está brando.', 'O prato está redondo.', 'Estava Armando.', 'Ele é bem-vindo.', 'Está tremendo de frio.', 'Está findo o prazo.', 'Isto é horrendo.', 'Tocando, fico feliz.'] },
  { rule: 'onibus', bad: ['Apanho o ônibus.', 'O Onibus chega.', 'Os ÔNIBUS partem.'], ok: ['O autocarro chega.', 'Sónibus não existe.'] },
  { rule: 'trem', bad: ['O trem parte.', 'Os trens atrasam.', 'Trem!'], ok: ['O comboio parte.', 'Atrem e trémulo.', 'Um sistema tremendo.'] },
  { rule: 'cafe-da-manha', bad: ['O café da manhã é às oito.', 'O cafe da manha é às oito.', 'O café-da-manhã é às oito.', 'O café  da manhã.'], ok: ['O pequeno-almoço é às oito.', 'Café da tarde.', 'O café da Maria de manhã.'] },
  { rule: 'banheiro', bad: ['Onde fica o banheiro?', 'Dois banheiros.'], ok: ['Onde fica a casa de banho?'] },
  { rule: 'celular', bad: ['O meu celular morreu.', 'Os celulares tocam.'], ok: ['O telemóvel morreu.', 'Celularidade.'] },
  { rule: 'geladeira', bad: ['Está na geladeira.', 'Duas geladeiras.'], ok: ['Está no frigorífico.'] },
  { rule: 'sorvete', bad: ['Um sorvete, por favor.', 'Dois sorvetes.'], ok: ['Um gelado, por favor.'] },
  { rule: 'suco', bad: ['Um suco de laranja.', 'Dois sucos.'], ok: ['Um sumo de laranja.', 'O sucesso e o sucateiro.'] },
  { rule: 'xicara', bad: ['Uma xícara de café.', 'Uma Xícara.', 'Uma xicara.', 'Duas xícaras.'], ok: ['Uma chávena de café.'] },
  { rule: 'carteira-de-motorista', bad: ['Mostre a carteira de motorista.'], ok: ['Mostre a carta de condução.', 'A carteira do motorista.'] },
];

for (const row of TABLE) {
  test(`rule ${row.rule}: bad lines hit, ok lines pass`, () => {
    for (const pt of row.bad) assert.deepEqual(ids(pt), [row.rule], pt);
    for (const pt of row.ok) assert.deepEqual(ids(pt), [], pt);
  });
}

test('the table covers every rule, and only rules', () => {
  assert.deepEqual(TABLE.map((r) => r.rule).sort(), PTBR_RULES.map((r) => r.id).sort());
});

test('estar-gerund: the progressive words are not flagged after a name or in the stoplist', () => {
  for (const pt of ['Está quando?', 'O tempo está brando', 'está redondo', 'estava Armando', 'Estava Fernando.', 'está hediondo', 'está bem-vindo']) {
    assert.deepEqual(ids(pt), [], pt);
  }
});

test('estar-gerund: every estar form listed is caught', () => {
  const forms = ['estou', 'estás', 'está', 'estamos', 'estão', 'estava', 'estavas', 'estávamos', 'estavam', 'estive', 'esteve', 'estiveste', 'estivemos', 'estiveram', 'estarei', 'estará', 'estaremos', 'estarão', 'estaria', 'estariam', 'esteja', 'estejam', 'estejamos', 'estiver', 'estiverem', 'estivesse', 'estivessem', 'estar', 'estando'];
  for (const f of forms) assert.deepEqual(ids(`${f} comendo`), ['estar-gerund'], f);
});

test('word edges: start and end of string, punctuation, accents next to the word', () => {
  assert.deepEqual(ids('trem'), ['trem']);
  assert.deepEqual(ids('(trem)'), ['trem']);
  assert.deepEqual(ids('"suco".'), ['suco']);
  assert.deepEqual(ids('xícara'), ['xicara']);
  assert.deepEqual(ids('Xícara'), ['xicara']);
  assert.deepEqual(ids('XÍCARA'), ['xicara']);
  assert.deepEqual(ids('éxícara'), []);
  assert.deepEqual(ids('xícaraé'), []);
  assert.deepEqual(ids('ôônibus'), []);
  assert.deepEqual(ids('ônibusã'), []);
  assert.deepEqual(ids('estou\ttocando'), ['estar-gerund']);
});

test('every rule has id, pattern, reason and pt-PT form', () => {
  for (const r of PTBR_RULES) {
    assert.ok(r.id && r.pattern instanceof RegExp && r.reason && r.pt, r.id);
  }
  assert.equal(new Set(PTBR_RULES.map((r) => r.id)).size, PTBR_RULES.length);
});

test('opt-out needs the rule id and a reason', () => {
  const hit = findPtBr('Um trem de brinquedo.')[0];
  assert.equal(hit.rule, 'trem');
  assert.equal(excusedPtBr({ pt: 'x' }, hit), false);
  assert.equal(excusedPtBr({ ptbr_ok: [{ rule: 'trem', reason: 'toy brand' }] }, hit), true);
  assert.equal(excusedPtBr({ ptbr_ok: [{ rule: 'trem', reason: '  ' }] }, hit), false);
  assert.equal(excusedPtBr({ ptbr_ok: [{ rule: 'onibus', reason: 'x' }] }, hit), false);
});

test('opt-out edges: null entry, numeric reason, one of two hits excused', () => {
  const hit = findPtBr('Um trem de brinquedo.')[0];
  assert.equal(excusedPtBr({ ptbr_ok: [null] }, hit), false);
  assert.equal(excusedPtBr({ ptbr_ok: [{ rule: 'trem', reason: 5 }] }, hit), false);
  assert.equal(badOptOuts({ ptbr_ok: [null] }).length, 1);
  assert.equal(badOptOuts({ ptbr_ok: [{ rule: 'trem', reason: 5 }] }).length, 1);
  const line = { pt: 'O trem e o suco.', ptbr_ok: [{ rule: 'trem', reason: 'toy' }] };
  const open = findPtBr(line.pt).filter((h) => !excusedPtBr(line, h));
  assert.deepEqual(open.map((h) => h.rule), ['suco']);
});

test('isFramed: bare word and phrase paths only', () => {
  assert.equal(isFramed('data/learn.json.glossary[3].line'), true);
  assert.equal(isFramed('data/festas.json.cards[2].word'), true);
  assert.equal(isFramed('data/mochila.json.items[0].word'), true);
  assert.equal(isFramed('data/learn.json.ui.mark_til'), true);
  assert.equal(isFramed('data/learn.json.ui.fb_mark_entry'), false);
  assert.equal(isFramed('data/pets.json.breeds[4].label'), true);
  assert.equal(isFramed('data/locals.json.ui.left'), true);
  assert.equal(isFramed('data/locals.json.ui.next'), false);
  assert.equal(isFramed('data/locals.json.people[0].role'), false);
  assert.equal(isFramed('data/learn.json.errand.farewell.line'), false);
  assert.equal(isFramed('data/mochila.json.items[0].hint'), false);
  assert.equal(isFramed('data/pets.json.breeds[4].name'), false);
  assert.equal(isFramed('data/learn.json.glossary[3].line.x'), false);
});

test('badOptOuts reports unknown rules, missing reasons, wrong shape', () => {
  assert.deepEqual(badOptOuts({ pt: 'x' }), []);
  assert.equal(badOptOuts({ ptbr_ok: 'trem' }).length, 1);
  assert.equal(badOptOuts({ ptbr_ok: [{ rule: 'nope', reason: 'r' }] }).length, 1);
  assert.equal(badOptOuts({ ptbr_ok: [{ rule: 'trem' }] }).length, 1);
  assert.deepEqual(badOptOuts({ ptbr_ok: [{ rule: 'trem', reason: 'r' }] }), []);
});

test('lines walks the tree in file order', () => {
  const doc = { a: { pt: 'um', en: 'x' }, b: [{ c: { pt: 'dois' } }] };
  assert.deepEqual(lines(doc, 'f').map((l) => l.path), ['f.a', 'f.b[0].c']);
});

test('register: tu and formal forms', () => {
  assert.deepEqual(registerOf('Vais buscar-me um galão?').tu, ['vais']);
  assert.deepEqual(registerOf('Aqui tem o seu galão.').formal, ['seu']);
  assert.equal(mixedLine('Vais à pastelaria?'), null);
  assert.equal(mixedLine('Aqui tem o seu galão.'), null);
  assert.ok(mixedLine('Tu podes dizer ao senhor que o seu café chegou? O senhor espera.'));
  assert.ok(mixedLine('Você sabe o que queres?'));
});

test('mixedSpeakers flags only a speaker with both forms', () => {
  const out = mixedSpeakers({
    tiago: [{ path: 'a', pt: 'Vais buscar-me um galão?' }, { path: 'b', pt: 'Obrigado, fico a dever-te uma.' }],
    rosa: [{ path: 'c', pt: 'Aqui tem o seu galão.' }, { path: 'd', pt: 'Pode repetir?' }],
    mix: [{ path: 'e', pt: 'Vais já?' }, { path: 'f', pt: 'Você espera aqui.' }],
  });
  assert.deepEqual(out, [{ speaker: 'mix', tu: ['e'], formal: ['f'] }]);
});
