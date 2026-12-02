#!/usr/bin/env node
// Offline reload check (public/sw.js): cold load, wait for the worker to hold
// the first-load files, go offline, reload, and require the first frame with no
// page error.
//
//   PLAYWRIGHT_CORE=.../playwright-core/index.mjs node scripts/check-offline.mjs \
//       --base http://localhost:5841/ [--out dir]
//
// Needs a production build served over http (vite preview): the worker
// registers only in a PROD build. Exit 0 pass, 1 fail, 77 skip.
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const BASE = arg('base', 'http://localhost:5841/');
const OUT = arg('out', '');
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const GL = process.env.WALK_GL === 'swiftshader'
  ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  : ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'];
const URL_ = `${BASE}?intro=0&lang=en`;
const fails = [];
const ok = (c, m) => {
  console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`);
  if (!c) fails.push(m);
};

const browser = await chromium.launch({ args: GL });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

  await page.goto(URL_, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__braga?.timing?.firstFrame != null, null, { timeout: 120000 });
  ok(true, 'online: first frame drawn');

  // the worker is ready, the page told it what it loaded, and the caches fill
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const names = await page.waitForFunction(async () => {
    const ks = await caches.keys();
    const st = ks.find((k) => k.startsWith('braga-static'));
    const n = st ? (await (await caches.open(st)).keys()).length : 0;
    const dk = ks.find((k) => k.startsWith('braga-data'));
    const d = dk ? (await (await caches.open(dk)).keys()).length : 0;
    return n > 0 && d > 0 ? { static: n, data: d } : false;
  }, null, { timeout: 60000, polling: 500 }).then((h) => h.jsonValue()).catch(() => null);
  ok(!!names, `first-load files cached ${names ? `(static ${names.static}, data ${names.data})` : ''}`);

  await context.setOffline(true);
  const errs0 = errors.length;
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__braga?.timing?.firstFrame != null, null, { timeout: 120000 }).then(
    () => ok(true, 'offline reload: first frame drawn'),
    () => ok(false, 'offline reload: no first frame in 120 s'),
  );
  ok(errors.length === errs0, `offline reload: no page error${errors.length > errs0 ? ` (${errors.slice(errs0).join(' | ')})` : ''}`);
  if (OUT) {
    const shot = join(OUT, 'offline-reload.png');
    await page.screenshot({ path: shot });
    console.log(`screenshot ${shot}`);
  }
} finally {
  await browser.close();
}
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
