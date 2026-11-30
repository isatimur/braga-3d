#!/usr/bin/env node
// The calendar in a browser (docs/specs/calendar.md, Test plan): the festival
// crowd from data/calendar.json (step 1) on a desktop and a phone.
//
//   PLAYWRIGHT_CORE=<path>/playwright-core/index.mjs \
//     node scripts/check-calendar-ui.mjs [--base http://localhost:5471/] [--out dir]
//        [--profiles desktop,phone] [--steps 1]
//
// Needs a served build (npx vite preview). Exit 77 without PLAYWRIGHT_CORE.
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  const v = i > 0 ? process.argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? d : v;
};
const BASE = arg('base', 'http://localhost:5471/').replace(/\/?$/, '/');
const OUT = arg('out', '');
const PROFILES = arg('profiles', 'desktop,phone').split(',');
const STEPS = new Set(arg('steps', '1').split(',').map(Number));
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const fails = [];
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) fails.push(msg);
};
const near = (a, b) => Math.abs(a - b) < 0.005;
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctxOpts = (profile) => (profile === 'phone' ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 800 } });
const watch = (page, errors) => {
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGLProgram|GLSL/i.test(m.text())) errors.push(m.text().slice(0, 200));
  });
};
// Ready: the page, the street layer and the calendar
const ready = (page) =>
  page.waitForFunction(
    () => window.__braga?.ready === true && window.__braga.streetscape?.stats?.status === 'ready' && window.__braga.calendar?.entries?.length > 0,
    null,
    { timeout: 240000 },
  );

// ------------------------------------------------------------ step 1: the crowd
const CROWD_CASES = [
  { url: 'play?now=2026-06-23T21:00&intro=0&layers=standard#walk&live=0&time=sunset', crowd: 'festival-night', demand: 1.3 },
  { url: 'play?now=2026-06-22T21:00&intro=0&layers=standard#walk&live=0&time=sunset', crowd: null, demand: 0.87 },
  { url: 'play?now=2026-06-23T21:00&intro=0&layers=standard', crowd: 'festival-night', live: true },
];
async function stepCrowd(browser, profile) {
  for (const c of CROWD_CASES) {
    const ctx = await browser.newContext(ctxOpts(profile));
    const page = await ctx.newPage();
    const errors = [];
    watch(page, errors);
    await page.goto(BASE + c.url, { waitUntil: 'load' });
    await ready(page);
    // the traffic model ticks once a second: poll up to 2 s for the crowd
    const want = c.crowd;
    await page.waitForFunction((w) => window.__braga.streetscape.stats.live.crowd === w && window.__braga.streetscape.stats.live.hour > 0, want, { timeout: 2000 }).catch(() => {});
    const live = await page.evaluate(() => ({ ...window.__braga.streetscape.stats.live, isLive: window.__braga.life?.live?.live }));
    const tag = `${profile} step 1 ${c.url}`;
    ok(live.crowd === c.crowd, `${tag}: crowd ${JSON.stringify(live.crowd)} (want ${JSON.stringify(c.crowd)})`);
    if (c.live) {
      ok(live.isLive === true, `${tag}: live mode on`);
      ok(live.hour >= 21 && live.hour < 21.5, `${tag}: crowd hour ${live.hour} in 21..21.5`);
    } else {
      ok(live.isLive === false, `${tag}: live mode off`);
      ok(near(live.demand, c.demand), `${tag}: demand ${live.demand} (want ${c.demand})`);
    }
    ok(errors.length === 0, `${tag}: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }
}

const browser = await launch();
try {
  for (const profile of PROFILES) {
    if (STEPS.has(1)) await stepCrowd(browser, profile);
  }
} finally {
  await browser.close();
}
console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
process.exit(fails.length ? 1 : 0);
