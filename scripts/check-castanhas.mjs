#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CUSTOMERS, GAME } from '../src/castanhas-core.js';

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

const WALK = '?intro=0&lang=en#walk&time=evening&weather=clear&live=0';
const ROUTE_MAX_S = 160;
const homeOf = (id) => JSON.parse(readFileSync(new URL('../data/locals.json', import.meta.url), 'utf8')).people.find((one) => one.id === id).at;
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });

async function open(options, save = null) {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  const page = await context.newPage();
  if (save) await page.addInitScript((kept) => localStorage.setItem('braga-locals-v1', kept), JSON.stringify(save));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (/chestnut run off|locals off|locals failed|program not valid/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.goto(BASE + WALK);
  await page.waitForFunction(() => window.__braga?.ready && window.__braga.walk?.active && window.__braga.walk.state.lanes > 0 && window.__braga.rides && window.__braga.gamesMenu, null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  return { page, errors, context, shot: async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` }); } };
}

async function begin(page, touch) {
  await page.evaluate(() => window.__braga.gamesMenu.open());
  const row = page.locator('[data-game="castanhas"]');
  await row.scrollIntoViewIfNeeded();
  if (touch) await row.tap();
  else await row.click();
  return page.waitForFunction(() => window.__braga.delivery?.state && window.__braga.walk.riding, null, { timeout: 30000 }).then(() => true, () => false);
}

const installRider = () => {
  const { walk, delivery } = window.__braga;
  const M = 0.25, rider = { log: [], bumps: [], track: [], frames: 0, thanked: false, warned: false, served: 0, embers: 0, spills: 0, heat: 100, time: 0 };
  let backUntil = 0, last = null;
  const toast = () => { const line = document.querySelector('.hud-toast'); return line && !line.hidden ? line.textContent : ''; };
  const drive = () => {
    const state = delivery.state;
    if (!state) { walk.setInput(0, 0); return; }
    rider.frames++;
    rider.served = Math.max(rider.served, 5 - state.left.length);
    if (state.time > rider.track.length * 2) rider.track.push([Math.round(state.time), walk.position.x.toFixed(1), walk.position.z.toFixed(1), Math.round(walk.riding?.speedKmh ?? 0), state.next?.id, state.next?.x.toFixed(1), state.next?.z.toFixed(1)].join(' '));
    rider.thanked ||= /^\+\d+ /.test(toast());
    rider.warned ||= toast().includes('Chestnuts on the ground');
    const bumped = state.spills > rider.spills;
    if (bumped) rider.bumps.push([Math.round(state.time), +walk.position.x.toFixed(1), +walk.position.z.toFixed(1), state.next?.id, Math.round(Math.hypot(state.next.x - walk.position.x, state.next.z - walk.position.z) / M)]);
    Object.assign(rider, { embers: state.embers, spills: state.spills, heat: state.heat, time: state.time });
    if (state.next && rider.log.at(-1) !== state.next.id) rider.log.push(state.next.id);
    const { x, z } = walk.position, { heading, speedKmh } = walk.riding ?? { heading: 0, speedKmh: 0 };
    const goal = state.next ?? { x: x + Math.sin(heading), z: z - Math.cos(heading) };
    const want = Math.atan2(goal.x - x, z - goal.z);
    const off = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
    const now = performance.now();
    if (!last || Math.hypot(last.x - x, last.z - z) > 0.5 * M) last = { x, z, at: now };
    if (now > backUntil && (now - last.at > 900 || bumped || (now > last.at && Math.abs(off) > 1.4 && Math.abs(speedKmh) < 3 && state.time > 1))) {
      backUntil = now + 900;
      last = { x, z, at: backUntil + 600 };
    }
    const fast = 34 - 24 * Math.min(1, Math.abs(off) / 0.7);
    if (now < backUntil) walk.setInput(off > 0 ? -1 : 1, -1);
    else walk.setInput(Math.max(-1, Math.min(1, off * 2.4)), speedKmh > fast ? -0.7 : 1);
    requestAnimationFrame(drive);
  };
  window.__rider = rider;
  drive();
};

async function checkRun() {
  const { page, errors, context, shot } = await open({ viewport: { width: 1280, height: 800 } });
  report(await begin(page, false), 'desktop: the Games sheet starts the run on a ride');
  await page.waitForTimeout(1500);
  report(await page.evaluate(() => window.__braga.delivery.state.time === 0), 'desktop: the chestnuts wait until the rider moves');
  await shot('start');
  await page.evaluate(installRider);
  await page.waitForTimeout(9000);
  await shot('riding');
  await page.waitForFunction((n) => (window.__braga.delivery.state?.left.length ?? 0) < n, CUSTOMERS.length, { timeout: 90000 }).catch(() => {});
  await shot('served');
  const mid = await page.evaluate(() => window.__braga.delivery.state);
  await page.waitForFunction(() => !window.__braga.delivery.state, null, { timeout: ROUTE_MAX_S * 1000 }).catch(() => {});
  await shot('end');
  const { rider, saved } = await page.evaluate(() => ({ rider: window.__rider, saved: JSON.parse(localStorage.getItem('braga-scores-v1') ?? '{}').runs?.castanhas?.[0]?.n ?? null }));
  const { log, bumps, frames, embers, spills, heat, time } = rider;
  if (arg('track', '')) console.log(rider.track.join('\n'));
  console.log(`     ${Math.round(frames / time)} frames a second, bumps at [s, x, z, next, metres ahead] ${JSON.stringify(bumps)}`);
  report(rider.served >= CUSTOMERS.length - 1, `desktop: following the arrow serves ${rider.served} of ${CUSTOMERS.length} neighbours in ${Math.round(time)} s: ${log.join(', ')}`);
  report(rider.thanked, 'desktop: a thank-you shows over the heat line');
  report(embers >= 10, `desktop: ${embers} embers on the way, heat ${Math.round(heat)} at the end, ${spills} spills`);
  report(saved > 0, `desktop: the table keeps the run (${saved} points; after the first cone ${mid?.points})`);
  report(!errors.length, `desktop: no page error ${errors[0] ?? ''}`);
  await context.close();
}

async function checkPhone() {
  const { page, errors, context, shot } = await open(devices['Pixel 7']);
  report(await begin(page, true), 'phone: the Games sheet starts the run');
  await page.waitForTimeout(3200);
  await shot('phone');
  const fits = await page.evaluate(() => {
    const lines = [...document.querySelectorAll('[data-slot="bc"] *, [data-slot="tc"] *')].filter((node) => node.textContent && node.offsetWidth);
    return lines.length > 1 && lines.every((node) => { const box = node.getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth; });
  });
  report(fits, 'phone: the lines fit the screen');
  await page.evaluate(() => window.__braga.walk.dismount());
  report(await page.waitForFunction(() => !window.__braga.delivery.state, null, { timeout: 4000 }).then(() => true, () => false), 'phone: getting off ends the run');
  report(await page.evaluate((game) => !JSON.parse(localStorage.getItem('braga-scores-v1') ?? '{}').runs?.[game], GAME), 'phone: a run with no cone delivered is not kept');
  await page.evaluate(() => {
    const { walk, locals } = window.__braga, seller = locals.places().find(({ id }) => id === 'castanhas');
    const spot = walk.freeNear(seller.x - Math.sin(seller.turn) * 0.6, seller.z - Math.cos(seller.turn) * 0.6, 6);
    walk.teleport(spot.x, spot.z);
  });
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__braga.locals.talkTo('castanhas'));
  const accept = page.locator('.lc-btn', { hasText: 'Deliver chestnuts' });
  report(await accept.waitFor({ timeout: 4000 }).then(() => true, () => false), 'phone: the seller offers the job');
  await shot('phone-job');
  await accept.tap();
  report(await page.waitForFunction(() => window.__braga.delivery.state, null, { timeout: 15000 }).then(() => true, () => false), 'phone: the seller starts a run');
  report(!errors.length, `phone: no page error ${errors[0] ?? ''}`);
  await context.close();
}

async function checkAfterSong() {
  const { song } = JSON.parse(readFileSync(new URL('../data/locals.json', import.meta.url), 'utf8'));
  const { page, errors, context, shot } = await open({ viewport: { width: 1280, height: 800 } }, { v: 1, met: [], song: { asked: true, pieces: song.pieces.map(({ from }) => from), title: song.titles[0].id } });
  await page.evaluate(([lat, lon]) => {
    const { walk, project } = window.__braga, { x, z } = project(lat, lon), spot = walk.freeNear(x, z, 12);
    walk.teleport(spot.x, spot.z);
  }, homeOf('musica'));
  await page.waitForFunction(() => window.__braga.locals?.state.people.find(({ id }) => id === 'musica').placed, null, { timeout: 30000 });
  const homes = await page.evaluate(() => window.__braga.locals.places());
  await page.evaluate(() => window.__braga.locals.talkTo('musica'));
  await page.locator('.lc-btn', { hasText: song.ui.again.en }).click();
  const spread = () => page.evaluate(() => { const all = window.__braga.locals.places(), marta = all.find(({ id }) => id === 'musica'); return Math.max(...all.map(({ x, z }) => Math.hypot(x - marta.x, z - marta.z))) * 4; });
  report(await page.waitForFunction(() => { const all = window.__braga.locals.places(), marta = all.find(({ id }) => id === 'musica'); return all.every(({ x, z }) => Math.hypot(x - marta.x, z - marta.z) < 5); }, null, { timeout: 15000 }).then(() => true, () => false), `after the song: the neighbours stand round Marta (${(await spread()).toFixed(1)} m)`);
  await page.keyboard.press('Escape');
  report(await begin(page, false), 'after the song: the run starts');
  await page.waitForTimeout(1500);
  const now = await page.evaluate(() => ({ places: window.__braga.locals.places(), at: window.__braga.walk.position, state: window.__braga.delivery.state }));
  const seller = homes.find(({ id }) => id === 'castanhas');
  report(now.places.every(({ x, z }, i) => Math.hypot(x - homes[i].x, z - homes[i].z) < 1), 'after the song: everyone is home again');
  report(Math.hypot(now.at.x - seller.x, now.at.z - seller.z) * 4 < 12 && now.state.points === 0, `after the song: the rider waits beside the seller with ${now.state.points} points`);
  await shot('after-song');
  const wall = await page.evaluate(() => {
    const { walk } = window.__braga, { x, z } = walk.position, { heading } = walk.riding;
    walk.addBlocker({ x: x + Math.sin(heading) * 2, z: z - Math.cos(heading) * 2, r: 0.5 });
    walk.setInput(0, 1);
    return true;
  });
  report(wall && await page.waitForFunction(() => { const line = document.querySelector('.hud-toast'); return window.__braga.delivery.state?.spills > 0 && !line.hidden && line.textContent.includes('Chestnuts on the ground'); }, null, { timeout: 8000 }).then(() => true, () => false), 'after the song: a crash spills chestnuts and says so');
  report(!errors.length, `after the song: no page error ${errors[0] ?? ''}`);
  await context.close();
}

const ONLY = arg('only', '');
await Promise.all([['', 'desktop'].includes(ONLY) && checkRun(), ['', 'phone'].includes(ONLY) && checkPhone(), ['', 'song'].includes(ONLY) && checkAfterSong()]);
await browser.close();
console.log(failures.length ? `${failures.length} FAILED` : 'all good');
process.exit(failures.length ? 1 : 0);
