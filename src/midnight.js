import * as THREE from 'three';
import { BIG_COUNT_S, CHIME_EVERY_S, CHIMES, CHIMES_END_S, chimeAt, clockShift, countdown, createRaisins, EVE_OPENS_S, flashAt, GAME, LAST_CALL_S, noticeAt, greetingShell, MOST_POINTS, REHEARSAL_COUNT_S, RISE_LEAD_S, showYear, sinceMidnight, skyProgramme, SLOW_ANSWER_MS, wholeShow, YEAR_LASTS_S } from './midnight-core.js';
import { createClockFace } from './midnight-clock.js';
import { createMidnightSound } from './midnight-sound.js';
import { createSky } from './midnight-sky.js';
import { text } from './locals-talk.js';
import { medalOf, MEDALS } from './scores-core.js';

const VIEW = { lookUpM: 4.4, farther: 2.2 };
const PITCH = 0.24;
const STEER = 0.3;
const SKY_AWAY_M = 165;
const SEARCH_M = 8;
const HOP_S = 0.45;
const HOP_M = 0.35;
const LAST_WORDS_S = YEAR_LASTS_S - 1.2;
const REHEARSAL_STOPS_S = 15;
const DAY_S = 86400;
const LATEST_COME_S = 68;
const LATE_TAP_S = 2;
const REAL_CLOCK_MS = 1000;
const ASK_AGAIN_S = 60;
const JOIN_NEAR_M = 200;
const JOIN_KEY = 'Y';
const DETAIL = { full: { sparks: 160, tails: 5 }, lite: { sparks: 70, tails: 3 } };

export function createMidnight({ scene, camera, doc, hud, stand, metre, heightAt, now, getWalk, startWalk, night, evening, clearStage, say, tell, stopWord, lite = false, reducedMotion = false, askServer = () => fetch('/', { method: 'HEAD', cache: 'no-store' }) }) {
  const place = { x: stand.x + Math.sin(stand.yaw) * SKY_AWAY_M * metre, z: stand.z - Math.cos(stand.yaw) * SKY_AWAY_M * metre, face: stand.yaw };
  place.y = heightAt(place.x, place.z);
  const sound = createMidnightSound(() => {
    const audio = getWalk()?.audio;
    return { context: audio?.context, out: audio?.out, muted: audio?.sfxMuted };
  });
  const face = createClockFace({ words: doc, onPress: () => press(), onStop: () => letGo(), stopWord, reducedMotion });
  const flash = new THREE.AmbientLight(0xffffff, 0);
  scene.add(flash);
  let sky = null, round = null, eve = null, starting = false, shift = 0, askAt = -Infinity, disposed = false;

  const clock = () => {
    const shown = now().getTime();
    return Math.abs(shown - Date.now()) < REAL_CLOCK_MS ? shown + shift : shown;
  };
  function openSky() {
    if (reducedMotion) return null;
    sky ??= createSky({ scene, camera, place, metre, ...DETAIL[lite ? 'lite' : 'full'], night, pixelsTall: () => innerHeight * Math.min(2, devicePixelRatio), onMap: () => !getWalk()?.active, stacked: () => innerWidth < innerHeight });
    return sky;
  }
  async function setClock() {
    askAt = Infinity;
    try {
      const from = performance.now(), sentAt = Date.now(), answer = await askServer(), gotAt = Date.now();
      if (performance.now() - from > SLOW_ANSWER_MS || Math.abs(gotAt - sentAt) > SLOW_ANSWER_MS) throw new Error('slow answer');
      shift = clockShift(sentAt, gotAt, answer.headers.get('date'));
    } catch {
      askAt = performance.now() + ASK_AGAIN_S * 1000;
    }
  }

  const STILL_END_S = CHIMES_END_S + LAST_WORDS_S;
  function createShow(shells, endS) {
    const list = [...shells];
    let heard = -Infinity;
    return {
      endS,
      list,
      add: (shell) => list.push(shell),
      shine(time) {
        const [r, g, b] = flashAt(list, time);
        flash.color.setRGB(r, g, b);
        flash.intensity = r + g + b > 0 ? night() : 0;
      },
      hear(time) {
        const { x, z } = getWalk()?.active ? getWalk().position : camera.position;
        const away = Math.hypot(place.x - x, place.z - z) / metre;
        if (time - heard < 1) for (const shell of list) if (shell.at > heard && shell.at <= time) sound.boom(away, shell.size, shell.kind === 'willow' || shell.kind === 'palm');
        heard = time;
      },
    };
  }

  async function takeSeat() {
    const came = getWalk()?.active || await startWalk(stand);
    const walk = getWalk();
    if (!came || !walk?.active) return false;
    if (walk.riding) walk.dismount();
    if (walk.seated) walk.standUp();
    const spot = walk.freeNear(stand.x, stand.z, SEARCH_M);
    if (!spot || !walk.teleport(spot.x, spot.z)) return false;
    walk.turn(stand.yaw, 0);
    const { x, z } = walk.position, { y } = walk.standAt(x, z);
    return walk.sit(() => ({ x, y: y + hop(), z, face: stand.yaw, view: stand.yaw, pitch: PITCH }), () => {
      closeRound();
      return { x, z };
    }, {
      ...VIEW,
      input(right, ahead) { if (Math.hypot(right, ahead) > STEER && !chiming()) walk.standUp(); },
      jump: () => press(),
      letGo: () => letGo(),
      pose() {},
    });
  }
  const timeOf = () => (round.real ? sinceMidnight(clock()) : (performance.now() - round.from) / 1000);
  const chiming = () => !!round && round.time > -BIG_COUNT_S && round.time < CHIMES_END_S;
  const hop = () => {
    const since = round ? (performance.now() - round.hopAt) / 1000 : HOP_S;
    return reducedMotion || since >= HOP_S ? 0 : Math.sin((since / HOP_S) * Math.PI) * HOP_M * metre;
  };

  async function start() {
    if (starting || round) return true;
    starting = true;
    try {
      clearStage();
      if (!(await takeSeat()) || disposed) return false;
      const real = !!eve;
      evening(true);
      round = { real, from: performance.now() + REHEARSAL_COUNT_S * 1000, time: -REHEARSAL_COUNT_S, raisins: createRaisins(), show: null, hopAt: -Infinity, count: null, chime: -1, told: false, wished: false };
      if (!real) {
        openSky()?.clear();
        round.show = createShow([], Infinity);
      } else round.time = timeOf();
      hud.objective.set({ id: GAME, kind: 'mission', text: text(doc.help), order: -1 });
      face.show(round.time < CHIMES_END_S ? 'chimes' : 'sky');
      return true;
    } catch (e) {
      console.warn('[braga] midnight off', e);
      return false;
    } finally {
      starting = false;
    }
  }

  function press() {
    const time = round ? timeOf() : Infinity;
    if (time < -CHIME_EVERY_S / 2 || time > CHIMES_END_S) return;
    const { did, index } = round.raisins.press(time);
    if (did === 'full') return;
    face.judge(did, index);
    if (did === 'early') {
      sound.cough();
      return;
    }
    sound.eat(did === 'perfect');
    round.hopAt = performance.now();
    if (round.real || !openSky()) return;
    const shell = { ...greetingShell(index, did), at: time + RISE_LEAD_S };
    sky.add([shell], index + 1);
    round.show.add(shell);
  }

  function letGo() {
    if (round) getWalk().standUp();
  }
  function closeRound() {
    if (!round) return;
    const { raisins: { state }, real, told } = round;
    round = null;
    face.show(null);
    hud.action.clear(GAME);
    hud.objective.clear(GAME);
    evening(false);
    if (!real) darken();
    if (!told && state.points) tell(GAME, state.points);
  }

  function openShow() {
    round.wished = true;
    face.show('sky');
    hud.objective.clear(GAME);
    const { points } = round.raisins.state;
    if (round.real) return;
    if (!openSky()) {
      round.show = createShow([], STILL_END_S);
      return;
    }
    const { shells, endS } = skyProgramme(showYear(clock()), points / MOST_POINTS);
    sky.add(shells, showYear(clock()));
    round.show = createShow([...round.show.list, ...shells], endS);
  }
  function lastWords() {
    const { points } = round.raisins.state, medal = medalOf(GAME, points || null);
    const stars = '★'.repeat(MEDALS.indexOf(medal) + 1).padEnd(MEDALS.length, '☆');
    face.say(text(doc.happy, { year: showYear(clock()) }), points ? `${stars} ${text(doc.eaten, { n: round.raisins.count(), points })}` : round.real ? '' : text(doc.again));
    sound.cheer();
    round.told = true;
    if (points) tell(GAME, points);
  }

  function stepRound() {
    const walk = getWalk();
    if (!walk?.active || !walk.seated) {
      closeRound();
      return;
    }
    round.time = timeOf();
    const { time } = round;
    const count = Math.ceil(-time);
    if (time < 0 && count <= BIG_COUNT_S && count !== round.count) {
      round.count = count;
      sound.tick();
    }
    const chime = time < 0 ? -1 : Math.floor(time / CHIME_EVERY_S);
    if (chime !== round.chime && chime >= 0 && chime < CHIMES) {
      round.chime = chime;
      if (time - chimeAt(chime) < 0.5) sound.bell();
    }
    if (time < CHIMES_END_S) face.draw(time, round.raisins.state);
    else if (!round.wished) openShow();
    const endS = round.real ? eve?.show.endS ?? 0 : round.show.endS;
    if (!round.told && time > endS - LAST_WORDS_S && time > CHIMES_END_S) lastWords();
    if (time > -BIG_COUNT_S && time < CHIMES_END_S + LATE_TAP_S) hud.action.set({ id: GAME, label: text(doc.eat), kbd: 'X', priority: 60, onPress: press });
    else hud.action.set({ id: GAME, label: stopWord, kbd: 'X', priority: 60, onPress: letGo });
    if (!round.real) {
      sky?.at(time);
      if (sky) round.show.shine(time);
      round.show.hear(time);
    }
    if (time > endS + 1) letGo();
  }

  function openEve(time) {
    const { shells, endS } = wholeShow(showYear(clock()));
    eve = { show: reducedMotion ? createShow([], STILL_END_S) : createShow(shells, endS), told: null };
    askAt = -Infinity;
    if (openSky()) {
      sky.clear();
      sky.add(shells, showYear(clock()));
    }
    eve.time = time;
  }
  function darken() {
    sky?.clear();
    flash.intensity = 0;
  }
  function closeEve() {
    eve = null;
    darken();
    hud.status(GAME, null);
    if (!round) hud.action.clear(GAME);
  }
  function stepEve() {
    const time = sinceMidnight(clock());
    if (performance.now() > askAt && Math.abs(time) < DAY_S) setClock();
    if (round && !round.real) {
      if (time > -REHEARSAL_STOPS_S && time < 0) letGo();
      return;
    }
    const open = time > -EVE_OPENS_S && time < (eve ? eve.show.endS + 2 : reducedMotion ? CHIMES_END_S : LATEST_COME_S);
    if (!open) {
      if (eve) closeEve();
      return;
    }
    if (!eve) openEve(time);
    eve.time = time;
    if (!reducedMotion) {
      sky?.at(time);
      eve.show.shine(time);
      eve.show.hear(time);
    }
    const notice = noticeAt(time);
    if (notice && notice !== eve.told) {
      eve.told = notice;
      say(text(notice === EVE_OPENS_S ? doc.soon : doc.minute));
    }
    const walk = getWalk();
    const free = !round && walk?.active && !walk.riding && !walk.seated;
    const near = free && Math.hypot(walk.position.x - stand.x, walk.position.z - stand.z) < JOIN_NEAR_M * metre;
    const lastCall = time > -LAST_CALL_S && time < CHIMES_END_S;
    const more = time < (reducedMotion ? CHIMES_END_S : eve.show.endS - LAST_WORDS_S);
    hud.status(GAME, time < 0 && lastCall && (free || round) ? text(doc.left, { time: countdown(-time).clock.slice(3) }) : null);
    if (free && more && (near || lastCall)) hud.action.set({ id: GAME, label: text(time < CHIMES_END_S ? doc.join : doc.watch), kbd: JOIN_KEY, priority: 40, onPress: () => { start().then((came) => { if (!came) say(text(doc.closed)); }); } });
    else if (!round) hud.action.clear(GAME);
  }

  let checkIn = 0;
  return {
    start,
    press,
    update(dt) {
      checkIn -= dt;
      if (eve || checkIn <= 0) {
        checkIn = 1;
        stepEve();
      }
      if (round) stepRound();
    },
    get state() {
      return { eve: eve && { time: eve.time, endS: eve.show.endS }, round: round && { real: round.real, time: round.time, points: round.raisins.state.points, eaten: round.raisins.count() }, sparks: sky?.points ?? 0 };
    },
    dispose() {
      disposed = true;
      face.dispose();
      if (round) letGo();
      if (eve) closeEve();
      sky?.dispose();
      flash.removeFromParent();
    },
  };
}
