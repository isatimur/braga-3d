import { BASS, BEAT_S, TUNE } from './locals-core.js';

export const SINGER = 'musica';
export const ROUND_BEATS = 12;
export const ROUNDS = 3;
export const CHEER_S = 2.8;
const MAJOR_THIRD_NOTES = [1, 6, 11];
const thirdBelow = (midi) => midi - (MAJOR_THIRD_NOTES.includes(midi % 12) ? 4 : 3);
const LINE_BEATS = 6;
const GUESTS = [
  { id: 'avo', right: -2.1, back: 0.5 },
  { id: 'vizinha', right: -0.95, back: 0.9 },
  { id: 'estudante', right: 0.95, back: 0.9 },
  { id: 'bola', right: 1.9, back: 0.3 },
  { id: 'castanhas', right: 3.2, back: 0.6 },
];

export const givers = (song) => song.pieces.map(({ from }) => from);
export const cleanSong = (raw, song) => {
  const good = raw && typeof raw === 'object' ? raw : {};
  const asked = good.asked === true;
  return {
    asked,
    pieces: asked && Array.isArray(good.pieces) ? givers(song).filter((id) => good.pieces.includes(id)) : [],
    title: asked && song.titles.some(({ id }) => id === good.title) ? good.title : null,
  };
};

export function songStage(save, song) {
  if (save.title) return 'named';
  if (!save.asked) return 'new';
  return save.pieces.length === song.pieces.length ? 'name' : 'gather';
}

export function verseAt(beat, song) {
  const verses = [...song.pieces.map(({ verse }) => verse), song.last_verse];
  return beat < 0 ? null : verses[Math.floor(beat / LINE_BEATS)] ?? null;
}

const PERCUSSION = {
  slow: [],
  even: [[1, 'crunch'], [3, 'crunch']],
  fast: [[0, 'kick'], [1, 'kick'], [2, 'clap'], [2.5, 'clap']],
};

export function concertScore({ rhythm, tempo }) {
  const beatS = BEAT_S / tempo;
  const events = [];
  const add = (beat, event) => events.push({ at: beat * beatS, ...event });
  for (let round = 0; round < ROUNDS; round++) {
    const from = round * ROUND_BEATS;
    for (const [beat, midi] of TUNE) {
      add(from + beat, { kind: 'pluck', midi, seconds: 0.42 / tempo, gain: 0.5 });
      if (round === ROUNDS - 1) add(from + beat, { kind: 'pluck', midi: thirdBelow(midi), seconds: 0.42 / tempo, gain: 0.22 });
    }
    BASS.forEach((midi, beat) => add(from + beat, { kind: 'pluck', midi, seconds: 0.6 / tempo, gain: 0.4 }));
    if (round > 0) for (let bar = 0; bar < ROUND_BEATS; bar += 4) for (const [beat, kind] of PERCUSSION[rhythm]) add(from + bar + beat, { kind });
  }
  events.sort((a, b) => a.at - b.at);
  return { beatS, events, endS: ROUNDS * ROUND_BEATS * beatS };
}

export function guestPlaces(singer, metre) {
  const cos = Math.cos(singer.turn), sin = Math.sin(singer.turn);
  return GUESTS.map(({ id, right, back }) => ({
    id,
    x: singer.x + (right * cos + back * sin) * metre,
    z: singer.z + (back * cos - right * sin) * metre,
  }));
}
