#!/usr/bin/env node
// Phone-realistic measurement (docs/specs/mobile-app-v1.md).
//
//   node scripts/perf-phone.mjs [--base http://localhost:5721/] [--out dir]
//        [--cpu 4,6] [--net fast4g|none] [--quality auto|medium|low|...]
//        [--walk-ms 10000] [--label text] [--no-cold]
//
// For each CPU slowdown: a fresh context (iPhone viewport, DPR 3, touch),
// CDP network throttle (Fast 4G: 9 Mbps down, 165 ms), cold load of /play,
// then four poses (start, praca-republica, avenida-central, arco-porta-nova).
// At each pose it walks forward and samples frames with rAF.
// Writes <out>/perf-phone-<label>-cpu<N>.json and prints one table.
// The GPU is the host GPU (Metal), so frame times are a floor for a phone:
// calls, triangles, GPU bytes, heap, bytes on the wire and long tasks are the
// numbers that carry over. Needs a served build and playwright-core
// (env PLAYWRIGHT_CORE).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d;
};
const BASE = arg('base', 'http://localhost:5721/');
const OUT = resolve(arg('out', 'perf-out'));
const CPUS = arg('cpu', '4,6').split(',').map(Number);
const NET = arg('net', 'fast4g');
const QUALITY = arg('quality', 'medium');
const WALK_MS = Number(arg('walk-ms', '10000'));
const LABEL = arg('label', 'run');
const PERF_QS = arg('qs', ''); // extra query string, e.g. "&perf=1"
const NO_POSES = process.argv.includes('--quick'); // cold load and the start pose only
const WARM = process.argv.includes('--warm'); // also reload once and measure the repeat visit
const STREAM = process.argv.includes('--stream'); // walk while tiles stream (no settle wait); records tiles in flight
const OFFLINE = process.argv.includes('--offline'); // after the cold load: go offline, reload, record first frame, class and the note
const POSES = [
  { id: 'start', start: true },
  { id: 'praca-republica', x: -53.401, z: -9.565, yaw: -0.3663 },
  { id: 'avenida-central', x: -6.186, z: -33.974, yaw: 1.4317 },
  { id: 'arco-porta-nova', landmark: 'arco-porta-nova' },
];
const HASH = '#walk&time=day&weather=clear&live=0';
const DATE = new Date('2026-05-13T12:00:00+01:00');

const { chromium, devices } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
mkdirSync(OUT, { recursive: true });
const A = '(window.__braga)';
const q = (a, p) => {
  const v = [...a].sort((x, y) => x - y);
  return v.length ? +v[Math.min(v.length - 1, Math.floor(v.length * p))].toFixed(1) : null;
};

async function one(browser, cpu) {
  const ctx = await browser.newContext({ ...devices['iPhone 15 Pro'], deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  // NO_CLOCK=1: Playwright's fixed clock empties performance.getEntriesByType('resource'),
  // which the network estimator (src/net-quality.js) reads; the #time= hash already fixes the sun
  if (!process.env.NO_CLOCK) await page.clock.setFixedTime(DATE);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  // network: scripts/throttle-server.mjs caps every request, workers too
  const stats = async () => (await fetch(new URL('__stats', BASE))).json();
  await fetch(new URL('__reset', BASE));
  const failed = 0;
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.addInitScript(() => {
    window.__lt = [];
    try {
      new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] });
    } catch {}
  });
  const t0 = Date.now();
  const url = `${BASE}play?intro=0&lang=en${QUALITY === 'auto' ? '' : `&quality=${QUALITY}`}${PERF_QS}${HASH}`;
  await page.goto(url, { waitUntil: 'commit' });
  const time = {};
  const waitFor = async (name, fn, ms = 300000) => {
    await page.waitForFunction(fn, null, { timeout: ms, polling: 100 });
    time[name] = Date.now() - t0;
  };
  await waitFor('firstFrame', `${A}?.frames > 0`);
  const ff = await stats();
  const top = Object.entries(ff.files || {}).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, +(v / 1e6).toFixed(3)]);
  const beforeFirstFrame = { bytes: ff.bytes, reqs: ff.requests, topFilesMB: top };
  await waitFor('walkActive', `${A}?.walk?.active === true`);
  await waitFor('ready', `${A}?.ready === true`);
  await waitFor('lanes', `(${A}.walk.state?.lanes ?? 1) > 0`);
  const st = await stats();
  const marks = await page.evaluate(() => ({ ...window.__braga.timing }));
  const netAtReady = await page.evaluate(() => (window.__braga.net?.update(), window.__braga.net?.snapshot() ?? null));
  const cold = { time, marks, net: netAtReady, beforeFirstFrame, bytes: st.bytes, reqs: st.requests, failed, byTypeMB: Object.fromEntries(Object.entries(st.byExt).map(([k, v]) => [k, +(v / 1e6).toFixed(2)])) };
  const poses = [];
  for (const p of POSES.slice(0, NO_POSES ? 1 : POSES.length)) {
    if (!p.start) {
      const ok = await page.evaluate(({ p }) => {
        const B = window.__braga;
        let { x, z, yaw } = p;
        if (p.landmark) {
          const lm = B.landmarks.find((l) => l.id === p.landmark);
          if (!lm) return 'no landmark';
          const pt = { x: lm.x, z: lm.z };
          // a free point within 30 m, facing the landmark
          for (let d = 6; d < 40; d += 2) for (let a = 0; a < 12; a++) {
            const px = pt.x + Math.cos(a * 0.5236) * d * B.projection.S, pz = pt.z + Math.sin(a * 0.5236) * d * B.projection.S;
            if (B.walk.teleport(px, pz) !== false) { B.walk.turn(Math.atan2(pt.x - px, -(pt.z - pz)), 0); return true; }
          }
          return 'blocked';
        }
        const r = B.walk.teleport(x, z);
        B.walk.turn(yaw, 0);
        return r !== false;
      }, { p });
      if (ok !== true) { poses.push({ id: p.id, fault: String(ok) }); continue; }
    }
    // let tiles and models stream in (--stream: walk while they do)
    if (!STREAM) await page.evaluate(async () => {
      const B = window.__braga;
      const t = performance.now();
      while (performance.now() - t < 20000) {
        await new Promise((r) => setTimeout(r, 500));
        if ((B.tiles?.stats?.pending ?? 0) === 0 && performance.now() - t > 3000) break;
      }
    });
    const pending0 = await page.evaluate(() => ({ ring: window.__braga.tiles?.stats?.pending ?? null, ms: window.__braga.msStats?.pending ?? null, cls: window.__braga.net?.cls ?? null }));
    await page.keyboard.down('KeyW');
    const res = await page.evaluate(async (ms) => {
      const d = [];
      let last = performance.now();
      const lt0 = window.__lt.length;
      await new Promise((done) => {
        const end = last + ms;
        const tick = (now) => {
          d.push(now - last);
          last = now;
          now < end ? requestAnimationFrame(tick) : done();
        };
        requestAnimationFrame(tick);
      });
      const B = window.__braga;
      const snap = B.perfSystem.snapshot();
      return { d, longTasks: window.__lt.slice(lt0), scene: snap.scene, memory: snap.memory, cls: snap.class.current, knobs: { res: snap.knobs.res, dpr: snap.knobs.dpr, shadow: snap.knobs.shadow, post: snap.knobs.post, pressure: snap.knobs.pressure }, info: { textures: B.renderer.info.memory.textures, geometries: B.renderer.info.memory.geometries, programs: B.renderer.info.programs?.length }, size: [innerWidth, innerHeight, devicePixelRatio] };
    }, WALK_MS);
    await page.keyboard.up('KeyW');
    const d = res.d.slice(2);
    poses.push({
      id: p.id,
      pending0,
      frames: d.length,
      p50: q(d, 0.5),
      p95: q(d, 0.95),
      max: q(d, 1),
      fps: +(1000 / (d.reduce((a, b) => a + b, 0) / d.length)).toFixed(1),
      longTasks: res.longTasks.length,
      longMs: res.longTasks.reduce((a, b) => a + b[1], 0),
      worstLong: Math.max(0, ...res.longTasks.map((l) => l[1])),
      calls: res.scene?.calls, tris: res.scene?.tris,
      gpuMB: res.memory.gl.totalMB, texMB: res.memory.gl.texturesMB, bufMB: res.memory.gl.buffersMB, peakMB: res.memory.gl.peakMB,
      heapMB: Math.round(((await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize')?.value || 0) / 1e6),
      textures: res.info.textures, geometries: res.info.geometries, programs: res.info.programs,
      cls: res.cls, knobs: res.knobs, size: res.size,
    });
  }
  // repeat visit: the same context, so the HTTP cache and the service worker stay
  let warm = null;
  if (WARM) {
    await fetch(new URL('__reset', BASE));
    const w0 = Date.now();
    // reload, not goto: the same URL with the same #hash is a same-document navigation
    await page.reload({ waitUntil: 'commit' });
    const wt = {};
    for (const [name, fn] of [['firstFrame', `${A}?.frames > 0`], ['ready', `${A}?.ready === true`]]) {
      await page.waitForFunction(fn, null, { timeout: 300000, polling: 100 });
      wt[name] = Date.now() - w0;
      if (name === 'firstFrame') { const s = await stats(); wt.bytesBeforeFirstFrame = s.bytes; wt.reqsBeforeFirstFrame = s.requests; }
    }
    const s = await stats();
    warm = { time: wt, bytes: s.bytes, reqs: s.requests };
  }
  // offline visit: the service worker and HTTP cache serve what the cold load fetched
  let offline = null;
  if (OFFLINE) {
    // the first visit is not served by the worker yet: one online reload lets it fill its caches
    await page.evaluate(() => navigator.serviceWorker?.ready);
    await page.reload({ waitUntil: 'commit' });
    await page.waitForFunction(`${A}?.ready === true`, null, { timeout: 300000, polling: 100 });
    await ctx.setOffline(true);
    // a real phone offline reports navigator.onLine false at load; the emulation does not
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false, configurable: true }));
    const o0 = Date.now();
    try {
      await page.reload({ waitUntil: 'commit' });
      await page.waitForFunction(`${A}?.frames > 0`, null, { timeout: 120000, polling: 100 });
      const firstFrame = Date.now() - o0;
      await page.waitForFunction(`${A}?.ready === true`, null, { timeout: 180000, polling: 100 });
      offline = await page.evaluate(() => ({ cls: window.__braga.net.cls, online: window.__braga.net.online, toast: document.querySelector('#toast')?.textContent || document.querySelector('.hud-toast')?.textContent || '' }));
      offline.firstFrame = firstFrame;
      offline.ready = Date.now() - o0;
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    } catch (e) {
      offline = { fault: String(e).slice(0, 160) };
    }
    await ctx.setOffline(false);
  }
  const outFile = join(OUT, `perf-phone-${LABEL}-cpu${cpu}.json`);
  const result = { label: LABEL, cpu, net: NET, quality: QUALITY, cold, warm, offline, poses, errors };
  writeFileSync(outFile, JSON.stringify(result, null, 2));
  await ctx.close();
  return result;
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  for (const cpu of CPUS) {
    const r = await one(browser, cpu);
    const c = r.cold;
    console.log(`\n== ${LABEL} cpu ${cpu}x, net ${NET}, quality ${QUALITY}`);
    console.log(`before first frame: ${(c.beforeFirstFrame.bytes / 1e6).toFixed(1)} MB, ${c.beforeFirstFrame.reqs} requests`);
    console.log(`cold: first frame ${(c.time.firstFrame / 1000).toFixed(1)} s, walk ${(c.time.walkActive / 1000).toFixed(1)} s, ready ${(c.time.ready / 1000).toFixed(1)} s, street ${(c.time.lanes / 1000).toFixed(1)} s; ${(c.bytes / 1e6).toFixed(1)} MB in ${c.reqs} requests (${c.failed} failed); by type MB ${JSON.stringify(c.byTypeMB)}`);
    console.log(`marks (s): ${Object.entries(c.marks || {}).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')}`);
    console.log('pose              fps   p50   p95   max  long(n/ms/worst) calls    tris  gpuMB(tex) heapMB texN geoN cls');
    for (const p of r.poses) {
      if (p.fault) { console.log(p.id, 'FAULT', p.fault); continue; }
      console.log(`${p.id.padEnd(17)} ${String(p.fps).padStart(5)} ${String(p.p50).padStart(5)} ${String(p.p95).padStart(5)} ${String(p.max).padStart(5)}  ${p.longTasks}/${p.longMs}/${p.worstLong}`.padEnd(70) + ` ${p.calls} ${p.tris} ${p.gpuMB}(${p.texMB}) ${p.heapMB} ${p.textures} ${p.geometries} ${p.cls}`);
    }
    if (r.warm) console.log(`warm: first frame ${(r.warm.time.firstFrame / 1000).toFixed(1)} s, ready ${(r.warm.time.ready / 1000).toFixed(1)} s, ${(r.warm.time.bytesBeforeFirstFrame / 1e6).toFixed(2)} MB / ${r.warm.time.reqsBeforeFirstFrame} requests before first frame, ${(r.warm.bytes / 1e6).toFixed(2)} MB total`);
    console.log(`network class at ready: ${c.net?.cls} [${c.net?.source}] measured ${c.net?.measured?.downMbps} Mbps ${c.net?.measured?.rttMs} ms`);
    if (r.offline) console.log('offline visit:', JSON.stringify(r.offline));
    if (r.errors.length) console.log('page errors:', r.errors.join(' | '));
  }
} finally {
  await browser.close();
}
