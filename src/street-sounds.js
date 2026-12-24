import { METRES_PER_UNIT } from './geo.js';
import { getNet } from './net-quality.js';
import { fountainSpots, heard, seamless, SOUNDS, stallSpots, streetSpots } from './street-sounds-core.js';

const METRE = 1 / METRES_PER_UNIT;
const TICK_S = 0.25;
const EASE_S = 0.5;
const CUT_S = 0.3;
const FADE_S = 0.6;
const AUDIBLE = 0.004;
const QUIET_S = 6;
const RETRY_S = 30;
const NOON = 12;

function blend(context, buffer) {
  const fade = Math.floor(FADE_S * buffer.sampleRate);
  const samples = seamless(buffer.getChannelData(0), fade);
  const loop = context.createBuffer(1, samples.length, buffer.sampleRate);
  loop.copyToChannel(samples, 0);
  return loop;
}

export function createStreetSounds({ walk, project, fountains, pois, roads, assetUrl, dressing, sceneClock, netClass = () => getNet().cls }) {
  const loops = new Map();
  const spots = { ...streetSpots({ pois: [], roads, project, metre: METRE }), fountain: null, market: null };
  let clock = 0, dressed = '', now = {};
  pois.then((list) => { spots.cafe = streetSpots({ pois: list, roads: [], project, metre: METRE }).cafe; });

  function dress() {
    const { props = [], covers = [], sites = [] } = dressing()?.state ?? {};
    const look = `${sites.join()}|${props.length}|${covers.length}`;
    if (spots.fountain && look === dressed) return;
    dressed = look;
    spots.fountain = fountainSpots(fountains, covers, project, METRE);
    spots.market = stallSpots(props, METRE);
  }

  function load(id, context) {
    const entry = { buffer: null, node: null, quiet: 0, retryAt: 0 };
    loops.set(id, entry);
    fetch(assetUrl(SOUNDS[id].file))
      .then((answer) => {
        if (!answer.ok) throw new Error(`${id}: ${answer.status}`);
        return answer.arrayBuffer();
      })
      .then((bytes) => context.decodeAudioData(bytes))
      .then((buffer) => { entry.buffer = blend(context, buffer); })
      .catch((error) => {
        entry.retryAt = context.currentTime + RETRY_S;
        console.warn('[braga] street sound', error);
      });
    return entry;
  }

  function silence(entry) {
    if (!entry.node) return;
    const { source, gain, pan } = entry.node;
    entry.node = null;
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      pan?.disconnect();
    };
    gain.gain.setTargetAtTime(0, source.context.currentTime, CUT_S / 6);
    source.stop(source.context.currentTime + CUT_S);
  }

  function play(entry, context, out) {
    const source = context.createBufferSource(), gain = context.createGain();
    const pan = context.createStereoPanner?.() ?? null;
    source.buffer = entry.buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain);
    if (pan) gain.connect(pan).connect(out);
    else gain.connect(out);
    source.start(0, Math.random() * entry.buffer.duration);
    entry.node = { source, gain, pan };
  }

  function sound(id, { level, pan }, context, out) {
    let entry = loops.get(id);
    if (level < AUDIBLE) {
      if (!entry?.node) return;
      entry.node.gain.gain.setTargetAtTime(0, context.currentTime, EASE_S);
      entry.quiet += TICK_S;
      if (entry.quiet > QUIET_S) silence(entry);
      return;
    }
    const wanted = !entry || (entry.retryAt && context.currentTime > entry.retryAt);
    if (wanted && netClass() !== 'slow') entry = load(id, context);
    if (!entry?.buffer) return;
    entry.quiet = 0;
    if (!entry.node) play(entry, context, out);
    entry.node.gain.gain.setTargetAtTime(level, context.currentTime, EASE_S);
    entry.node.pan?.pan.setTargetAtTime(pan, context.currentTime, EASE_S);
  }

  function update(dt) {
    clock -= dt;
    if (clock > 0) return;
    clock = TICK_S;
    const { context, out, sfxMuted } = walk.audio;
    if (!context || context.state !== 'running') return;
    if (!walk.active || sfxMuted) {
      for (const entry of loops.values()) silence(entry);
      now = {};
      return;
    }
    dress();
    now = heard(spots, walk.position, sceneClock()?.hour ?? NOON);
    for (const [id, level] of Object.entries(now)) sound(id, level, context, out);
  }

  return {
    update,
    get state() {
      return Object.fromEntries(Object.keys(SOUNDS).map((id) => [id, { level: now[id]?.level ?? 0, pan: now[id]?.pan ?? 0, plays: !!loops.get(id)?.node, gain: loops.get(id)?.node?.gain.gain.value ?? 0 }]));
    },
  };
}
