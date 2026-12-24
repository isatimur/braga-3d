import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanSave, createStore, TUNE } from '../src/locals-core.js';
import { ROUND_BEATS, ROUNDS, SINGER, cleanSong, concertScore, givers, guestPlaces, songStage, verseAt } from '../src/locals-song.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const doc = read('data/locals.json');
const { song } = doc;
const ids = doc.people.map((p) => p.id);
const clean = (raw) => cleanSong(raw, song);

test('every neighbour but the singer gives one piece', () => {
  assert.deepEqual([...givers(song), SINGER].sort(), [...ids].sort());
  for (const { say, verse, cheer } of song.pieces) for (const line of [say, verse, cheer]) assert.ok(line.pt.length <= 90, line.pt);
});

test('the year of the student is the year of the cathedral', () => {
  const year = song.pieces.find(({ from }) => from === 'estudante').say.pt.match(/\d+/)[0];
  const se = read('data/landmarks.json').find(({ id }) => id === 'se-braga');
  assert.ok([se.year, ...se.facts_ru].join(' ').includes(year));
});

test('a broken or foreign song save reads as a song not started', () => {
  const none = { asked: false, pieces: [], title: null };
  for (const raw of [null, undefined, 7, 'x', [], { pieces: ['avo'], title: 'pum' }]) assert.deepEqual(clean(raw), none);
  assert.deepEqual(clean({ asked: true, pieces: ['bola', 'stranger', 'avo', 'avo'], title: 'other' }), { asked: true, pieces: ['avo', 'bola'], title: null });
});

test('the song goes from asked to gathered to named', () => {
  assert.equal(songStage(clean(null), song), 'new');
  assert.equal(songStage(clean({ asked: true }), song), 'gather');
  assert.equal(songStage(clean({ asked: true, pieces: givers(song).slice(1) }), song), 'gather');
  assert.equal(songStage(clean({ asked: true, pieces: givers(song) }), song), 'name');
  assert.equal(songStage(clean({ asked: true, pieces: givers(song), title: 'pum' }), song), 'named');
});

test('a save from before the song keeps the neighbours, and the song is saved beside them', () => {
  const old = JSON.stringify({ v: 1, met: { avo: 20261223 }, keepups: 4, asked: 1, told: 2, party: false });
  assert.deepEqual(cleanSave(old, ids, clean).met, { avo: 20261223 });
  const box = new Map([['braga-locals-v1', old]]);
  const store = createStore(ids, () => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }), clean);
  store.update((save) => { save.song.asked = true; });
  store.update((save) => { save.song.pieces.push('bola'); });
  assert.deepEqual(store.read().song, { asked: true, pieces: ['bola'], title: null });
  assert.equal(store.read().keepups, 4);
});

test('each title plays the whole tune three times, at its own speed and with its own rhythm', () => {
  const scores = song.titles.map((title) => concertScore(title));
  assert.equal(new Set(scores.map(({ endS }) => endS.toFixed(2))).size, song.titles.length);
  const drums = scores.map(({ events }) => events.filter(({ kind }) => kind !== 'pluck').map(({ kind }) => kind).join());
  assert.equal(new Set(drums).size, song.titles.length);
  for (const { events, endS, beatS } of scores) {
    assert.ok(endS > 14 && endS < 27, `${endS}`);
    assert.ok(Math.abs(endS - ROUNDS * ROUND_BEATS * beatS) < 1e-9);
    assert.ok(events.every(({ at }, i) => at >= (events[i - 1]?.at ?? 0) && at < endS));
    const loud = events.filter(({ kind, gain }) => kind === 'pluck' && gain === 0.5);
    assert.deepEqual(loud.map(({ midi }) => midi), Array(ROUNDS).fill(TUNE.map(([, midi]) => midi)).flat());
    assert.ok(events.every(({ kind }) => ['pluck', 'kick', 'clap', 'crunch'].includes(kind)));
  }
});

test('the second voice stays in the key of the tune', () => {
  const scale = new Set([2, 4, 6, 7, 9, 11, 1]);
  const second = concertScore(song.titles[0]).events.filter(({ gain }) => gain === 0.22);
  assert.equal(second.length, TUNE.length);
  for (const { midi } of second) assert.ok(scale.has(midi % 12), `${midi}`);
});

test('six lines are sung, one after the other, to the last beat', () => {
  assert.equal(verseAt(-1, song), null);
  const sung = Array.from({ length: ROUNDS * ROUND_BEATS }, (_, beat) => verseAt(beat, song));
  assert.deepEqual([...new Set(sung)], [...song.pieces.map(({ verse }) => verse), song.last_verse]);
  assert.equal(verseAt(ROUNDS * ROUND_BEATS, song), null);
});

test('the guests stand apart, beside and behind the singer, whatever way the singer faces', () => {
  for (const turn of [0, 1.3, -2.8]) {
    const singer = { x: 10, z: -4, turn };
    const places = guestPlaces(singer, 0.25);
    assert.deepEqual(places.map(({ id }) => id).sort(), givers(song).sort());
    for (const p of places) {
      const ahead = (p.x - singer.x) * -Math.sin(turn) + (p.z - singer.z) * -Math.cos(turn);
      assert.ok(ahead < 0, p.id);
      for (const q of [...places.filter((one) => one !== p), singer]) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.9 * 0.25, `${p.id} ${q.id}`);
    }
  }
});
