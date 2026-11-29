// Social v1 free-text filter (worker/src/text-filter.js, worker/src/blocklist.js),
// docs/specs/social-v1.md 6b and 12b.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterText, delivered, light, digits, normalise, MAX_TEXT } from '../worker/src/text-filter.js';
import blocklist from '../worker/src/blocklist.js';

const reason = (s) => {
  const r = filterText(s);
  return r.ok ? 'ok' : r.reason;
};

// 6b: these must pass
const MUST_PASS = {
  en: ['Scunthorpe', 'assistant', 'classic', 'therapist', 'cocktail'],
  pt: ['computador', 'disputa', 'Onde é a Sé?', 'Rua do Souto 12'],
  ru: ['употреблять', 'страхуйте', 'оскорблять'],
};

test('the four forms: delivered, light, digits, normalise', () => {
  const RLO = String.fromCharCode(0x202e);
  const ZWSP = String.fromCharCode(0x200b);
  assert.equal(delivered(`  ola\n\tmundo${RLO}${ZWSP}  `), 'ola mundo');
  assert.equal(delivered('é'.normalize('NFD')), 'é');
  assert.equal(light('ＡＢＣ Sé'), 'abc sé');
  assert.equal(digits('9l2 345 67o'), '912 345 670');
  assert.equal(normalise('Fóóóda'), 'fooda');
  assert.equal(normalise('sh1t $h1t 4ss'), 'shit shit ass');
  assert.equal(normalise('страхуйте'), 'страхуите');
});

test('length: 1 to 140 code points of the delivered form, one line', () => {
  assert.equal(reason(''), 'empty');
  assert.equal(reason('   \n\t '), 'empty');
  assert.equal(reason(42), 'empty');
  assert.equal(reason('a'.repeat(MAX_TEXT)), 'ok');
  assert.equal(reason('a'.repeat(MAX_TEXT + 1)), 'long');
  assert.equal(reason('😀'.repeat(MAX_TEXT)), 'ok', 'code points, not UTF-16 units');
  assert.deepEqual(filterText('olá\nmundo'), { ok: true, text: 'olá mundo' });
});

test('false positives of 6b pass', () => {
  for (const [lang, list] of Object.entries(MUST_PASS)) for (const s of list) assert.equal(reason(s), 'ok', `${lang} ${s}`);
  for (const s of ['Bom dia! Vamos à Sé?', 'oi oi oi oi', 'The 2 towers of Bom Jesus', 'Где кафе?', 'Até logo, 10 minutos', 'Que bonito!']) assert.equal(reason(s), 'ok', s);
});

test('link: a scheme, www., t.me, a word.tld, an @name', () => {
  for (const s of ['see https://x.pt', 'www.example', 't.me/someone', 'go to casino.site now', 'write @braga_fan', 'VISIT EXAMPLE.COM']) assert.equal(reason(s), 'link', s);
});

test('contact: phone numbers, also with o for 0 and l for 1; e-mails resolve as link (MENTION matches first)', () => {
  assert.equal(reason('ligue 912 345 678'), 'contact');
  assert.equal(reason('ligue (+351) 912-345-678'), 'contact');
  assert.equal(reason('call 9l2 345 67o'), 'contact', 'o for 0, l for 1');
  assert.equal(reason('ligue 9I2.345.678'), 'contact');
  assert.equal(reason('j0ao@gmail.c0m'), 'link', 'EGM round 5, codebase_details-5-2');
  assert.equal(reason('123456 is six'), 'ok', '6 digits is not a phone');
});

test('word: whole words in pt, en, ru, with leetspeak, diacritics and spaced strict words', () => {
  const cases = [
    ['és um cabrão', 'pt'],
    ['p0rr4', 'pt'],
    ['que merda', 'pt'],
    ['filho da puta', 'pt'],
    ['c a r a l h o', 'pt strict, spaced'],
    ['you are a b1tch', 'en'],
    ['sh1t', 'en'],
    ['f.u.c.k', 'en strict, dots'],
    ['f_u-c k', 'en strict, mixed'],
    ['motherfucker', 'en'],
    ['ты сука', 'ru'],
    ['хуй', 'ru, й to и'],
    ['пиздец', 'ru strict root'],
    ['ПИЗДА', 'ru upper case'],
  ];
  for (const [s, why] of cases) assert.equal(reason(s), 'word', `${s} (${why})`);
  assert.equal(reason('cockpit tour'), 'ok', 'cock is whole-word only');
});

test('every blocklist entry is normalised; no strict entry is inside a normalised must-pass word', () => {
  let n = 0;
  for (const [lang, list] of Object.entries(blocklist)) {
    assert.ok(list.length > 10, lang);
    for (const { w, strict } of list) {
      n += 1;
      assert.equal(normalise(w), w, `${lang} "${w}"`);
      assert.equal(typeof strict, 'boolean');
      assert.ok(!/[^\p{L}\p{N} ]/u.test(w), `${lang} "${w}" is tokens and spaces`);
    }
  }
  assert.ok(n > 400);
  const squash = (s) => normalise(s).replace(/[\s._-]+/g, '');
  const strict = Object.values(blocklist)
    .flat()
    .filter((e) => e.strict)
    .map((e) => e.w);
  assert.ok(strict.length >= 4);
  for (const s of Object.values(MUST_PASS).flat()) for (const w of strict) assert.ok(!squash(s).includes(w), `strict "${w}" in "${s}"`);
});
