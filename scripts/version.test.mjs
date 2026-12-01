// src/version.js: the data version query (docs/specs/mobile-app-v1.md, fix c).
import test from 'node:test';
import assert from 'node:assert/strict';

test('without a build version a URL is unchanged (dev server)', async () => {
  delete globalThis.__DATA_V__;
  const { versioned, DATA_V } = await import('../src/version.js?plain');
  assert.equal(DATA_V, '');
  assert.equal(versioned('./data/roads.json'), './data/roads.json');
});

test('with a build version data and cities URLs get ?v=, other URLs do not', async () => {
  globalThis.__DATA_V__ = 'abc1234567';
  const { versioned } = await import('../src/version.js?built');
  assert.equal(versioned('./data/roads.json'), './data/roads.json?v=abc1234567');
  assert.equal(versioned('/cities/braga.json'), '/cities/braga.json?v=abc1234567');
  assert.equal(versioned('./data/tiles/1_2.json?x=1'), './data/tiles/1_2.json?x=1&v=abc1234567');
  assert.equal(versioned('./data/roads.json?v=old'), './data/roads.json?v=old', 'an existing v stays');
  assert.equal(versioned('./assets/img/a.jpg'), './assets/img/a.jpg', 'photos are not versioned');
  assert.equal(versioned('./static/index-abc.js'), './static/index-abc.js');
  delete globalThis.__DATA_V__;
});
