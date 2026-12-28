const BELL = [[0.5, 0.5, 5], [1, 1, 4.2], [1.19, 0.55, 3], [1.5, 0.4, 2.4], [2, 0.5, 2], [2.52, 0.22, 1.3], [3.01, 0.16, 0.9]];
const BELL_HZ = 196;
const BELL_GAIN = 0.2;
const HAND_BELL = [[1, 1, 1.4], [2.02, 0.6, 0.9], [2.76, 0.4, 0.6], [5.4, 0.2, 0.25]];
const HAND_BELL_HZ = 740;
const HAND_BELL_GAIN = 0.12;
const CRACKLES = 9;

export function createMidnightSound(outlet) {
  let noise = null;
  const open = () => {
    const { context, out, muted } = outlet();
    return context && out && !muted && context.state === 'running' ? { context, out } : null;
  };
  function noiseOf(context) {
    if (noise?.sampleRate === context.sampleRate) return noise;
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return noise;
  }
  function tone({ context, out }, hz, to, start, long, loud, type = 'sine') {
    const voice = context.createOscillator(), gain = context.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(hz, start);
    voice.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + long);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
    voice.connect(gain).connect(out);
    voice.start(start);
    voice.stop(start + long + 0.05);
  }
  function hiss({ context, out }, hz, start, long, loud, type = 'lowpass') {
    const voice = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    voice.buffer = noiseOf(context);
    voice.loop = true;
    filter.type = type;
    filter.frequency.value = hz;
    gain.gain.setValueAtTime(loud, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
    voice.connect(filter).connect(gain).connect(out);
    voice.start(start, Math.random() * 0.8);
    voice.stop(start + long + 0.05);
  }
  const play = (sound) => {
    const kit = open();
    if (kit) sound(kit, kit.context.currentTime + 0.01);
  };
  return {
    bell: (loud = 1) => play((kit, now) => BELL.forEach(([part, share, long]) => tone(kit, BELL_HZ * part, BELL_HZ * part * 0.998, now, long, share * loud * BELL_GAIN))),
    handBell: (loud) => play((kit, now) => HAND_BELL.forEach(([part, share, long]) => tone(kit, HAND_BELL_HZ * part, HAND_BELL_HZ * part * 0.999, now, long, Math.max(0.0002, share * loud * HAND_BELL_GAIN)))),
    tick: () => play((kit, now) => tone(kit, 880, 880, now, 0.09, 0.12, 'triangle')),
    eat: (perfect) => play((kit, now) => {
      hiss(kit, 1800, now, 0.07, 0.16, 'bandpass');
      (perfect ? [784, 1175, 1568] : [659, 784]).forEach((hz, n) => tone(kit, hz, hz * 1.01, now + 0.04 + n * 0.06, 0.24, 0.11, 'triangle'));
    }),
    cough: () => play((kit, now) => [0, 0.13].forEach((wait) => hiss(kit, 700, now + wait, 0.1, 0.22, 'bandpass'))),
    boom: (awayM, size, crackles) => play((kit, now) => {
      const at = now + awayM / 343, loud = Math.min(0.5, (size / 17) * (60 / Math.max(60, awayM)) * 0.42);
      tone(kit, 90, 34, at, 0.7, loud);
      hiss(kit, 420, at, 0.9, loud * 0.8);
      if (crackles) for (let n = 0; n < CRACKLES; n++) hiss(kit, 3600, at + 0.7 + Math.random() * 1.3, 0.04, loud * 0.22, 'highpass');
    }),
    cheer: () => play((kit, now) => [523, 659, 784, 1047, 1319].forEach((hz, n) => tone(kit, hz, hz * 1.005, now + n * 0.12, 0.6, 0.14, 'triangle'))),
  };
}
