#!/usr/bin/env node
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { installPad, padHands } from './fake-pad.mjs';
import { RIDES } from '../src/rides-core.js';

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

const WALK = '?intro=0&lang=en#walk&time=day&weather=clear&live=0';
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const becomes = (page, test, what, ms = 15000) => page.waitForFunction(test, what, { timeout: ms }).then(() => true, () => false);

async function open(options, { pad = false, lost = null, path = '' } = {}) {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(installPad, pad);
  if (lost) await page.route(lost, (route) => route.abort());
  await page.goto(BASE + path + WALK);
  await page.waitForFunction(() => window.__braga?.ready && window.__braga.walk?.active && window.__braga.walk.hero && window.__braga.rides && window.__braga.heroes, null, { timeout: 60000 });
  await page.evaluate(() => {
    const { walk, project } = window.__braga;
    const square = project(41.5507, -8.4227);
    const spot = walk.freeNear(square.x, square.z, 8);
    walk.teleport(spot.x, spot.z);
  });
  const shot = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` }); };
  const close = async (who) => {
    report(!errors.length, `${who}: no page error${errors.length ? ` (${errors[0]})` : ''}`);
    await context.close();
  };
  return { page, shot, close };
}
const rides = (page, id) => becomes(page, (want) => (window.__braga.walk.riding?.kind ?? null) === want, id);
const actionIs = (page, id) => becomes(page, (want) => window.__braga.hud.state.action === want, id);

async function checkMenu(who, options) {
  const { page, shot, close } = await open(options, { lost: '**/bicycle.glb' });
  const press = (selector) => (options.hasTouch ? page.locator(selector).tap() : page.locator(selector).click());
  const openSheet = async () => {
    await press('.hud-menu-btn');
    await press('.hud-menu-item[data-menu-id="rides"]');
    return becomes(page, () => window.__braga.hud.openId === 'rides', null, 4000);
  };
  report(await openSheet(), `${who}: the walk menu opens the transport`);
  const seen = await page.evaluate(() => [...document.querySelectorAll('.ride-pick')].map((button) => {
    const box = button.getBoundingClientRect();
    return button.textContent && box.left >= 0 && box.right <= innerWidth && box.height >= 44 && button.scrollWidth <= button.clientWidth;
  }));
  report(seen.length === RIDES.length && seen.every(Boolean), `${who}: ${seen.length} rides fit the sheet`);
  await page.waitForTimeout(400);
  await shot(`${who}-sheet`);
  await press('[data-ride="bicycle"]');
  report(await page.locator('.ride-note').filter({ hasText: /\S/ }).waitFor({ timeout: 8000 }).then(() => true, () => false), `${who}: a lost connection is told inside the sheet`);
  await shot(`${who}-lost`);
  await page.unroute('**/bicycle.glb');
  await press('[data-ride="bicycle"]');
  report(await rides(page, 'bicycle') && await becomes(page, () => !window.__braga.hud.openId, null, 4000), `${who}: a second tap brings the bicycle and closes the sheet`);
  report(await actionIs(page, 'mission-off'), `${who}: "get off" is offered`);
  await press(options.hasTouch ? '.hud-act' : '.hud-key:visible');
  report(await rides(page, null) && await actionIs(page, 'mission-own'), `${who}: getting off leaves the bicycle close, with "get on"`);
  await shot(`${who}-parked`);
  await press(options.hasTouch ? '.hud-act' : '.hud-key:visible');
  report(await rides(page, 'bicycle'), `${who}: and it can be ridden again`);
  await close(who);
}

async function checkRiding() {
  const who = 'riding';
  const { page, shot, close } = await open({ viewport: { width: 1280, height: 800 } });
  for (const { id, maxMps, hops } of RIDES) {
    await page.evaluate((ride) => window.__braga.rides.take(ride), id);
    await page.keyboard.down('KeyW');
    const moved = await becomes(page, () => window.__braga.walk.riding?.speedKmh > 8, null, 8000);
    const speed = await page.evaluate(() => window.__braga.walk.riding?.speedKmh);
    await shot(id);
    await page.keyboard.up('KeyW');
    await page.keyboard.press('Space');
    const high = await becomes(page, () => window.__braga.walk.hop > 0, null, 600);
    report(moved && speed <= maxMps * 3.6 + 0.5, `${who}: ${id} rolls at ${speed} km/h`);
    report(high === hops, `${who}: Space on ${id} ${hops ? 'hops' : 'rings a bell, no hop'}`);
  }
  report(await page.evaluate(() => { let n = 0; window.__braga.scene.children.forEach((o) => { if (/^ride-|mission-scooter/.test(o.name)) n++; }); return n; }) === 1, `${who}: only one ride of your own stands in the street`);
  await page.evaluate(() => window.__braga.rides.take('bicycle'));
  await page.evaluate(() => window.__braga.heroes.open());
  await page.locator('[data-hero="tomas"]').click();
  await becomes(page, () => window.__braga.walk.hero === 'tomas', null);
  await page.evaluate(() => window.__braga.hud.close('heroes'));
  await page.waitForTimeout(500);
  const gap = await page.evaluate(() => {
    const { scene, walk } = window.__braga;
    let foot = null;
    scene.getObjectByName('walk-figure').traverse((o) => { if (o.isBone && /LeftFoot$/.test(o.name)) foot = o; });
    const at = foot.getWorldPosition(foot.position.clone()), bike = walk.rideMesh.position;
    return Math.hypot(at.x - bike.x, at.z - bike.z) * 4;
  });
  report(await page.evaluate(() => window.__braga.walk.riding?.kind) === 'bicycle' && gap < 0.6, `${who}: a new hero stays on the bicycle, foot ${gap.toFixed(2)} m from it`);
  await shot('swap-on-bicycle');
  await page.evaluate(() => window.__braga.rides.take('scooter'));
  await page.waitForTimeout(400);
  const sole = await page.evaluate(() => {
    const { scene, walk } = window.__braga;
    let toe = null;
    scene.getObjectByName('walk-figure').traverse((o) => { if (o.isBone && /LeftFoot$/.test(o.name)) toe = o; });
    const { position, scale } = walk.rideMesh;
    return (toe.getWorldPosition(toe.position.clone()).y - position.y - 0.15 * scale.y) * 4;
  });
  report(sole > 0.03 && sole < 0.12, `${who}: a small hero stands on the scooter, ankle ${sole.toFixed(2)} m above the deck`);
  await shot('small-on-scooter');
  await page.evaluate(() => window.__braga.walk.stop());
  await page.waitForTimeout(400);
  report(await page.evaluate(() => !window.__braga.walk.riding && window.__braga.hud.state.action !== 'mission-off'), `${who}: leaving the walk ends the ride`);
  await close(who);
}

async function checkSlowLoad() {
  const who = 'slow line';
  let release = null;
  const { page, close } = await open({ viewport: { width: 1280, height: 800 } }, { lost: '**/ebike.glb' });
  await page.unroute('**/ebike.glb');
  await page.route('**/ebike.glb', async (route) => {
    await new Promise((done) => { release = done; });
    await route.continue();
  });
  await page.keyboard.press('KeyK');
  await page.locator('[data-ride="ebike"]').click();
  await page.evaluate(() => window.__braga.hud.close('rides'));
  const answered = page.waitForResponse(/ebike\.glb/);
  release();
  await answered;
  await page.waitForTimeout(1500);
  report(await page.evaluate(() => !window.__braga.walk.riding), `${who}: closing the sheet cancels the ride`);
  await close(who);
}

async function checkTalk() {
  const who = 'mission';
  const { page, close } = await open({ viewport: { width: 1280, height: 800 } }, { path: 'play' });
  await page.waitForFunction(() => window.__braga.missions, null, { timeout: 30000 });
  await page.evaluate(() => {
    const { walk, missions } = window.__braga;
    const { x, z } = missions.state.people[0];
    const spot = walk.freeNear(x, z, 0.4) ?? { x, z };
    walk.teleport(spot.x, spot.z);
  });
  await page.evaluate(() => window.__braga.rides.take('scooter'));
  await rides(page, 'scooter');
  await actionIs(page, 'mission-off');
  await page.keyboard.press('KeyF');
  report(await actionIs(page, 'mission-talk') && await becomes(page, () => window.__braga.hud.state.more.some((id) => /^mission-(own|ride)$/.test(id)), null, 4000), `${who}: beside a person both "talk" and "get on" are offered`);
  await page.keyboard.press('KeyE');
  await becomes(page, () => window.__braga.missions.state.talking, null, 4000);
  await page.waitForTimeout(700);
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(400);
  report(await page.evaluate(() => !!window.__braga.missions.state.talking && !window.__braga.walk.riding), `${who}: a talk is not left by riding away`);
  await close(who);
}

async function checkPad() {
  const who = 'pad';
  const { page, close } = await open({ viewport: { width: 1280, height: 800 } }, { pad: true });
  const hands = padHands(page);
  await hands.press('up');
  await page.evaluate(() => window.__braga.rides.take('scooter'));
  await rides(page, 'scooter');
  await actionIs(page, 'mission-off');
  await hands.press('square');
  report(await rides(page, null), `${who}: □ gets off`);
  await actionIs(page, 'mission-own');
  await hands.press('square');
  report(await rides(page, 'scooter'), `${who}: □ gets on again`);
  await close(who);
}

try {
  await checkMenu('desktop', { viewport: { width: 1280, height: 800 } });
  await checkMenu('phone', devices['Pixel 7']);
  await checkRiding();
  await checkSlowLoad();
  await checkTalk();
  await checkPad();
} finally {
  await browser.close();
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
