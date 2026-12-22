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
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

const TOWER = [-218.6, 196.4];
const TOWER_LEG = [-216.25, 197];
const AVENUE =[-20, -72];
const GAME_SPOTS = { 'climbing tower': [-212, 203], 'skate park': [-244, 262], 'big pitch': [-93, 51], 'small pitch': [34, -50], 'south bank': [8, 92], 'east canopy': [154, -45] };
const failures = [];
const report = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  if (!good) failures.push(text);
};

function installTools() {
  const b = window.__braga;
  const KX = Math.cos((41.5503 * Math.PI) / 180) * 111320;
  const ox = (-8.40262 + 8.42) * KX, oz = -(41.55375 - 41.5503) * 110574;
  const toWorld = ([x, z]) => [(ox + x) / 4, (oz + z) / 4];
  const here = () => [b.walk.position.x * 4 - ox, b.walk.position.z * 4 - oz];
  const free = (p) => b.walk.free(...toWorld(p));
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  const nearestFree = (p) => {
    const spot = b.walk.freeNear(...toWorld(p), 6);
    return spot && [spot.x * 4 - ox, spot.z * 4 - oz];
  };
  const place = (p) => b.walk.teleport(...toWorld(p));
  async function walkTo(points, seconds) {
    const trail = [here()];
    const end = performance.now() + seconds * 1000;
    let i = 0;
    while (performance.now() < end && i < points.length) {
      const at = here(), [x, z] = points[i];
      if (Math.hypot(x - at[0], z - at[1]) < 0.7) { i++; continue; }
      b.walk.turn(Math.atan2(x - at[0], -(z - at[1])), 0);
      b.walk.setInput(0, 1);
      await pause(50);
      trail.push(here());
    }
    b.walk.setInput(0, 0);
    await pause(300);
    return { arrived: i === points.length, trail, end: here(), state: b.walk.state };
  }
  function routesFrom(start) {
    const STEP = 0.5, X0 = -320, Z0 = -140, W = 1160, H = 980;
    const seen = new Int32Array(W * H).fill(-1);
    const cell = ([x, z]) => Math.round((z - Z0) / STEP) * W + Math.round((x - X0) / STEP);
    const point = (c) => [X0 + (c % W) * STEP, Z0 + Math.floor(c / W) * STEP];
    const queue = [cell(start)];
    seen[queue[0]] = queue[0];
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q], cx = c % W;
      for (const [d, blocked] of [[1, cx === W - 1], [-1, cx === 0], [W, false], [-W, false]]) {
        const n = c + d;
        if (blocked || n < 0 || n >= seen.length || seen[n] !== -1) continue;
        if (!free(point(n))) { seen[n] = -2; continue; }
        seen[n] = c;
        queue.push(n);
      }
    }
    return {
      size: queue.length,
      to(target) {
        let c = cell(target);
        if (seen[c] < 0) return null;
        const path = [];
        for (; seen[c] !== c; c = seen[c]) path.push(point(c));
        return path.reverse();
      },
    };
  }
  window.__park = { toWorld, here, free, pause, nearestFree, place, walkTo, routesFrom };
}

async function openPark(browser, { phone = false, query = 'rodovia=1', prepare = async () => {} } = {}) {
  const context = await browser.newContext(phone ? { ...devices['Pixel 7'], serviceWorkers: 'block' } : { viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [], warnings = [], files = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (/shader|WebGLProgram|GLSL/i.test(m.text()) && m.type() === 'error') errors.push(m.text().slice(0, 200));
    if (m.text().includes('rodovia off')) warnings.push(m.text());
  });
  page.on('request', (r) => { if (/assets\/rodovia|rodovia-|\/rodovia\b/.test(r.url())) files.push(r.url()); });
  await prepare(page);
  await page.goto(`${BASE}?intro=0&lang=en${query ? `&${query}` : ''}#walk&time=day&weather=clear&live=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__braga?.ready === true && window.__braga.walk?.active === true, null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.evaluate(installTools);
  return { page, context, errors, warnings, files };
}

const parkLoaded = async (page) => {
  await page.waitForFunction(() => window.__braga.rodovia, null, { timeout: 40000 });
  await page.waitForTimeout(400);
};

async function openLoadedPark(browser, phone) {
  const opened = await openPark(browser, { phone });
  await opened.page.evaluate((p) => window.__park.place(window.__park.nearestFree(p)), AVENUE);
  await parkLoaded(opened.page);
  return { ...opened, who: phone ? 'phone' : 'desktop' };
}

async function closePark({ context, errors, who }) {
  report(errors.length === 0, `${who}: no page or shader error${errors.length ? ` (${errors.join(' | ')})` : ''}`);
  await context.close();
}

async function checkPaths(browser, phone) {
  const opened = await openLoadedPark(browser, phone);
  const { page, who } = opened;

  const reach = await page.evaluate(([start, spots]) => {
    const p = window.__park;
    const routes = p.routesFrom(p.nearestFree(start));
    return Object.entries(spots).map(([name, spot]) => [name, routes.to(p.nearestFree(spot) || spot)?.length ?? 0]);
  }, [AVENUE, GAME_SPOTS]);
  for (const [name, steps] of reach) report(steps > 0, `${who}: a path leads from the avenue to the ${name} (${steps / 2} m)`);

  const toTower = await page.evaluate(async ([start, tower]) => {
    const p = window.__park;
    const route = p.routesFrom(p.nearestFree(start)).to(p.nearestFree([tower[0] + 7, tower[1] + 7]));
    if (!route) return null;
    const last = route.slice(-50);
    p.place(last[0]);
    return p.walkTo(last.filter((_, i) => i % 4 === 3 || i === last.length - 1), 45);
  }, [AVENUE, TOWER]);
  report(!!toTower?.arrived, `${who}: the walker follows the path to the tower`);
  if (OUT) await page.screenshot({ path: `${OUT}/${who}-tower.png` });

  const intoTower = await page.evaluate(async (tower) => {
    const p = window.__park;
    const run = await p.walkTo([tower], 9);
    return { ...run, gap: Math.hypot(run.end[0] - tower[0], run.end[1] - tower[1]) };
  }, TOWER);
  report(!intoTower.arrived && !intoTower.state.inside, `${who}: the tower stops the walker (${intoTower.gap.toFixed(1)} m from its middle)`);
  await closePark(opened);
}

async function checkBarriers(browser, phone) {
  const opened = await openLoadedPark(browser, phone);
  const { page, who } = opened;
  const crossings = await page.evaluate(async () => {
    const p = window.__park, results = [];
    for (const deck of window.__braga.rodovia.layout.placements.filter((d) => d.deck)) {
      const ways = [deck.yaw, deck.yaw + Math.PI / 2].map((a) => [Math.cos(a), -Math.sin(a)]);
      const along = ways.find(([x, z]) => [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].every((k) => p.free([deck.x + x * k * 4, deck.z + z * k * 4])));
      if (!along) { results.push({ at: [deck.x, deck.z], none: true }); continue; }
      const side = (k) => [deck.x + along[0] * k, deck.z + along[1] * k];
      p.place(side(-9));
      const start = p.here();
      const run = await p.walkTo([side(-6), side(0), side(9)], 22);
      results.push({ at: [deck.x, deck.z], arrived: run.arrived, start, lift: run.state.eyeM });
    }
    return results;
  });
  for (const c of crossings) report(c.arrived, `${who}: the walker crosses the bridge at ${c.at.join(', ')}${c.none ? ' (no free line over the deck)' : ''}`);

  const barriers = await page.evaluate(async () => {
    const p = window.__park;
    const fence = window.__braga.rodovia.layout.fences.filter((f) => f[4] > 2).sort((a, b) => Math.hypot(b[2] - b[0], b[3] - b[1]) - Math.hypot(a[2] - a[0], a[3] - a[1]))[0];
    const long = Math.hypot(fence[2] - fence[0], fence[3] - fence[1]);
    const nx = -(fence[3] - fence[1]) / long, nz = (fence[2] - fence[0]) / long;
    let tried = null;
    for (let k = 0.2; k < 0.85 && !tried; k += 0.05) {
      const mx = fence[0] + (fence[2] - fence[0]) * k, mz = fence[1] + (fence[3] - fence[1]) * k;
      for (const s of [1, -1]) if (!tried && p.free([mx + nx * 3 * s, mz + nz * 3 * s]) && p.free([mx - nx * 3 * s, mz - nz * 3 * s])) tried = { from: [mx + nx * 3 * s, mz + nz * 3 * s], to: [mx - nx * 3 * s, mz - nz * 3 * s], mid: [mx, mz], s };
    }
    p.place(tried.from);
    const run = await p.walkTo([tried.to], 6);
    const fenceSide = ((run.end[0] - tried.mid[0]) * nx + (run.end[1] - tried.mid[1]) * nz) * tried.s;
    const pond = [60, 50];
    const wet = !p.free(pond);
    const bank = [];
    for (let a = 0; a < 6.28; a += 0.2) for (let r = 4; r < 60; r += 0.5) {
      const spot = [pond[0] + Math.cos(a) * r, pond[1] + Math.sin(a) * r];
      if (p.free(spot)) { bank.push([r, spot]); break; }
    }
    bank.sort((a, b) => a[0] - b[0]);
    const river = [];
    for (const [r, spot] of bank.slice(0, 3)) {
      p.place(spot);
      const swim = await p.walkTo([pond], 5);
      river.push({ r, arrived: swim.arrived, stillFree: p.free(swim.end) });
    }
    return { fenceSide, wet, river };
  });
  report(barriers.fenceSide > 0.2, `${who}: the pitch fence stops the walker (${barriers.fenceSide.toFixed(2)} m before it)`);
  report(barriers.wet && barriers.river.length === 3 && barriers.river.every((r) => !r.arrived), `${who}: the river stops the walker from ${barriers.river.length} banks`);
  await closePark(opened);
}

async function checkEarlyStart(browser) {
  let release;
  const held = new Promise((done) => { release = done; });
  const { page, context } = await openPark(browser, { prepare: (p) => p.route('**/rodovia/parts*.bin*', async (route) => { await held; await route.continue(); }) });
  const before = await page.evaluate((leg) => ({ placed: window.__park.place(leg), loaded: !!window.__braga.rodovia }), TOWER_LEG);
  release();
  await parkLoaded(page);
  const after = await page.evaluate((leg) => ({ legIsSolid: !window.__park.free(leg), blocked: window.__braga.walk.state.blocked, at: window.__park.here() }), TOWER_LEG);
  report(before.placed && !before.loaded && after.legIsSolid && !after.blocked, `early start: a walker on the tower's place steps out when the park arrives (now at ${after.at.map((v) => v.toFixed(1)).join(', ')})`);
  await context.close();
}

async function checkMissingFiles(browser) {
  const { page, context, warnings, errors } = await openPark(browser, { prepare: (p) => p.route('**/rodovia/layout*.json*', (route) => route.abort()) });
  const run = await page.evaluate(async () => {
    const p = window.__park;
    p.place([-60, 95]);
    await p.pause(2500);
    return p.walkTo([[-52, 95]], 10);
  });
  report(run.arrived && warnings.length === 1 && errors.length === 0, `missing file: the lawn stays, the walker walks, ${warnings.length} warning`);
  if (OUT) await page.screenshot({ path: `${OUT}/missing-file.png` });
  await context.close();
}

async function checkSwitchedOff(browser) {
  const { page, context, files } = await openPark(browser, { query: '' });
  const off = await page.evaluate(async () => {
    window.__park.place(window.__park.nearestFree([-60, 95]));
    await window.__park.pause(2000);
    return !window.__braga.rodovia && !window.__braga.scene.getObjectByName('rodovia');
  });
  report(off && files.length === 0, `switched off: the city asks for ${files.length} park files`);
  await context.close();
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const TOGETHER = 3;
const tasks = { desktopBarriers: () => checkBarriers(browser, false), phoneBarriers: () => checkBarriers(browser, true), desktopPaths: () => checkPaths(browser, false), phonePaths: () => checkPaths(browser, true), early: () => checkEarlyStart(browser), missing: () => checkMissingFiles(browser), off: () => checkSwitchedOff(browser) };
const wanted = arg('only', '') ? arg('only', '').split(',') : Object.keys(tasks);
try {
  const waiting = [...wanted];
  const worker = async () => {
    while (waiting.length) {
      const name = waiting.shift();
      await tasks[name]().catch((e) => report(false, `${name}: ${String(e).slice(0, 300)}`));
    }
  };
  await Promise.all(Array.from({ length: TOGETHER }, worker));
} finally {
  await browser.close();
}
console.log(failures.length ? `${failures.length} failed` : 'all passed');
process.exit(failures.length ? 1 : 0);
