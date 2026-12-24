import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createSpots, fountainSpots, heard, howBusy, seamless, SOUNDS, stallSpots, streetSpots } from '../src/street-sounds-core.js';
import { createStreetSounds } from '../src/street-sounds.js';

const project = (lat, lon) => ({ x: lon, z: -lat });
const only = (id, x, z) => {
  const spots = createSpots(SOUNDS[id].reachM);
  spots.add(x, z);
  return { [id]: spots };
};

test('every sound has its file', () => {
  for (const { file } of Object.values(SOUNDS)) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
});

test('the nearest spot is found across cells and forgotten out of reach', () => {
  const spots = createSpots(10);
  spots.add(-1, 0);
  spots.add(9, 9);
  assert.deepEqual(spots.nearest(1, 0), { x: -1, z: 0, d: 2, reach: 10 });
  assert.equal(spots.nearest(100, 100), null);
});

test('a sound grows on the way to its source and is silent out of reach', () => {
  const spots = only('fountain', 0, 0);
  const at = (z) => heard(spots, { x: 0, z, yaw: 0 }, 12).fountain.level;
  assert.equal(at(0), SOUNDS.fountain.level);
  assert.ok(at(5) > at(15) && at(15) > at(28) && at(28) > 0);
  assert.equal(at(40), 0);
});

test('a source on the right is heard on the right, also after a turn', () => {
  const spots = only('fountain', 12, 0);
  const pan = (yaw) => heard(spots, { x: 0, z: 0, yaw }, 12).fountain.pan;
  assert.ok(pan(0) > 0.5);
  assert.ok(pan(Math.PI) < -0.5);
  assert.ok(Math.abs(pan(Math.PI / 2)) < 1e-9);
});

test('cafes sleep at night, the market keeps its hours, water never stops', () => {
  assert.equal(howBusy('cafe', 3), 0);
  assert.equal(howBusy('cafe', 15), 1);
  assert.equal(howBusy('market', 9), 0);
  assert.equal(howBusy('market', 20), 1);
  assert.ok(howBusy('traffic', 3) < howBusy('traffic', 18));
  assert.equal(howBusy('fountain', 3), 1);
});

test('traffic follows busy roads between their points, not lanes and not tunnels', () => {
  const road = (kind, lat, t = {}) => ({ kind, t, pts: [[lat, 0], [lat, 200]] });
  const { traffic, cafe } = streetSpots({ pois: [{ kind: 'cafe', lat: 0, lon: 5 }, { kind: 'bank', lat: 0, lon: 500 }], roads: [road('primary', 0), road('foot', 1000), road('secondary', 2000, { tu: 'yes' })], project, metre: 1 });
  assert.ok(traffic.nearest(100, 0).d <= 6);
  assert.equal(traffic.nearest(100, -1000), null);
  assert.equal(traffic.nearest(100, -2000), null);
  assert.equal(cafe.nearest(5, 0).d, 0);
  assert.equal(cafe.nearest(500, 0), null);
});

test('a covered fountain is silent, and only stalls make the market', () => {
  const fountains = [{ lat: 0, lon: 0 }, { lat: 0, lon: 300 }];
  const spots = fountainSpots(fountains, [{ x: 1, z: 1, r: 11 }], project, 1);
  assert.equal(spots.nearest(0, 0), null);
  assert.equal(spots.nearest(300, 0).d, 0);
  const market = stallSpots([{ kind: 'banca', x: 0, z: 0 }, { kind: 'rena', x: 500, z: 0 }], 1);
  assert.ok(market.nearest(3, 0));
  assert.equal(market.nearest(500, 0), null);
});

function silentContext() {
  const stops = [];
  const context = { state: 'running', currentTime: 0, stops };
  const param = () => ({ value: 0, setTargetAtTime(value) { this.value = value; } });
  const node = (extra) => ({ context, connect: (to) => to, disconnect() {}, ...extra });
  context.createBuffer = (channels, length, sampleRate) => ({ duration: length / sampleRate, copyToChannel() {} });
  context.createGain = () => node({ gain: param() });
  context.createStereoPanner = () => node({ pan: param() });
  context.createBufferSource = () => node({ start() {}, stop: (at) => stops.push(at) });
  context.decodeAudioData = async () => ({ sampleRate: 100, getChannelData: () => new Float32Array(1000) });
  return context;
}

async function atFountain(t, net) {
  const fetched = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
  const context = silentContext();
  const walk = { active: true, position: { x: 0, z: 0, yaw: 0 }, audio: { context, out: {}, sfxMuted: false } };
  const sounds = createStreetSounds({ walk, project, fountains: [{ lat: 0, lon: 0 }], pois: Promise.resolve([]), roads: [], assetUrl: (file) => file, dressing: () => null, sceneClock: () => null, netClass: () => net.cls });
  const pass = async (seconds) => {
    for (let s = 0; s < seconds; s += 0.25) {
      context.currentTime += 0.25;
      sounds.update(0.25);
      await new Promise(setImmediate);
    }
  };
  await pass(1);
  return { context, fetched, pass, sounds, walk };
}

test('a fountain fades behind the walker after the signal is lost', async (t) => {
  const net = { cls: 'fast' };
  const { context, pass, sounds, walk } = await atFountain(t, net);
  assert.equal(sounds.state.fountain.gain, SOUNDS.fountain.level);
  net.cls = 'offline';
  walk.position.x = 1000;
  await pass(1);
  assert.equal(sounds.state.fountain.gain, 0);
  assert.equal(context.stops.length, 0);
  await pass(8);
  assert.equal(context.stops.length, 1);
});

test('a slow connection loads no sound until it is faster', async (t) => {
  const net = { cls: 'slow' };
  const { fetched, pass, sounds } = await atFountain(t, net);
  assert.equal(fetched.mock.callCount(), 0);
  net.cls = 'medium';
  await pass(1);
  assert.equal(fetched.mock.callCount(), 1);
  assert.equal(sounds.state.fountain.plays, true);
});

for (const [how, leave] of [['leaving the walk', (walk) => { walk.active = false; }], ['the sound switch', (walk) => { walk.audio.sfxMuted = true; }]]) {
  test(`${how} fades the loop before it stops`, async (t) => {
    const { context, pass, sounds, walk } = await atFountain(t, { cls: 'fast' });
    leave(walk);
    await pass(0.25);
    assert.equal(sounds.state.fountain.plays, false);
    assert.ok(context.stops[0] > context.currentTime);
  });
}

test('the end of a loop runs into its start without a step', () => {
  const samples = Float32Array.from({ length: 1000 }, (_, i) => i / 1000);
  const loop = seamless(samples, 100);
  assert.equal(loop.length, 900);
  assert.ok(Math.abs(loop[0] - samples[900]) < 1e-6);
  assert.ok(Math.abs(loop[899] - loop[0]) < 0.01);
  assert.equal(loop[500], samples[500]);
});
