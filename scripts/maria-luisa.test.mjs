import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/sw-core.js';
import { cafeHref } from '../src/maria-luisa/link.js';

const { isOwnPage } = globalThis.swCore;

test('the café link keeps the language, and names the file inside the iPhone app', () => {
  assert.equal(cafeHref('ru', false), '/maria-luisa/?lang=ru');
  assert.equal(cafeHref('pt', true), '/maria-luisa/index.html?lang=pt');
});

test('offline, the café never gets the page of the map, and the map keeps its own', () => {
  for (const path of ['/maria-luisa', '/maria-luisa/', '/maria-luisa/index.html']) assert.equal(isOwnPage(path), true, path);
  for (const path of ['/', '/play', '/p/se-braga/', '/maria-luisa-x']) assert.equal(isOwnPage(path), false, path);
});
