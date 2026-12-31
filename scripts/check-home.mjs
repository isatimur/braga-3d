#!/usr/bin/env node
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const arg = (key, fallback) => {
  const i = process.argv.indexOf(`--${key}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'http://localhost:4391/');
const OUT = arg('out', '');
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const DESKTOP = { viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' };
const CITY_CODE = /\/static\/main-[^/]*\.js$/;
const ARRIVE_MS = 100000;
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] });

async function open(path = '?lang=en', options = PHONE) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  const asked = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  await page.goto(BASE + path);
  const shot = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` }); };
  return { page, context, errors, asked, shot, home: () => page.waitForSelector('#home.is-ready', { timeout: 15000 }) };
}
const arrived = (page) => page.waitForSelector('#home', { state: 'detached', timeout: ARRIVE_MS }).then(() => true, () => false);
const moveSun = (page, value) => page.evaluate((v) => {
  const sun = document.querySelector('.hm-sun');
  sun.value = v;
  sun.dispatchEvent(new Event('input', { bubbles: true }));
}, value);
const shownHome = (page) => page.waitForSelector('#home.is-ready:not([data-leaving])', { timeout: 15000 }).then(() => true, () => false);

async function lightScreen() {
  const { page, context, errors, asked, home, shot } = await open();
  await home();
  await page.click('.hm-door-learn');
  await page.waitForSelector('.hm-card');
  for (let i = 0; i < 5; i++) await page.click('.hm-acts .hm-strong');
  report(await page.isVisible('.hm-done'), 'Learn: five phrases, then done');
  await page.click('.hm-close');
  await page.click('.hm-door-learn');
  report(await page.waitForSelector('.hm-done:not(:has-text("Loading"))').then(() => page.isHidden('.hm-card')), 'Learn: no more new phrases on the same day');
  await page.click('.hm-close');
  report(!asked.some((path) => CITY_CODE.test(path)), 'home and Learn load no city code');
  await shot('home');
  report(errors.length === 0, `home: no page errors ${errors[0] ?? ''}`);
  await context.close();
}

async function mapAndBack() {
  const { page, context, errors, home, shot } = await open('?lang=en&utm_source=check');
  await home();
  await moveSun(page, 100);
  await page.click('.hm-door-map');
  report(await arrived(page), 'map: the home screen leaves');
  await shot('map');
  const city = await page.evaluate(() => ({ time: window.__braga.atmosphere?.time ?? new URLSearchParams(location.hash.slice(1)).get('time'), inert: document.getElementById('app').inert }));
  report(city.time === 'night' && !city.inert, `map: opens at the chosen night and answers (${JSON.stringify(city)})`);
  await page.waitForFunction(() => window.__braga.ready, null, { timeout: ARRIVE_MS });
  await page.reload();
  await page.waitForFunction(() => window.__braga?.interactive, null, { timeout: ARRIVE_MS });
  report(!(await page.$('#home')), 'map: a reload stays in the city');
  await page.goBack();
  report(await shownHome(page), 'Back after a reload shows the home screen');
  report(await page.waitForSelector('.hm-continue', { timeout: 5000 }).then(() => true, () => false), 'home: offers to continue');
  await page.goForward();
  report(await page.waitForFunction(() => !document.getElementById('home') && window.__braga, null, { timeout: 20000 }).then(() => true, () => false), 'Forward returns to the city');
  report(errors.length === 0, `map: no page errors ${errors[0] ?? ''}`);
  await context.close();
}

async function playGame() {
  const { page, context, errors, home, shot } = await open();
  await home();
  await page.click('.hm-door-play');
  await page.click('[data-game="castanhas"]');
  report(await arrived(page), 'play: the home screen leaves');
  const riding = await page.waitForFunction(() => window.__braga.delivery?.state, null, { timeout: 5000 }).then(() => true, () => false);
  report(riding, 'play: the chosen game is running');
  await shot('play');
  report(errors.length === 0, `play: no page errors ${errors[0] ?? ''}`);
  await context.close();
}

async function walkAtCathedral() {
  const { page, context, home, shot } = await open();
  await home();
  await page.click('.hm-door-walk');
  report(await arrived(page), 'walk: the home screen leaves');
  const metres = await page.evaluate(() => {
    const { walk, project } = window.__braga;
    const door = project(41.54998, -8.42715);
    return Math.hypot(walk.position.x - door.x, walk.position.z - door.z) * 4;
  });
  report(metres > 40 && metres < 140, `walk: begins on the cathedral street (${Math.round(metres)} m from the middle of the church)`);
  await shot('walk');
  await context.close();
}

async function brokenLoads() {
  const { page, context, home } = await open();
  await home();
  await page.route(CITY_CODE, (route) => route.abort());
  await page.click('.hm-door-map');
  report(await page.waitForSelector('.hm-status .hm-strong', { timeout: 10000 }).then(() => true, () => false), 'no network: Try again is shown');
  await context.close();
  const second = await open();
  await second.home();
  await second.page.route(/\/static\/walk-collide-[^/]*\.js$/, (route) => route.abort());
  await second.page.click('.hm-door-walk');
  report(await arrived(second.page), 'a walk that cannot load still lets the visitor into the city');
  await second.context.close();
}

async function straightToCity() {
  for (const [name, path, options] of [['desktop', '?lang=en', DESKTOP], ['a shared link on a phone', '?lang=en#place=se-braga', PHONE]]) {
    const { page, context } = await open(path, options);
    await page.waitForFunction(() => window.__braga?.timing?.firstFrame, null, { timeout: ARRIVE_MS });
    report(!(await page.$('#home')), `${name}: no home screen`);
    await context.close();
  }
}

async function sharedLinkStays() {
  const { page, context } = await open('?lang=en#place=se-braga');
  await page.waitForFunction(() => window.__braga?.ready, null, { timeout: ARRIVE_MS });
  await page.evaluate(() => { location.hash = ''; });
  await page.reload();
  await page.waitForFunction(() => window.__braga?.timing?.firstFrame, null, { timeout: ARRIVE_MS });
  report(!(await page.$('#home')), 'a shared link: after the card is closed, a reload stays in the city');
  await context.close();
}

async function savedLight() {
  const { page, context, home } = await open();
  await home();
  await page.evaluate(() => { localStorage.setItem('braga-time', 'night'); localStorage.setItem('braga-live', '0'); });
  await page.click('.hm-door-map');
  await arrived(page);
  report(await page.evaluate(() => localStorage.getItem('braga-time')) === 'night', 'the saved time of day survives a visit without a drag');
  await context.close();
  const sunset = await open();
  await sunset.home();
  await moveSun(sunset.page, 67);
  await sunset.page.click('.hm-door-map');
  await arrived(sunset.page);
  await sunset.page.waitForFunction(() => window.__braga.ready, null, { timeout: ARRIVE_MS });
  report(/time=sunset/.test(await sunset.page.evaluate(() => location.hash)), 'a chosen sunset stays in the address');
  await sunset.context.close();
}

const attempt = (name, run) => run().catch((e) => report(false, `${name}: ${e.message.split('\n')[0]}`));
await attempt('home', lightScreen);
await attempt('map', mapAndBack);
await attempt('play', playGame);
await attempt('walk', walkAtCathedral);
await attempt('broken loads', brokenLoads);
await attempt('straight to the city', straightToCity);
await attempt('shared link', sharedLinkStays);
await attempt('saved light', savedLight);
await browser.close();
console.log(failures.length ? `FAIL: ${failures.length}` : 'PASS');
process.exit(failures.length ? 1 : 0);
