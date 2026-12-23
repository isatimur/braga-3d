import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PLAY3_PARTS, playFlags } from '../src/play-flags.js';

const BRAGA = { id: 'braga', ...JSON.parse(readFileSync(new URL('../cities/braga.json', import.meta.url))) };
const flags = (query, city = BRAGA, onPlayPage = true) => {
  const { parts, rodovia, ...rest } = playFlags(city, new URLSearchParams(query), onPlayPage);
  return { ...rest, parts: [...parts].sort() };
};
const ALL = [...PLAY3_PARTS].sort();

test('a plain visit to Braga has the backpack, the stamp book and the phrase book', () => {
  assert.deepEqual(flags(''), { unknown: [], hud: true, learn: true, festas: true, mochila: true, parts: ALL });
});

test('the city page has the backpack, and the phrase book stays on the play page', () => {
  const { learn, festas, mochila } = flags('', BRAGA, false);
  assert.deepEqual({ learn, festas, mochila }, { learn: false, festas: true, mochila: true });
});

test('the address can switch each part off', () => {
  assert.deepEqual(flags('play3=0'), { unknown: [], hud: true, learn: false, festas: false, mochila: false, parts: [] });
  assert.equal(flags('learn=0').learn, false);
  assert.deepEqual([flags('festas=0').festas, flags('festas=0').mochila], [false, false]);
  const { parts, ...oldHud } = flags('hud=1');
  assert.deepEqual(oldHud, { unknown: [], hud: false, learn: false, festas: false, mochila: false });
  assert.equal(flags('hud=1&learn=1').learn, true);
});

test('parts named in the address bring the HUD and the books with them', () => {
  const bare = { id: 'braga' };
  assert.deepEqual(flags('play3=1', bare), { unknown: [], hud: true, learn: true, festas: true, mochila: true, parts: ALL });
  assert.deepEqual(flags('play3=dress', bare), { unknown: [], hud: false, learn: false, festas: false, mochila: false, parts: ['dress'] });
  assert.deepEqual(flags('play3=pets,hat', bare), { unknown: ['hat'], hud: true, learn: true, festas: true, mochila: false, parts: ['dress', 'pets'] });
});

test('another city gets none of it', () => {
  const { parts, learn, festas, mochila } = flags('play3=1', { id: 'porto', hud_default: true });
  assert.deepEqual({ parts, learn, festas, mochila }, { parts: [], learn: false, festas: false, mochila: false });
});

test('the park stands in Braga by default, and the address can take it away', () => {
  const park = (query, city) => playFlags(city, new URLSearchParams(query), true).rodovia;
  assert.deepEqual([park('', BRAGA), park('rodovia=1', BRAGA), park('rodovia=0', BRAGA)], [true, true, false]);
  assert.deepEqual([park('', { id: 'braga' }), park('rodovia=1', { id: 'braga' })], [false, true]);
  assert.equal(park('rodovia=1', { id: 'porto', rodovia_default: true }), false);
});
