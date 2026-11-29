#!/usr/bin/env node
// "Walk together" check (src/social.js, docs/specs/social-v1.md 12c) in a
// real browser against a local social server.
//
//   node scripts/check-social.mjs [--base http://localhost:5471/]
//        [--server internal] [--port 8787] [--steps a,i,j,k]
//
// Each step is self-contained: it starts a fresh server on the port
// (internal: node scripts/social-dev-server.mjs --open-talk --port <port>,
// plus the step's options) and fresh browser contexts, and stops both after
// the step, on failure too. Before it starts a server it asks GET /health on
// the port and fails with "port N is busy" when anything answers. Every page
// URL carries &socialUrl=ws://localhost:<port>. It never runs against
// production.
//
// Steps of phase 2 (internal mode):
//   g. gate: without ?social=1 the walk opens no WebSocket, mounts no
//      .social-* element and draws no social mesh (not in 12c; the phase 2
//      promise "without ?social=1 nothing changes");
//   a. presence: A (desktop 1440x900) and B (phone 390x844, touch) started;
//      B glides 10 m; within 3 s each has the other in state.peers and a
//      visible .social-tag. C starts while A and B stand still; within 3 s of
//      its welcome C has A and B within 0.5 m of their poses. B closes its
//      page; within 2 s A has no peer B;
//   i. full (--cap 2): A and B started; C shows "There are too many people
//      here now. You walk alone." and its walk still moves;
//   j. layout (en, pt, ru; 1440x900, 1024x768, 390x844 and 844x390, the
//      phone sizes with touch): with &report=1, the People panel closed and
//      open; a mission dialog (the longest ask line) with each panel state;
//      the mission banner; the coder prompt and the open coder panel. No
//      .social-* box (.social-col, .social-count, .social-toast,
//      .social-panel; the name tags are world labels under the HUD and are
//      left out) meets a HUD item; items hidden by design (7a) are hidden;
//      the phone sheet's Close button is on screen, on top and closes the
//      sheet; .bc-panel and .sm-banner stack above the social root;
//   k. server down: no server; the walk starts and moves; "Walking together
//      is not available now." shows; no page error.
// Steps b-h and l-m arrive with phases 3 and 4, --server wrangler with
// phase 6.
//
// "Started": the page is loaded (waitWalk of scripts/frame-budget.mjs, which
// fixes the page clock), the walk is on, welcome has arrived and 5.5 s have
// passed (settling, 6c). Moves obey the jump rules: glide() teleports in
// 4 m steps every 300 ms along a free straight path from walk.probe.start
// (the longest of 16 directions; see glideDir).
// Needs a served build (npm run build, npx vite preview --port 5471) and
// playwright-core with a Chromium; without them it exits 77 (skip). Env:
// PLAYWRIGHT_CORE. Screenshots go to output/check-social/.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { waitWalk } from './frame-budget.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  const v = i > 0 ? process.argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? d : v;
};
const BASE = arg('base', 'http://localhost:5471/').replace(/\/?$/, '/');
const SERVER = arg('server', 'internal');
const PORT = Number(arg('port', '8787'));
const OUT = join(ROOT, 'output', 'check-social');
const BUILT = ['g', 'a', 'i', 'j', 'k'];

if (SERVER !== 'internal') {
  console.log(`--server ${SERVER}: only "internal" exists before phase 6`);
  process.exit(2);
}
if (!Number.isInteger(PORT) || PORT < 1024 || PORT > 65535) {
  console.log(`--port must be a port number (got ${PORT})`);
  process.exit(2);
}
function parseSteps(s) {
  const out = [];
  for (const part of s.split(',')) {
    const m = part.trim().match(/^([a-z])(?:-([a-z]))?$/);
    if (!m) throw new Error(`bad --steps part "${part}"`);
    const a = m[1].charCodeAt(0), b = (m[2] || m[1]).charCodeAt(0);
    for (let c = a; c <= b; c++) out.push(String.fromCharCode(c));
  }
  return out;
}
let STEPS;
try {
  STEPS = arg('steps', null) ? parseSteps(arg('steps')) : BUILT;
} catch (e) {
  console.log(e.message);
  process.exit(2);
}
const later = STEPS.filter((s) => !BUILT.includes(s));
if (later.length) {
  console.log(`steps ${later.join(', ')} are not built yet (phases 3-6); phase 2 has ${BUILT.join(', ')}`);
  process.exit(2);
}

const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
try {
  const r = await fetch(`${BASE}play`, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(String(r.status));
} catch {
  console.log(`skip: no served build at ${BASE} (npm run build, then npx vite preview --port 5471)`);
  process.exit(77);
}
const { chromium } = await import(pathToFileURL(CORE).href);
mkdirSync(OUT, { recursive: true });

const probe = JSON.parse(readFileSync(join(ROOT, 'perf/budgets.json'), 'utf8')).walk.probe;
const MPU = 4;
const fails = [];
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) fails.push(msg);
  return cond;
};
const note = (msg) => console.log(`     ${msg}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------ the server
async function answers(port) {
  try {
    await fetch(`http://localhost:${port}/health`, { signal: AbortSignal.timeout(1000) });
    return true;
  } catch {
    return false;
  }
}
async function busyProbe() {
  if (await answers(PORT)) throw new Error(`port ${PORT} is busy`);
}
async function startServer(extra = []) {
  await busyProbe();
  const proc = spawn(process.execPath, [join(ROOT, 'scripts/social-dev-server.mjs'), '--open-talk', '--port', String(PORT), ...extra], { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  proc.stdout.on('data', (d) => (log += d));
  proc.stderr.on('data', (d) => (log += d));
  const t0 = Date.now();
  for (;;) {
    if (proc.exitCode !== null) throw new Error(`the social server exited ${proc.exitCode}: ${log.trim().slice(0, 200)}`);
    try {
      const r = await fetch(`http://localhost:${PORT}/health`, { signal: AbortSignal.timeout(1000) });
      if ((await r.text()) === 'ok') break;
    } catch {}
    if (Date.now() - t0 > 20000) {
      proc.kill('SIGKILL');
      throw new Error('the social server did not answer /health in 20 s');
    }
    await wait(200);
  }
  return {
    log: () => log,
    async stop() {
      if (proc.exitCode !== null) return;
      const done = new Promise((r) => proc.once('exit', r));
      proc.kill('SIGTERM');
      await Promise.race([done, wait(3000)]);
      if (proc.exitCode === null) proc.kill('SIGKILL');
    },
  };
}

// ------------------------------------------------------------ pages
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const SIZES = {
  desktop: { width: 1440, height: 900 },
  laptop: { width: 1024, height: 768 },
  phone: { width: 390, height: 844 },
  land: { width: 844, height: 390 },
};
const isPhone = (size) => size.width <= 600 || size.height <= 600;

// the toast lines a page showed, in order (a MutationObserver on [hidden])
function watchLines() {
  window.__socialLines = [];
  const seen = () => {
    const el = document.querySelector('.social-toast');
    if (el && !el.hidden && el.textContent && window.__socialLines[window.__socialLines.length - 1] !== el.textContent) window.__socialLines.push(el.textContent);
  };
  new MutationObserver(seen).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'], characterData: true });
}

async function openPage(browser, { size = SIZES.desktop, lang = 'en', social = true, extra = '' } = {}) {
  const phone = isPhone(size);
  const ctx = await browser.newContext(phone ? { viewport: size, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: size, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGLProgram|GLSL/i.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  const sockets = [];
  page.on('websocket', (ws) => sockets.push(ws.url()));
  await page.addInitScript(watchLines);
  const q = social ? `&social=1&socialUrl=ws://localhost:${PORT}` : '';
  const url = `${BASE}play?intro=0&lang=${lang}${q}${extra}${probe.hash}`;
  return { ctx, page, errors, sockets, url, phone, size, lang };
}

const S = (page) => page.evaluate(() => window.__braga.social?.state ?? null);

// load, walk on, welcome, then 5.5 s of settling
async function start(p, { welcome = true } = {}) {
  const w = await waitWalk(p.page, p.url, probe);
  if (w.fault) throw new Error(`${p.lang} ${p.size.width}x${p.size.height}: ${w.fault}`);
  if (!welcome) return;
  await p.page.waitForFunction(() => window.__braga.social?.state.conn === 'open', null, { timeout: 30000 });
  await p.page.waitForTimeout(5500);
  p.id = (await S(p.page)).id;
}

// the direction from walk.probe.start with the longest free straight run
// (16 directions, 0.5 m samples), when that run is at least `need` metres.
// 12c asks for 60 m among the 8 compass points; the start street is narrow
// (54 m free to the west, 24 m to the east, under 15 m elsewhere), so this
// takes the longest run and checks it against what the step needs.
async function glideDir(page, need) {
  return page.evaluate(({ start, mpu, need }) => {
    const w = window.__braga.walk;
    let best = null, bestD = -1;
    for (let a = 0; a < 16; a++) {
      const yaw = (a * Math.PI) / 8;
      const fx = Math.sin(yaw), fz = -Math.cos(yaw);
      let d = 0;
      while (d < 60 && w.free(start.x + (fx * (d + 0.5)) / mpu, start.z + (fz * (d + 0.5)) / mpu)) d += 0.5;
      if (d > bestD) {
        bestD = d;
        best = yaw;
      }
    }
    return bestD >= need ? best : null;
  }, { start: probe.start, mpu: MPU, need });
}

// move m metres along yaw, 4 m every 300 ms (each pose is a step, 6c)
async function glide(page, yaw, m) {
  const steps = Math.ceil(m / 4);
  for (let i = 1; i <= steps; i++) {
    const d = Math.min(4, m - (i - 1) * 4);
    const moved = await page.evaluate(({ yaw, d, mpu }) => {
      const w = window.__braga.walk;
      const p = w.position;
      return w.teleport(p.x + (Math.sin(yaw) * d) / mpu, p.z + (-Math.cos(yaw) * d) / mpu);
    }, { yaw, d, mpu: MPU });
    if (!moved) throw new Error('glide: the path is blocked');
    await page.waitForTimeout(300);
  }
}

// turn the walker to look at a point (yaw only, not a move)
const face = (page, x, z) => page.evaluate(([x, z]) => {
  const w = window.__braga.walk;
  const p = w.position;
  w.turn(Math.atan2(x - p.x, -(z - p.z)), -0.05);
}, [x, z]);
const pose = (page) => page.evaluate(() => window.__braga.walk.position);

async function until(page, fn, arg, ms) {
  try {
    await page.waitForFunction(fn, arg, { timeout: ms, polling: 100 });
    return true;
  } catch {
    return false;
  }
}

const tagOf = (id) => `.social-tag[data-id="${id}"]:not([hidden])`;

// ------------------------------------------------------------ steps
async function stepG(browser) {
  const p = await openPage(browser, { social: false });
  await start(p, { welcome: false });
  await p.page.waitForTimeout(3000);
  const r = await p.page.evaluate(() => ({
    social: window.__braga.social,
    dom: document.querySelectorAll('[class*="social-"]').length,
    cls: document.body.classList.contains('is-social'),
    mesh: !!window.__braga.scene.getObjectByName('social-figures'),
  }));
  ok(r.social === null && r.dom === 0 && !r.cls && !r.mesh, `g: without ?social=1: social ${r.social}, ${r.dom} .social-* elements, body.is-social ${r.cls}, figure mesh ${r.mesh}`);
  ok(p.sockets.length === 0, `g: no WebSocket opened (${p.sockets.join(', ') || 'none'})`);
  ok(p.errors.length === 0, `g: no page errors${p.errors.length ? ': ' + p.errors[0] : ''}`);
}

async function stepA(browser) {
  const A = await openPage(browser, { size: SIZES.desktop });
  const B = await openPage(browser, { size: SIZES.phone });
  await Promise.all([start(A), start(B)]);
  const yaw = await glideDir(B.page, 12);
  if (yaw == null) throw new Error('a: no free 12 m path from walk.probe.start');
  await glide(B.page, yaw, 10);
  const [pa, pb] = [await pose(A.page), await pose(B.page)];
  await face(A.page, pb.x, pb.z);
  await face(B.page, pa.x, pa.z);
  const seeB = await until(A.page, (id) => !!window.__braga.social.state.peers[id] && !!document.querySelector(`.social-tag[data-id="${id}"]:not([hidden])`), B.id, 3000);
  const seeA = await until(B.page, (id) => !!window.__braga.social.state.peers[id] && !!document.querySelector(`.social-tag[data-id="${id}"]:not([hidden])`), A.id, 3000);
  const sa = await S(A.page), sb = await S(B.page);
  ok(seeB, `a: A (desktop) has B in peers and a name tag within 3 s (${sa.peers[B.id]?.name ?? 'none'})`);
  ok(seeA, `a: B (phone, touch) has A in peers and a name tag within 3 s (${sb.peers[A.id]?.name ?? 'none'})`);
  await A.page.waitForTimeout(800);
  await A.page.screenshot({ path: join(OUT, 'a-desktop-sees-phone.png') });
  await B.page.screenshot({ path: join(OUT, 'a-phone-sees-desktop.png') });
  ok(sa.shown >= 1 && sb.shown >= 1, `a: each draws the other as a figure (A ${sa.shown}, B ${sb.shown})`);

  // C joins while A and B stand still: their poses come with join (4c)
  const C = await openPage(browser, { size: { width: 1280, height: 800 } });
  await waitWalk(C.page, C.url, probe);
  await C.page.waitForFunction(() => window.__braga.social?.state.conn === 'open', null, { timeout: 30000 });
  const [qa, qb] = [await pose(A.page), await pose(B.page)];
  const got = await until(C.page, ({ ids, poses, mpu }) => {
    const peers = window.__braga.social.state.peers;
    return ids.every((id, i) => peers[id] && Math.hypot(peers[id].x - poses[i].x, peers[id].z - poses[i].z) * mpu <= 0.5);
  }, { ids: [A.id, B.id], poses: [qa, qb], mpu: MPU }, 3000);
  const sc = await S(C.page);
  const off = (id, q) => (sc.peers[id] ? (Math.hypot(sc.peers[id].x - q.x, sc.peers[id].z - q.z) * MPU).toFixed(2) : 'missing');
  ok(got, `a: C has A and B within 0.5 m of their poses within 3 s of welcome (A ${off(A.id, qa)} m, B ${off(B.id, qb)} m)`);

  // B leaves
  await B.ctx.close();
  const gone = await until(A.page, (id) => !window.__braga.social.state.peers[id], B.id, 2000);
  ok(gone, 'a: B closed its page; within 2 s A has no peer B');
  ok(A.errors.length === 0 && B.errors.length === 0 && C.errors.length === 0, `a: no page errors${[...A.errors, ...B.errors, ...C.errors][0] ? ': ' + [...A.errors, ...B.errors, ...C.errors][0] : ''}`);
}

async function stepI(browser) {
  const A = await openPage(browser);
  const B = await openPage(browser);
  await Promise.all([start(A), start(B)]);
  const C = await openPage(browser);
  await start(C, { welcome: false });
  const want = 'There are too many people here now. You walk alone.';
  await until(C.page, () => window.__braga.social?.state.code === 4003, null, 10000);
  const sc = await S(C.page);
  const lines = await C.page.evaluate(() => window.__socialLines);
  // the toast may have gone: the People button alone holds the line (7a)
  let panelLine = null;
  if (await C.page.locator('.social-people').isVisible()) {
    await C.page.locator('.social-people').click();
    panelLine = await C.page.locator('.social-line').textContent();
    await C.page.screenshot({ path: join(OUT, 'i-full.png') });
    await C.page.locator('.social-close').click();
  }
  ok(sc.code === 4003 && sc.conn === 'closed', `i: C was refused with 4003 (conn ${sc.conn}, code ${sc.code})`);
  ok(lines.includes(want) && panelLine === want, `i: C shows "${want}" (toast ${lines.includes(want)}, People panel "${panelLine}")`);
  const w0 = await C.page.evaluate(() => window.__braga.walk.state.walkedM);
  await C.page.keyboard.down('KeyW');
  await C.page.waitForTimeout(1500);
  await C.page.keyboard.up('KeyW');
  const w1 = await C.page.evaluate(() => window.__braga.walk.state.walkedM);
  ok(w1 - w0 > 1, `i: C's walk still moves (${(w1 - w0).toFixed(1)} m)`);
  ok(A.errors.length + B.errors.length + C.errors.length === 0, 'i: no page errors');
}

async function stepK(browser) {
  const A = await openPage(browser);
  await start(A, { welcome: false });
  const want = 'Walking together is not available now.';
  await until(A.page, (w) => window.__socialLines.includes(w), want, 10000);
  const lines = await A.page.evaluate(() => window.__socialLines);
  const w0 = await A.page.evaluate(() => window.__braga.walk.state.walkedM);
  await A.page.keyboard.down('KeyW');
  await A.page.waitForTimeout(1500);
  await A.page.keyboard.up('KeyW');
  const w1 = await A.page.evaluate(() => window.__braga.walk.state.walkedM);
  const s = await S(A.page);
  ok(s.conn !== 'open', `k: no server: social is ${s.conn}`);
  ok(w1 - w0 > 1, `k: the walk starts and moves (${(w1 - w0).toFixed(1)} m)`);
  ok(lines.includes(want), `k: "${want}" shows (${JSON.stringify(lines)})`);
  ok(A.errors.length === 0, `k: no page errors${A.errors.length ? ': ' + A.errors[0] : ''}`);
}

// ---- step j: layout
const HUD = ['.walk-exit', '.walk-view', '.walk-report', '.walk-place', '.walk-hint', '.walk-stick', '.sm-bar', '.sm-prompt', '.sm-dialog', '.bc-prompt', '.instruments', '.attribution'];
const SOCIAL = ['.social-col', '.social-count', '.social-toast', '.social-panel'];

// boxes of the HUD items and the social boxes, as the page lays them out
function measure({ HUD, SOCIAL }) {
  const box = (el) => {
    if (!el) return null;
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    }
    const r = el.getBoundingClientRect();
    return r.width < 1 || r.height < 1 ? null : { x: r.left, y: r.top, w: r.width, h: r.height };
  };
  const out = { hud: {}, social: {} };
  for (const s of HUD) {
    const el = document.querySelector(s);
    out.hud[s] = el ? box(el) || 'hidden' : 'missing';
  }
  for (const s of SOCIAL) {
    const r = box(document.querySelector(s));
    if (r) out.social[s] = r;
  }
  return out;
}
const meet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const overlap = (a, b) => {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
};

// the longest mission line of each language (src/street-missions.js)
function longestAsk() {
  const src = readFileSync(join(ROOT, 'src/street-missions.js'), 'utf8');
  const re = /giver: '([^']+)'[\s\S]*?ask: \{ pt: '((?:\\'|[^'])*)', en: '((?:\\'|[^'])*)', ru: '((?:\\'|[^'])*)' \}/g;
  const best = {};
  for (const m of src.matchAll(re)) {
    for (const [lang, text] of [['pt', m[2]], ['en', m[3]], ['ru', m[4]]]) if (!best[lang] || text.length > best[lang].len) best[lang] = { id: m[1], len: text.length };
  }
  return best;
}

async function layoutState(p, name, { panel, dialog } = {}) {
  const tag = `j ${p.lang} ${p.size.width}x${p.size.height} ${name}`;
  const narrow = p.size.width <= 900;
  const m = await p.page.evaluate(measure, { HUD, SOCIAL });
  const sheet = p.phone && panel;
  const hiddenByDesign = new Set();
  if (sheet) for (const s of ['.walk-stick', '.walk-hint', '.walk-place', '.sm-prompt', '.sm-dialog', '.bc-prompt']) hiddenByDesign.add(s);
  if (narrow) hiddenByDesign.add('.instruments');
  const bad = [];
  const skipped = [];
  for (const [s, r] of Object.entries(m.hud)) {
    if (hiddenByDesign.has(s)) {
      if (r !== 'missing' && r !== 'hidden') bad.push(`${s} should be hidden`);
      continue;
    }
    if (r === 'missing' || r === 'hidden') {
      skipped.push(`${s} ${r}`);
      continue;
    }
    for (const [ss, sr] of Object.entries(m.social)) if (meet(sr, r)) bad.push(`${ss} meets ${s}`);
  }
  // the column hides under the sheet (phones) and during a mission talk on phones
  if ((sheet || (p.phone && dialog)) && m.social['.social-col']) bad.push('.social-col should be hidden');
  if (!p.phone && m.social['.social-col'] && m.social['.social-panel'] && meet(m.social['.social-col'], m.social['.social-panel'])) bad.push('.social-col meets the open .social-panel');
  if (panel && !m.social['.social-panel']) bad.push('the People panel is not open');
  // the count line hides while a panel is open, and never shows on phones
  if ((panel || p.phone) && m.social['.social-count']) bad.push('.social-count should be hidden');
  if (!panel && !sheet && !(p.phone && dialog) && !m.social['.social-col']) bad.push('the column does not show');
  ok(!bad.length, `${tag}: ${bad.length ? bad.join('; ') : `no overlap (${Object.keys(m.social).join(', ')})`}`);
  if (skipped.length) note(`${tag}: not on screen: ${skipped.join(', ')}`);
  await p.page.screenshot({ path: join(OUT, `j-${p.lang}-${p.size.width}x${p.size.height}-${name}.png`) });
  return m;
}

// the phone sheet: Close on screen, on top, and a tap on it closes the sheet
async function sheetClose(p, name) {
  const tag = `j ${p.lang} ${p.size.width}x${p.size.height} ${name}`;
  const r = await p.page.evaluate(() => {
    const b = document.querySelector('.social-panel .social-close').getBoundingClientRect();
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const inside = b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight;
    const top = document.elementFromPoint(cx, cy)?.closest('.social-close') != null;
    const attr = document.querySelector('.attribution');
    const ar = attr?.getBoundingClientRect();
    const attrTop = ar ? document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2)?.closest('.attribution') != null : null;
    return { inside, top, cx, cy, attrTop };
  });
  ok(r.inside && r.top, `${tag}: the sheet's Close button is on screen and on top (${r.inside}, ${r.top})`);
  ok(r.attrTop !== false, `${tag}: the .attribution line stays visible under the sheet (${r.attrTop})`);
  await p.page.touchscreen.tap(r.cx, r.cy);
  await p.page.waitForTimeout(250);
  const closed = await p.page.evaluate(() => document.querySelector('.social-panel').hidden && !document.body.classList.contains('is-social-sheet'));
  ok(closed, `${tag}: a tap on Close closes the sheet`);
}

async function openPeople(p) {
  if (!(await p.page.locator('.social-people').isVisible())) {
    // a phone hides the column during a mission talk (7a); a name tag still
    // opens the panel, so the check opens it the same way
    await p.page.evaluate(() => window.__braga.social.openPanel());
  } else if (p.phone) {
    const b = await p.page.locator('.social-people').boundingBox();
    await p.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  } else await p.page.locator('.social-people').click();
  await p.page.waitForTimeout(250);
}
async function closePeople(p, name) {
  if (p.phone) return sheetClose(p, name);
  await p.page.locator('.social-panel .social-close').click();
  await p.page.waitForTimeout(150);
}

// elementFromPoint at the middle of each overlap returns the element on top
async function stacking(p, name, topSel) {
  const tag = `j ${p.lang} ${p.size.width}x${p.size.height} ${name}`;
  const r = await p.page.evaluate(({ SOCIAL, topSel }) => {
    const top = document.querySelector(topSel);
    if (!top) return { none: true };
    const t = top.getBoundingClientRect();
    const out = [];
    for (const s of SOCIAL) {
      const el = document.querySelector(s);
      if (!el || el.closest('[hidden]') || getComputedStyle(el).display === 'none') continue;
      const b = el.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) continue;
      const x0 = Math.max(t.left, b.left), y0 = Math.max(t.top, b.top), x1 = Math.min(t.right, b.right), y1 = Math.min(t.bottom, b.bottom);
      if (x0 >= x1 || y0 >= y1) continue;
      const hit = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
      out.push({ s, onTop: !!hit && top.contains(hit) });
    }
    return { out };
  }, { SOCIAL, topSel });
  if (r.none) return ok(false, `${tag}: ${topSel} is not in the page`);
  if (!r.out.length) return note(`${tag}: ${topSel} meets no social box`);
  ok(r.out.every((o) => o.onTop), `${tag}: ${topSel} stacks above ${r.out.map((o) => `${o.s} (${o.onTop})`).join(', ')}`);
}

async function layoutRun(browser, lang, size, ask) {
  const p = await openPage(browser, { size, lang, extra: '&report=1' });
  try {
    await start(p);
    const tag = `j ${lang} ${size.width}x${size.height}`;
    const coarse = await p.page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    if (!ok(coarse === p.phone, `${tag}: pointer coarse is ${coarse}`)) return;
    if (!ok(await p.page.locator('.walk-report').count() === 1, `${tag}: .walk-report exists (&report=1)`)) return;
    if (p.phone && !ok(await p.page.locator('.walk-stick').isVisible(), `${tag}: .walk-stick shows`)) return;
    // (1) the People panel closed, then open (no chat panel before phase 3)
    await layoutState(p, '1-closed');
    await openPeople(p);
    await layoutState(p, '1-people', { panel: true });
    await closePeople(p, '1-people');
    // (2) a mission dialog with the longest ask line, in each panel state
    // the missions close a talk when the person is out of range (4.5 m), so
    // the walker first stands 2-3.5 m from the giver (one jump, layout only)
    const near = await p.page.evaluate(async ({ id, mpu }) => {
      const P = window.__braga;
      const M = P.missions;
      if (!M) return { none: 'no missions (__braga.missions)' };
      const g = M.state.people.find((q) => q.id === id);
      if (!g) return { none: `no person ${id}` };
      for (const r of [2, 2.5, 3, 3.5]) {
        for (let a = 0; a < 16; a++) {
          const x = g.x + (Math.cos((a / 16) * 6.283) * r) / mpu, z = g.z + (Math.sin((a / 16) * 6.283) * r) / mpu;
          if (!P.walk.teleport(x, z)) continue;
          P.walk.turn(Math.atan2(g.x - x, -(g.z - z)), -0.1);
          await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
          if (M.state.near !== id) continue;
          M.talk(id);
          await new Promise((res) => setTimeout(res, 300));
          return { open: !document.querySelector('.sm-dialog').hidden, r };
        }
      }
      return { none: `no free point 2-3.5 m from ${id} where ${id} is the nearest person` };
    }, { id: ask.id, mpu: MPU });
    if (!ok(near.open, `${tag}: the mission dialog of ${ask.id} opens${near.none ? ` (${near.none})` : ` (${near.r} m away)`}`)) return;
    await layoutState(p, '2-dialog', { dialog: true });
    await openPeople(p);
    await layoutState(p, '2-dialog-people', { panel: true, dialog: true });
    await closePeople(p, '2-dialog-people');
    // (3) the banner: accepting the errand raises .sm-banner for 2.2 s
    await p.page.evaluate(() => window.__braga.missions.accept());
    await p.page.waitForTimeout(150);
    await layoutState(p, '3-banner');
    note(`${tag}: banner test sets pointer-events: auto on .sm-banner only`);
    await p.page.evaluate(() => {
      const b = document.querySelector('.sm-banner');
      if (b) b.style.pointerEvents = 'auto';
    });
    await stacking(p, '3-banner', '.sm-banner');
    await p.page.evaluate(() => {
      const b = document.querySelector('.sm-banner');
      if (b) b.style.pointerEvents = '';
    });
    await p.page.waitForTimeout(2400);
    // (4) the coder prompt: one jump (layout only) next to the window
    const spot = await p.page.evaluate(({ mpu }) => {
      const P = window.__braga;
      const seat = P.coder?.seat;
      if (!seat) return { none: 'no coder seat (__braga.coder)' };
      for (const m of [8, 12, 16, 20]) {
        const x = seat.x + (seat.nx * m) / mpu, z = seat.z + (seat.nz * m) / mpu;
        if (P.walk.teleport(x, z)) {
          P.walk.turn(Math.atan2(seat.x - x, -(seat.z - z)));
          return { m };
        }
      }
      return { none: 'no free point 8-20 m from the coder window' };
    }, { mpu: MPU });
    if (!ok(!spot.none, `${tag}: the walker stands ${spot.m ?? '?'} m from the coder window${spot.none ? ` (${spot.none})` : ''}`)) return;
    const prompt = await until(p.page, () => window.__braga.coder?.state.prompt === true, null, 15000);
    if (!ok(prompt, `${tag}: the coder prompt shows within 15 s`)) return;
    await layoutState(p, '4-coder-prompt');
    if (p.phone) {
      const b = await p.page.locator('.bc-prompt').boundingBox();
      await p.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    } else await p.page.keyboard.press('KeyT');
    const panelOpen = await until(p.page, () => window.__braga.coder?.state.open === true, null, 5000);
    if (!ok(panelOpen, `${tag}: the coder panel opens`)) return;
    await p.page.waitForTimeout(400);
    await p.page.screenshot({ path: join(OUT, `j-${lang}-${size.width}x${size.height}-4-coder-panel.png`) });
    await stacking(p, '4-coder-panel', '.bc-panel');
    ok(p.errors.length === 0, `${tag}: no page errors${p.errors.length ? ': ' + p.errors[0] : ''}`);
  } finally {
    await p.ctx.close();
  }
}

async function stepJ(browser) {
  const ask = longestAsk();
  for (const lang of ['en', 'pt', 'ru']) {
    if (!ask[lang]) throw new Error(`j: no mission ask line in ${lang}`);
    note(`j ${lang}: the longest ask line is ${ask[lang].id}'s (${ask[lang].len} characters)`);
    for (const size of Object.values(SIZES)) await layoutRun(browser, lang, size, ask[lang]);
  }
}

// ------------------------------------------------------------ run
const STEP = {
  g: { run: stepG, server: [] },
  a: { run: stepA, server: [] },
  i: { run: stepI, server: ['--cap', '2'] },
  j: { run: stepJ, server: [] },
  k: { run: stepK, server: null }, // no server
};
for (const id of STEPS) {
  const s = STEP[id];
  const t0 = Date.now();
  console.log(`--- step ${id}`);
  let server = null;
  let browser = null;
  try {
    if (s.server) server = await startServer(s.server);
    else await busyProbe();
    browser = await launch();
    await s.run(browser);
  } catch (e) {
    ok(false, `${id}: ${String(e?.message || e).split('\n')[0]}`);
  } finally {
    await browser?.close().catch(() => {});
    await server?.stop();
  }
  note(`step ${id}: ${Math.round((Date.now() - t0) / 1000)} s`);
}
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall passed');
process.exit(fails.length ? 1 : 0);
