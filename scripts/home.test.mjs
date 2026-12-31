import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FULL_MARKS, greeting, lisbonHour, MARKS, needsWholeCity, NEW_WORDS, opensHome, progressOf, readLast, saveLast, skyAt, skyLayers, skyName, SKIES, startAddress, STARTS, STREET_MARKS, sunHours, wordRound,
} from '../src/home/home-core.js';
import { CITY_GAMES, describeGames, FESTIVE_GAME, GAME_ICONS, PARK_GAMES } from '../src/game-list.js';
import { createProjection, S } from '../src/geo.js';
import { RING_ROUTE } from '../src/ring-run-core.js';
import { createZone } from '../src/rodovia-core.js';
import { ARRIVAL } from '../src/rodovia-play-core.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const city = JSON.parse(read('cities/braga.json'));
const phoneAt = (over = {}) => opensHome({ pathname: '/', search: '', hash: '', phone: true, embedded: false, ...over });
const box = (entries = {}) => {
  const kept = { ...entries };
  return { getItem: (key) => kept[key] ?? null, setItem: (key, value) => { kept[key] = String(value); } };
};

test('a phone at the plain address meets the home screen', () => {
  assert.equal(phoneAt(), true);
  assert.equal(phoneAt({ pathname: '/index.html' }), true);
  assert.equal(phoneAt({ search: '?lang=pt&utm_source=card' }), true);
});

test('a shared link, a wide screen, an embed and another city go straight to the 3D city', () => {
  assert.equal(phoneAt({ hash: '#walk' }), false);
  assert.equal(phoneAt({ hash: '#poi=se-braga' }), false);
  assert.equal(phoneAt({ search: '?view=city' }), false);
  assert.equal(phoneAt({ search: '?kiosk=1' }), false);
  assert.equal(phoneAt({ pathname: '/play' }), false);
  assert.equal(phoneAt({ phone: false }), false);
  assert.equal(phoneAt({ embedded: true }), false);
  assert.equal(phoneAt({ city: 'porto' }), false);
});

test('every start address skips the home screen, so Back and a reload differ', () => {
  for (const start of [{ kind: 'map' }, { kind: 'walk' }, ...[...PARK_GAMES, ...CITY_GAMES].map((game) => ({ kind: 'play', game }))]) {
    const url = new URL(startAddress(start), 'https://braga-3d.com/');
    assert.equal(phoneAt({ pathname: url.pathname, search: url.search, hash: url.hash }), false, JSON.stringify(start));
  }
  assert.equal(startAddress({ kind: 'map', sky: 'night' }), '?view=city#time=night');
  assert.equal(startAddress({ kind: 'play', game: 'azulejo' }), '?view=city#game');
  assert.equal(startAddress({ kind: 'play', game: 'history' }), '?view=city#quest');
  assert.equal(startAddress({ kind: 'walk', sky: 'sunset' }), '?view=city#walk&time=sunset');
});

test('campaign tags travel into the city, and nothing else does', () => {
  assert.equal(startAddress({ kind: 'walk', search: '?utm_source=card&lang=pt&utm_medium=print' }), '?view=city&utm_source=card&utm_medium=print#walk');
});

test('the sun rises and sets in Braga within a quarter of an hour of the almanac', () => {
  const near = (got, want) => assert.ok(Math.abs(got - want) < 0.25, `${got} is not near ${want}`);
  const winter = sunHours(new Date('2026-12-21T12:00:00Z'));
  near(winter.rise, 7.95);
  near(winter.set, 17.1);
  const summer = sunHours(new Date('2026-06-21T12:00:00Z'));
  near(summer.rise, 6.05);
  near(summer.set, 21.15);
});

test('the sky follows the clock, in winter and in summer', () => {
  const at = (iso) => {
    const date = new Date(iso);
    return skyName(skyAt(lisbonHour(date), sunHours(date)));
  };
  assert.equal(at('2026-12-31T08:30:00Z'), 'morning');
  assert.equal(at('2026-12-31T12:45:00Z'), 'day');
  assert.equal(at('2026-12-31T16:50:00Z'), 'sunset');
  assert.equal(at('2026-12-31T19:00:00Z'), 'night');
  assert.equal(at('2026-12-31T03:00:00Z'), 'night');
  assert.equal(at('2026-06-21T19:30:00Z'), 'sunset');
  assert.equal(at('2026-06-21T22:30:00Z'), 'night');
});

test('one picture always covers the screen while the sun moves', () => {
  assert.deepEqual(skyLayers(0), [1, 0, 0, 0]);
  assert.deepEqual(skyLayers(1), [1, 1, 1, 1]);
  assert.deepEqual(skyLayers(0.5), [1, 1, 0.5, 0]);
  for (let at = 0; at <= 1; at += 0.05) assert.equal(skyLayers(at)[0], 1);
});

test('the greeting turns at noon and at eight in the evening', () => {
  assert.equal(greeting(8), 'Доброе утро, Брага');
  assert.equal(greeting(12), 'Добрый день, Брага');
  assert.equal(greeting(20), 'Добрый вечер, Брага');
  assert.equal(greeting(2), 'Добрый вечер, Брага');
});

test('the last choice comes back, and a damaged one does not', () => {
  const storage = box();
  assert.equal(readLast(storage), null);
  saveLast(storage, { kind: 'play', game: 'skate' });
  assert.deepEqual(readLast(storage), { kind: 'play', game: 'skate' });
  saveLast(storage, { kind: 'play', game: FESTIVE_GAME });
  assert.deepEqual(readLast(storage), { kind: 'play', game: FESTIVE_GAME });
  saveLast(storage, { kind: 'walk', game: null });
  assert.deepEqual(readLast(storage), { kind: 'walk' });
  assert.equal(readLast(box({ 'braga-home-last': '{oops' })), null);
  assert.equal(readLast(box({ 'braga-home-last': '{"kind":"play","game":"gone"}' })), null);
  assert.equal(saveLast({ setItem() { throw new Error('full'); } }, { kind: 'map' }), false);
});

test('a word round takes the due words first and then five new ones', () => {
  const all = Array.from({ length: 30 }, (_, i) => `p:${i}`);
  const first = wordRound({ due: [], known: new Set(), all });
  assert.equal(first.length, NEW_WORDS);
  assert.ok(first.every(({ fresh }) => fresh));
  const next = wordRound({ due: ['p:3'], known: new Set(all.slice(0, 5)), all });
  assert.deepEqual(next[0], { key: 'p:3', fresh: false });
  assert.equal(next[1].key, 'p:5');
  assert.deepEqual(wordRound({ due: [], known: new Set(all), all }), []);
  assert.deepEqual(wordRound({ due: [], known: new Set(all.slice(0, 5)), all, addedToday: 5 }), []);
  assert.equal(wordRound({ due: [], known: new Set(all.slice(0, 2)), all, addedToday: 2 }).length, 3);
});

test('the bar grows with the start of the city and ends full', () => {
  const all = (names) => Object.fromEntries(names.map((name) => [name, 1]));
  assert.equal(progressOf(undefined, { kind: 'map' }), 0);
  assert.equal(progressOf({ data: 1 }, { kind: 'map' }), 1 / MARKS.length);
  assert.equal(progressOf(all(MARKS), { kind: 'map' }), 1);
  assert.equal(progressOf(all(MARKS), { kind: 'play', game: 'climb' }), 1);
  assert.ok(progressOf(all(MARKS), { kind: 'walk' }) < 1);
  assert.equal(progressOf(all(STREET_MARKS), { kind: 'walk' }), 1);
  assert.ok(progressOf(all(MARKS), { kind: 'play', game: 'history' }) < 1);
  assert.equal(progressOf(all(FULL_MARKS), { kind: 'play', game: 'history' }), 1);
  const main = read('src/main.js');
  for (const name of new Set([...FULL_MARKS, ...STREET_MARKS])) assert.ok(main.includes(`mark('${name}')`) || main.includes(`timing.${name} =`), name);
});

const LAT_M = 111320;
const apartM = ([lat, lon], [toLat, toLon]) => Math.hypot((lat - toLat) * LAT_M, (lon - toLon) * LAT_M * Math.cos((lat * Math.PI) / 180));
const placeOf = (game) => STARTS[game].walk.split(',').map(Number);

test('every game that starts at its own place starts where the game is', () => {
  const { origin, bbox } = JSON.parse(read('data/roads.json'));
  const { project } = createProjection(origin, bbox);
  const arrival = createZone(project, S).toWorld(...ARRIVAL);
  for (const game of PARK_GAMES) {
    const [lat, lon] = placeOf(game);
    const at = project(lat, lon);
    assert.ok(Math.hypot(at.x - arrival.x, at.z - arrival.z) < 15 * S, game);
  }
  assert.ok(apartM(placeOf('aneis'), RING_ROUTE[0]) < 60);
  const { centre } = city.locals;
  for (const game of ['castanhas', 'neighbours']) assert.ok(apartM(placeOf(game), centre) < 60, game);
  for (const game of [...CITY_GAMES, FESTIVE_GAME]) assert.equal(needsWholeCity({ kind: 'play', game }), !STARTS[game], game);
});

test('only the starts in the old town wait for the paved street', () => {
  const reach = read('src/streetscape.js').match(/streetReach = \(lite\) => \(lite \? (\d+) : (\d+)\)/).map(Number);
  const waits = Object.keys(STARTS).filter((id) => STARTS[id].street).sort();
  assert.deepEqual(waits, ['aneis', 'castanhas', 'neighbours', 'walk']);
  for (const id of waits.filter((name) => STARTS[name].walk)) assert.ok(apartM(placeOf(id), city.ms_centre) * S < reach[1], id);
  for (const id of PARK_GAMES) assert.ok(apartM(placeOf(id), city.ms_centre) * S > reach[2], id);
});

test('every game on the home screen has a name, a line and an icon', () => {
  const doc = JSON.parse(read('data/rodovia.json'));
  const games = describeGames(doc, { azulejo: { en: 'Azulejo', pt: 'Azulejo', ru: 'Азулежу' }, history: { en: 'History routes', pt: 'Rotas', ru: 'Маршруты' } });
  for (const id of [...PARK_GAMES, ...CITY_GAMES, FESTIVE_GAME]) {
    for (const lang of ['pt', 'en', 'ru']) {
      assert.ok(games[id]?.name?.[lang], `${id} name ${lang}`);
      assert.ok(games[id]?.about?.[lang], `${id} about ${lang}`);
    }
    assert.ok(GAME_ICONS[id], `${id} icon`);
  }
});

test('every word of the home screen exists in Portuguese and English', () => {
  const locale = read('src/locales/ui.js');
  const sources = ['src/home/home.js', 'src/home/words.js'].map(read).join('\n');
  const words = [...sources.matchAll(/\bt\('([^']+)'\)/g)].map((match) => match[1]);
  const skies = [...sources.matchAll(/(?:morning|day|sunset|night): '([а-я]+)'/g)].map((match) => match[1]);
  assert.equal(skies.length, SKIES.length);
  assert.ok(words.length > 15);
  for (const word of new Set(['Главный экран', ...words, ...skies, ...[8, 14, 22].map(greeting)])) assert.ok(locale.includes(`'${word}': [`), word);
});

test('the home screen brings no 3D code with it', () => {
  const seen = new Set();
  const visit = (file, from) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, path] of read(file).matchAll(/^(?:import|export)\s[^;]*?from '([^']+)'/gm)) {
      assert.ok(path.startsWith('.'), `${file} (from ${from}) imports the package ${path}`);
      if (path.endsWith('.js')) visit(new URL(path, `file:///${file}`).pathname.slice(1), file);
    }
  };
  for (const file of ['src/entry.js', 'src/home/home.js']) visit(file, 'start');
  assert.ok(seen.has('src/calendar-core.js') && seen.has('src/speech.js'));
  for (const heavy of ['src/main.js', 'src/ui.js', 'src/hud.js']) assert.ok(!seen.has(heavy), heavy);
});
