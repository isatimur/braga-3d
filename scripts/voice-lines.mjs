import { readFileSync } from 'node:fs';
import { SELLER } from '../src/castanhas-core.js';
import { CLAPS, CLAPS_TO_WIN } from '../src/locals-core.js';
import { SINGER } from '../src/locals-song.js';
import { MISSIONS, PEOPLE } from '../src/street-missions-data.js';
import { localSpeaker, missionSpeaker, spoken, wayWords } from '../src/voices-core.js';

const NUTS = 6;
const SIDES = ['ahead', 'right', 'behind', 'left'];
const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const upTo = (n, from = 0) => Array.from({ length: n - from }, (_, k) => k + from);

const PLAY_LINES = {
  clap: ({ win, again }) => [
    ...upTo(CLAPS + 1, CLAPS_TO_WIN).map((n) => spoken(win, { n, total: CLAPS })),
    ...upTo(CLAPS_TO_WIN).map((n) => spoken(again, { n, total: CLAPS })),
  ],
  proverb: ({ thanks, proverbs }) => [spoken(thanks), ...proverbs.map(({ say }) => say)],
  cone: ({ gift, eaten, done }) => [spoken(gift), ...upTo(NUTS, 1).map((n) => spoken(eaten, { n })), spoken(done)],
  quiz: ({ questions, right, wrong }) => [
    ...questions.map(({ ask }) => spoken(ask)), spoken(right),
    ...questions.map(({ choices, answer }) => spoken(wrong, { answer: choices[answer] })),
  ],
  way: (play, ui) => [spoken(play.where), ...play.places.map(({ gossip }) => spoken(gossip)), ...SIDES.map((side) => wayWords(play, ui[side]))],
  keepups: ({ win, again }) => [spoken(win), spoken(again)],
};

function songLines({ ask, wait, name, pieces, titles }) {
  const says = (id, line) => ({ speaker: localSpeaker(id), text: spoken(line) });
  return [
    ...[ask, wait, name, ...titles.flatMap(({ reply, after }) => [reply, after])].map((line) => says(SINGER, line)),
    ...pieces.flatMap(({ from, say, cheer }) => [says(from, say), says(from, cheer)]),
  ];
}

function runLines({ send, thanks }) {
  return [[SELLER, send], ...Object.entries(thanks)].map(([id, line]) => ({ speaker: localSpeaker(id), text: spoken(line) }));
}

function localLines({ people, ui, song, run }) {
  return [...songLines(song), ...runLines(run), ...people.flatMap(({ id, hail, lines, play }) => [spoken(hail), ...lines.map((line) => spoken(line)), ...PLAY_LINES[play.kind](play, ui)]
    .map((text) => ({ speaker: localSpeaker(id), text })))];
}

function missionLines({ mission, errand }) {
  const says = (id, line) => ({ speaker: missionSpeaker(id), text: spoken(line) });
  return [
    ...PEOPLE.map(({ id, line }) => says(id, line)),
    ...[...MISSIONS, mission].flatMap(({ giver, stops, ask, done }) => [says(giver, ask), says(stops.at(-1), done)]),
    ...[...errand.greet.map(({ line }) => line), ...errand.choices.map(({ reply }) => reply), errand.farewell.line].map((line) => says(errand.speaker, line)),
  ];
}

export function voiceLines() {
  const lines = [...localLines(read('data/locals.json')), ...missionLines(read('data/learn.json'))];
  return [...new Map(lines.map((line) => [`${line.speaker}|${line.text}`, line])).values()];
}
