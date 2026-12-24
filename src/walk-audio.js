export const STATIONS = [
  { id: 'rum', name: 'RUM · Rádio Universitária do Minho', place: 'Braga', url: 'https://centova.radio.com.pt/proxy/558?mp=/stream' },
  { id: 'fundacao', name: 'Rádio Fundação', place: 'Minho', url: 'https://radios2.justweb.pt:8092/stream/1/' },
  { id: 'cavado', name: 'Rádio Cávado 102.4', place: 'Minho', url: 'https://stream.azfm.com/radiocavado' },
  { id: 'fama', name: 'Fama Rádio', place: 'Minho', url: 'https://eu10.fastcast4u.com/famaradio/stream/1/' },
  { id: 'comercial', name: 'Rádio Comercial', place: 'Portugal', url: 'https://stream-icy.bauermedia.pt/comercial.mp3' },
  { id: 'cidade', name: 'Cidade FM', place: 'Portugal', url: 'https://stream-icy.bauermedia.pt/cidade.mp3' },
  { id: 'm80', name: 'M80 · Portugal', place: 'Portugal', url: 'https://stream-icy.bauermedia.pt/m80nacional.aac' },
  { id: 'rfm', name: 'RFM', place: 'Portugal', url: 'https://23603.live.streamtheworld.com/RFMAAC.aac' },
  { id: 'smooth', name: 'Smooth FM', place: 'Portugal', url: 'https://stream-icy.bauermedia.pt/smooth.mp3' },
  { id: 'fado', name: 'Rádio Fado de Coimbra', place: 'Portugal', url: 'https://nl.digitalrm.pt:8048/stream' },
  { id: 'tsf', name: 'TSF Notícias', place: 'Portugal', url: 'https://directo.tsf.pt/tsfdirecto.mp3' },
];

const WALTZ = [
  76, 0, 79, 84, 0, 83, 81, 79, 77, 76, 0, 0,
  74, 0, 77, 83, 0, 81, 79, 77, 74, 72, 0, 0,
  79, 0, 76, 81, 0, 77, 79, 76, 72, 74, 0, 0,
  76, 0, 72, 77, 0, 74, 76, 74, 71, 72, 0, 0,
];
const WALTZ_CHORDS = [
  [60, 64, 67], [60, 64, 67], [65, 69, 72], [60, 64, 67],
  [67, 71, 74], [67, 71, 74], [67, 71, 77], [60, 64, 67],
  [60, 64, 67], [65, 69, 72], [60, 64, 67], [67, 71, 74],
  [60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67],
];

const STATION_KEY = 'braga.radio.station';
const VOLUME_KEY = 'braga.radio.volume';
const ROLL_GAIN = { board: 0.55, scooter: 0.16, bicycle: 0.2 };
const SFX_KEY = 'braga.sfx.muted';
const SFX_LEVEL = 0.8;
const UNDER_SPEECH = { sfx: 0.35, radio: 0.25 };

const readStore = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
};
const writeStore = (key, value) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    return;
  }
};

function noiseBuffer(ctx, seconds, pink) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (!pink) {
      data[i] = white;
      continue;
    }
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.2;
  }
  return buffer;
}

export function createWalkAudio({ lisbonNow = () => new Date(), onRadioChange = () => {} } = {}) {
  let ctx = null;
  let sfx = null;
  let white = null;
  let pink = null;
  let ambience = null;
  let roll = null;
  let sfxMuted = readStore(SFX_KEY, '0') === '1';
  let running = false;
  let birdTimer = 0;
  let tolledHour = -1;
  let bellQueue = [];

  const radio = new Audio();
  radio.preload = 'none';
  let stationIndex = Math.max(0, STATIONS.findIndex((s) => s.id === readStore(STATION_KEY, 'rum')));
  let radioOn = false;
  let radioState = 'off';
  let volume = Math.min(1, Math.max(0, Number(readStore(VOLUME_KEY, '0.6')) || 0.6));
  let speech = false;
  radio.volume = volume;

  const emitRadio = () => onRadioChange({ on: radioOn, state: radioState, station: STATIONS[stationIndex], volume });
  radio.addEventListener('playing', () => { radioState = 'playing'; emitRadio(); });
  radio.addEventListener('waiting', () => { if (radioOn) { radioState = 'tuning'; emitRadio(); } });
  radio.addEventListener('error', () => {
    if (!radioOn) return;
    radioState = 'error';
    emitRadio();
  });

  const sfxLevel = () => (sfxMuted ? 0 : SFX_LEVEL * (speech ? UNDER_SPEECH.sfx : 1));

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    sfx = ctx.createGain();
    sfx.gain.value = sfxLevel();
    sfx.connect(ctx.destination);
    white = noiseBuffer(ctx, 2, false);
    pink = noiseBuffer(ctx, 4, true);
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
    if (running && !ambience) startAmbience();
  }

  function burst({ at = 0, dur = 0.06, gain = 0.3, type = 'bandpass', freq = 1500, q = 1, buffer = white, attack = 0.003 }) {
    if (!ctx || sfxMuted) return;
    const t0 = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(sfx);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.05);
  }

  function tone({ at = 0, f0, f1 = f0, dur, gain = 0.2, type = 'sine', attack = 0.005, out = sfx }) {
    if (!ctx || sfxMuted) return;
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function footstep(run = false) {
    const v = 0.85 + Math.random() * 0.3;
    burst({ dur: run ? 0.07 : 0.09, gain: (run ? 0.22 : 0.14) * v, freq: 1100 + Math.random() * 900, q: 0.9 });
    burst({ dur: 0.05, gain: 0.06 * v, type: 'highpass', freq: 4200, q: 0.5, at: 0.008 });
    tone({ f0: 140 * v, f1: 70, dur: 0.07, gain: (run ? 0.14 : 0.08) * v });
  }

  function jump(onBoard) {
    if (onBoard) {
      burst({ dur: 0.035, gain: 0.5, type: 'highpass', freq: 2600, q: 0.7 });
      tone({ f0: 520, f1: 300, dur: 0.06, gain: 0.25, type: 'triangle' });
    } else {
      burst({ dur: 0.18, gain: 0.08, type: 'bandpass', freq: 700, q: 0.6, attack: 0.04 });
    }
  }

  function land(onBoard, hard = 1) {
    const h = Math.min(1.4, 0.5 + hard);
    if (onBoard) {
      tone({ f0: 180, f1: 60, dur: 0.12, gain: 0.3 * h });
      burst({ dur: 0.06, gain: 0.35 * h, freq: 1800, q: 1.2 });
      burst({ dur: 0.05, gain: 0.25 * h, freq: 3400, q: 2, at: 0.03 });
    } else {
      tone({ f0: 120, f1: 50, dur: 0.1, gain: 0.2 * h });
      burst({ dur: 0.08, gain: 0.16 * h, freq: 900, q: 0.8 });
    }
  }

  function voiced({ at = 0, f, dur, gain, formant, type = 'sawtooth' }) {
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f[0], t0);
    f.slice(1).forEach((v, i) => osc.frequency.linearRampToValueAtTime(v, t0 + (dur * (i + 1)) / (f.length - 1)));
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = formant;
    band.Q.value = 2.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.06, dur / 4));
    g.gain.setValueAtTime(gain, t0 + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(band).connect(g).connect(sfx);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function purr(at, dur) {
    const t0 = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = pink;
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 24;
    const depth = ctx.createGain();
    depth.gain.value = 0.22;
    lfo.connect(depth).connect(g.gain);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(1, t0 + 0.2);
    env.gain.setValueAtTime(1, t0 + dur - 0.3);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(low).connect(g).connect(env).connect(sfx);
    src.start(t0);
    lfo.start(t0);
    src.stop(t0 + dur + 0.05);
    lfo.stop(t0 + dur + 0.05);
  }

  function animal(species) {
    if (!ctx || sfxMuted) return;
    if (species === 'cat') {
      const p = 0.9 + Math.random() * 0.25;
      voiced({ f: [520 * p, 820 * p, 700 * p, 460 * p], dur: 0.62, gain: 0.32, formant: 1300 });
      purr(0.55, 1.6);
    } else {
      const p = 0.85 + Math.random() * 0.3;
      for (const at of [0, 0.24]) {
        voiced({ at, f: [330 * p, 420 * p, 210 * p], dur: 0.14, gain: 0.45, formant: 900, type: 'square' });
        burst({ at, dur: 0.08, gain: 0.2, freq: 1200, q: 1.2 });
      }
    }
  }

  function startRoll() {
    if (!ctx || roll) return;
    const src = ctx.createBufferSource();
    src.buffer = white;
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 400;
    const band = ctx.createBiquadFilter();
    band.type = 'peaking';
    band.frequency.value = 180;
    band.gain.value = 9;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(low).connect(band).connect(g).connect(sfx);
    src.start();
    roll = { src, low, g, grit: 0 };
  }

  function stopRoll() {
    if (!roll) return;
    const r = roll;
    roll = null;
    r.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    r.src.stop(ctx.currentTime + 0.3);
    r.motor?.out.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    r.motor?.motor.stop(ctx.currentTime + 0.3);
  }

  function ring() {
    if (!ctx || sfxMuted) return;
    for (const at of [0, 0.16]) {
      tone({ at, f0: 2100, dur: 0.5, gain: 0.07 });
      tone({ at, f0: 3370, dur: 0.35, gain: 0.04 });
    }
  }

  function startMotor() {
    const out = ctx.createGain(), motor = ctx.createOscillator();
    out.gain.value = 0;
    motor.type = 'triangle';
    motor.connect(out).connect(sfx);
    motor.start();
    roll.motor = { out, motor };
  }

  function rolling(speedMs, airborne, dt, sound = 'board', pedalling = true) {
    if (!ctx) return;
    if (!roll) startRoll();
    const s = Math.min(1, Math.abs(speedMs) / 9);
    const t = ctx.currentTime;
    roll.g.gain.setTargetAtTime(airborne ? 0 : s * ROLL_GAIN[sound], t, 0.06);
    roll.low.frequency.setTargetAtTime(250 + s * 1400, t, 0.08);
    if (sound === 'scooter') {
      if (!roll.motor) startMotor();
      roll.motor.out.gain.setTargetAtTime(pedalling ? 0.02 + s * 0.03 : s * 0.015, t, 0.1);
      roll.motor.motor.frequency.setTargetAtTime(110 + s * 420, t, 0.08);
      return;
    }
    if (airborne || s < 0.05) return;
    if (sound === 'bicycle') {
      roll.grit -= pedalling ? 0 : dt * (4 + s * 22);
      if (roll.grit <= 0) {
        roll.grit = 1;
        burst({ dur: 0.008, gain: 0.05, freq: 4200, q: 5 });
      }
      return;
    }
    roll.grit -= dt * (4 + s * 26);
    if (roll.grit <= 0) {
      roll.grit = 0.6 + Math.random() * 0.8;
      burst({ dur: 0.025, gain: 0.05 + s * 0.09, freq: 2200 + Math.random() * 1500, q: 3 });
    }
  }

  function startAmbience() {
    if (!ctx || ambience) return;
    const src = ctx.createBufferSource();
    src.buffer = pink;
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(0.09, ctx.currentTime, 1.2);
    src.connect(low).connect(g).connect(sfx);
    src.start();
    ambience = { src, g };
  }

  function stopAmbience() {
    if (!ambience) return;
    const a = ambience;
    ambience = null;
    a.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    a.src.stop(ctx.currentTime + 1.5);
  }

  function bird() {
    const base = 2600 + Math.random() * 1800;
    const notes = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < notes; i++) {
      const f = base * (0.9 + Math.random() * 0.25);
      tone({ at: i * (0.09 + Math.random() * 0.05), f0: f, f1: f * (Math.random() < 0.5 ? 1.25 : 0.8), dur: 0.07, gain: 0.025, attack: 0.01 });
    }
  }

  function bell(at) {
    const fundamental = 196;
    for (const [ratio, gain, dur] of [[0.5, 0.05, 4.5], [1, 0.07, 3.6], [1.19, 0.035, 2.8], [1.5, 0.03, 2.4], [2, 0.03, 2], [2.66, 0.018, 1.4]]) {
      tone({ at, f0: fundamental * ratio, dur, gain, attack: 0.008 });
    }
  }

  let organ = null;
  const BEAT = 0.36;
  const midi = (n) => 440 * 2 ** ((n - 69) / 12);

  function organNote(n, at, dur, gain, bright) {
    if (!n) return;
    const f = midi(n);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.015);
    g.gain.setValueAtTime(gain * 0.8, at + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(organ.out);
    for (const [ratio, type, level] of bright ? [[1, 'square', 0.35], [2, 'sine', 0.5], [4, 'sine', 0.18]] : [[1, 'triangle', 0.9], [2, 'sine', 0.25]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f * ratio;
      const lv = ctx.createGain();
      lv.gain.value = level;
      osc.connect(lv).connect(g);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    }
  }

  function bellNote(n, at) {
    if (!n) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.12, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    g.connect(organ.out);
    const osc = ctx.createOscillator();
    osc.frequency.value = midi(n + 12);
    osc.connect(g);
    osc.start(at);
    osc.stop(at + 1);
  }

  function scheduleOrgan() {
    if (!organ) return;
    const ahead = ctx.currentTime + 0.4;
    while (organ.next < ahead) {
      const beat = organ.beat % WALTZ.length;
      const bar = Math.floor(beat / 3);
      const inBar = beat % 3;
      const chord = WALTZ_CHORDS[bar % WALTZ_CHORDS.length];
      const at = organ.next;
      if (inBar === 0) organNote(chord[0] - 24, at, BEAT * 0.9, 0.3, false);
      else for (const c of chord.slice(1)) organNote(c - 12, at, BEAT * 0.5, 0.09, false);
      const m = WALTZ[beat];
      if (m) {
        let len = 1;
        while (beat + len < WALTZ.length && WALTZ[beat + len] === 0 && len < 3) len++;
        organNote(m, at, BEAT * len * 0.95, 0.16, true);
        if (inBar === 0) bellNote(m, at);
      }
      organ.beat++;
      organ.next += BEAT;
    }
  }

  function setOrgan(level) {
    if (!ctx || sfxMuted) level = 0;
    if (level <= 0.001) {
      if (!organ) return;
      const o = organ;
      organ = null;
      clearInterval(o.timer);
      o.out.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
      setTimeout(() => o.out.disconnect(), 2500);
      return;
    }
    if (!organ) {
      const out = ctx.createGain();
      out.gain.value = 0;
      out.connect(sfx);
      organ = { out, beat: 0, next: ctx.currentTime + 0.1, timer: setInterval(scheduleOrgan, 100) };
    }
    organ.out.gain.setTargetAtTime(level, ctx.currentTime, 0.4);
  }

  function tick(dt) {
    if (!ctx || !running || sfxMuted) return;
    birdTimer -= dt;
    if (birdTimer <= 0) {
      birdTimer = 5 + Math.random() * 12;
      bird();
    }
    const now = lisbonNow();
    const hour = now.getHours();
    if (now.getMinutes() === 0 && tolledHour !== hour && bellQueue.length === 0) {
      tolledHour = hour;
      const count = hour % 12 || 12;
      for (let i = 0; i < count; i++) bellQueue.push(i * 2.4);
    }
    if (bellQueue.length) {
      for (const at of bellQueue) bell(at);
      bellQueue = [];
    }
  }

  function start() {
    running = true;
    birdTimer = 2;
    tolledHour = lisbonNow().getHours();
    if (ctx) startAmbience();
  }

  function stop() {
    running = false;
    setOrgan(0);
    stopRoll();
    stopAmbience();
  }

  function tune() {
    const s = STATIONS[stationIndex];
    radioState = 'tuning';
    emitRadio();
    burst({ dur: 0.35, gain: 0.06, type: 'bandpass', freq: 2500, q: 0.4, attack: 0.02 });
    radio.src = s.url;
    const p = radio.play();
    if (p) p.catch(() => {
      if (!radioOn) return;
      radioState = 'error';
      emitRadio();
    });
  }

  function setRadio(on) {
    radioOn = !!on;
    if (radioOn) {
      unlock();
      tune();
    } else {
      radio.pause();
      radio.removeAttribute('src');
      radio.load();
      radioState = 'off';
      emitRadio();
    }
  }

  function station(step) {
    stationIndex = (stationIndex + step + STATIONS.length) % STATIONS.length;
    writeStore(STATION_KEY, STATIONS[stationIndex].id);
    if (radioOn) tune();
    else emitRadio();
  }

  function setVolume(v) {
    volume = Math.min(1, Math.max(0, v));
    radio.volume = volume * (speech ? UNDER_SPEECH.radio : 1);
    writeStore(VOLUME_KEY, volume.toFixed(2));
    emitRadio();
  }

  function setSfxMuted(v) {
    sfxMuted = !!v;
    writeStore(SFX_KEY, sfxMuted ? '1' : '0');
    if (sfx) sfx.gain.setTargetAtTime(sfxLevel(), ctx.currentTime, 0.05);
    if (sfxMuted) {
      stopRoll();
      setOrgan(0);
    }
  }

  function setSpeech(on) {
    speech = on;
    radio.volume = volume * (speech ? UNDER_SPEECH.radio : 1);
    if (sfx) sfx.gain.setTargetAtTime(sfxLevel(), ctx.currentTime, 0.15);
  }

  return {
    unlock,
    start,
    stop,
    tick,
    footstep,
    jump,
    land,
    rolling,
    ring,
    stopRoll,
    setOrgan,
    animal,
    get organ() { return organ ? organ.out.gain.value : 0; },
    setRadio,
    toggleRadio: () => setRadio(!radioOn),
    nextStation: () => station(1),
    prevStation: () => station(-1),
    setVolume,
    setSfxMuted,
    setSpeech,
    get sfxMuted() { return sfxMuted; },
    get radio() { return { on: radioOn, state: radioState, station: STATIONS[stationIndex], volume, heard: radio.volume, paused: radio.paused }; },
    get context() { return ctx; },
    get out() { return sfx; },
  };
}
