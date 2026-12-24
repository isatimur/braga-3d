import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { clipFile, clipsFor, FAR_M, spoken, voiceAt } from '../src/voices-core.js';
import { speak } from '../src/speech.js';
import { createVoices } from '../src/voices.js';
import { findPtBr, lines } from './pt-markers.mjs';
import { CAST, readAs } from './voice-cast.mjs';
import { voiceLines } from './voice-lines.mjs';

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const doc = read('data/voices.json');
const recorded = Object.entries(doc.clips).flatMap(([speaker, said]) => Object.entries(said).map(([text, clip]) => ({ speaker, text, clip })));

test('every spoken line has a recording of the same words', () => {
  for (const { speaker, text } of voiceLines()) assert.equal(clipsFor(doc, speaker, [text]).length, 1, `${speaker}: ${text}. Run scripts/make-voices.mjs`);
});

test('no recording is left over, and each file is small', () => {
  const wanted = new Set(voiceLines().map(({ speaker, text }) => `${speaker}|${text}`));
  for (const { speaker, text, clip } of recorded) {
    assert.ok(wanted.has(`${speaker}|${text}`), `${speaker}: ${text}`);
    const bytes = readFileSync(at(clipFile(clip)));
    assert.ok(bytes.length > 6000 && bytes.length < 100000, clip);
    assert.ok(clip.endsWith(createHash('sha256').update(bytes).digest('hex').slice(0, 8)), `${clip} is not named after its bytes`);
  }
  assert.deepEqual(readdirSync(at('assets/voices')).sort(), recorded.map(({ clip }) => `${clip}.mp3`).sort());
});

test('each speaker has one voice, and no two share it', () => {
  assert.deepEqual(Object.keys(CAST).sort(), Object.keys(doc.clips).sort());
  const voices = Object.values(CAST).map(({ voice }) => voice).filter(Boolean);
  assert.equal(new Set(voices).size, voices.length);
});

test('a shorter spoken form is European Portuguese and has no number to fill', () => {
  const short = lines(read('data/locals.json'), 'locals').filter(({ line }) => line.voice);
  assert.equal(short.length, 3);
  for (const { path, line } of short) {
    assert.deepEqual(findPtBr(line.voice), [], path);
    assert.doesNotMatch(line.voice.replace('{side}', ''), /\{/, path);
  }
});

test('numbers are read as words, with the gender of a chestnut', () => {
  for (const { text } of voiceLines()) assert.doesNotMatch(readAs(text), /\d|Sr\./, text);
  assert.equal(readAs('Estaladiça! Ainda há 2.'), 'Estaladiça! Ainda há duas.');
  assert.equal(readAs('à tua direita.'), 'À tua direita.');
});

test('one missing recording keeps the whole answer silent', () => {
  const some = { clips: { a: { Olá: 'a-1' } } };
  assert.deepEqual(clipsFor(some, 'a', ['Olá']), ['a-1']);
  assert.deepEqual(clipsFor(some, 'a', ['Olá', 'Adeus']), []);
  assert.deepEqual(clipsFor(some, 'b', ['Olá']), []);
  assert.equal(spoken({ pt: '{n} toques', voice: 'Boa!' }, { n: 5 }), 'Boa!');
});

test('a voice is full beside the person, lower far away, and on their side', () => {
  const here = { x: 0, z: 0, yaw: 0 };
  assert.equal(voiceAt(here, { x: 0, z: -2 }, 1).level, 1);
  assert.ok(voiceAt(here, { x: 0, z: -16 }, 1).level < 0.6);
  assert.equal(voiceAt(here, { x: 0, z: -FAR_M - 1 }, 1), null);
  assert.ok(voiceAt(here, { x: 5, z: 0 }, 1).pan > 0.5);
  assert.ok(voiceAt({ ...here, yaw: Math.PI }, { x: 5, z: 0 }, 1).pan < -0.5);
  assert.equal(voiceAt(here, { x: 0, z: 0 }, 1).pan, 0);
});

const { speaker, text } = recorded[0];
const other = recorded.find((line) => line.speaker !== speaker);
const settle = () => new Promise((done) => setTimeout(done, 5));

function stage(t, { saving = false, answer = async () => {} } = {}) {
  const store = new Map();
  t.mock.restoreAll();
  t.mock.method(console, 'warn', () => {});
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  t.after(() => { delete globalThis.localStorage; });
  const sources = [], speech = [], cut = [];
  const param = () => ({ value: 0, setTargetAtTime(value) { this.value = value; } });
  const node = (extra) => ({ connect: (to) => to, disconnect() { cut.push(this); }, ...extra });
  const context = {
    state: 'running', currentTime: 0, destination: {},
    createGain: () => node({ gain: param() }),
    createStereoPanner: () => node({ pan: param() }),
    createBufferSource: () => sources[sources.push(node({ startedAt: null, stoppedAt: null, start(when) { this.startedAt = when; }, stop(when) { this.stoppedAt = when; } })) - 1],
    decodeAudioData: async () => ({ duration: 2 }),
  };
  const fetched = t.mock.method(globalThis, 'fetch', async (url) => {
    await answer(url);
    return { ok: true, json: async () => doc, arrayBuffer: async () => new ArrayBuffer(1) };
  });
  const walk = { active: true, position: { x: 0, z: 0, yaw: 0 }, audio: { context, sfxMuted: false, setSpeech: (on) => speech.push(on) } };
  const items = [];
  const voices = createVoices({ walk, hud: { menu: { add: (item) => items.push(item) } }, t: String, assetUrl: (file) => file, savesData: () => saving });
  return { context, cut, fetched, item: items[0], sources, speech, voices, walk };
}
const beside = { x: 0, z: -0.5 };

test('two lines follow each other, and the other sounds come back after them', async (t) => {
  const { cut, sources, speech, voices } = stage(t);
  assert.equal(await voices.say(speaker, [text, text], beside), true);
  assert.equal(sources.length, 2);
  assert.ok(sources[1].startedAt > 2);
  assert.equal(speech.at(-1), true);
  sources[1].onended();
  assert.equal(speech.at(-1), false);
  assert.equal(cut.length, 2);
  assert.equal(voices.state.plays, false);
});

test('the first tap wakes the sound in time for the line it opens', async (t) => {
  const { context, voices } = stage(t);
  context.state = 'suspended';
  context.resume = async () => { context.state = 'running'; };
  assert.equal(await voices.say(speaker, [text], beside), true);
});

test('a sound that does not wake keeps the line silent and the street loud', async (t) => {
  const { context, speech, voices } = stage(t);
  context.state = 'suspended';
  context.resume = async () => {};
  assert.equal(await voices.say(speaker, [text], beside), false);
  assert.equal(voices.state.speaker, null);
  assert.ok(!speech.includes(true));
});

test('a new line stops the one before it', async (t) => {
  const { sources, voices } = stage(t);
  await voices.say(speaker, [text], beside);
  await voices.say(other.speaker, [other.text], beside);
  assert.ok(sources[0].stoppedAt > 0);
  assert.equal(voices.state.speaker, other.speaker);
  voices.hush(speaker);
  assert.equal(voices.state.plays, true);
  voices.hush(other.speaker);
  assert.equal(voices.state.plays, false);
});

test('browser speech and a recorded voice take turns', async (t) => {
  const { voices } = stage(t);
  const cancel = t.mock.fn();
  globalThis.window = { speechSynthesis: {}, SpeechSynthesisUtterance: class {} };
  globalThis.speechSynthesis = { cancel, speak() {} };
  globalThis.SpeechSynthesisUtterance = class {};
  t.after(() => { for (const name of ['window', 'speechSynthesis', 'SpeechSynthesisUtterance']) delete globalThis[name]; });
  await voices.say(speaker, [text], beside);
  assert.equal(cancel.mock.callCount(), 1);
  assert.equal(speak('Bom dia', { lang: 'pt-PT' }, 'pt-PT'), true);
  assert.equal(voices.state.plays, false);
});

test('a line that loads after the talk ended stays silent', async (t) => {
  let release;
  const gate = new Promise((done) => { release = done; });
  const { sources, voices } = stage(t, { answer: () => gate });
  const said = voices.say(speaker, [text], beside);
  voices.hush();
  release();
  assert.equal(await said, false);
  assert.equal(sources.length, 0);
});

test('a line that comes too late stays silent', async (t) => {
  const { context, sources, voices } = stage(t, { answer: async () => { context.currentTime += 5; } });
  assert.equal(await voices.say(speaker, [text], beside), false);
  assert.equal(sources.length, 0);
});

test('a lost file is no failure, and the next line plays', async (t) => {
  let broken = true;
  const { voices } = stage(t, { answer: async () => { if (broken) throw new Error('offline'); } });
  assert.equal(await voices.say(speaker, [text], beside), false);
  broken = false;
  assert.equal(await voices.say(speaker, [text], beside), true);
});

test('data saving and the sound switch load nothing', async (t) => {
  const saving = stage(t, { saving: true });
  assert.equal(await saving.voices.say(speaker, [text], beside), false);
  assert.equal(saving.fetched.mock.callCount(), 0);
  const muted = stage(t);
  muted.walk.audio.sfxMuted = true;
  assert.equal(await muted.voices.say(speaker, [text], beside), false);
  assert.equal(muted.fetched.mock.callCount(), 0);
});

test('the voice switch stops the voice and is remembered', async (t) => {
  const { item, voices, walk } = stage(t);
  await voices.say(speaker, [text], beside);
  assert.equal(item.checked(), true);
  item.onPress();
  assert.equal(item.checked(), false);
  assert.equal(voices.state.plays, false);
  assert.equal(await voices.say(speaker, [text], beside), false);
  assert.equal(createVoices({ walk, hud: null, t: String, assetUrl: String }).state.off, true);
});

for (const [how, leave] of [['walking away', (walk) => { walk.position.x = 1000; }], ['leaving the walk', (walk) => { walk.active = false; }], ['the sound switch', (walk) => { walk.audio.sfxMuted = true; }]]) {
  test(`${how} ends the voice`, async (t) => {
    const { voices, walk } = stage(t);
    await voices.say(speaker, [text], beside);
    voices.update(1);
    assert.equal(voices.state.plays, true);
    leave(walk);
    voices.update(1);
    await settle();
    assert.equal(voices.state.plays, false);
  });
}
