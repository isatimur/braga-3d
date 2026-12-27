#!/usr/bin/env node
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const arg = (key, fallback) => {
  const i = process.argv.indexOf(`--${key}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'http://127.0.0.1:5571/');
const OUT = arg('out', '');
const ONLY = arg('only', '');
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });
const DESKTOP = { viewport: { width: 1280, height: 800 } };
const PHONE = devices['Pixel 7'];
const LANDSCAPE = devices['Pixel 7 landscape'];
const WALK = '#walk&time=day&weather=clear&live=0';
const failures = [];

async function scene(name, options, { now, hash = WALK, steps }) {
  if (ONLY && !name.includes(ONLY)) return;
  const report = (good, text) => {
    console.log(`${good ? 'ok  ' : 'FAIL'} ${name}: ${text}`);
    if (!good) failures.push(`${name}: ${text}`);
  };
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  try {
    const page = await (await browser.newContext({ ...options, serviceWorkers: 'block' })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    page.on('console', (m) => { if (/midnight off|program not valid|rodovia games off/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    await page.goto(`${BASE}?intro=0&lang=en&now=${now}${hash}`);
    await page.waitForFunction(() => window.__braga?.ready && window.__braga.midnight && window.__braga.gamesMenu, null, { timeout: 60000 });
    const shot = async (label) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}-${label}.png` }); };
    const state = () => page.evaluate(() => window.__braga.midnight.state);
    await steps({ page, report, shot, state });
    report(!errors.length, `no page errors ${errors.join(' | ')}`);
  } catch (e) {
    report(false, String(e).slice(0, 300));
  } finally {
    await browser.close();
  }
}

const eatAll = () => new Promise((done) => {
  const { midnight } = window.__braga;
  const eaten = new Set();
  const step = () => {
    const { round } = midnight.state;
    if (!round || round.time > 23) return done(round?.eaten ?? 0);
    const chime = Math.round(round.time / 2);
    if (chime >= 0 && chime < 12 && !eaten.has(chime) && round.time >= chime * 2) {
      eaten.add(chime);
      document.querySelector('.mn-face').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    }
    requestAnimationFrame(step);
  };
  step();
});
const until = (page, time) => page.waitForFunction((t) => { const { round, eve } = window.__braga.midnight.state; return (round?.time ?? eve?.time ?? -Infinity) > t; }, time, { timeout: 120000 });

async function rehearse({ page, report, shot, state }) {
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__braga.gamesMenu.open());
  const row = page.locator('[data-game="passas"]');
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  report(/Midnight in Braga: 4 d/.test(await row.textContent()), 'the Games sheet counts the days to midnight');
  await shot('menu');
  await row.click();
  await page.waitForFunction(() => window.__braga.midnight.state.round, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await shot('count');
  const all = page.evaluate(eatAll);
  await until(page, 9.2);
  await shot('chimes');
  report((await all) === 12, 'twelve taps on the clock eat twelve raisins');
  report((await state()).round.points >= 1000, `the points are ${(await state()).round.points}`);
  await until(page, 22.6);
  await page.evaluate(() => document.querySelector('.hud-key:not([hidden])')?.click() ?? document.querySelector('.hud-act')?.click());
  report(await page.evaluate(() => getComputedStyle(document.querySelector('.mn-stop')).visibility === 'hidden'), 'Stop waits for the late tap');
  await until(page, 25);
  report(!!(await state()).round, 'a late twelfth tap does not end the show');
  for (const [n, time] of [36, 52].entries()) {
    await until(page, time);
    await shot(`sky-${n + 1}`);
  }
  report((await state()).sparks > 0, 'the sky is lit');
  await until(page, 75);
  await shot('year');
  await page.waitForFunction(() => !window.__braga.midnight.state.round, null, { timeout: 60000 });
  const after = await page.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('braga-scores-v1') ?? '{}').runs?.passas?.length ?? 0, seated: !!window.__braga.walk.seated, time: window.__braga.time, face: document.querySelector('.mn').hidden }));
  report(after.saved === 1, 'the score is kept once');
  report(!after.seated && after.face && after.time === 'day', `the walker stands, the clock is gone and the day is back (${JSON.stringify(after)})`);
}

await Promise.all([
  scene('desktop', DESKTOP, { now: '2026-12-27T12:00', steps: rehearse }),
  scene('phone', PHONE, { now: '2026-12-27T12:00', steps: rehearse }),
]);
await Promise.all([
  scene('real', PHONE, {
    now: '2026-12-31T23:59:30',
    steps: async ({ page, report, shot, state }) => {
      const join = page.locator('.hud-slot button', { hasText: 'Take the raisins' }).first();
      await join.waitFor({ timeout: 20000 });
      await shot('eve');
      await join.tap();
      await page.waitForFunction(() => window.__braga.midnight.state.round?.real, null, { timeout: 20000 });
      await until(page, -7.5);
      await shot('count');
      const eaten = await page.evaluate(eatAll);
      report(eaten >= 11, `the real chimes: ${eaten} raisins`);
      await until(page, 30);
      const { eve, round } = await state();
      report(Math.abs(eve.time - round.time) < 0.1, 'the seat and the sky share one clock');
      await shot('sky');
      await page.evaluate(() => window.__braga.walk.standUp());
      await page.waitForTimeout(600);
      report((await state()).sparks > 0, 'the sky goes on for a walker who stands up');
      await page.waitForFunction(() => !window.__braga.midnight.state.eve, null, { timeout: 90000 });
      report((await state()).sparks === 0, 'the sky is dark again after the show');
    },
  }),
  scene('late', DESKTOP, {
    now: '2026-12-31T23:58:50',
    steps: async ({ page, report, shot }) => {
      const seen = await page.evaluate(() => new Promise((done) => {
        const lines = [];
        const look = () => {
          const line = document.querySelector('.hud-toast:not([hidden])')?.textContent ?? '';
          const { eve } = window.__braga.midnight.state;
          if (/minute/i.test(line) && !lines.some((one) => one.line === line)) lines.push({ line, time: Math.round(eve?.time ?? 0) });
          if (eve?.time > -50) done(lines);
          else setTimeout(look, 200);
        };
        look();
      }));
      report(seen.length === 1 && /One minute left/.test(seen[0].line) && seen[0].time >= -61, `one notice at one minute (${JSON.stringify(seen)})`);
      report(await page.evaluate(() => window.__braga.midnight.start()), 'the seat is free for the last minute');
      await page.waitForTimeout(500);
      await page.evaluate(() => window.__braga.walk.setInput(0, -1));
      await page.waitForTimeout(400);
      report(await page.evaluate(() => !window.__braga.walk.seated && !window.__braga.midnight.state.round), 'a step ends the wait without an error');
      await shot('stood-up');
    },
  }),
  scene('map', DESKTOP, {
    now: '2026-12-31T23:59:50',
    hash: '#time=night&weather=clear&live=0',
    steps: async ({ page, report, shot, state }) => {
      await until(page, 14);
      await shot('sky');
      report((await state()).sparks > 0, 'the fireworks show on the map too');
    },
  }),
  scene('landscape', LANDSCAPE, {
    now: '2026-12-27T12:00',
    steps: async ({ page, report, shot, state }) => {
      await page.evaluate(() => window.__braga.midnight.start());
      await until(page, 3);
      await shot('chimes');
      await page.locator('.mn-stop').tap();
      await page.waitForTimeout(500);
      report(!(await state()).round, 'Stop ends the game');
    },
  }),
  scene('still', { ...DESKTOP, reducedMotion: 'reduce' }, {
    now: '2026-12-27T12:00',
    steps: async ({ page, report, state }) => {
      await page.evaluate(() => { window.__braga.midnight.start(); });
      await until(page, 1);
      const eaten = await page.evaluate(eatAll);
      report(eaten >= 10, `reduced motion keeps the game: ${eaten} raisins`);
      report((await state()).sparks === 0, 'reduced motion has no fireworks');
      await page.waitForFunction(() => !window.__braga.midnight.state.round, null, { timeout: 30000 });
    },
  }),
]);
console.log(failures.length ? `\n${failures.length} failed` : '\nall good');
process.exit(failures.length ? 1 : 0);
