import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/sw-core.js';
import { cardLink, cleanName, NAME_MAX, pickLanguage, plateLines, readCard, WISHES } from '../src/globe/card.js';

const SITE = 'https://braga-3d.com';

test('a card survives the trip through its link, and the names stay after the #', () => {
  const card = { to: 'Avó São & Zé', from: 'Тимур', wish: 3 };
  const link = new URL(cardLink(card, 'pt', SITE));
  assert.equal(link.origin + link.pathname + link.search, `${SITE}/globe?lang=pt`);
  assert.deepEqual(readCard(link.hash), card);
});

test('a plain link has no card, and one name is enough', () => {
  assert.equal(readCard(''), null);
  assert.equal(readCard('#w=2'), null);
  assert.deepEqual(readCard('#from=Ana'), { to: '', from: 'Ana', wish: 0 });
});

test('a name cannot carry an address, markup or a long text', () => {
  assert.equal(cleanName('<b>Ana</b>'), 'bAnab');
  assert.equal(cleanName('http://bad.example/x'), 'httpbadexamplex');
  assert.equal([...cleanName('x'.repeat(200))].length, NAME_MAX);
  assert.equal(cleanName('  Rui \n Pedro '), 'Rui Pedro');
  assert.equal(cleanName('🇵🇹 Ana 👋🏽'), '🇵🇹 Ana 👋🏽');
  assert.equal(readCard('#to=Ana&w=99').wish, 0);
});

test('the brass plate shows the wish and the names, or the city', () => {
  assert.deepEqual(plateLines(null, 'pt'), ['Feliz Natal', 'Braga, Portugal']);
  assert.deepEqual(plateLines({ to: 'Ana', from: 'Rui', wish: 4 }, 'en'), ['A hug from Braga', 'for Ana · from Rui']);
  for (const wish of WISHES) for (const language of ['pt', 'en', 'ru']) assert.ok(wish[language]);
});

test('the language comes from the link, then from the browser', () => {
  assert.equal(pickLanguage('?lang=ru', ['pt-PT']), 'ru');
  assert.equal(pickLanguage('?lang=xx', ['de', 'pt-PT']), 'pt');
  assert.equal(pickLanguage('', ['de']), 'en');
});

test('offline, the globe never gets or replaces the page of the map', () => {
  for (const path of ['/globe', '/globe/', '/globe/index.html']) assert.equal(globalThis.swCore.isOwnPage(path), true, path);
  assert.equal(globalThis.swCore.isOwnPage('/globes'), false);
});
