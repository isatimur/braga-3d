#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lisbonDay } from '../src/festas-core.js';
import { dailyRoute, holdLinks, PENALTY_SPOT, readHolds, SAVE_KEY, SKATE_SPOT } from '../src/rodovia-play-core.js';
import { REPS_TO_WIN, STATIONS, WORKOUTS } from '../src/workout-core.js';
import { createSkateBot } from './skate-bot.mjs';

const arg = (key, fallback) => {
  const i = process.argv.indexOf(`--${key}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'http://127.0.0.1:5571/');
const OUT = arg('out', '');
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const DOC = read('../data/rodovia.json');
const LAYOUT = read('../assets/rodovia/layout.json');
const CRUX = read('../assets/rodovia/crux.json');
const HOLDS = readHolds(read('../assets/rodovia/holds.json'));
const ROUTE = dailyRoute(HOLDS, holdLinks(HOLDS), lisbonDay(new Date()).ymd);
const LEARN_TEXT = JSON.stringify(read('../data/learn.json')).toLowerCase();
const NEW_WORDS = [...DOC.words, ...DOC.gifts].filter((w) => !LEARN_TEXT.includes(`"pt":"${w.word.pt}"`)).length;
const TOWER_SPOT = [-212, 203];
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};

function installTools() {
  const b = window.__braga;
  const KX = Math.cos((41.5503 * Math.PI) / 180) * 111320;
  const ox = (-8.40262 + 8.42) * KX, oz = -(41.55375 - 41.5503) * 110574;
  const toWorld = ([x, z]) => [(ox + x) / 4, (oz + z) / 4];
  const here = () => [b.walk.position.x * 4 - ox, b.walk.position.z * 4 - oz];
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  const until = async (test, seconds) => {
    const end = performance.now() + seconds * 1000;
    while (performance.now() < end) {
      if (test()) return true;
      await pause(16);
    }
    return false;
  };
  const place = (p) => {
    const spot = b.walk.freeNear(...toWorld(p), 4);
    return !!spot && b.walk.teleport(spot.x, spot.z);
  };
  const face = ([x, z]) => {
    const [ax, az] = here();
    b.walk.turn(Math.atan2(x - ax, -(z - az)), 0);
  };
  async function walkTo(point, seconds) {
    const done = await until(() => {
      const at = here();
      if (Math.hypot(point[0] - at[0], point[1] - at[1]) < 0.7) return true;
      face(point);
      b.walk.setInput(0, 1);
      return false;
    }, seconds);
    b.walk.setInput(0, 0);
    return done;
  }
  window.__play = { here, pause, until, place, face, walkTo, toWorld };
}

async function openPark(browser, { phone = false, path = '', query = '', plain = false, map = false, weather = 'clear', save = null, prepare = async () => {} } = {}) {
  const context = await browser.newContext(phone ? { ...devices['Pixel 7'], serviceWorkers: 'block' } : { viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (/rodovia games? off|locals (off|failed)|local figure off|shader|GLSL/i.test(m.text()) && m.type() !== 'info') errors.push(m.text().slice(0, 200)); });
  if (save) await page.addInitScript(([key, value]) => { localStorage.getItem(key) || localStorage.setItem(key, value); }, [SAVE_KEY, JSON.stringify(save)]);
  await prepare(page);
  await page.goto(`${BASE}${path}?intro=0&lang=en${plain ? '' : '&rodovia=1'}${query}#${map ? '' : 'walk&'}time=day&weather=${weather}&live=0`, { waitUntil: 'load' });
  await page.waitForFunction((onMap) => window.__braga?.ready === true && (onMap ? !!document.querySelector('#games-toggle') : window.__braga.walk?.active === true), map, { timeout: 90000 });
  await page.evaluate(installTools);
  const who = phone ? 'phone' : 'desktop';
  const shot = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${who}-${name}.png` }); };
  return { page, context, errors, who, shot };
}
async function openGames(browser, at, options) {
  const opened = await openPark(browser, options);
  await opened.page.evaluate((p) => window.__play.place(p), at);
  await opened.page.waitForFunction(() => window.__braga.rodoviaPlay, null, { timeout: 60000 });
  await opened.page.waitForTimeout(1200);
  return opened;
}
async function closePark({ context, errors, who }, what) {
  report(errors.length === 0, `${who}: no error in ${what}${errors.length ? ` (${errors.join(' | ')})` : ''}`);
  await context.close();
}
const savedPark = (page) => page.evaluate(() => window.__braga.rodoviaPlay.save);
async function pressPlay({ page, who }, id, phone) {
  await page.waitForFunction(() => !document.querySelector('.hud-act')?.hidden || !document.querySelector('.hud-key')?.hidden, null, { timeout: 8000 });
  if (phone) await page.locator('.hud-act').tap();
  else await page.keyboard.press('KeyX');
  const started = await page.waitForFunction((want) => window.__braga.rodoviaPlay.gameId === want, id, { timeout: 8000 }).then(() => true, () => false);
  report(started, `${who}: the button starts "${id}"`);
  return started;
}

async function checkClimb(browser, phone) {
  const opened = await openGames(browser, TOWER_SPOT, { phone });
  const { page, who, shot } = opened;
  await page.evaluate((p) => window.__play.face(p), [-218.6, 196.4]);
  await page.waitForTimeout(700);
  await shot('climb-before');
  if (await pressPlay(opened, 'climb', phone)) {
    await page.waitForTimeout(1500);
    await shot('climb-start');
    const middle = Math.floor(ROUTE.path.length / 2);
    let lost = null;
    for (let i = 1; i < ROUTE.path.length && !lost; i++) {
      const target = ROUTE.path[i];
      const way = await page.evaluate((id) => Object.entries(window.__braga.rodoviaPlay.game?.climb.options() ?? {}).find(([, v]) => v === id)?.[0], target);
      if (!way) { lost = `no way to hold ${target}`; break; }
      if (phone) {
        await page.evaluate(async (w) => {
          window.__braga.walk.setInput(...{ left: [-1, 0], up: [0, 1], right: [1, 0] }[w]);
          await window.__play.pause(60);
          window.__braga.walk.setInput(0, 0);
        }, way);
      } else await page.keyboard.press({ left: 'KeyA', up: 'KeyW', right: 'KeyD' }[way], { delay: 60 });
      const moved = await page.evaluate((id) => window.__play.until(() => { const s = window.__braga.rodoviaPlay.game?.state; return !s || (s.at === id && s.moving === 0); }, 3), target);
      if (!moved) lost = `hold ${target} was not taken`;
      if (i === middle) { await page.waitForTimeout(250); await shot('climb-middle'); }
    }
    const top = await page.evaluate(() => ({ over: window.__braga.rodoviaPlay.game?.state.over, y: window.__braga.camera?.position.y }));
    await page.waitForTimeout(500);
    await shot('climb-top');
    report(!lost && top.over === 'top', `${who}: the climber reaches the top in ${ROUTE.path.length} holds${lost ? ` (${lost})` : ''}`);
    const down = await page.evaluate(() => window.__play.until(() => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, 9));
    const save = await savedPark(page);
    report(down && !(await page.evaluate(() => window.__braga.walk.state.blocked)), `${who}: the climber comes down and can walk`);
    report(save.best.climb > 0 && !!save.gifts.magnesio && save.ghost.trail.length === ROUTE.path.length, `${who}: the climb leaves a time (${save.best.climb} s), a ghost and the chalk`);
    if (!phone) {
      await page.evaluate((p) => window.__play.place(p), TOWER_SPOT);
      await page.waitForTimeout(500);
      await page.keyboard.press('KeyX');
      await page.waitForFunction(() => window.__braga.rodoviaPlay.game, null, { timeout: 8000 });
      await page.waitForTimeout(3000);
      await shot('climb-ghost');
      await page.keyboard.press('Space');
      const fell = await page.evaluate(() => window.__play.until(() => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, 6));
      report(fell, `${who}: a climber who lets go falls and stands up`);
      await page.evaluate((p) => window.__play.place(p), TOWER_SPOT);
      await page.waitForTimeout(500);
      await page.keyboard.press('KeyX');
      await page.waitForFunction(() => window.__braga.rodoviaPlay.game, null, { timeout: 8000 });
      await page.waitForTimeout(400);
      await page.keyboard.press('Escape');
      const left = await page.evaluate(() => window.__play.until(() => !window.__braga.walk.active && !window.__braga.rodoviaPlay.game, 4));
      report(left, `${who}: Escape in the middle of a climb leaves no game behind`);
    }
  }
  await closePark(opened, 'the climb');
}

function holdOnScreen({ level, hold }) {
  const { camera, rodoviaPlay } = window.__braga;
  const wall = rodoviaPlay.group.getObjectByName('crux-holds');
  const at = wall.matrixWorld.clone();
  wall.getMatrixAt(level * CRUX_HOLDS_EACH + hold, at);
  const v = camera.position.clone().setFromMatrixPosition(at).project(camera);
  const box = document.querySelector('canvas').getBoundingClientRect();
  return [box.left + ((v.x + 1) / 2) * box.width, box.top + ((1 - v.y) / 2) * box.height];
}

async function climbByHints(page, rows) {
  return page.evaluate(async (goal) => {
    const { game } = window.__braga.rodoviaPlay;
    for (let i = 0; i < 80 && game.phase() === 'climb' && Math.min(...game.state.rows.slice(0, 2)) < goal; i++) {
      game.go(game.crux.hint());
      await window.__play.pause(120);
    }
    return { phase: game.phase(), rows: [...game.state.rows], clips: game.state.clips };
  }, rows);
}

async function fallOnce(page) {
  return page.evaluate(async () => {
    const { game } = window.__braga.rodoviaPlay;
    game.state.energy = 0.001;
    await window.__play.until(() => game.phase() !== 'climb', 3);
    const fell = game.phase();
    if (fell === 'caught') await window.__play.until(() => game.phase() === 'climb', 4);
    return { fell, rows: [...game.state.rows], energy: game.state.energy, falls: game.state.falls };
  });
}

async function checkCrux(browser, phone) {
  const level = phone ? 0 : 1, id = `crux-${['easy', 'middle', 'hard'][level]}`;
  const opened = await openGames(browser, CRUX[level].foot, { phone });
  const { page, who, shot } = opened;
  await page.evaluate(`window.__holdOnScreen = ${String(holdOnScreen).replace('CRUX_HOLDS_EACH', CRUX[0].holds.length)}`);
  const route = DOC.games.crux.routes[['easy', 'middle', 'hard'][level]].en;
  const named = await page.waitForFunction((name) => { const el = document.querySelector('.hud-status'); return el && !el.hidden && el.textContent.includes(name); }, route, { timeout: 12000 }).then(() => true, () => false);
  report(named, `${who}: the screen names the route before the start ("${route}")`);
  await shot('crux-before');
  if (await pressPlay(opened, id, phone)) {
    await page.waitForTimeout(1300);
    await shot('crux-start');
    const whole = await page.evaluate(() => { const el = document.querySelector('.hud-objective-text'); return el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1; });
    report(whole, `${who}: the help fits the screen`);
    const rows = () => page.evaluate(() => window.__braga.rodoviaPlay.game.state.rows.join());
    const before = await rows();
    if (!phone) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(200);
      report(await rows() === before, `${who}: the button alone climbs nothing on this route`);
      await page.keyboard.down('KeyW');
      await page.evaluate(() => window.__play.until(() => window.__braga.rodoviaPlay.game.chosen(), 2));
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      await page.keyboard.press('KeyX');
      await page.keyboard.up('KeyW');
    } else await page.locator('.hud-act').tap();
    await page.waitForTimeout(500);
    const pressed = await rows();
    report(pressed !== before, `${who}: the button ${phone ? '' : 'right after a direction '}moves one limb (${before} to ${pressed})`);
    const [far, near, want] = await page.evaluate((lvl) => {
      const { crux } = window.__braga.rodoviaPlay.game;
      const { hold } = crux.hint();
      const top = Math.max(...crux.moves().map((m) => m.hold.row));
      return [window.__holdOnScreen({ level: lvl, hold: (top + 1) * 2 }), window.__holdOnScreen({ level: lvl, hold: hold.id }), hold.row];
    }, level);
    const tapAt = ([x, y]) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    await tapAt(far);
    await page.waitForTimeout(200);
    report(await rows() === pressed, `${who}: a tap on a hold out of reach takes nothing`);
    await tapAt(near);
    await page.waitForTimeout(400);
    const tapped = await rows();
    report(tapped !== pressed && tapped.split(',').includes(String(want)), `${who}: a tap on a hold takes it (${pressed} to ${tapped})`);
    const middle = await climbByHints(page, 9);
    await page.waitForTimeout(500);
    await shot('crux-middle');
    report(middle.clips === 1, `${who}: the rope is clipped at row 7`);
    const fallen = page.evaluate(() => window.__play.until(() => window.__braga.rodoviaPlay.game.phase() === 'caught', 4));
    const fall = fallOnce(page);
    await fallen;
    const told = DOC.games.crux.caught.en.replace('{n}', '1');
    const said = await page.waitForFunction((want) => { const el = document.querySelector('.hud-status'); return el && !el.hidden && el.textContent.includes(want); }, told, { timeout: 3000 }).then(() => true, () => false);
    report(said, `${who}: the screen tells of the fall ("${told}")`);
    await shot('crux-fall');
    const caught = await fall;
    report(caught.fell === 'caught' && Math.min(...caught.rows.slice(0, 2)) >= 7 && caught.energy > 90, `${who}: the rope holds a fall and gives the clip back (${caught.rows.join()})`);
    const top = await climbByHints(page, 99);
    await page.waitForTimeout(600);
    await shot('crux-top');
    const down = await page.evaluate(() => window.__play.until(() => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, 12));
    const save = await savedPark(page);
    report(!!save.gifts.magnesio, `${who}: a route to the top gives the chalk`);
    report(top.phase === 'won' && save.crux[level]?.points > 0 && save.crux[level].stars < 3, `${who}: the top leaves ${save.crux[level]?.points} points and ${save.crux[level]?.stars} stars after a fall`);
    report(down && !(await page.evaluate(() => window.__braga.walk.state.blocked)), `${who}: the rope brings the climber down to free ground`);
    await page.evaluate((p) => window.__play.place(p), CRUX[level].foot);
    await page.waitForTimeout(600);
    if (await pressPlay(opened, id, phone)) {
      await climbByHints(page, 5);
      if (phone) await page.locator('.rp-off').tap();
      else await page.keyboard.press('KeyQ');
      const free = await page.evaluate(() => window.__play.until(() => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, 5));
      const same = await savedPark(page);
      report(free && same.crux[level].points === save.crux[level].points && !(await page.locator('.rp-off').count()), `${who}: letting go brings the climber down and keeps the best result`);
    }
    if (!phone) {
      await page.evaluate((p) => window.__play.place(p), CRUX[2].foot);
      await page.waitForTimeout(600);
      if (await pressPlay(opened, 'crux-hard', phone)) {
        await climbByHints(page, 6);
        await fallOnce(page);
        await fallOnce(page);
        const last = await fallOnce(page);
        report(last.fell === 'lost' && await page.evaluate(() => window.__play.until(() => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, 8)), `${who}: the third fall ends the climb`);
      }
      await page.evaluate((p) => window.__play.place(p), CRUX[0].foot);
      await page.waitForTimeout(600);
      if (await pressPlay(opened, 'crux-easy', phone)) {
        await page.waitForTimeout(400);
        await page.keyboard.press('Escape');
        report(await page.evaluate(() => window.__play.until(() => !window.__braga.walk.active && !window.__braga.rodoviaPlay.game, 4)), `${who}: Escape on a route leaves no game behind`);
      }
    }
  }
  await closePark(opened, 'the three routes');
}

function watchSkate() {
  const { game } = window.__braga.rodoviaPlay;
  const { walk } = window.__braga;
  const turn = (a, b) => [0.223 * a + 0.975 * b, 0.975 * a - 0.223 * b];
  const bot = window.__makeSkateBot((x, z) => turn(x + 267.2, z - 233.6));
  const real = game.session.step;
  const seen = [], moments = [];
  let pressNext = false;
  const skate = window.__skate = { seen, frozen: null, wait: [], bot: false, across: false };
  game.session.step = (dt, x, z) => {
    if (skate.frozen) return [];
    if (skate.across) {
      const { body } = game.skater;
      if (body.mode === 'roll' && body.speed > 3) game.press();
      const events = real(dt, body.mode === 'air' && body.spin < Math.PI / 2 ? 1 : 0, 1);
      seen.push(...events);
      if (body.mode === 'fall' && body.fall < 0.7) skate.frozen = 'fall';
      return events;
    }
    if (skate.bot) {
      if (pressNext) game.press();
      const hands = bot.next(game.skater.body);
      pressNext = hands.press;
      walk.setInput(hands.x, hands.z);
    }
    const events = real(dt, x, z);
    seen.push(...events);
    const { body } = game.skater;
    const now = body.mode === 'grind' ? 'grind' : body.trick && body.trickLeft < 0.24 ? 'flip' : body.vert && body.vy < 1 ? 'air' : null;
    if (now && skate.wait.includes(now) && !moments.includes(now)) {
      moments.push(now);
      skate.frozen = now;
    }
    return events;
  };
}

async function installSkateBot(page) {
  await page.evaluate(`window.__makeSkateBot = ${createSkateBot}`);
  await page.evaluate(watchSkate);
}

async function checkSkate(browser, phone) {
  const opened = await openGames(browser, SKATE_SPOT, { phone });
  const { page, who, shot } = opened;
  if (await pressPlay(opened, 'skate', phone)) {
    await installSkateBot(page);
    await page.waitForTimeout(900);
    await shot('skate-start');
    if (phone) await page.locator('.hud-act').tap();
    else await page.keyboard.press('Space');
    report(await page.evaluate(() => window.__play.until(() => window.__skate.seen.some((e) => e.id === 'jump'), 2)), `${who}: the button makes the board jump`);
    await page.evaluate(() => window.__play.until(() => window.__braga.rodoviaPlay.game.skater.body.mode === 'roll', 2));
    await page.evaluate(() => { Object.assign(window.__skate, { bot: true, wait: ['grind', 'flip', 'air'] }); });
    for (const moment of ['grind', 'flip', 'air']) {
      const came = await page.waitForFunction((want) => window.__skate.frozen === want, moment, { timeout: 20000 }).then(() => true, () => false);
      report(came, `${who}: the line has a ${moment}`);
      if (!came) break;
      await page.waitForTimeout(700);
      await shot(`skate-${moment}`);
      await page.evaluate(() => { window.__skate.frozen = null; });
    }
    const end = await page.evaluate(async () => {
      const { game } = window.__braga.rodoviaPlay;
      await window.__play.until(() => game.state.best > 100, 15);
      window.__skate.bot = false;
      window.__braga.walk.setInput(0, 0);
      const { best } = game.state;
      game.state.left = Math.min(game.state.left, 0.3);
      await window.__play.until(() => game.state.over, 5);
      return { best, over: game.state.over, tricks: window.__skate.seen.filter((e) => e.id === 'land').flatMap((e) => e.tricks.map((x) => x.id)) };
    });
    await page.waitForTimeout(500);
    await shot('skate-end');
    const off = await page.evaluate(() => window.__play.until(() => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, 6));
    const save = await savedPark(page);
    report(end.over === 'win', `${who}: the line gives ${end.best} points (${end.tricks.join(', ')})`);
    report(save.best.skate === end.best && save.line?.points === end.best && !!save.gifts.skate, `${who}: the line leaves the points, the glow and the skateboard`);
    report(off && !(await page.evaluate(() => window.__braga.walk.state.blocked)), `${who}: the rider steps off on free ground`);
    await page.evaluate(() => window.__play.face([-245, 266]));
    await page.waitForTimeout(900);
    report(await page.evaluate(() => window.__braga.rodoviaPlay.group.getObjectByName('skate-trail').visible), `${who}: the best line of the day glows on the concrete`);
    await shot('skate-glow');
    if (!phone) {
      await page.evaluate((p) => window.__play.place(p), SKATE_SPOT);
      await page.waitForTimeout(500);
      if (await pressPlay(opened, 'skate', phone)) {
        await installSkateBot(page);
        await page.evaluate(() => { window.__skate.across = true; });
        report(await page.waitForFunction(() => window.__skate.frozen === 'fall', null, { timeout: 9000 }).then(() => true, () => false), `${who}: a landing across the board is a fall`);
        await page.waitForTimeout(400);
        await shot('skate-fall');
        await page.evaluate(() => { Object.assign(window.__skate, { frozen: null, across: false }); });
        await page.keyboard.press('Escape');
        report(await page.evaluate(() => window.__play.until(() => !window.__braga.walk.active && !window.__braga.rodoviaPlay.game, 4)), `${who}: Escape in the middle of a ride leaves no game behind`);
      }
    }
  }
  await closePark(opened, 'the skate park');
}

async function checkPenalty(browser, phone) {
  const opened = await openGames(browser, PENALTY_SPOT, { phone });
  const { page, who, shot } = opened;
  if (await pressPlay(opened, 'penalty', phone)) {
    await page.waitForTimeout(1600);
    await shot('penalty-aim');
    if (phone) await page.locator('.hud-act').tap();
    else await page.keyboard.press('KeyX');
    report(await page.evaluate(() => window.__play.until(() => window.__braga.rodoviaPlay.game.state.phase === 'height', 3)), `${who}: the button fixes the side`);
    const shoot = page.evaluate(async () => {
      const { game } = window.__braga.rodoviaPlay;
      const near = (v, want) => Math.abs(v - want) < 0.05;
      const { state } = game;
      const AIM = 1.14, SWEEP = 1.9;
      const height = () => (0.5 - 0.5 * Math.cos((state.time / SWEEP) * Math.PI * 2)) * AIM;
      const side = () => Math.sin((state.time / SWEEP) * Math.PI * 2) * AIM;
      for (let shot = state.shot; shot < 5; shot++) {
        await window.__play.until(() => state.phase !== 'fly', 4);
        if (state.phase === 'side') {
          await window.__play.until(() => near(side(), shot % 2 ? 0.9 : -0.9), 8);
          game.press();
        }
        await window.__play.until(() => near(height(), 0.9), 8);
        game.press();
        await window.__play.pause(50);
      }
      await window.__play.until(() => state.over, 5);
      return { over: state.over, goals: state.goals };
    });
    await page.evaluate(() => window.__play.until(() => { const s = window.__braga.rodoviaPlay.game.state; return s.shot === 2 && s.time > 0.42; }, 20));
    await shot('penalty-fly');
    const end = await shoot;
    const save = await savedPark(page);
    report(!!end.over && save.best.penalty === end.goals && (end.over !== 'win' || !!save.gifts.bola), `${who}: five shots, ${end.goals} goals, the save agrees`);
    report(await page.evaluate(() => window.__play.until(() => !window.__braga.walk.seated && !window.__braga.rodoviaPlay.game, 5)), `${who}: the player walks away after the last shot`);
  }
  await closePark(opened, 'the penalties');
}

async function checkWorkout(browser, phone) {
  const opened = await openGames(browser, STATIONS[0].foot, { phone });
  const { page, who, shot } = opened;
  if (await pressPlay(opened, 'workout-pull', phone)) {
    await page.waitForTimeout(1500);
    await shot('workout-hang');
    const trained = page.evaluate(async () => {
      const { game } = window.__braga.rodoviaPlay;
      const { state } = game;
      while (!state.over) {
        const { beat, nextBeat } = state;
        await window.__play.until(() => state.over || state.time >= nextBeat, 5);
        game.press();
        await window.__play.until(() => state.over || state.beat !== beat, 5);
      }
      return state.reps;
    });
    await page.waitForFunction(() => { const g = window.__braga.rodoviaPlay.game; return g?.state.reps > 1 && g.set.effort() > 0.9; }, null, { timeout: 20000, polling: 'raf' });
    await shot('workout-up');
    const reps = await trained;
    const save = await savedPark(page);
    report(reps >= REPS_TO_WIN && save.workout[0] === reps, `${who}: a set in time gives ${reps} pull-ups, the save agrees`);
    report(await page.evaluate(() => window.__play.until(() => !window.__braga.walk.seated && !window.__braga.rodoviaPlay.game, 5)), `${who}: the player steps down after the set`);
  }
  await closePark(opened, 'the bars');
}

async function checkLetGo(browser, level) {
  const id = `workout-${WORKOUTS[level]}`;
  const opened = await openGames(browser, STATIONS[level].foot, {});
  const { page, who, shot } = opened;
  if (await pressPlay(opened, id, false)) {
    await page.evaluate(async () => {
      const { game } = window.__braga.rodoviaPlay;
      await window.__play.until(() => game.state.time >= game.state.nextBeat, 9);
      game.press();
      await window.__play.until(() => game.set.effort() > 0.9, 3);
    });
    await shot(id);
    await page.keyboard.press('KeyQ');
    const down = await page.evaluate(() => window.__play.until(() => !window.__braga.walk.seated && !window.__braga.rodoviaPlay.game, 3));
    const save = await savedPark(page);
    report(down && save.workout[level] === 1 && await page.locator('.rp-off').count() === 0, `${who}: Q ends "${id}" and keeps the one repetition`);
  }
  await closePark(opened, id);
}

const NATAL_SAVE = 'braga-natal-v1';
async function checkNatal(browser) {
  const on = (day, seed = null) => async (page) => {
    await page.clock.setFixedTime(new Date(day));
    if (seed) await page.addInitScript(([key, value]) => { localStorage.getItem(key) || localStorage.setItem(key, value); }, [NATAL_SAVE, JSON.stringify(seed)]);
  };
  const opened = await openPark(browser, { phone: true, path: 'play', plain: true, prepare: on('2026-12-23T15:00:00Z', { 2026: ['tree', 'wheel'] }) });
  const { page, who, shot } = opened;
  await page.locator('#hud .hud-games').tap();
  await page.locator('.gm [data-game="natal-carousel"]').tap({ timeout: 10000 });
  await page.waitForFunction(() => !window.__braga.hud.openId, null, { timeout: 60000 });
  report(await page.evaluate(() => window.__play.until(() => window.__braga.walk.seated && window.__braga.natalGames.finished().size === 3, 5)), `${who}: one tap in the sheet starts the carousel and marks it`);
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.__braga.walk.standUp());
  const shown = await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key))[2026].includes('shown'), NATAL_SAVE, { timeout: 8000 }).then(() => true, () => false);
  await page.waitForTimeout(2500);
  await shot('natal-fireworks');
  report(shown && await page.evaluate(() => window.__braga.walk.seated), `${who}: the third stop sets off the fireworks after the ride`);
  report(await page.evaluate(() => window.__play.until(() => !window.__braga.walk.seated, 10)), `${who}: after the fireworks the visitor walks on`);
  await closePark(opened, 'the Christmas square');
  const late = await openPark(browser, { phone: true, path: 'play', plain: true, prepare: on('2027-01-08T15:00:00Z') });
  await late.page.locator('#hud .hud-games').tap();
  await late.page.waitForTimeout(2500);
  report(await late.page.locator('.gm [data-game="skate"]').isVisible() && await late.page.locator('.gm-christmas').count() === 0, `${late.who}: on 8 January the sheet has no Christmas section`);
  await closePark(late, 'the sheet after Christmas');
}

async function checkWords(browser, phone) {
  const almost = { v: 1, best: { climb: 20, skate: 900, penalty: 3 }, ghost: null, words: DOC.words.slice(1).map((w) => w.id), bridges: [0, 1, 2], gifts: { magnesio: 20261220, skate: 20261220, bola: 20261221 } };
  const [first] = DOC.words;
  const opened = await openGames(browser, first.at, { phone, path: 'play', query: '&play3=1', save: almost });
  const { page, who, shot } = opened;
  await page.waitForFunction(() => window.__braga.hud, null, { timeout: 5000 });
  await page.evaluate(() => { const { walk } = window.__braga; if (walk.riding) walk.dismount(); });
  await page.waitForTimeout(500);
  if (phone) await page.locator('.hud-act').tap();
  else await page.keyboard.press('KeyX');
  await page.waitForTimeout(700);
  await shot('word-card');
  const cardText = await page.evaluate(() => document.querySelector('.rp-card')?.textContent ?? '');
  report(cardText.includes(first.word.pt) && cardText.includes(first.sentence.pt), `${who}: the card teaches "${first.word.pt}"`);
  await page.evaluate(() => window.__braga.hud.close('rodovia-word'));
  const [ax, az, bx, bz] = LAYOUT.crossings[3];
  const crossed = await page.evaluate(async ([from, to]) => {
    window.__play.place(from);
    return window.__play.walkTo(to, 14);
  }, [[ax, az], [(ax + bx) / 2, (az + bz) / 2]]);
  await page.waitForTimeout(500);
  const save = await savedPark(page);
  report(crossed && save.bridges.length === 4, `${who}: the fourth bridge counts`);
  report(DOC.gifts.every((g) => save.gifts[g.id]), `${who}: the words, the bridges and the games give all ${DOC.gifts.length} gifts`);
  const learned = await page.evaluate((want) => window.__play.until(() => Object.keys(JSON.parse(localStorage.getItem('braga-learn-v1') || '{}').items || {}).filter((k) => k.startsWith('r:')).length === want, 20), NEW_WORDS);
  report(learned, `${who}: the phrase book has the ${NEW_WORDS} words it did not have`);
  if (phone) await page.evaluate(() => document.querySelector('#mochila-toggle').click());
  else await page.keyboard.press('KeyB');
  await page.waitForSelector('.mo-sec[data-sec="park"]', { timeout: 9000 });
  const bag = await page.evaluate(() => {
    const sec = document.querySelector('.mo-sec[data-sec="park"]');
    sec.scrollIntoView({ block: 'start' });
    sec.querySelector('.mo-slot').click();
    return { slots: sec.querySelectorAll('.mo-slot').length, empty: sec.querySelectorAll('.is-empty').length, detail: sec.querySelector('.mo-detail').textContent };
  });
  await page.waitForTimeout(400);
  await shot('backpack');
  report(bag.slots === DOC.gifts.length && bag.empty === 0 && bag.detail.includes(DOC.gifts[0].word.pt), `${who}: the backpack shows the park with ${bag.slots} things`);
  await page.evaluate(() => window.__braga.hud.close('mochila'));
  await closePark(opened, 'the words and the backpack');
}

const DOORS = [['climb', TOWER_SPOT, 'Living Tower'], ...['easy', 'middle', 'hard'].map((route, i) => [`crux-${route}`, CRUX[i].foot, DOC.games.crux.routes[route].en]), ...WORKOUTS.map((id, i) => [`workout-${id}`, STATIONS[i].foot, DOC.games.workout.routes[id].en]), ['skate', SKATE_SPOT, 'The Line'], ['penalty', PENALTY_SPOT, 'Penalties']];
async function checkMenu(browser) {
  const opened = await openPark(browser, { phone: true, path: 'play', plain: true });
  const { page, who, shot } = opened;
  const far = await page.evaluate(() => { const [x, z] = window.__play.here(); return !window.__braga.rodovia && Math.hypot(x, z) > 700; });
  await page.locator('#hud .hud-games').tap();
  await page.waitForTimeout(600);
  await shot('games-sheet');
  report(far && await page.locator('.gm [data-game]:not([data-game^="natal-"])').count() === DOORS.length + 4,`${who}: the games sheet opens in the old town with every game`);
  for (const [id, at, name] of DOORS) {
    if (!(await page.locator('.gm').isVisible())) await page.locator('#hud .hud-games').tap();
    await page.locator(`.gm [data-game="${id}"]`).tap();
    await page.waitForFunction(() => !window.__braga.hud.openId, null, { timeout: 60000 });
    const label = await page.waitForFunction((want) => { const { action, status } = window.__braga.hud.state; return action === 'rodovia-play' && status?.includes(want); }, name, { timeout: 8000 }).then(() => true, () => false);
    const gap = await page.evaluate((to) => { const [x, z] = window.__play.here(); return Math.hypot(x - to[0], z - to[1]); }, at);
    await page.waitForTimeout(700);
    await shot(`door-${id}`);
    report(label && gap < 4.5, `${who}: "${id}" in the sheet brings the walker to its Play button (${gap.toFixed(1)} m)`);
  }
  await closePark(opened, 'the way from the old town');
}

async function checkMapGames(browser) {
  const opened = await openPark(browser, { map: true, plain: true });
  const { page, who, shot } = opened;
  if (!(await page.locator('#games-toggle').isVisible())) await page.locator('#tools-toggle').click();
  await page.locator('#games-toggle').click();
  await page.waitForTimeout(600);
  await shot('map-games');
  await page.locator('.gm [data-game="skate"]').click();
  const came = await page.waitForFunction(([x, z]) => {
    const b = window.__braga;
    if (!b.walk?.active || !b.rodoviaPlay) return false;
    const [hx, hz] = window.__play.here();
    return Math.hypot(hx - x, hz - z) < 4.5;
  }, SKATE_SPOT, { timeout: 60000 }).then(() => true, () => false);
  await page.waitForTimeout(900);
  await shot('map-to-skate');
  report(came, `${who}: a game picked on the map starts the walk at that game`);
  await closePark(opened, 'the way from the map');
}

const NEIGHBOUR_IDS = JSON.parse(readFileSync(new URL('../data/locals.json', import.meta.url), 'utf8')).people.map((p) => p.id);
const focusStays = (page) => page.evaluate(() => !!document.activeElement.closest('.lc'));
const NEIGHBOUR_GAMES = {
  async musica(page) {
    await page.locator('.lc .is-main').first().click();
    return page.evaluate(async () => {
      const clap = document.querySelector('.lc .is-big');
      const dots = [...document.querySelectorAll('.lc-beats i')];
      for (const dot of dots) {
        await window.__play.until(() => dot.classList.contains('is-now'), 9);
        clap.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
      }
      await window.__play.until(() => !window.__braga.locals.state.busy, 9);
      document.querySelector('.lc .is-main').click();
      return !window.__braga.locals.state.busy && /^Spot on! [5-8] of 8/.test(document.querySelector('.lc-line').textContent);
    });
  },
  async castanhas(page) {
    await page.locator('.lc .is-main').first().click();
    for (let nut = 0; nut < 6; nut++) await page.locator('.lc-nut:not(:disabled)').first().click();
    return focusStays(page);
  },
  async estudante(page) {
    await page.locator('.lc .is-main').first().click();
    await page.locator('.lc-stage .lc-btn').first().click();
    return await page.locator('.lc .is-right').count() === 1 && await focusStays(page);
  },
};
async function checkNeighbours(browser, phone) {
  const opened = await openPark(browser, { phone, map: true, plain: true });
  const { page, who, shot } = opened;
  if (!(await page.locator('#games-toggle').isVisible())) await page.locator('#tools-toggle').click();
  await page.locator('#games-toggle').click();
  await page.locator('.gm [data-game="neighbours"]').click();
  await page.waitForFunction(() => window.__braga.walk?.active && window.__braga.locals, null, { timeout: 60000 });
  const met = [];
  for (let n = 0; n < NEIGHBOUR_IDS.length; n++) {
    if (n) {
      await page.locator('#hud .hud-games').click();
      await page.locator('.gm [data-game="neighbours"]').click();
    }
    const id = await page.waitForFunction((known) => { const { near, people } = window.__braga.locals.state; return near && !known.includes(near) && people.find((p) => p.id === near).rich && near; }, met, { timeout: 25000 }).then((h) => h.jsonValue(), () => null);
    if (!id) { report(false, `${who}: neighbour ${n + 1} is within reach after one tap`); break; }
    met.push(id);
    await page.waitForTimeout(500);
    await shot(`neighbour-${id}`);
    if (phone) await page.locator('.hud-act').tap();
    else await page.keyboard.press('KeyH');
    await page.waitForSelector('.lc', { timeout: 5000 });
    if (NEIGHBOUR_GAMES[id]) {
      report(await NEIGHBOUR_GAMES[id](page), `${who}: the game of "${id}" ends well`);
      await shot(`neighbour-${id}-end`);
    }
    await page.evaluate(() => window.__braga.hud.close('local'));
  }
  report(met.length === NEIGHBOUR_IDS.length && await page.evaluate(() => window.__play.until(() => window.__braga.locals.state.save.party, 5)), `${who}: "Neighbours" in the sheet leads to all ${met.length}, one tap each, and the party starts`);
  await closePark(opened, 'the neighbours');
}

async function checkCafeDoor(browser, phone) {
  const opened = await openPark(browser, { phone, map: true, plain: true });
  const { page, who, shot } = opened;
  const atTheDoor = () => page.waitForFunction(() => {
    const { ready, walk, hud } = window.__braga ?? {};
    return ready && walk?.active && hud.state.action === 'cafe-door';
  }, null, { timeout: 90000 }).then(() => true, () => false);
  const enter = () => (phone ? page.locator('.hud-act').tap() : page.keyboard.press('KeyI'));
  const inTheCafe = () => page.waitForURL(/\/maria-luisa\/\?lang=en&from=walk/, { timeout: 15000 }).then(() => true, () => false);
  if (!(await page.locator('#games-toggle').isVisible())) await page.locator('#tools-toggle').click();
  await page.locator('#games-toggle').click();
  await page.locator('.gm [data-game="cafe"]').click();
  report(await atTheDoor(), `${who}: the café in the sheet brings the walker to its door`);
  await page.waitForTimeout(2500);
  await shot('cafe-door');
  await enter();
  report(await inTheCafe(), `${who}: the button at the door opens the café`);
  await page.goBack();
  report(await atTheDoor() && /time=day/.test(page.url()), `${who}: the Back button of the browser ends at the door, at the same time of day`);
  await enter();
  report(await inTheCafe(), `${who}: the door opens a second time`);
  await page.locator('#enter').click();
  await page.locator('#views').waitFor({ state: 'visible' });
  await page.waitForTimeout(3500);
  await shot('cafe-inside');
  await page.locator('#back').click();
  report(await atTheDoor() && /time=day/.test(page.url()), `${who}: the way out of the café ends at its door, at the same time of day`);
  await page.goto(`${BASE}maria-luisa/?lang=en&from=walk`);
  await page.locator('#back[href*="walk=maria-luisa"]').click();
  report(await atTheDoor(), `${who}: a copied café address leads out to the door too`);
  await closePark(opened, 'the café visit');
}

async function checkCafeFromPlay(browser) {
  const opened = await openPark(browser, { path: 'play', plain: true, query: '&meet=parque&quality=high', weather: 'rain' });
  const { page, who } = opened;
  report(await page.waitForFunction(() => window.__braga.rodoviaPlay, null, { timeout: 60000 }).then(() => true, () => false), `${who}: the invitation on /play leads to the park`);
  await page.locator('#hud .hud-games').click();
  await page.locator('.gm [data-game="cafe"]').click();
  const metresToCafe = () => page.evaluate(() => {
    const { walk, project } = window.__braga;
    const cafe = project(41.5490233, -8.4212293);
    return Math.hypot(walk.position.x - cafe.x, walk.position.z - cafe.z) * 4;
  });
  const atTheDoor = () => page.waitForFunction(() => window.__braga?.ready && window.__braga.hud?.state.action === 'cafe-door', null, { timeout: 90000 }).then(() => true, () => false);
  const first = await atTheDoor() && await metresToCafe();
  for (const [way, leave] of [['Back', () => page.goBack()], ['the exit link', () => page.locator('#back').click()]]) {
    await page.keyboard.press('KeyI');
    await page.waitForURL(/\/maria-luisa\/\?/, { timeout: 15000 });
    await leave();
    const back = await atTheDoor();
    await page.waitForTimeout(6000);
    const metres = await metresToCafe();
    const { pathname, searchParams, hash } = new URL(page.url());
    report(pathname === '/play' && searchParams.get('quality') === 'high' && !searchParams.has('meet') && /weather=rain/.test(hash), `${who}: ${way} keeps the page, its settings and the rain (${pathname}${hash})`);
    report(await page.evaluate(() => {
      const { startAt, project } = window.__braga;
      const cafe = project(41.5490233, -8.4212293);
      return startAt.x === cafe.x && startAt.z === cafe.z;
    }), `${who}: after ${way} the city is built from the café outwards`);
    report(back && Math.abs(metres - first) < 0.5, `${who}: from /play with an invitation, ${way} ends at the same door on /play (${metres.toFixed(1)} m, first ${Number(first).toFixed(1)} m)`);
  }
  await closePark(opened, 'the café visit from /play');
}

async function checkBadLine(browser) {
  const parts = '**/assets/rodovia/parts.bin*';
  const opened = await openPark(browser, { path: 'play', plain: true, prepare: (p) => p.route(parts, (r) => r.abort()) });
  const { page, context, who } = opened;
  await page.keyboard.press('KeyJ');
  report(await page.evaluate(() => window.__braga.hud.openId === 'games' && !!document.activeElement.closest('#hud-sheets')), `${who}: J opens the games sheet and the focus goes into it`);
  await page.locator('.gm [data-game="climb"]').click();
  const told = await page.waitForFunction((line) => window.__braga.hud.state.toast === line, DOC.ui.closed.en, { timeout: 15000 }).then(() => true, () => false);
  report(told && await page.evaluate(() => !window.__braga.rodovia), `${who}: with no park file the visitor stays and reads why`);
  await page.unroute(parts);
  await page.route(parts, async (r) => { await new Promise((done) => setTimeout(done, 2500)); await r.continue(); });
  const before = await page.evaluate(() => window.__play.here());
  await page.locator('#hud .hud-games').click();
  await page.locator('.gm [data-game="climb"]').click();
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  const loaded = await page.waitForFunction(() => window.__braga.rodoviaPlay, null, { timeout: 30000 }).then(() => true, () => false);
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => window.__play.here());
  report(loaded && Math.hypot(before[0] - after[0], before[1] - after[1]) < 3, `${who}: the second try loads the park, and a closed sheet keeps the visitor where they are`);
  await page.locator('#hud .hud-games').click();
  await page.locator('.gm [data-game="climb"]').click();
  await page.waitForFunction(() => window.__braga.hud.state.action === 'rodovia-play', null, { timeout: 8000 }).then(() => report(true, `${who}: the third tap goes to the tower`), () => report(false, `${who}: the third tap goes to the tower`));
  await context.close();
}

async function checkSwitchedOff(browser) {
  const opened = await openPark(browser, { plain: true, query: '&rodovia=0' });
  const { page } = opened;
  await page.evaluate((p) => window.__play.place(p), TOWER_SPOT);
  await page.waitForTimeout(3000);
  report(await page.evaluate(() => !window.__braga.rodovia && !document.querySelector('.hud-games') && !document.querySelector('#games-toggle')), 'rodovia=0: no park and no games button');
  await closePark(opened, 'the city with no park');
}

async function checkSpots(browser) {
  const opened = await openGames(browser, TOWER_SPOT, {});
  const { page, who } = opened;
  const shut = await page.evaluate((spots) => {
    const STEP = 0.5, X0 = -320, Z0 = -140, W = 1160, H = 980;
    const free = ([x, z]) => window.__braga.walk.free(...window.__play.toWorld([x, z]));
    const cell = ([x, z]) => Math.round((z - Z0) / STEP) * W + Math.round((x - X0) / STEP);
    const point = (c) => [X0 + (c % W) * STEP, Z0 + Math.floor(c / W) * STEP];
    const seen = new Uint8Array(W * H), queue = [cell(spots[0][1])];
    seen[queue[0]] = 1;
    for (let q = 0; q < queue.length; q++) {
      for (const d of [1, -1, W, -W]) {
        const n = queue[q] + d;
        if (n < 0 || n >= seen.length || seen[n]) continue;
        seen[n] = free(point(n)) ? 1 : 2;
        if (seen[n] === 1) queue.push(n);
      }
    }
    return spots.filter(([, p]) => seen[cell(p)] !== 1).map(([name]) => name);
  }, [['climb', TOWER_SPOT], ...CRUX.map(({ foot }, i) => [`crux ${i + 1}`, foot]), ...STATIONS.map(({ foot }, i) => [WORKOUTS[i], foot]), ['skate', SKATE_SPOT], ['penalty', PENALTY_SPOT.map(Math.round)], ...DOC.words.map((w) => [w.id, w.at])]);
  report(shut.length === 0, `${who}: a path joins every game and every word${shut.length ? ` (closed: ${shut.join(', ')})` : ''}`);
  await closePark(opened, 'the walk between the spots');
}

async function checkNoText(browser) {
  const opened = await openPark(browser, { prepare: (p) => p.route('**/data/rodovia.json*', (r) => r.fulfill({ status: 404, body: '' })) });
  const { page } = opened;
  await page.evaluate((p) => window.__play.place(p), TOWER_SPOT);
  await page.waitForFunction(() => window.__braga.rodovia, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  report(await page.evaluate(() => !window.__braga.rodoviaPlay && window.__braga.walk.active), 'no text file: the park stands and offers no game');
  await closePark(opened, 'the park with no text');
}

async function checkNoRoutes(browser) {
  const opened = await openGames(browser, TOWER_SPOT, { prepare: (p) => p.route('**/assets/rodovia/crux.json*', (r) => r.fulfill({ status: 404, body: '' })) });
  report(await pressPlay(opened, 'climb', false), 'no route file: the daily climb still starts');
  await closePark(opened, 'the park with no route file');
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const TOGETHER = 3;
const tasks = {
  climb: () => checkClimb(browser, false), climbPhone: () => checkClimb(browser, true), crux: () => checkCrux(browser, false), cruxPhone: () => checkCrux(browser, true), skate: () => checkSkate(browser, false), skatePhone: () => checkSkate(browser, true),
  penalty: () => checkPenalty(browser, false), penaltyPhone: () => checkPenalty(browser, true), words: () => checkWords(browser, false), wordsPhone: () => checkWords(browser, true),
  workout: () => checkWorkout(browser, false), workoutPhone: () => checkWorkout(browser, true), pushUps: () => checkLetGo(browser, 1), legRaises: () => checkLetGo(browser, 2), natal: () => checkNatal(browser), neighbours: () => checkNeighbours(browser, false), neighboursPhone: () => checkNeighbours(browser, true),
  cafeDoor: () => checkCafeDoor(browser, false), cafeDoorPhone: () => checkCafeDoor(browser, true), cafePlay: () => checkCafeFromPlay(browser),
  menu: () => checkMenu(browser), mapGames: () => checkMapGames(browser), badLine: () => checkBadLine(browser), off: () => checkSwitchedOff(browser), spots: () => checkSpots(browser), noText: () => checkNoText(browser), noRoutes: () => checkNoRoutes(browser),
};
const waiting = arg('only', '') ? arg('only', '').split(',') : Object.keys(tasks);
try {
  const worker = async () => {
    while (waiting.length) {
      const name = waiting.shift();
      await tasks[name]().catch((e) => report(false, `${name}: ${String(e).slice(0, 300)}`));
    }
  };
  await Promise.all(Array.from({ length: TOGETHER }, worker));
} finally {
  await browser.close();
}
console.log(failures.length ? `${failures.length} failed` : 'all passed');
process.exit(failures.length ? 1 : 0);
