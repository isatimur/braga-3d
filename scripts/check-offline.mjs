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
const MODES = arg('modes', 'map,walk,pack').split(',');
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

// "Download Braga for offline" (src/offline-ui.js, public/sw-core.js). One visit,
// the visitor taps Download (with a pause and a resume on the way), then every
// other cache goes: the pack alone must carry the city. Offline, reload in map
// and in #walk, and walk to places the first visit never loaded: a place in the
// core area and a place out in the ring.
const packRun = async (browser) => {
  console.log('-- pack');
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const url = `${BASE}?intro=0&lang=en`;
  await page.goto(url, { waitUntil: 'load' });
  await ready(page);
  await page.waitForFunction(() => window.__braga?.offline, null, { timeout: 30000 });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 0));
  const online = await snapshot(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: 3_000_000, uploadThroughput: 1_000_000 });

  await page.evaluate(() => window.__braga.offline.open());
  await page.waitForSelector('#offline-panel:not([hidden]) .pk-total:not([hidden])', { timeout: 20000 });
  const before = await page.evaluate(() => ({
    total: document.querySelector('#offline-panel .pk-total')?.textContent,
    rows: [...document.querySelectorAll('#offline-panel .pk-list li:not([hidden])')].map((li) => li.innerText.replace(/\s+/g, ' ').trim()),
    storage: document.querySelector('#offline-panel .pk-use')?.textContent ?? document.querySelector('#offline-panel .pk-storage')?.innerText,
  }));
  console.log('     panel before', JSON.stringify(before));
  ok(/\d+(\.\d)? MB/.test(before.total || ''), `pack: the size shows before the start (${before.total})`);
  ok(before.rows.length === 4, `pack: four packs listed (${before.rows.length})`);
  const startedBy = await page.evaluate(() => window.__braga.offline.client.status.phase);
  ok(startedBy === 'idle', `pack: nothing downloads by itself (phase ${startedBy})`);
  const reqBefore = await page.evaluate(async () => (await caches.has('braga-pack-v1')) && (await (await caches.open('braga-pack-v1')).keys()).length);
  ok(!reqBefore, 'pack: the pack cache is empty before the tap');

  await page.click('#offline-panel [data-act=start]');
  await page.waitForFunction(() => window.__braga.offline.client.status.bytes > 3e6, null, { timeout: 60000, polling: 200 });
  const mid = await page.evaluate(() => ({ ...window.__braga.offline.client.status, width: document.querySelector('#offline-panel .pk-bar i').style.width }));
  ok(mid.phase === 'downloading' && mid.bytes < mid.totalBytes, `pack: progress ${(mid.bytes / 1e6).toFixed(1)} of ${(mid.totalBytes / 1e6).toFixed(1)} MB, bar ${mid.width}`);
  if (OUT) await page.screenshot({ path: join(OUT, 'pack-panel-during.png') });
  await page.click('#offline-panel [data-act=pause]');
  await page.waitForFunction(() => window.__braga.offline.client.status.phase === 'paused', null, { timeout: 20000 });
  const stored = await page.evaluate(async () => (await (await caches.open('braga-pack-v1')).keys()).length);
  ok(stored > 0, `pack: pause kept ${stored} files`);
  ok(await page.isVisible('#offline-panel [data-act=start]'), 'pack: a resume button shows when paused');
  await page.click('#offline-panel [data-act=start]');
  await page.waitForFunction(() => window.__braga.offline.client.status.phase === 'done', null, { timeout: 180000, polling: 300 });
  await page.waitForSelector('#offline-panel [data-act=remove]:not([hidden])', { timeout: 20000 });
  const done = await page.evaluate(async () => {
    const c = await caches.open('braga-pack-v1');
    const st = await (await c.match(new URL('__pack/_state', document.baseURI).href)).json();
    return { files: (await c.keys()).length, installed: st.installed, version: st.version, status: document.querySelector('#offline-panel .pk-status')?.textContent, remove: !document.querySelector('#offline-panel [data-act=remove]').hidden };
  });
  console.log('     pack done', JSON.stringify(done));
  ok(done.installed.join() === 'core,ring,photos', `pack: installed ${done.installed.join()}`);
  ok(/Done/.test(done.status) && done.remove, `pack: done state shows "${done.status}" and a remove button`);
  if (OUT) await page.screenshot({ path: join(OUT, 'pack-panel-done.png') });
  await page.click('#offline-panel .pk-x');

  // a second tap finds nothing to fetch (the version check fetches only what changed)
  const again = await page.evaluate(async () => (await window.__braga.offline.client.info()).update);
  ok(again === null, 'pack: no update pending after the download');

  // every other cache goes: the pack alone carries the city
  await page.evaluate(async () => {
    for (const k of await caches.keys()) if (k !== 'braga-pack-v1' && !k.startsWith('braga-shell-')) await caches.delete(k);
  });
  await context.setOffline(true);
  const probe = await page.evaluate(async () => {
    const r = await fetch('assets/img/se-braga.sm.webp');
    const j = await fetch('data/tiles/index.json');
    return { img: r.ok && r.headers.get('content-type'), json: j.ok && j.headers.get('content-type') };
  });
  ok(probe.img === 'image/webp' && /json/.test(probe.json || ''), `pack: photo and tile index answer offline from the pack (${probe.img}, ${probe.json})`);

  const FAR = [
    ['core place (SW of the centre)', 41.531, -8.478],
    ['ring place (east, outside the core)', 41.598, -8.31],
  ];
  for (const mode of ['map', 'walk']) {
    const errs0 = errors.length;
    await page.goto(`${url}${mode === 'walk' ? '#walk' : ''}`, { waitUntil: 'load' });
    if (mode === 'walk') await page.reload({ waitUntil: 'load' });
    await ready(page).then(() => ok(true, `pack ${mode} offline: ready`), () => ok(false, `pack ${mode} offline: not ready in 120 s`));
    await page.waitForTimeout(4000);
    const off = await snapshot(page);
    ok(off.built >= MIN_BUILDINGS && off.built === online.built, `pack ${mode} offline: ${off.built} buildings built (online ${online.built})`);
    ok(off.tris > 0 && off.calls > 0, `pack ${mode} offline: ${off.tris} scene triangles, ${off.calls} draw calls`);
    if (mode === 'map') ok(off.panelText > 40, `pack map offline: panel filled (${off.panelText} chars)`);
    if (mode === 'walk') {
      for (const [label, lat, lon] of FAR) {
        const r = await page.evaluate(async ([lat, lon]) => {
          const B = window.__braga;
          const p = B.project(lat, lon);
          const t0 = B.stats.tiles?.loaded ?? 0;
          let moved = false;
          for (let d = 0; d < 400 && !moved; d += 20) for (let a = 0; a < 8 && !moved; a++) moved = B.walk.teleport(p.x + Math.cos(a) * d * B.projection.S * 0.1, p.z + Math.sin(a) * d * B.projection.S * 0.1);
          await new Promise((r) => setTimeout(r, 9000));
          return { moved, t0, tiles: B.stats.tiles?.loaded ?? 0, tileErr: B.stats.tiles?.errors ?? 0, ms: B.stats.ms?.ringLoaded ?? 0, built: B.stats.buildings.built, calls: B.calls, lift: B.walk.state.liftM };
        }, [lat, lon]);
        console.log(`     ${label}`, JSON.stringify(r));
        ok(r.moved, `pack walk offline: the walker reached the ${label}`);
        ok(r.tiles > r.t0 || r.tiles > 0, `pack walk offline: ${r.tiles} tiles loaded at the ${label} (was ${r.t0})`);
        ok(r.tileErr === 0, `pack walk offline: no tile error at the ${label}`);
        if (OUT) await page.screenshot({ path: join(OUT, `pack-offline-walk-${label.startsWith('core') ? 'core' : 'ring'}.png`) });
      }
    }
    ok(errors.length === errs0, `pack ${mode} offline: no page error${errors.length > errs0 ? ` (${errors.slice(errs0).join(' | ')})` : ''}`);
    if (mode === 'map' && OUT) await page.screenshot({ path: join(OUT, 'pack-offline-map.png') });
  }

  // remove: the pack cache goes, the state with it
  await context.setOffline(false);
  await page.evaluate(() => window.__braga.offline.client.remove());
  const gone = await page.evaluate(async () => !(await caches.has('braga-pack-v1')));
  ok(gone, 'pack: "remove offline data" deletes the pack cache');
  await context.close();
};

const browser = await chromium.launch({ args: GL });
try {
  if (MODES.includes('pack')) await packRun(browser);
  for (const mode of MODES.filter((m) => m !== 'pack')) {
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
