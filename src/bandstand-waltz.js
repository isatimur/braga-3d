const BEAT_S = 0.36;
const BEATS_IN_BAR = 3;
const ROUNDS = 2;
const START_S = 0.15;
const AHEAD_S = 0.6;
const HEARD_M = 45;
const FADE_S = 0.4;
const LOUD = { tune: 0.1, second: 0.045, bass: 0.13, chord: 0.03 };

const CHORDS = {
  G: { bass: 43, notes: [55, 59, 62] },
  D: { bass: 38, notes: [54, 57, 60] },
  C: { bass: 48, notes: [55, 60, 64] },
  Am: { bass: 45, notes: [57, 60, 64] },
};

export const WALTZ = [
  ['G', [74, 2], [71, 1]],
  ['G', [74, 2], [79, 1]],
  ['D', [78, 1], [76, 1], [74, 1]],
  ['C', [76, 3]],
  ['Am', [72, 2], [76, 1]],
  ['D', [81, 2], [78, 1]],
  ['G', [79, 1], [74, 1], [71, 1]],
  ['D', [69, 3]],
  ['G', [74, 2], [71, 1]],
  ['G', [74, 2], [79, 1]],
  ['D', [78, 1], [76, 1], [74, 1]],
  ['C', [76, 2], [79, 1]],
  ['Am', [84, 1], [83, 1], [81, 1]],
  ['D', [78, 1], [81, 1], [84, 1]],
  ['D', [83, 1], [81, 1], [78, 1]],
  ['G', [79, 3]],
];

const LAST_BAR = WALTZ.length * ROUNDS;

const hertz = (note) => 440 * 2 ** ((note - 69) / 12);

function voice({ context, out }, { note, at, long, loud, type, bright }) {
  const tone = context.createOscillator();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  tone.type = type;
  tone.frequency.value = hertz(note);
  filter.type = 'lowpass';
  filter.frequency.value = bright;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(loud, at + 0.03);
  gain.gain.setValueAtTime(loud, at + long * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  tone.connect(filter).connect(gain).connect(out);
  tone.start(at);
  tone.stop(at + long + 0.05);
}

function playBar(kit, [chord, ...tune], start, withSecond) {
  const { bass, notes } = CHORDS[chord];
  voice(kit, { note: bass, at: start, long: BEAT_S * 1.2, loud: LOUD.bass, type: 'triangle', bright: 500 });
  for (const beat of [1, 2]) notes.forEach((note) => voice(kit, { note, at: start + beat * BEAT_S, long: BEAT_S * 0.55, loud: LOUD.chord, type: 'sawtooth', bright: 1100 }));
  let beat = 0;
  for (const [note, beats] of tune) {
    const sung = { at: start + beat * BEAT_S, long: beats * BEAT_S * 0.95, type: 'sawtooth', bright: 1700 };
    voice(kit, { ...sung, note, loud: LOUD.tune });
    if (withSecond) voice(kit, { ...sung, note: note + 12, loud: LOUD.second, type: 'triangle', bright: 4000 });
    beat += beats;
  }
}

export function createBandstandWaltz(outlet) {
  let master = null;
  let nextBar = 0;
  let nextStart = 0;
  let canStart = true;

  function begin({ context, out }) {
    master = context.createGain();
    master.gain.value = 1;
    master.connect(out);
    nextBar = 0;
    nextStart = context.currentTime + START_S;
  }

  function end(context) {
    const ending = master;
    master = null;
    ending.gain.setTargetAtTime(0, context.currentTime, FADE_S / 3);
    setTimeout(() => ending.disconnect(), FADE_S * 3000);
  }

  return {
    get playing() { return master !== null; },
    update(onStage, metresAway) {
      const { context, out, muted } = outlet();
      const open = context && out && !muted && context.state === 'running';
      if (!onStage && !master) canStart = true;
      if (master && (!open || metresAway > HEARD_M)) {
        end(context);
        return;
      }
      if (!open) return;
      if (!master && onStage && canStart) {
        canStart = false;
        begin({ context, out });
      }
      if (!master) return;
      master.gain.setTargetAtTime(Math.max(0, 1 - metresAway / HEARD_M), context.currentTime, FADE_S);
      if (nextBar < LAST_BAR && nextStart < context.currentTime) nextStart = context.currentTime + START_S;
      while (nextBar < LAST_BAR && nextStart < context.currentTime + AHEAD_S) {
        playBar({ context, out: master }, WALTZ[nextBar % WALTZ.length], nextStart, nextBar >= WALTZ.length);
        nextBar++;
        nextStart += BEATS_IN_BAR * BEAT_S;
      }
      if (nextBar === LAST_BAR && context.currentTime > nextStart + FADE_S) end(context);
    },
  };
}
