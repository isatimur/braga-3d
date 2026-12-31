import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { dropTrialData, TRIAL_MODULES, trialGameTexts, withoutTrialGameTexts, withoutTrialStyles } from './app-trials.mjs';
import { createScoresLive } from '../src/scores-live.js';
import * as off from '../src/trials-off.js';

const ROOT = resolve(import.meta.dirname, '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

test('every trial module exists and the app stub has each of its exports', () => {
  for (const name of TRIAL_MODULES) {
    assert.ok(existsSync(join(ROOT, 'src', name)), name);
  }
  for (const name of ['installSocial', 'installReport', 'installRouteEditor', 'installKiosk', 'createGuide', 'createLiveClimb', 'createLiveAir', 'createCorrida', 'createFree', 'createScoresLive', 'liveUrl', 'KEY_NAME', 'trialMessages']) {
    assert.ok(name in off, name);
  }
});

test('the live run stays out of the app: its code and its pages', () => {
  for (const name of ['corrida/corrida.js', 'corrida/free.js']) assert.ok(TRIAL_MODULES.includes(name), name);
  const build = mkdtempSync(join(tmpdir(), 'app-build-'));
  for (const name of ['corrida', 'cities']) mkdirSync(join(build, name));
  writeFileSync(join(build, 'corrida/enviar.js'), '');
  writeFileSync(join(build, 'cities/braga.json'), '{"id":"braga","social":{}}');
  dropTrialData(build);
  assert.ok(!existsSync(join(build, 'corrida')));
  assert.deepEqual(JSON.parse(readFileSync(join(build, 'cities/braga.json'), 'utf8')), { id: 'braga' });
  rmSync(build, { recursive: true });
});

test('the score table of the app answers like the live one before it connects', () => {
  const live = createScoresLive({ url: null, results: () => [], name: '', today: () => '', storage: () => ({ getItem: () => null }), Socket: null, onChange() {} });
  const own = off.createScoresLive();
  assert.deepEqual(Object.keys(own).sort(), Object.keys(live).sort());
  assert.deepEqual(own.state, live.state);
  assert.equal(own.joined, live.joined);
});

test('the app drops the race and city table texts and keeps the others', () => {
  const doc = JSON.parse(read('data/rodovia.json'));
  const kept = withoutTrialGameTexts(doc);
  const all = JSON.stringify(kept);
  for (const text of trialGameTexts(doc).filter((line) => line.length > 12)) assert.ok(!all.includes(JSON.stringify(text)), text);
  for (const key of ['title', 'mine', 'how', 'challenge', 'empty', 'names']) assert.deepEqual(kept.boards[key], doc.boards[key]);
  assert.deepEqual(kept.games, doc.games);
});

test('the app styles lose the chat and kiosk rules and nothing else', () => {
  for (const file of ['src/hud.css', 'src/style.css']) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
    const slim = withoutTrialStyles(css);
    assert.doesNotMatch(slim, /\.social-|kiosk/);
    const rules = (text) => text.match(/[^{}]+\{[^{}]*\}/g).map((rule) => rule.trim());
    const gone = rules(css).filter((rule) => !rules(slim).includes(rule));
    assert.ok(gone.length > 0);
    for (const rule of gone) assert.match(rule, /social-|kiosk|opacity: 0\.8/);
    assert.equal(slim.split('{').length, slim.split('}').length);
  }
});
