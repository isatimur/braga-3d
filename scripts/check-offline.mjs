#!/usr/bin/env node
// Offline reload check (public/sw.js), in map mode and in #walk: cold load,
// wait until the page is ready and the worker finished its passes, go offline,
// reload, and require the same city: core buildings drawn (same count as
// online), the side panel filled (map mode), no page error.
//
//   PLAYWRIGHT_CORE=.../playwright-core/index.mjs node scripts/check-offline.mjs \
//       --base http://localhost:5841/ [--out dir] [--modes map,walk]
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
const MODES = arg('modes', 'map,walk').split(',');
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
const MIN_BUILDINGS = 1000; // Braga core buildings built; the real count is far higher
const fails = [];
const ok = (c, m) => {
  console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`);
  if (!c) fails.push(m);
};

const ready = (page) => page.waitForFunction(() => window.__braga?.ready === true && window.__braga?.stats?.buildings, null, { timeout: 120000 });
const snapshot = (page) =>
  page.evaluate(() => {
    const b = window.__braga;
    const view = [...document.querySelectorAll('.side-view')].find((v) => !v.hidden);
    return {
      built: b.stats.buildings.built,
      tris: b.stats.sceneTriangles,
      calls: b.calls,
      panelText: (view?.innerText || '').trim().length,
      panelKids: view?.childElementCount || 0,
      street: b.streetscape?.stats?.status,
      calcada: b.streetscape?.stats?.calcadaTriangles || 0,
    };
  });
// The walker re-enters the walk and must stand on paving (the street lanes are
// built): a start on bare grass (lift 0) means no street level. A cold #walk
// link starts at the map origin before the lanes exist, so it is not a test.
const repave = async (page) => {
  await page.evaluate(() => window.__braga.walk.stop());
  await page.waitForTimeout(500);
  await page.evaluate(() => { location.hash = 'walk'; });
  await page.waitForFunction(() => window.__braga.walk?.active === true, null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  return page.evaluate(() => ({ lift: window.__braga.walk.state.liftM }));
};

const browser = await chromium.launch({ args: GL });
try {
  for (const mode of MODES) {
    console.log(`-- ${mode}`);
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    const url = `${BASE}?intro=0&lang=en${mode === 'walk' ? '#walk' : ''}`;

    await page.goto(url, { waitUntil: 'load' });
    await ready(page);
    ok(true, `${mode} online: ready`);
    // the worker ran its second pass (12 s after it became ready)
    await page.waitForFunction(() => window.__bragaSwPasses >= 2, null, { timeout: 60000, polling: 500 }).then(
      () => ok(true, `${mode}: worker finished two passes`),
      () => ok(false, `${mode}: worker did not finish two passes in 60 s`),
    );
    const on = await snapshot(page);
    const sizes = await page.evaluate(async () => {
      const o = {};
      for (const k of await caches.keys()) {
        const c = await caches.open(k);
        let n = 0;
        let bytes = 0;
        for (const r of await c.keys()) {
          n++;
          bytes += (await (await c.match(r)).clone().blob()).size;
        }
        o[k] = `${n} files ${(bytes / 1e6).toFixed(1)} MB`;
      }
      return o;
    });
    console.log('     caches', JSON.stringify(sizes));
    ok(on.built >= MIN_BUILDINGS, `${mode} online: ${on.built} buildings built (>= ${MIN_BUILDINGS})`);
    if (mode === 'map') ok(on.panelText > 40, `${mode} online: panel filled (${on.panelText} chars)`);
    if (mode === 'walk') {
      const p = await repave(page);
      ok(p.lift > 0.2, `${mode} online: a walk start stands on paving (${p.lift} m above terrain)`);
    }

    await context.setOffline(true);
    const errs0 = errors.length;
    await page.reload({ waitUntil: 'load' });
    await ready(page).then(
      () => ok(true, `${mode} offline reload: ready`),
      () => ok(false, `${mode} offline reload: not ready in 120 s`),
    );
    // tiles stream in after the first frame; give them time
    await page.waitForTimeout(6000);
    const off = await snapshot(page).catch(() => null);
    if (off) {
      ok(off.built >= MIN_BUILDINGS && off.built === on.built, `${mode} offline reload: ${off.built} buildings built (online ${on.built})`);
      ok(off.tris > 0 && off.calls > 0, `${mode} offline reload: ${off.tris} scene triangles, ${off.calls} draw calls`);
      if (mode === 'map') ok(off.panelText > 40 && off.panelKids > 0, `${mode} offline reload: panel filled (${off.panelText} chars)`);
      // street level (paving, lanes, furniture) came from the cache
      ok(off.street === 'ready' && off.calcada >= on.calcada * 0.9, `${mode} offline reload: street level ${off.street}, ${off.calcada} paving triangles (online ${on.calcada})`);
      if (mode === 'walk') {
        const p = await repave(page).catch(() => null);
        ok(!!p && p.lift > 0.2, `${mode} offline reload: a walk start stands on paving (${p?.lift} m above terrain)`);
      }
    } else ok(false, `${mode} offline reload: no snapshot`);
    ok(errors.length === errs0, `${mode} offline reload: no page error${errors.length > errs0 ? ` (${errors.slice(errs0).join(' | ')})` : ''}`);
    if (OUT) {
      const shot = join(OUT, `offline-reload-${mode}.png`);
      await page.screenshot({ path: shot });
      console.log(`screenshot ${shot}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(fails.length ? `${fails.length} failed` : 'all passed');
process.exit(fails.length ? 1 : 0);
