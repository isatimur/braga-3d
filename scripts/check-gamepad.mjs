#!/usr/bin/env node
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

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
const { chromium } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const BUTTON = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, r2: 7, options: 9, l3: 10, up: 12, down: 13 };
const TOWER_M = [-212, 203];
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};

function installPad() {
  const pad = {
    id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
    index: 0, connected: true, mapping: 'standard', timestamp: 1, axes: [0.05, -0.04, 0.03, 0.02],
    buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
    vibrationActuator: { playEffect: (kind) => { window.__rumbles.push(kind); return Promise.resolve('complete'); } },
  };
  window.__rumbles = [];
  window.__pad = pad;
  window.__padIn = false;
  navigator.getGamepads = () => [window.__padIn ? pad : null, null, null, null];
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(installPad);
  await page.goto(`${BASE}play?intro=0&lang=pt&hud=2&rodovia=1&unreviewed=1#walk&time=day&weather=clear&live=0`);
  await page.waitForFunction(() => window.__braga?.ready && window.__braga.walk?.active, null, { timeout: 120000 });
  await page.evaluate(([x, z]) => {
    const { walk, project } = window.__braga;
    const park = project(41.55375, -8.40262);
    const spot = walk.freeNear(park.x + x / 4, park.z + z / 4, 8);
    walk.teleport(spot.x, spot.z);
  }, TOWER_M);
  await page.waitForFunction(() => window.__braga.rodoviaPlay, null, { timeout: 60000 });

  const state = () => page.evaluate(() => ({ ...window.__braga.walk.state, hud: window.__braga.hud.state }));
  const sticks = (axes) => page.evaluate((a) => { window.__pad.axes = a; }, axes);
  const button = (name, down) => page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, [BUTTON[name], down]);
  const frames = (count) => page.evaluate((n) => new Promise((done) => {
    const tick = () => (n-- > 0 ? requestAnimationFrame(tick) : done());
    tick();
  }), count);
  const press = async (name) => {
    await button(name, true);
    await frames(4);
    await button(name, false);
    await frames(4);
  };
  const shot = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` }); };
  const speedWith = async (axes, seconds = 1.5) => {
    await sticks(axes);
    await page.waitForTimeout(seconds * 1000);
    const { speedM } = await state();
    await sticks([0, 0, 0, 0]);
    return speedM;
  };

  await page.evaluate(() => { window.__padIn = true; });
  await page.waitForTimeout(400);
  const joined = await state();
  report(/Comando/.test(joined.hud.toast || ''), `the pad is greeted in Portuguese: "${joined.hud.toast}"`);
  await shot('joined');

  const still = await state();
  await page.waitForTimeout(700);
  report(Math.abs((await state()).walkedM - still.walkedM) < 0.05, 'a drifting stick at rest does not move the walker');

  const turned = await state();
  await sticks([0, 0, 1, 0]);
  await page.waitForTimeout(500);
  await sticks([0, 0, 0, 0]);
  const after = await state();
  report(after.yaw - turned.yaw > 0.5, `the right stick turns the view right (${(after.yaw - turned.yaw).toFixed(2)} rad)`);
  await sticks([0, 0, 0, -1]);
  await page.waitForTimeout(300);
  await sticks([0, 0, 0, 0]);
  report((await state()).pitch > after.pitch + 0.1, 'the right stick up looks up');

  const walk = await speedWith([0, -1, 0, 0]);
  report(walk > 0.9, `the left stick walks (${walk} m/s)`);
  await button('r2', true);
  const run = await speedWith([0, 1, 0, 0]);
  await button('r2', false);
  report(run > walk * 1.5, `R2 runs (${run} m/s)`);

  await page.evaluate(() => { window.__rumbles.length = 0; });
  await press('cross');
  await page.waitForTimeout(900);
  report((await page.evaluate(() => window.__rumbles.length)) > 0, 'the cross jumps, and the landing shakes the pad');

  await press('triangle');
  report((await state()).view === 'first', 'the triangle changes to the first person');
  await press('triangle');

  await press('options');
  const focused = () => page.evaluate(() => document.activeElement?.dataset?.menuId || null);
  const first = await focused();
  report((await state()).hud.menuOpen, 'Options opens the menu');
  await press('down');
  const second = await focused();
  report(!!first && !!second && first !== second, `the pad moves through the menu (${first} -> ${second})`);
  await shot('menu');
  await press('circle');
  report(!(await state()).hud.menuOpen, 'the circle closes the menu');

  await page.evaluate(([x, z]) => {
    const { walk, project } = window.__braga;
    const park = project(41.55375, -8.40262);
    const spot = walk.freeNear(park.x + x / 4, park.z + z / 4, 8);
    walk.teleport(spot.x, spot.z);
  }, TOWER_M);
  const chipText = () => page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length).map((b) => b.textContent).find((s) => /□ · Jogar/.test(s)) || null);
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.getClientRects().length && /□ · Jogar/.test(b.textContent)), null, { timeout: 10000 }).catch(() => {});
  report(!!(await chipText()), `the action chip shows the pad button: "${await chipText()}"`);
  await shot('action');
  await press('square');
  const started = await page.waitForFunction(() => window.__braga.rodoviaPlay.gameId === 'climb', null, { timeout: 8000 }).then(() => true, () => false);
  report(started, 'the square starts the climb');
  await page.waitForTimeout(1500);
  const STICK_OF = { up: [0, -1, 0, 0], left: [-1, 0, 0, 0], right: [1, 0, 0, 0] };
  const climbing = () => page.evaluate(() => {
    const { state, climb } = window.__braga.rodoviaPlay.game;
    return { at: state.at, options: climb.options() };
  });
  const visited = [(await climbing()).at];
  for (let i = 0; i < 4; i++) {
    const { at, options } = await climbing();
    const way = ['up', 'left', 'right'].find((name) => options[name] && !visited.includes(options[name]));
    if (!way) break;
    await sticks(STICK_OF[way]);
    await frames(4);
    await sticks([0, 0, 0, 0]);
    await page.waitForFunction((from) => { const s = window.__braga.rodoviaPlay.game?.state; return s && s.at !== from && s.moving === 0; }, at, { timeout: 4000 }).catch(() => {});
    visited.push((await climbing()).at);
  }
  report(new Set(visited).size === 5, `the left stick climbs four holds (${visited.join(' -> ')})`);
  await shot('climb');

  await page.evaluate(async () => {
    const { walk, rodoviaPlay } = window.__braga;
    walk.standUp();
    await rodoviaPlay.start('crux-middle');
  });
  await page.waitForTimeout(800);
  const rows = () => page.evaluate(() => window.__braga.rodoviaPlay.game?.state.rows.join() ?? null);
  const from = await rows();
  await sticks([0, -1, 0, 0]);
  await frames(4);
  await sticks([0, 0, 0, 0]);
  await frames(4);
  await press('cross');
  const moved = await rows();
  report(!!moved && moved !== from, `the stick and the cross move one limb on a route (${from} to ${moved})`);
  await press('circle');
  report(await page.waitForFunction(() => !window.__braga.rodoviaPlay.game && !window.__braga.walk.seated, null, { timeout: 5000 }).then(() => true, () => false), 'the circle lets go of the wall');

  await page.evaluate(() => { window.__padIn = false; });
  await page.waitForTimeout(400);
  report(!(await page.evaluate(() => document.documentElement.hasAttribute('data-pad'))), 'the HUD goes back to keys when the pad leaves');
  report(errors.length === 0, `no page error${errors.length ? `: ${errors[0]}` : ''}`);
} finally {
  await browser.close();
}
console.log(failures.length ? `check-gamepad: ${failures.length} FAILED` : 'check-gamepad: all passed');
process.exit(failures.length ? 1 : 0);
