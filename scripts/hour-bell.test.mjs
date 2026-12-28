import test from 'node:test';
import assert from 'node:assert/strict';
import { createHourBell, strikesAt } from '../src/hour-bell.js';

const METRE = 0.25;
const VOICES_PER_STRIKE = 7;

function walkNear({ active = true, metres = 0, hour = 15.5, audio = 'running' } = {}) {
  const loudness = [];
  const said = [];
  const struckAt = [];
  const scene = { hour, clock: 0, voices: 0, quiet: false };
  const node = () => ({
    type: '',
    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    gain: { setValueAtTime() {}, exponentialRampToValueAtTime: (value) => loudness.push(value) },
    connect: (next) => next,
    start() {},
    stop() {},
  });
  const context = { state: audio, currentTime: 0, createOscillator: () => { if (scene.voices++ % VOICES_PER_STRIKE === 0) struckAt.push(scene.clock); return node(); }, createGain: node };
  const walk = { active, position: { x: metres * METRE, z: 0 }, audio: { context, out: node(), sfxMuted: false } };
  const bell = createHourBell({ tower: { x: 0, z: 0 }, metre: METRE, getWalk: () => walk, hourNow: () => scene.hour, quiet: () => scene.quiet, say: (text) => said.push(text), t: (source) => source, seconds: () => scene.clock });
  const strikes = () => scene.voices / VOICES_PER_STRIKE;
  const wait = (seconds, fps = 10) => {
    for (let frame = 0; frame < seconds * fps; frame++) {
      scene.clock += 1 / fps;
      bell.update();
    }
  };
  const goTo = (away) => { walk.position.x = away * METRE; };
  return { walk, context, scene, said, loudness, struckAt, strikes, wait, goTo };
}

test('the bell counts on a twelve-hour dial', () => {
  assert.deepEqual([0, 1, 11.9, 12, 13, 23].map(strikesAt), [12, 1, 11, 12, 1, 11]);
});

test('the first arrival hears the hour once, and the line names the count', () => {
  const visitor = walkNear({ metres: 40 });
  visitor.wait(60);
  assert.equal(visitor.strikes(), 3);
  assert.equal(visitor.said.length, 1);
  assert.match(visitor.said[0], /ударов: 3\./);
});

test('the bell strikes again when the scene reaches the next hour', () => {
  const visitor = walkNear({ metres: 40, hour: 23.5 });
  visitor.wait(60);
  visitor.scene.hour = 0;
  visitor.wait(60);
  assert.equal(visitor.strikes(), 11 + 12);
  assert.equal(visitor.said.length, 2);
});

test('a jump of the clock by several hours is silent', () => {
  const visitor = walkNear({ metres: 40, hour: 9 });
  visitor.wait(60);
  visitor.scene.hour = 14;
  visitor.wait(60);
  assert.equal(visitor.strikes(), 9);
});

test('an hour that turns during the arrival strikes follows them', () => {
  const visitor = walkNear({ metres: 40, hour: 9.99 });
  visitor.wait(5);
  visitor.scene.hour = 10;
  visitor.wait(120);
  assert.equal(visitor.strikes(), 9 + 10);
});

test('who has just heard the hour on the way does not hear it again on arrival', () => {
  for (const [metres, lines] of [[200, 1], [265, 0]]) {
    const visitor = walkNear({ metres, hour: 15.9 });
    visitor.wait(3);
    visitor.scene.hour = 16;
    visitor.wait(30);
    visitor.goTo(40);
    visitor.wait(30);
    assert.equal(visitor.strikes(), 4);
    assert.equal(visitor.said.length, lines);
  }
});

test('the bell is silent during the New Year show and when a game round begins', () => {
  const guest = walkNear({ metres: 378, hour: 23.9 });
  guest.wait(5);
  guest.scene.quiet = true;
  guest.scene.hour = 0;
  guest.wait(60);
  guest.scene.quiet = false;
  guest.wait(60);
  assert.equal(guest.strikes(), 0);
  const player = walkNear({ metres: 40, hour: 12 });
  player.wait(5);
  const heard = player.strikes();
  player.scene.quiet = true;
  player.wait(60);
  assert.ok(heard > 0 && player.strikes() <= heard + 1);
});

test('a visitor who comes back to the page does not hear an hour that turned long ago', () => {
  const visitor = walkNear({ metres: 40, hour: 15.8 });
  visitor.wait(30);
  visitor.scene.clock += 2400;
  visitor.scene.hour = 16.5;
  visitor.wait(30);
  assert.equal(visitor.strikes(), 3);
});

test('a muted visitor keeps the arrival for later', () => {
  const visitor = walkNear({ metres: 40 });
  visitor.walk.audio.sfxMuted = true;
  visitor.wait(10);
  assert.deepEqual([visitor.strikes(), visitor.said], [0, []]);
  visitor.walk.audio.sfxMuted = false;
  visitor.wait(20);
  assert.deepEqual([visitor.strikes(), visitor.said.length], [3, 1]);
});

test('across the town the new hour is heard softly and without a line', () => {
  const [near, far] = [walkNear({ metres: 20, hour: 15.9 }), walkNear({ metres: 3000, hour: 15.9 })];
  for (const visitor of [near, far]) {
    visitor.wait(60);
    visitor.scene.hour = 16;
    visitor.wait(60);
  }
  assert.equal(far.strikes(), 4);
  assert.deepEqual(far.said, []);
  assert.ok(Math.max(...far.loudness) < Math.max(...near.loudness) / 2);
});

test('the strikes keep their pace at a low frame rate', () => {
  const visitor = walkNear({ metres: 40, hour: 12 });
  visitor.wait(29, 5);
  assert.equal(visitor.strikes(), 12);
  const gaps = visitor.struckAt.slice(1).map((at, i) => at - visitor.struckAt[i]);
  assert.ok(gaps.every((gap) => gap > 2.3 && gap < 2.7), gaps.join(' '));
});

test('the arrival waits until the sound can play', () => {
  const visitor = walkNear({ metres: 40, audio: 'suspended' });
  visitor.wait(10);
  assert.deepEqual([visitor.strikes(), visitor.said], [0, []]);
  visitor.context.state = 'running';
  visitor.wait(20);
  assert.equal(visitor.strikes(), 3);
  assert.equal(visitor.said.length, 1);
});

test('nothing sounds on the map or before the clock is known, and leaving walk mode stops the bell', () => {
  for (const nobody of [walkNear({ active: false }), walkNear({ hour: null })]) {
    nobody.wait(10);
    assert.deepEqual([nobody.strikes(), nobody.said], [0, []]);
  }
  const visitor = walkNear({ metres: 40, hour: 12 });
  visitor.wait(5);
  const heard = visitor.strikes();
  visitor.walk.active = false;
  visitor.wait(5);
  visitor.walk.active = true;
  visitor.wait(30);
  assert.ok(heard > 0 && heard < 12);
  assert.equal(visitor.strikes(), heard);
});
