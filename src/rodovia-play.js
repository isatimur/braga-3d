import * as THREE from 'three';
import { beam } from './beam.js';
import { assetUrl } from './data.js';
import { lisbonDay } from './festas-core.js';
import { createGameAudio } from './game-audio.js';
import { language, t } from './i18n.js';
import { netFetch } from './net-adapt.js';
import { climbGame, penaltyGame } from './rodovia-games.js';
import { bridgeAt, holdLinks, newGifts, PENALTY_SPOT, readHolds, SKATE_SPOT } from './rodovia-play-core.js';
import { createSkateTrail } from './skate-trail.js';
import { onVoices, pickVoice, speak } from './speech.js';
import './rodovia-play.css';

const GAME_NEAR_M = 4.5;
const WORD_NEAR_M = 3;
const BEAM_FAR_M = 170;
const BEAM_CLEAR_M = 22;
const WORD_BEAMS = 2;
const TICK_S = 0.2;
const SPOTS = {
  climb: { at: [-212, 203], color: 0xff8a3d, make: climbGame },
  skate: { at: SKATE_SPOT, color: 0xffc531, make: async (ctx) => (await import('./skate-game.js')).skateGame({ ...ctx, home: SKATE_SPOT }) },
  penalty: { at: PENALTY_SPOT, color: 0x5dff9b, make: penaltyGame },
};
const WORD_COLOR = 0x5cc8ff;

export async function createRodoviaPlay({ scene, camera, dom, zone, layout, walk, hud, doc, mark, store, now, onWords = () => {}, link = null, night = () => 0 }) {
  const response = await netFetch(assetUrl('assets/rodovia/holds.json'));
  if (!response.ok) throw new Error(`holds.json: HTTP ${response.status}`);
  const holds = readHolds(await response.json());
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
  const column = (color, radius, height) => {
    const b = beam(color, radius, height);
    b.visible = false;
    group.add(b);
    return b;
  };
  const gameBeams = Object.entries(SPOTS).map(([id, spot]) => {
    const b = column(spot.color, 1.1, 16);
    b.position.copy(world({ x: spot.at[0], z: spot.at[1] }));
    return { id, b, at: spot.at };
  });
  const wordBeams = Array.from({ length: WORD_BEAMS }, () => column(WORD_COLOR, 0.35, 6));
  const trail = createSkateTrail(group, world);
  if (save.line?.ymd === today()) trail.show(save.line.trail);

  const live = link && (await import('./rodovia-live.js')).createLiveClimb({
    link, scene, holds, world, night, whereAmI: () => game?.where?.(),
    onInvite: (name) => { if (nearPark()) hud.say(text(doc.live.open, { name }), { priority: 2, ms: 6000 }); },
    onTop: (name, seconds, own) => {
      if (own || !nearPark()) return;
      sound.medal('gold');
      hud.say(text(doc.live.top, { name, time: seconds.toFixed(1) }), { priority: 1, ms: 3500 });
    },
    onLost: () => hud.say(text(doc.live.lost), { priority: 1, ms: 3500 }),
  });
  const nearPark = () => walk.active && zone.contains(walk.position.x, walk.position.z);

  let game = null, gameId = null, starting = false, clock = 0, tick = 0, welcomed = false;
  const here = () => zone.toPark(walk.position.x, walk.position.z);
  const farM = ([x, z], p) => Math.hypot(x - p.x, z - p.z);

  function celebrate(ids) {
    for (const id of ids) {
      const gift = doc.gifts.find((g) => g.id === id);
      hud.say(text(doc.ui.gift, { name: gift.word.pt }), { priority: 2, ms: 4200 });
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

  function clearHud() {
    hud.action.clear('rodovia-act');
    hud.objective.clear('rodovia');
    hud.status('rodovia', null);
  }
  function stop() {
    if (!game) return;
    const old = game;
    game = null;
    gameId = null;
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
    if (climbed && (save.ghost?.ymd !== today() || value < save.ghost.time)) save.ghost = { ymd: today(), time: value, trail: climbed };
    if (line) keepLine(line);
    const shown = id === 'climb' ? `${save.best[id]} s` : save.best[id];
    const small = rank?.total > 1 ? rankLine(rank) : better && old !== null ? text(doc.ui.record) : save.best[id] === null ? '' : text(doc.ui.best, { n: shown });
    hud.banner(text(won ? lines.win : lines.lose), small, { s: 2.6, kind: won ? 'win' : 'fail' });
    if (won) sound.chain();
    else sound.nudge();
    keep(won ? id : null);
  }
  async function start(id) {
    if (game || starting || walk.riding || walk.seated || !walk.active) return false;
    starting = true;
    if (hud.openId) hud.close(hud.openId);
    sound.setMuted(!!walk.audio?.sfxMuted);
    sound.resume();
    const lines = doc.games[id];
    let race = null;
    try {
      race = id === 'climb' && live ? await live.join(today()) : null;
      const made = !walk.active ? null : await SPOTS[id].make({
        scene, camera, dom, zone, walk, world, holds, links, text, lines, sound, leave, end, race,
        count: (n) => {
          sound.nudge();
          hud.banner(String(n), '', { s: 0.9 });
        },
        go: () => {
          sound.chain();
          hud.banner(text(doc.live.go), '', { s: 0.9 });
        },
        ymd: today(), ghost: save.ghost, result: (r) => result(id, r), note: (line) => hud.say(line, { priority: 1, ms: 1500 }),
      });
      if (!made) {
        race?.end();
        return false;
      }
      game = made;
      gameId = id;
    } finally {
      starting = false;
    }
    hud.action.clear('rodovia-play');
    hud.action.clear('rodovia-word');
    hud.objective.set({ id: 'rodovia', kind: 'mission', text: text(lines.help), order: -1 });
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
      b.material.uniforms.uAlpha.value = glow(farM(at, p), save.best[id] === null ? 0.6 : 0.35);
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
    const spot = busy ? null : gameBeams.find(({ at }) => farM(at, p) < GAME_NEAR_M);
    if (spot) hud.action.set({ id: 'rodovia-play', label: text(doc.ui.play), name: text(doc.games[spot.id].name), kbd: 'X', priority: 30, dist: 0, onPress: () => { start(spot.id).catch((e) => console.warn('[braga] rodovia game off', e)); } });
    else hud.action.clear('rodovia-play');
    const word = busy ? null : doc.words.find((w) => farM(w.at, p) < WORD_NEAR_M);
    if (word) hud.action.set({ id: 'rodovia-word', label: text(doc.ui.look), name: word.word.pt, kbd: 'X', priority: 22, dist: 0, sheet: 'rodovia-word', onPress: () => look(word) });
    else hud.action.clear('rodovia-word');
  }
  function showGame() {
    const act = game.action();
    if (act) hud.action.set({ id: 'rodovia-act', label: act.label, kbd: 'X', priority: 60, onPress: act.press });
    else hud.action.clear('rodovia-act');
    hud.status('rodovia', game.status());
  }

  return {
    start,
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
      tick -= dt;
      if (tick > 0) return;
      tick = TICK_S;
      const p = here();
      showBeams(p);
      if (game) {
        showGame();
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
      offVoices();
      hud.action.clear('rodovia-play');
      hud.action.clear('rodovia-word');
      group.removeFromParent();
    },
  };
}
