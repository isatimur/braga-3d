#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lisbonDay } from '../src/festas-core.js';
import { ARRIVAL, dailyRoute,holdLinks, LINE_START, PENALTY_SPOT, readHolds, SAVE_KEY } from '../src/rodovia-play-core.js';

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

async function openPark(browser, { phone = false, path = '', query = '', save = null, prepare = async () => {} } = {}) {
  const context = await browser.newContext(phone ? { ...devices['Pixel 7'], serviceWorkers: 'block' } : { viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (/rodovia games? off|shader|GLSL/i.test(m.text()) && m.type() !== 'info') errors.push(m.text().slice(0, 200)); });
  if (save) await page.addInitScript(([key, value]) => { localStorage.getItem(key) || localStorage.setItem(key, value); }, [SAVE_KEY, JSON.stringify(save)]);
  await prepare(page);
  await page.goto(`${BASE}${path}?intro=0&lang=en&rodovia=1${query}#walk&time=day&weather=clear&live=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__braga?.ready === true && window.__braga.walk?.active === true, null, { timeout: 90000 });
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

async function checkLine(browser, phone) {
  const opened = await openGames(browser, LINE_START, { phone });
  const { page, who, shot } = opened;
  if (await pressPlay(opened, 'line', phone)) {
    await page.waitForTimeout(600);
    await shot('line-start');
    const ride = page.evaluate(async () => {
      const b = window.__braga, p = window.__play, { rings, state } = b.rodoviaPlay.game;
      await p.until(() => {
        const ring = rings[state.next], riding = b.walk.riding;
        if (state.over || !ring || !riding) return true;
        const [x, z] = p.here();
        const far = Math.hypot(ring.x - x, ring.z - z);
        const want = Math.atan2(ring.x - x, -(ring.z - z));
        const off = Math.atan2(Math.sin(want - riding.heading), Math.cos(want - riding.heading));
        const fast = riding.speedKmh > 17 || (Math.abs(off) > 0.7 && riding.speedKmh > 8);
        b.walk.setInput(Math.max(-1, Math.min(1, off * 2.5)), fast ? -0.3 : 0.8);
        if (ring.high && far < 2.4) b.walk.jump();
        return false;
      }, 62);
      b.walk.setInput(0, 0);
      return { over: state.over, next: state.next, points: state.points, left: state.left, total: rings.length };
    });
    await page.waitForTimeout(3500);
    await shot('line-ride');
    const end = await ride;
    await page.waitForTimeout(500);
    await shot('line-end');
    const save = await savedPark(page);
    report(end.over === 'win', `${who}: a rider passes ${end.next} of ${end.total} rings (${end.points} points, ${Math.round(end.left)} s left)`);
    report(save.best.line === end.points && !!save.gifts.skate, `${who}: the line leaves the points and the skateboard`);
    report(await page.evaluate(() => !window.__braga.walk.riding && !window.__braga.walk.state.blocked), `${who}: the rider steps off on free ground`);
  }
  await closePark(opened, 'the line');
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

async function checkWords(browser, phone) {
  const almost = { v: 1, best: { climb: 20, line: 900, penalty: 3 }, ghost: null, words: DOC.words.slice(1).map((w) => w.id), bridges: [0, 1, 2], gifts: { magnesio: 20261220, skate: 20261220, bola: 20261221 } };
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

async function checkMenu(browser) {
  const opened = await openPark(browser, { phone: true, path: 'play' });
  const { page, who } = opened;
  const far = await page.evaluate(() => { const [x, z] = window.__play.here(); return !window.__braga.rodovia && Math.hypot(x, z) > 700; });
  await page.locator('.hud-menu-btn').tap();
  await page.locator('#hud-menu').getByText('Parque da Rodovia').tap();
  const came = await page.evaluate((to) => { const [x, z] = window.__play.here(); return Math.hypot(x - to[0], z - to[1]) < 8; }, ARRIVAL);
  const ready = await page.waitForFunction(() => window.__braga.rodoviaPlay, null, { timeout: 60000 }).then(() => true, () => false);
  report(far && came && ready, `${who}: the menu brings a walker from the old town to the games`);
  await closePark(opened, 'the way from the old town');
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
  }, [['climb', TOWER_SPOT], ['line', LINE_START], ['penalty', PENALTY_SPOT.map(Math.round)], ...DOC.words.map((w) => [w.id, w.at])]);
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

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const TOGETHER = 3;
const tasks = {
  climb: () => checkClimb(browser, false), climbPhone: () => checkClimb(browser, true), line: () => checkLine(browser, false), linePhone: () => checkLine(browser, true),
  penalty: () => checkPenalty(browser, false), penaltyPhone: () => checkPenalty(browser, true), words: () => checkWords(browser, false), wordsPhone: () => checkWords(browser, true),
  menu: () => checkMenu(browser), spots: () => checkSpots(browser), noText: () => checkNoText(browser),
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
