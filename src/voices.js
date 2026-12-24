import { METRES_PER_UNIT } from './geo.js';
import { getNet } from './net-quality.js';
import { onSpeech, stopSpeech } from './speech.js';
import { clipFile, clipsFor, VOICES_DOC, voiceAt } from './voices-core.js';

const METRE = 1 / METRES_PER_UNIT;
const OFF_KEY = 'braga.voices.off';
const TICK_S = 0.2;
const EASE_S = 0.1;
const CUT_S = 0.12;
const GAP_S = 0.18;
const LATE_S = 4;
const WAKE_MS = 1000;
const VOICE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 5h16v11H11l-4.500 4v-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.500 9.500v2M12 8.500v4M15.500 9.500v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function readOff() {
  try {
    return localStorage.getItem(OFF_KEY) === '1';
  } catch {
    return false;
  }
}

function writeOff(off) {
  try {
    localStorage.setItem(OFF_KEY, off ? '1' : '0');
  } catch {
    return;
  }
}

export function createVoices({ walk, hud, t, assetUrl, savesData = () => getNet().saveData }) {
  let off = readOff();
  let docLoad = null;
  let talk = null;
  let clock = 0;

  const script = () => {
    docLoad ??= fetch(assetUrl(VOICES_DOC))
      .then((answer) => {
        if (!answer.ok) throw new Error(`voices: ${answer.status}`);
        return answer.json();
      })
      .catch((error) => {
        docLoad = null;
        throw error;
      });
    return docLoad;
  };

  async function read(clip, context) {
    const answer = await fetch(assetUrl(clipFile(clip)));
    if (!answer.ok) throw new Error(`${clip}: ${answer.status}`);
    return context.decodeAudioData(await answer.arrayBuffer());
  }

  const audible = () => walk.active && !walk.audio.sfxMuted && !off;

  function hush(speaker = talk?.speaker) {
    if (!talk || talk.speaker !== speaker) return;
    const { sources, gain, context } = talk;
    talk = null;
    walk.audio.setSpeech(false);
    if (!gain) return;
    gain.gain.setTargetAtTime(0, context.currentTime, CUT_S / 4);
    for (const source of sources) source.stop(context.currentTime + CUT_S);
  }

  function place(seconds) {
    const { gain, pan, from, context } = talk;
    const at = voiceAt(walk.position, from, METRE);
    if (!at) return hush();
    gain.gain.setTargetAtTime(at.level, context.currentTime, seconds);
    pan?.pan.setTargetAtTime(at.pan, context.currentTime, seconds);
  }

  function play(mine, buffers) {
    const { context } = mine;
    mine.gain = context.createGain();
    mine.pan = context.createStereoPanner?.() ?? null;
    const at = voiceAt(walk.position, mine.from, METRE);
    mine.gain.gain.value = at?.level ?? 0;
    if (mine.pan) {
      mine.pan.pan.value = at?.pan ?? 0;
      mine.gain.connect(mine.pan).connect(context.destination);
    } else mine.gain.connect(context.destination);
    let start = context.currentTime;
    mine.sources = buffers.map((buffer) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(mine.gain);
      source.start(start);
      start += buffer.duration + GAP_S;
      return source;
    });
    mine.sources.at(-1).onended = () => {
      mine.gain.disconnect();
      mine.pan?.disconnect();
      if (talk !== mine) return;
      talk = null;
      walk.audio.setSpeech(false);
    };
    walk.audio.setSpeech(true);
  }

  async function say(speaker, lines, from) {
    hush();
    const { context } = walk.audio;
    if (!audible() || !context || savesData()) return false;
    const mine = { speaker, lines, from, context, sources: [], gain: null, pan: null };
    talk = mine;
    stopSpeech();
    const asked = context.currentTime;
    try {
      const clips = clipsFor(await script(), speaker, lines);
      const buffers = await Promise.all(clips.map((clip) => read(clip, context)));
      if (context.state !== 'running') await Promise.race([context.resume(), new Promise((done) => setTimeout(done, WAKE_MS))]);
      if (talk !== mine) return false;
      if (!buffers.length || !audible() || context.state !== 'running' || context.currentTime - asked > LATE_S) {
        talk = null;
        return false;
      }
      play(mine, buffers);
      return true;
    } catch (error) {
      if (talk === mine) talk = null;
      console.warn('[braga] voice', speaker, error);
      return false;
    }
  }

  onSpeech(() => hush());

  hud?.menu.add({
    id: 'voices', label: t('Голоса персонажей'), icon: VOICE_SVG, group: 'settings', order: 15, modes: ['walk'],
    checked: () => !off,
    onPress: () => {
      off = !off;
      writeOff(off);
      if (off) hush();
    },
  });

  return {
    say,
    hush,
    update(dt) {
      clock -= dt;
      if (!talk || clock > 0) return;
      clock = TICK_S;
      if (!audible()) hush();
      else if (talk.gain) place(EASE_S);
    },
    get state() {
      return { off, speaker: talk?.speaker ?? null, lines: talk?.lines ?? [], plays: !!talk?.gain, level: talk?.gain?.gain.value ?? 0, pan: talk?.pan?.pan.value ?? 0 };
    },
  };
}
