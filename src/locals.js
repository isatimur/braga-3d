import * as THREE from 'three';
import { beam as makeBeam } from './beam.js';
import { lisbonDay } from './festas-core.js';
import { createGameAudio } from './game-audio.js';
import { createGameVfx } from './game-vfx.js';
import { SELLER } from './castanhas-core.js';
import { METRES_PER_UNIT } from './geo.js';
import { netProfile } from './net-adapt.js';
import { createStore, metCount, wayTo } from './locals-core.js';
import { buildLocal, solidsOf, standInFor } from './locals-figures.js';
import { cleanSong, guestPlaces, SINGER } from './locals-song.js';
import { createTalk, text } from './locals-talk.js';
import { localSpeaker, spoken } from './voices-core.js';

const M = 1 / METRES_PER_UNIT;
const TICK_S = 0.25;
const LOAD_M = 90;
const SHOW_M = { full: 75, lite: 45 };
const AT_ONCE = { full: 6, lite: 2 };
const TALK_M = 3.6;
const HAIL_M = 16;
const NOTICE_M = 9;
const LEAVE_M = 8;
const NUDGE_M = 3;
const ARRIVE_M = 25;
const WAY_BEAM_M = 40;
const FORGET_M = 150;
const GREET_M = 2.6;
const GREET_TURN = { wide: 0.6, tall: 0.42 };
const GREET_SEARCH_M = 6;
const RETRY_MS = 30000;
const GUEST_NUDGE_M = 1.2;
const CONCERT_ENDS_M = 90;
const CONCERT_TILT = 0.29;
const CONCERT_TURN = 0.3;
const SPARKS_UP_M = 2.2;
const BODY_ONLY = [{ x: 0, z: 0, r: 0.35 }];

function createSounds(walk) {
  const audio = createGameAudio();
  const play = (sound) => {
    audio.setMuted(!!walk.audio?.sfxMuted);
    audio.resume();
    sound();
  };
  return {
    note: () => play(() => audio.pickup(1)),
    ember: (row) => play(() => audio.pickup(row)),
    win: () => play(() => audio.chain()),
    miss: () => play(() => audio.nudge()),
    party: () => play(() => audio.complete()),
    kick: (n) => play(() => audio.ring(n)),
    now: () => play(() => audio.tone(990, 990, 0.06, { type: 'sine', gain: 0.2 })),
    lateS: () => (walk.audio?.sfxMuted ? 0 : audio.lateS),
    clap: () => play(() => audio.tone(1900, 700, 0.05, { type: 'square', gain: 0.25 })),
    crunch: () => play(() => [0, 0.05, 0.09].forEach((delay, k) => audio.tone(900 - k * 180, 260, 0.05, { type: 'sawtooth', gain: 0.16, delay }))),
    crumbs: () => play(() => [0, 0.09, 0.16].forEach((delay) => audio.tone(420, 520, 0.12, { type: 'sine', gain: 0.22, delay }))),
    pluck: (pitch, seconds, gain) => play(() => {
      audio.tone(pitch, pitch * 0.999, seconds, { type: 'triangle', gain });
      audio.tone(pitch * 2, pitch * 1.998, seconds * 0.5, { type: 'sine', gain: gain * 0.35 });
    }),
  };
}

export function createLocals({ scene, walk, hud, project, landmarks, doc, mark = false, lite = false, reducedMotion = false, onEvent = () => {}, tell = () => {}, voices = () => null, evening = () => {}, night = () => 0, deliver = null }) {
  const reach = lite ? 'lite' : 'full';
  const ids = doc.people.map((person) => person.id);
  const store = createStore(ids, () => globalThis.localStorage, (raw) => cleanSong(raw, doc.song));
  const sound = createSounds(walk);
  const group = new THREE.Group();
  group.name = 'locals';
  scene.add(group);
  const vfx = createGameVfx({ scene: group, scale: M });
  const wayBeam = makeBeam(0xffd27a, 2.2, WAY_BEAM_M);
  wayBeam.name = 'locals-way';
  wayBeam.visible = false;
  group.add(wayBeam);

  const people = doc.people.map((person) => {
    const { x, z } = project(person.at[0], person.at[1]);
    return { person, x, z, turn: -(person.face_deg * Math.PI) / 180, metres: Infinity, figure: null, load: null, rich: false, placed: false, offs: [], hailed: false, lines: 0, cue: null, retryAt: 0 };
  });
  const byId = new Map(people.map((p) => [p.person.id, p]));

  let tick = TICK_S;
  let near = null;
  let talking = null;
  let way = null;
  let visits = 0;
  const visitor = new THREE.Vector3();
  let disposed = false;
  let homes = null;
  let partySoon = metCount(store.read()) === ids.length && !store.read().party;

  const here = () => walk.position;
  const metresTo = (p) => Math.hypot(p.x - here().x, p.z - here().z) / M;
  const busyWalker = () => !!walk.riding || !!walk.seated;

  const speak = (p, ...lines) => (lines.length ? voices()?.say(localSpeaker(p.person.id), lines, p) : voices()?.hush(localSpeaker(p.person.id)));
  const talk = createTalk({
    aloud: (...lines) => { if (talking) speak(talking, ...lines); },
    doc, mark, store, sound, reducedMotion, tell,
    act: (cue) => { if (talking) talking.cue = cue; },
    wayFrom: (id) => {
      const place = landmarks.find((l) => l.id === id);
      return place ? wayTo(here(), project(place.lat, place.lon), M) : null;
    },
    showWay: ({ landmark }, arrived) => {
      const place = landmarks.find((l) => l.id === landmark);
      const { x, z } = project(place.lat, place.lon);
      way = { x, z, arrived };
      wayBeam.position.set(x, walk.standAt(x, z).y, z);
    },
    nextNeighbour: () => {
      const next = nearestStranger();
      return next ? { person: next.person, ...wayTo(here(), next, M) } : null;
    },
    job: (id) => (deliver && id === SELLER ? {
      label: text(doc.run.job),
      press: () => {
        hud.close('local');
        deliver();
      },
    } : null),
    wayToPerson: (id) => ({ person: byId.get(id).person, ...wayTo(here(), byId.get(id), M) }),
    concert: {
      piece: (line) => hud.say(text(line), { priority: 2, ms: 2600 }),
      gather,
      clap: (color) => sparks(byId.get(SINGER), color, 10),
      verse: (color) => sparks(byId.get(SINGER), color, 16),
      cheer: (id, line) => {
        const p = byId.get(id);
        p.cue = 'hello';
        speak(p, line);
      },
      finale: (title, big, small) => {
        hud.banner(big, small, { s: 4, kind: 'win' });
        sound.party();
        for (const p of people) sparks(p, title.color, lite ? 14 : 30);
        onEvent('song_named', { find: title.id });
      },
    },
  });

  function nearestStranger() {
    const { met } = store.read();
    return people.filter((p) => !met[p.person.id]).sort((a, b) => metresTo(a) - metresTo(b))[0] ?? null;
  }

  function block(p) {
    const solids = !p.placed ? [] : p.rich ? solidsOf(p.person.id) : BODY_ONLY;
    for (const off of p.offs) off();
    const cos = Math.cos(p.turn), sin = Math.sin(p.turn);
    p.offs = solids.map(({ x, z, r, w, d }) => walk.addBlocker({
      x: p.x + (x * cos + z * sin) * M,
      z: p.z + (z * cos - x * sin) * M,
      ...(r ? { r: r * M } : { w: w * M, d: d * M, ry: p.turn }),
    }));
  }

  function sparks({ x, z }, color, count) {
    if (!reducedMotion) vfx.burst(x, walk.standAt(x, z).y + SPARKS_UP_M * M, z, { count, color });
  }

  function moveTo(p, { x, z, turn, placed = true }) {
    Object.assign(p, { x, z, turn, placed });
    if (!p.figure) return;
    p.figure.root.position.set(x, walk.standAt(x, z).y, z);
    p.figure.root.rotation.y = turn;
    block(p);
  }

  function gather() {
    evening(true);
    if (homes) return;
    homes = new Map();
    const singer = byId.get(SINGER), tall = innerWidth < innerHeight;
    walk.turn(Math.atan2(singer.x - here().x, here().z - singer.z) + CONCERT_TURN, tall ? CONCERT_TILT : 0);
    for (const { id, x, z } of guestPlaces(singer, M)) {
      const p = byId.get(id), spot = walk.free(x, z) ? { x, z } : walk.freeNear(x, z, GUEST_NUDGE_M);
      if (!spot) continue;
      homes.set(p, { x: p.x, z: p.z, turn: p.turn, placed: p.placed });
      moveTo(p, { ...spot, turn: singer.turn });
      p.hailed = true;
    }
    tick = TICK_S;
  }

  function goHome() {
    for (const [p, home] of homes ?? []) moveTo(p, home);
    if (homes) evening(false);
    homes = null;
  }

  function standOnFreeGround(p) {
    if (!walk.free(p.x, p.z)) {
      const free = walk.freeNear(p.x, p.z, NUDGE_M);
      if (!free) return false;
      p.x = free.x;
      p.z = free.z;
    }
    p.placed = true;
    if (p.figure) moveTo(p, p);
    return true;
  }

  function undress(p) {
    if (!p.figure) return;
    group.remove(p.figure.root);
    p.figure.dispose();
    p.figure = null;
    p.rich = false;
  }

  function wear(p, figure, rich) {
    figure.root.visible = !!p.figure?.root.visible;
    if (p.figure) figure.root.position.copy(p.figure.root.position);
    figure.root.rotation.y = p.turn;
    undress(p);
    p.figure = figure;
    p.rich = rich;
    block(p);
    group.add(figure.root);
  }

  function dress(p) {
    if (!p.figure) wear(p, standInFor(p.person.id), false);
    if (p.rich || p.load || performance.now() < p.retryAt || !netProfile().models) return;
    p.load = buildLocal(p.person.id, { reducedMotion, lite })
      .then((figure) => {
        if (disposed || !p.figure) figure.dispose();
        else wear(p, figure, true);
      })
      .catch((error) => {
        p.retryAt = performance.now() + RETRY_MS;
        console.warn('[braga] local figure off', p.person.id, error);
      })
      .finally(() => { p.load = null; });
  }

  function celebrate() {
    partySoon = false;
    store.update((save) => { save.party = true; });
    hud.banner(text(doc.ui.all_big), text(doc.ui.all), { s: 4, kind: 'win' });
    sound.party();
    if (!reducedMotion) {
      const { x, z, yaw } = here();
      const ahead = { x: x + Math.sin(yaw) * 2.5 * M, z: z - Math.cos(yaw) * 2.5 * M };
      const { y } = walk.standAt(ahead.x, ahead.z);
      for (const color of [0xf2c14e, 0xe3001b, 0x6fcf97]) vfx.burst(ahead.x, y + 1.8 * M, ahead.z, { count: lite ? 20 : 45, color });
    }
    onEvent('locals_all', {});
  }

  function meet(p) {
    const { id } = p.person;
    if (store.read().met[id]) return;
    const save = store.update((s) => { s.met[id] = lisbonDay(new Date()).ymd; });
    if (metCount(save) === ids.length && !save.party) partySoon = true;
    onEvent('local_met', { find: id });
  }

  function stopTalking() {
    if (talking) speak(talking);
    for (const guest of homes?.keys() ?? []) speak(guest);
    talking = null;
    talk.close();
    tick = TICK_S;
  }

  function startTalking(p) {
    if (!p?.figure || talking === p || busyWalker()) return false;
    if (talking) hud.close('local');
    meet(p);
    const { person } = p;
    const line = p.lines++ % person.lines.length;
    const body = talk.open(person, line);
    hud.open('local', body, { height: 'peek', title: text(person.name), onClose: stopTalking });
    talking = p;
    p.hailed = true;
    p.cue = 'hello';
    sound.note();
    speak(p, spoken(person.lines[line]));
    return true;
  }

  function hail() {
    const p = people.find((one) => one.figure?.root.visible && !one.hailed && one.metres < HAIL_M);
    if (!p || hud.openId || busyWalker()) return;
    greet(p, 1);
  }

  function greet(p, priority) {
    p.hailed = true;
    p.cue = 'hello';
    hud.say(`${text(p.person.name)}: ${text(p.person.hail)}`, { priority, ms: 3600 });
    speak(p, spoken(p.person.hail));
  }

  function look() {
    if (!(walk.state.lanes > 0)) return;
    if (homes && metresTo(byId.get(SINGER)) > CONCERT_ENDS_M) goHome();
    for (const p of people) p.metres = metresTo(p);
    const wanted = people.filter((p) => p.metres < SHOW_M[reach]).sort((a, b) => a.metres - b.metres).slice(0, AT_ONCE[reach]);
    for (const p of people) {
      if (p.metres < LOAD_M && !p.placed) standOnFreeGround(p);
      if (p.placed && (lite ? wanted.includes(p) : p.metres < LOAD_M)) dress(p);
      if (homes?.has(p) && !p.figure) wear(p, standInFor(p.person.id), false);
      if (p.metres > FORGET_M) undress(p);
      if (!p.figure) continue;
      p.figure.root.visible = wanted.includes(p) || !!homes?.has(p);
      if (p.figure.root.visible) p.figure.root.position.set(p.x, walk.standAt(p.x, p.z).y, p.z);
    }
    near = busyWalker() ? null : wanted.find((p) => p.figure?.root.visible && p.metres < TALK_M) ?? null;
    if (near) {
      const p = near;
      hud.action.set({ id: 'local-talk', label: text(doc.ui.talk), name: text(p.person.name), kbd: 'H', priority: 36, sheet: 'local', dist: Math.round(p.metres * 10) / 10, onPress: () => startTalking(p) });
    } else hud.action.clear('local-talk');
    if (talking && (busyWalker() || talking.metres > LEAVE_M) && hud.openId === 'local') hud.close('local');
    hail();
    if (way && Math.hypot(way.x - here().x, way.z - here().z) / M < ARRIVE_M) {
      hud.say(way.arrived, { priority: 1, ms: 3600 });
      sound.note();
      way = null;
    }
    wayBeam.visible = !!way;
    if (partySoon && !hud.openId) celebrate();
  }

  function leaveWalk() {
    group.visible = false;
    goHome();
    way = null;
    near = null;
    if (hud.openId === 'local') hud.close('local');
    hud.action.clear('local-talk');
  }

  function visitNext() {
    const p = nearestStranger() ?? people[visits++ % people.length];
    const x = p.x - Math.sin(p.turn) * GREET_M * M, z = p.z - Math.cos(p.turn) * GREET_M * M;
    const spot = walk.freeNear(x, z, GREET_SEARCH_M);
    if (!spot) return false;
    if (walk.riding) walk.dismount();
    if (walk.seated) walk.standUp();
    if (!walk.teleport(spot.x, spot.z)) return false;
    walk.turn(Math.atan2(p.x - spot.x, spot.z - p.z) + (innerWidth < innerHeight ? GREET_TURN.tall : GREET_TURN.wide), 0);
    greet(p, 2);
    tick = TICK_S;
    return true;
  }

  function drawn() {
    const seen = people.filter((p) => p.figure?.root.visible && group.visible);
    return { people: seen.map((p) => p.person.id), tris: seen.reduce((sum, p) => sum + p.figure.triangles, 0) };
  }

  return {
    group,
    get state() {
      return {
        near: near?.person.id ?? null,
        talking: talking?.person.id ?? null,
        busy: talk.busy,
        height: talk.height,
        way: way ? { x: way.x, z: way.z } : null,
        save: store.read(),
        drawn: drawn(),
        people: people.map((p) => ({ id: p.person.id, x: p.x, z: p.z, turn: p.turn, metres: p.metres, placed: p.placed, rich: p.rich, solids: p.offs.length })),
      };
    },
    lines: doc.run,
    sound,
    vfx,
    goHome,
    places: () => people.map(({ person, x, z, turn }) => ({ id: person.id, name: person.name, x, z, turn })),
    tellAloud(id, line, color = null) {
      const p = byId.get(id);
      p.cue = 'hello';
      p.hailed = true;
      speak(p, spoken(line));
      if (color !== null) sparks(p, color, lite ? 14 : 36);
    },
    visitNext,
    talkTo: (id) => startTalking(byId.get(id)),
    update(dt) {
      if (!walk.active) {
        if (group.visible) leaveWalk();
        return;
      }
      group.visible = true;
      tick += dt;
      if (tick >= TICK_S) {
        tick = 0;
        look();
      }
      talk.update(dt);
      if (wayBeam.visible) wayBeam.material.uniforms.uTime.value += reducedMotion ? 0 : dt;
      vfx.update(dt);
      const { x, z } = here();
      for (const p of people) {
        if (!p.figure?.root.visible) continue;
        const heeds = p.metres < NOTICE_M || p === talking;
        p.figure.update(dt, { night: night(), cue: p.cue, busy: p === talking && (talk.busy || p.person.play.kind === 'way'), height: p === talking ? talk.height : null, visitor: heeds ? visitor.set(x, p.figure.root.position.y, z) : null });
        p.cue = null;
      }
    },
    dispose() {
      disposed = true;
      leaveWalk();
      for (const p of people) {
        for (const off of p.offs) off();
        p.figure?.dispose();
      }
      wayBeam.geometry.dispose();
      wayBeam.material.dispose();
      vfx.points.geometry.dispose();
      vfx.points.material.map?.dispose();
      vfx.points.material.dispose();
      scene.remove(group);
    },
  };
}
