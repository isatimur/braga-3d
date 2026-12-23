import * as THREE from 'three';
import { beam } from './beam.js';
import { assetUrl } from './data.js';
import { lisbonDay } from './festas-core.js';
import { createGameAudio } from './game-audio.js';
import { language, t } from './i18n.js';
import { netFetch } from './net-adapt.js';
import { climbGame, penaltyGame } from './rodovia-games.js';
import { starCount } from './crux-core.js';
import { createCruxWall, cruxGame, ROUTE_COLORS } from './crux-game.js';
import { bridgeAt, CRUX_ROUTES, holdLinks, newGifts, PENALTY_GOAL, PENALTY_SPOT, readHolds, SKATE_CENTRE, SKATE_SPOT, TOWER, walkIntoPark } from './rodovia-play-core.js';
import { createSkateTrail } from './skate-trail.js';
import { onVoices, pickVoice, speak } from './speech.js';
import { starsFor, STATIONS, WORKOUTS } from './workout-core.js';
import './rodovia-play.css';

const GAME_NEAR_M = 4.5;
const CRUX_NEAR_M = 1.6;
const WORKOUT_NEAR_M = 2;
const WORKOUT_COLOR = 0xff5d8f;
const WORD_NEAR_M = 3;
const BEAM_FAR_M = 170;
const BEAM_CLEAR_M = 22;
const WORD_BEAMS = 2;
const TICK_S = 0.2;
const SPOTS = {
  climb: { at: [-212, 203], color: 0xff8a3d, look: TOWER, make: climbGame },
  skate: { at: SKATE_SPOT, look: SKATE_CENTRE, color: 0xffc531, make: async (ctx) => (await import('./skate-game.js')).skateGame({ ...ctx, home: SKATE_SPOT }) },
  penalty: { at: PENALTY_SPOT, look: [PENALTY_GOAL.x, PENALTY_GOAL.z], color: 0x5dff9b, make: penaltyGame },
};
const WORD_COLOR = 0x5cc8ff;

export async function createRodoviaPlay({ scene, camera, dom, zone, layout, walk, hud, doc, mark, store, tell = () => {}, now, onWords = () => {}, link = null, night = () => 0 }) {
  const parkFile = async (name) => {
    const response = await netFetch(assetUrl(`assets/rodovia/${name}`));
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    return response.json();
  };
  const [holdRows, routes] = await Promise.all([parkFile('holds.json'), parkFile('crux.json').catch((e) => {
    console.warn('[braga] climbing routes off', e);
    return [];
  })]);
  const liveClimb = link && (await import('./rodovia-live.js'));
  const holds = readHolds(holdRows);
  const links = holdLinks(holds);
  const S = zone.S;
  const world = ({ x, y = 0, z }) => {
    const w = zone.toWorld(x, z);
    return new THREE.Vector3(w.x, zone.floorY(x, z) + y * S, w.z);
  };
  const text = (line, vars = {}) => (line[language] ?? line.en).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  const today = () => lisbonDay(now()).ymd;
  const sound = createGameAudio();
  const save = store.read();
  let voice = null;
  const offVoices = onVoices((voices) => { voice = pickVoice(voices, 'pt-PT'); });

  const group = new THREE.Group();
  group.name = 'rodovia-play';
  scene.add(group);
  const wall = createCruxWall(group, routes, world, S);
  const column = (color, radius, height) => {
    const b = beam(color, radius, height);
    b.visible = false;
    group.add(b);
    return b;
  };
  const cruxSpots = routes.map((route, level) => [`crux-${CRUX_ROUTES[level]}`, {
    at: route.foot, look: TOWER, color: ROUTE_COLORS[level], near: CRUX_NEAR_M, wide: 0.4, high: 3.2, lines: 'crux', route: CRUX_ROUTES[level], level,
    best: () => save.crux[level], keepResult: cruxResult,
    make: (ctx) => cruxGame(ctx, { level, route, wall }),
  }]);
  const workoutSpots = (doc.games.workout ? STATIONS : []).map((station, level) => [`workout-${WORKOUTS[level]}`, {
    at: station.foot, look: station.look, color: WORKOUT_COLOR, near: WORKOUT_NEAR_M, wide: 0.4, high: 3.2, lines: 'workout', route: WORKOUTS[level], level,
    best: () => (save.workout[level] === null ? null : { stars: starsFor(save.workout[level]) }), keepResult: workoutResult,
    make: async (ctx) => (await import('./workout-game.js')).workoutGame(ctx, { level }),
  }]);
  const spots = Object.fromEntries([...Object.entries(SPOTS), ...cruxSpots, ...workoutSpots]);
  const linesOf = (id) => doc.games[spots[id].lines ?? id];
  const starsText = (n) => '★'.repeat(n).padEnd(3, '☆');
  const bestOf = (id) => (spots[id].best ? spots[id].best() : save.best[id]);
  const nameOf = (id) => {
    const { route } = spots[id];
    if (!route) return text(linesOf(id).name);
    const best = bestOf(id);
    return `${text(linesOf(id).routes[route])}${best ? ` ${starsText(best.stars)}` : ''}`;
  };
  const gameBeams = Object.entries(spots).map(([id, spot]) => {
    const b = column(spot.color, spot.wide ?? 1.1, spot.high ?? 16);
    b.position.copy(world({ x: spot.at[0], z: spot.at[1] }));
    return { id, b, at: spot.at, near: spot.near ?? GAME_NEAR_M };
  });
  const wordBeams = Array.from({ length: WORD_BEAMS }, () => column(WORD_COLOR, 0.35, 6));
  const trail = createSkateTrail(group, world);
  if (save.line?.ymd === today()) trail.show(save.line.trail);

  const live = liveClimb && liveClimb.createLiveClimb({
    link, scene, holds, world, night, whereAmI: () => game?.where?.(),
    onInvite: (name) => { if (nearPark()) hud.say(text(doc.live.open, { name }), { priority: 3, ms: 6000 }); },
    onTop: (name, seconds, own) => {
      if (own || !nearPark()) return;
      sound.medal('gold');
      hud.say(text(doc.live.top, { name, time: seconds.toFixed(1) }), { priority: 1, ms: 3500 });
    },
    onLost: () => hud.say(text(doc.live.lost), { priority: 1, ms: 3500 }),
  });
  const nearPark = () => walk.active && zone.contains(walk.position.x, walk.position.z);

  let game = null, gameId = null, gameDay = today(), starting = false, clock = 0, tick = 0, welcomed = false;
  const here = () => zone.toPark(walk.position.x, walk.position.z);
  const farM = ([x, z], p) => Math.hypot(x - p.x, z - p.z);

  function celebrate(ids) {
    for (const id of ids) {
      const gift = doc.gifts.find((g) => g.id === id);
      hud.say(text(doc.ui.gift, { name: gift.word.pt }), { priority: 3, ms: 4200 });
    }
    if (ids.length) {
      sound.complete();
      onWords();
    }
  }
  function keep(won = null) {
    const fresh = newGifts(save, doc, won, today());
    store.write(save);
    celebrate(fresh);
  }

  const showPlaying = (on) => hud.slot('br').parentElement.classList.toggle('is-playing', on);
  const offButton = document.createElement('button');
  offButton.type = 'button';
  offButton.className = 'rp-off';
  offButton.addEventListener('click', () => walk.letGo());
  const helpFor = (lines) => (hud.input === 'pad' && lines.helpPad) || (hud.input === 'keys' && lines.helpKeys) || lines.help;
  function showControls() {
    if (!game) return;
    const lines = linesOf(gameId), off = text(lines.off ?? doc.ui.stop);
    const key = { pad: hud.marks?.off, keys: 'Q' }[hud.input];
    offButton.textContent = key ? `${key} · ${off}` : off;
    hud.objective.set({ id: 'rodovia', kind: 'mission', text: text(helpFor(lines), hud.marks ?? {}), order: -1 });
  }
  const offInput = hud.onInput(showControls);
  function clearHud() {
    offButton.remove();
    hud.action.clear('rodovia-act');
    hud.objective.clear('rodovia');
    hud.status('rodovia', null);
  }
  function stop() {
    if (!game) return;
    const old = game;
    game = null;
    gameId = null;
    showPlaying(false);
    clearHud();
    old.dispose();
  }
  function leave() {
    const out = game?.exit?.();
    stop();
    return out;
  }
  function end() {
    if (walk.seated) walk.standUp();
    else stop();
  }
  const rankLine = ({ place, total }) => (place === 1 ? text(doc.live.first) : text(doc.live.place, { n: place, total }));
  function keepLine({ points, trail: path }) {
    if (save.line?.ymd === today() && save.line.points >= points) return;
    save.line = { ymd: today(), points, trail: path };
    trail.show(path);
  }
  function result(id, { won, value = null, trail: climbed = null, rank = null, line = null }) {
    const lines = doc.games[id];
    const old = save.best[id];
    const better = value !== null && (won || id !== 'climb') && (old === null || (id === 'climb' ? value < old : value > old));
    if (better) save.best[id] = value;
    if (climbed && (save.ghost?.ymd !== gameDay || value < save.ghost.time)) save.ghost = { ymd: gameDay, time: value, trail: climbed };
    if (line) keepLine(line);
    const shown = id === 'climb' ? text(doc.ui.seconds, { n: save.best[id] }) : save.best[id];
    const small = rank?.total > 1 ? rankLine(rank) : better && old !== null ? text(doc.ui.record) : save.best[id] === null ? '' : text(doc.ui.best, { n: shown });
    hud.banner(text(won ? lines.win : lines.lose), small, { s: 2.6, kind: won ? 'win' : 'fail' });
    if (won) sound.chain();
    else sound.nudge();
    keep(won ? id : null);
    tell(id, value, gameDay);
  }
  function cruxResult(id, { won, value, stars: earned }) {
    const stars = starCount(earned), mark = (on) => (on ? '★' : '☆');
    const { level } = spots[id], lines = linesOf(id), old = save.crux[level];
    if (won) save.crux[level] = { points: Math.max(value, old?.points ?? 0), stars: Math.max(stars, old?.stars ?? 0) };
    const shown = won ? text(lines.score, { points: value, clean: mark(earned.clean), gold: mark(earned.gold), fast: mark(earned.fast) }) : text(lines.again);
    hud.banner(text(won ? lines.win : lines.lose), shown, { s: 3.4, kind: won ? 'win' : 'fail' });
    if (won) sound.chain();
    else sound.nudge();
    keep(won ? 'climb' : null);
    tell(id, value);
  }
  function workoutResult(id, { won, value, stars }) {
    const { level } = spots[id], lines = linesOf(id), old = save.workout[level];
    save.workout[level] = Math.max(value, old ?? 0);
    const record = old !== null && value > old ? ` · ${text(doc.ui.record)}` : '';
    hud.banner(text(won ? lines.win : lines.lose), `${text(lines.score, { n: value, stars: starsText(stars) })}${record}`, { s: 3, kind: won ? 'win' : 'fail' });
    if (won) sound.chain();
    else sound.nudge();
    keep();
    tell(id, value);
  }
  async function start(id) {
    if (game || starting || walk.riding || walk.seated || !walk.active) return false;
    starting = true;
    if (hud.openId) hud.close(hud.openId);
    sound.setMuted(!!walk.audio?.sfxMuted);
    sound.resume();
    const lines = linesOf(id);
    let race = null;
    gameDay = today();
    try {
      race = id === 'climb' && live ? await live.join(gameDay) : null;
      const made = !walk.active ? null : await spots[id].make({
        scene, camera, dom, zone, walk, world, holds, links, text, lines, sound, leave, end, race,
        count: (n) => {
          sound.nudge();
          hud.banner(String(n), '', { s: 0.9 });
        },
        go: () => {
          sound.chain();
          hud.banner(text(doc.live.go), '', { s: 0.9 });
        },
        ymd: gameDay, ghost: save.ghost, result: (r) => (spots[id].keepResult ?? result)(id, r), note: (line) => hud.say(line, { priority: 1, ms: 1500 }),
      });
      if (!made) {
        race?.end();
        return false;
      }
      game = made;
      gameId = id;
      showPlaying(true);
    } finally {
      starting = false;
    }
    hud.action.clear('rodovia-play');
    hud.action.clear('rodovia-word');
    hud.hush();
    hud.slot('rc').append(offButton);
    showControls();
    return true;
  }

  function card(word) {
    const el = document.createElement('div');
    el.className = 'rp-card';
    const line = (cls, content) => {
      const p = document.createElement('p');
      p.className = cls;
      p.textContent = content;
      el.append(p);
      return p;
    };
    line('rp-word', word.word.pt).lang = 'pt-PT';
    if (language !== 'pt') line('rp-gloss', text(word.word));
    line('rp-sentence', word.sentence.pt).lang = 'pt-PT';
    if (language !== 'pt') line('rp-gloss', text(word.sentence));
    if (voice) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rp-say';
      b.textContent = text(doc.ui.listen);
      b.addEventListener('click', () => speak(`${word.word.pt}. ${word.sentence.pt}`, voice, 'pt-PT'));
      el.append(b);
    }
    line('rp-count', text(doc.ui.word, { n: save.words.length, total: doc.words.length }));
    if (mark) line('rp-mark', t('Текст ещё не проверен носителем языка'));
    return el;
  }
  function look(word) {
    const fresh = !save.words.includes(word.id);
    if (fresh) save.words.push(word.id);
    hud.open('rodovia-word', card(word), { title: text(doc.ui.title) });
    if (!fresh) return;
    sound.resume();
    sound.pickup(save.words.length);
    keep();
    onWords();
  }

  function crossBridge(p) {
    const i = bridgeAt(layout.crossings, p.x, p.z);
    if (i < 0 || save.bridges.includes(i)) return;
    save.bridges.push(i);
    hud.say(text(doc.ui.bridge, { n: save.bridges.length, total: layout.crossings.length }), { priority: 1, ms: 2600 });
    sound.ring(save.bridges.length);
    keep();
  }
  const glow = (far, strongest) => strongest * Math.min(1, Math.max(0.1, (far - 2) / BEAM_CLEAR_M));
  function showBeams(p) {
    for (const { b, at, id } of gameBeams) {
      b.visible = !game && farM(at, p) < BEAM_FAR_M;
      b.material.uniforms.uAlpha.value = glow(farM(at, p), bestOf(id) === null ? 0.6 : 0.35);
    }
    const open = doc.words.filter((w) => !save.words.includes(w.id)).map((w) => ({ w, far: farM(w.at, p) })).filter((w) => w.far < BEAM_FAR_M).sort((a, b) => a.far - b.far);
    wordBeams.forEach((b, i) => {
      b.visible = !game && !!open[i];
      if (!b.visible) return;
      b.position.copy(world({ x: open[i].w.at[0], z: open[i].w.at[1] }));
      b.material.uniforms.uAlpha.value = glow(open[i].far, 0.55);
    });
  }
  function offer(p) {
    const busy = walk.riding || walk.seated || starting;
    const spot = busy ? null : gameBeams.filter(({ at, near }) => farM(at, p) < near).sort((a, b) => farM(a.at, p) - farM(b.at, p))[0];
    if (spot) hud.action.set({ id: 'rodovia-play', label: text(doc.ui.play), name: nameOf(spot.id), kbd: 'X', priority: 30, dist: 0, onPress: () => { start(spot.id).catch((e) => console.warn('[braga] rodovia game off', e)); } });
    else hud.action.clear('rodovia-play');
    hud.status('rodovia', spot ? nameOf(spot.id) : null, { first: !!spot });
    const word = busy ? null : doc.words.find((w) => farM(w.at, p) < WORD_NEAR_M);
    if (word) hud.action.set({ id: 'rodovia-word', label: text(doc.ui.look), name: word.word.pt, kbd: 'X', priority: 22, dist: 0, sheet: 'rodovia-word', onPress: () => look(word) });
    else hud.action.clear('rodovia-word');
  }
  function showAction() {
    offButton.hidden = game.finished();
    const act = game.action();
    if (act) hud.action.set({ id: 'rodovia-act', label: act.label, kbd: 'X', priority: 60, onPress: act.press });
    else hud.action.clear('rodovia-act');
  }

  return {
    start,
    visit: (id) => {
      if (starting) return null;
      const { at, look: ahead } = spots[id] ?? spots.climb;
      const came = walkIntoPark(walk, zone, at, ahead);
      if (came) offer(here());
      return came;
    },
    look,
    get game() { return game; },
    get gameId() { return gameId; },
    live,
    get save() { return structuredClone(save); },
    group,
    update(dt) {
      group.visible = walk.active;
      live?.update(dt);
      if (!walk.active) {
        stop();
        return;
      }
      clock += dt;
      for (const { b } of gameBeams) b.material.uniforms.uTime.value = clock;
      for (const b of wordBeams) b.material.uniforms.uTime.value = clock;
      trail.update(dt);
      game?.update(dt);
      if (game) showAction();
      tick -= dt;
      if (tick > 0) return;
      tick = TICK_S;
      const p = here();
      showBeams(p);
      if (game) {
        hud.status('rodovia', game.status(), { first: !!game.statusFirst });
        return;
      }
      offer(p);
      if (!zone.contains(walk.position.x, walk.position.z)) return;
      if (!welcomed) {
        welcomed = true;
        hud.say(text(doc.ui.welcome), { ms: 4200 });
      }
      crossBridge(p);
    },
    dispose() {
      end();
      live?.dispose();
      trail.dispose();
      wall.dispose();
      offVoices();
      offInput();
      hud.action.clear('rodovia-play');
      hud.action.clear('rodovia-word');
      group.removeFromParent();
    },
  };
}
