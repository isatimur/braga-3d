#!/usr/bin/env node
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HEROES } from '../src/heroes-core.js';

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

const GAMES = ['climb', 'crux-easy', 'workout-pull', 'skate', 'penalty'];
const PLAYERS = ['tomas', 'olivia', 'clara'];
const WALK = '?intro=0&lang=en#walk&time=day&weather=clear&live=0';
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function open(options) {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(BASE + WALK);
  await walking(page);
  const shot = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` }); };
  const close = async (who) => {
    report(!errors.length, `${who}: no page error${errors.length ? ` (${errors[0]})` : ''}`);
    await context.close();
  };
  return { page, shot, close };
}
const walking = (page) => page.waitForFunction(() => window.__braga?.ready && window.__braga.walk?.active && window.__braga.walk.hero && window.__braga.heroes, null, { timeout: 60000 });
const becomes = (page, test, what, ms = 15000) => page.waitForFunction(test, what, { timeout: ms }).then(() => true, () => false);
const wears = (page, id) => becomes(page, (want) => window.__braga.walk.hero === want && document.querySelector(`[data-hero="${want}"]`)?.getAttribute('aria-pressed') === 'true', id);
const heightOf = (page) => page.evaluate(() => {
  const root = window.__braga.scene.getObjectByName('walk-figure');
  let head = null, foot = null;
  root.traverse((o) => {
    if (!o.isBone) return;
    if (/head_end$/.test(o.name)) head = o;
    if (/LeftFoot$/.test(o.name)) foot = o;
  });
  const top = head.getWorldPosition(root.position.clone()), low = foot.getWorldPosition(root.position.clone());
  return top.distanceTo(low) * 4;
});

async function openSheet(page, press) {
  await press('.hud-menu-btn');
  await press('.hud-menu-item[data-menu-id="heroes"]');
  return becomes(page, () => window.__braga.hud.openId === 'heroes', null, 4000);
}

async function checkChoice(who, options) {
  const { page, shot, close } = await open(options);
  const press = (selector) => (options.hasTouch ? page.locator(selector).tap() : page.locator(selector).click());
  report(await page.evaluate(() => window.__braga.walk.hero) === HEROES[0].id, `${who}: a new visitor is ${HEROES[0].id}`);
  report(await openSheet(page, press), `${who}: the walk menu opens the characters`);
  await page.waitForFunction(() => [...document.querySelectorAll('.hero-pick img')].every((img) => img.complete), null, { timeout: 8000 });
  await page.waitForTimeout(500);
  const seen = await page.evaluate(() => [...document.querySelectorAll('.hero-pick')].map((button) => {
    const box = button.getBoundingClientRect(), sheet = button.closest('.hud-sheet').getBoundingClientRect(), face = button.querySelector('img');
    return { name: button.textContent, picture: face.naturalWidth > 0, inside: box.left >= sheet.left && box.right <= sheet.right, big: box.width >= 44 && box.height >= 44, fits: button.scrollWidth <= button.clientWidth };
  }));
  report(seen.length === HEROES.length && seen.every(({ name, picture, inside, big, fits }) => name && picture && inside && big && fits), `${who}: ${seen.length} characters with pictures fit the sheet`);
  await shot(`${who}-sheet`);
  await press('[data-hero="clara"]');
  report(await wears(page, 'clara'), `${who}: a tap changes the hero`);
  await page.waitForTimeout(700);
  await shot(`${who}-clara`);
  report(await page.locator('.hero-pick[aria-pressed="true"]').count() === 1 && !(await page.locator('.hero-pick[aria-busy]').count()), `${who}: one character is marked`);
  await page.route('**/passante-6.glb', (route) => route.abort());
  await press('[data-hero="sofia"]');
  report(await page.locator('.hero-note', { hasText: 'Could not load the character' }).waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false), `${who}: a lost connection is told`);
  report(await wears(page, 'clara'), `${who}: and the hero stays`);
  let release = null;
  await page.route('**/passante-5.glb', async (route) => {
    await new Promise((done) => { release = done; });
    await route.continue();
  });
  await press('[data-hero="nuno"]');
  await page.evaluate(() => window.__braga.walk.stop());
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__braga.walk.start());
  release();
  report(await becomes(page, () => window.__braga.walk.hero === 'nuno', null), `${who}: a choice on a slow line survives leaving the walk`);
  await openSheet(page, press);
  await press('[data-hero="clara"]');
  await wears(page, 'clara');
  await page.goto('about:blank');
  await page.goto(BASE + WALK);
  await walking(page);
  report(await page.evaluate(() => window.__braga.walk.hero) === 'clara', `${who}: the next visit starts with the same hero`);
  await close(who);
}

async function checkFailedStart() {
  const who = 'first load';
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  let release = null;
  await page.route('**/3d/heroi.glb', async (route) => {
    await new Promise((done) => { release = done; });
    await route.continue().catch(() => {});
  }, { times: 1 });
  await page.route('**/passante-1.glb', (route) => route.abort());
  await page.goto(BASE + WALK);
  await page.waitForFunction(() => window.__braga?.ready && window.__braga.walk?.active && window.__braga.heroes, null, { timeout: 60000 });
  await page.evaluate(() => window.__braga.heroes.open());
  report(await page.locator('.hero-pick[aria-pressed="true"]').count() === 0, `${who}: nobody is marked before the first model`);
  await page.locator('[data-hero="clara"]').click();
  await page.waitForTimeout(500);
  release();
  report(await wears(page, HEROES[0].id), `${who}: a lost choice before the first model ends with the first hero, marked in the sheet`);
  await context.close();
}

async function checkGames() {
  const who = 'games';
  const { page, shot, close } = await open({ viewport: { width: 1280, height: 800 } });
  await page.evaluate(() => {
    const { walk, project } = window.__braga;
    const park = project(41.55375, -8.40262);
    const spot = walk.freeNear(park.x - 53, park.z + 51, 8);
    walk.teleport(spot.x, spot.z);
  });
  await page.waitForFunction(() => window.__braga.rodoviaPlay, null, { timeout: 40000 });
  await page.evaluate(() => window.__braga.heroes.open());
  const tall = {};
  for (const id of PLAYERS) {
    if (await page.evaluate(() => window.__braga.hud.openId) !== 'heroes') await page.evaluate(() => window.__braga.heroes.open());
    await page.locator(`[data-hero="${id}"]`).click();
    const worn = await wears(page, id);
    await page.evaluate(() => window.__braga.hud.close('heroes'));
    await page.waitForTimeout(900);
    tall[id] = await heightOf(page);
    report(worn, `${who}: ${id} is chosen, ${tall[id].toFixed(2)} m from foot to head`);
    for (const game of GAMES) {
      await page.evaluate((g) => window.__braga.rodoviaPlay.visit(g), game);
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const started = await page.evaluate((g) => window.__braga.rodoviaPlay.start(g), game);
      await page.waitForTimeout(500);
      for (let n = 0; n < 2 && /climb|workout/.test(game); n++) {
        await page.keyboard.press('Space');
        await page.waitForTimeout(450);
      }
      await shot(`${id}-${game}`);
      await page.keyboard.press('KeyQ');
      const out = await becomes(page, () => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, null, 9000);
      report(started && out, `${who}: ${id} plays "${game}" and leaves`);
      if (!out) await page.evaluate(() => window.__braga.walk.standUp());
    }
  }
  report(tall.tomas < tall.olivia && tall.olivia < tall.clara, `${who}: everybody keeps their own height while standing`);
  await page.evaluate(() => window.__braga.rodoviaPlay.visit('climb'));
  await page.evaluate(() => window.__braga.rodoviaPlay.start('climb'));
  const swapped = await page.evaluate((hero) => window.__braga.walk.chooseHero(hero), HEROES[0]);
  await page.waitForTimeout(600);
  await shot('swap-on-wall');
  report(swapped === 'worn' && await page.evaluate(() => !!window.__braga.rodoviaPlay.game), `${who}: the hero may change on the wall, and the game goes on`);
  await close(who);
}

try {
  await checkChoice('desktop', { viewport: { width: 1280, height: 800 } });
  await checkChoice('phone', devices['Pixel 7']);
  await checkFailedStart();
  await checkGames();
} finally {
  await browser.close();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
