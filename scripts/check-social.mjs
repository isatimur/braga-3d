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
// Steps (internal mode):
//   z. gate: without ?social=1 the walk opens no WebSocket, mounts no
//      .social-* element and draws no social mesh (not in 12c; the phase 2
//      promise "without ?social=1 nothing changes"; phase 2 called it g,
//      phase 3 moved it to z because 12c's g is block);
//   a. presence: A (desktop 1440x900) and B (phone 390x844, touch) started;
//      B glides 10 m; within 3 s each has the other in state.peers and a
//      visible .social-tag. C starts while A and B stand still; within 3 s of
//      its welcome C has A and B within 0.5 m of their poses. B closes its
//      page; within 2 s A has no peer B;
//   i. full (--cap 2): A and B started; C shows "There are too many people
//      here now. You walk alone." and its walk still moves;
//   b. chat near (en, pt): B sends phrase hello; A shows "Hello!" with the
//      pt-PT line under it, C (pt) "Olá!"; the 16+ text consent, a free
//      text line, and a filtered line that goes nowhere;
//   c. chat far: B walks the lanes to beyond 30 m and sends; A gets no said;
//   d. voice near: before any tap no getUserMedia call and no social-voice
//      chunk; the first mic tap loads the chunk and opens the voice consent
//      sheet; "in a call" (both turn voice on, A's peers[B].voice.state is
//      connected within 8 s); A's RMS for B over 0.02, the panner within
//      0.5 m of B's interpolated position in metres, B's tag at A shows the
//      mic glyph (the `mic` message) and the speaking ring; then B moves to
//      about 20 m and the level after A's panner drops (the gain vs distance);
//   e. voice far: in a call; B walks the lanes to 45 m or more from A;
//      within 3 s A has peers[B].voice === null and no peer connection open;
//   f. mute (chat part): A mutes B; B's phrase shows no bubble at A; B still
//      sees A; then the report sheet and the report to the Telegram stand-in.
//      Voice part: both turn voice on; A's call with B is connected and A's
//      gain for B is 0;
//   g. block, in a call: A blocks B; within 2 s neither has the other in
//      peers, each got `unpair`, and no peer connection between them is
//      open; no said and no bubble either way;
//   l. voice teardown: in a call; the check stops the server; within 2 s
//      both have no peer with voice, mic 'off', track 'ended', every
//      RTCPeerConnection closed and every mic track ended;
//   h. scanner: a raw client with forged x-social-* headers jumps 200 m
//      every 200 ms: welcome.exp null, no said, closed 4008 within 2 s;
//   m. invite (--invite-ttl-min 1): A makes an invite and switches rooms
//      with no backoff; B opens the link; "Go there"; at exp both get 4011,
//      "This invite has ended." and the open room; C opens the ended link;
//   j. layout (en, pt, ru; 1440x900, 1024x768, 390x844 and 844x390, the
//      phone sizes with touch): with &report=1, the panels closed, the chat
//      panel open and the People panel open; a mission dialog (the longest ask line) with each panel state;
//      the mission banner; the coder prompt and the open coder panel. No
//      .social-* box (.social-col, .social-count, .social-toast,
//      .social-panel; the name tags are world labels under the HUD and are
//      left out) meets a HUD item; items hidden by design (7a) are hidden;
//      the phone sheet's Close button is on screen, on top and closes the
//      sheet; .bc-panel and .sm-banner stack above the social root;
//   k. server down: no server; the walk starts and moves; "Walking together
//      is not available now." shows; no page error.
// --server wrangler (phase 6) runs the real Worker and room DO glue
// (worker/src/index.js, room.js) in a local `wrangler dev` per step:
//   cd worker && wrangler dev --local --port <port> --inspector-port
//     <port + 1000> --persist-to <a new temp folder> --var SOCIAL_ON:1
//     --var OPEN_TALK:1 --var TEST_HOOKS:1 --var ALLOWED_ORIGINS:<--base
//     origin> --var SOCIAL_SECRET:<test value> --var STATS_TOKEN:<test value>
// plus the step's own vars (they replace the base value of the same name).
// Local mode, no login, no TURN secrets (ICE policy 'all'), no Telegram
// secrets (the TEST_HOOKS stand-in log). It refuses to start while
// worker/.dev.vars or a worker/.env* file exists (wrangler would read it on
// top of the --var values). Steps: every step but j, plus
//   n. switched off (SOCIAL_ON:0): the walk starts and moves, "Walking
//      together is not available now." shows, a raw upgrade gets 503;
//   o. hibernation wake: in a call, B sent a phrase; POST /test/reboot; no
//      join or leave within 3 s; A's phrase reaches B; the call stays
//      connected; A's { t: 'ice' } gets an ice frame and no pair; a report
//      after the wake carries B's line from before it (round 5 Nit
//      structural-5-7);
//   p. cleanup alarm and /stats: A closes; /test/rows resume 1; /stats with
//      the test token (sessions 1), a wrong token 401, ?city=porto 404; at
//      10 min 30 s after the close /test/rows resume 0. About 11 minutes.
// Voice uses Chromium's fake mic
// (--use-fake-device-for-media-stream, a 400 Hz beep every 500 ms) and the
// microphone permission granted per context.
//
// "Started": the page is loaded (waitWalk of scripts/frame-budget.mjs, which
// fixes the page clock), the walk is on, welcome has arrived and 5.5 s have
// passed (settling, 6c). Moves obey the jump rules: glide() teleports in
// 4 m steps every 300 ms along a free straight path from walk.probe.start
// (the longest of 16 directions; see glideDir).
// Needs a served build (npm run build, npx vite preview --port 5471) and
// playwright-core with a Chromium; without them it exits 77 (skip). Env:
// PLAYWRIGHT_CORE. Screenshots go to output/check-social/.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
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
const WRANGLER = SERVER === 'wrangler';
// the step set of each server mode (12c): internal a-m (and the gate z);
// wrangler every step but j, plus n, o and p
const BUILT = WRANGLER
  ? ['z', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'k', 'l', 'm', 'n', 'o', 'p']
  : ['z', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm'];
const TEST_SECRET = 'check-social: a fixed local test value, not a secret';
const TEST_TOKEN = 'check-social-stats';

if (SERVER !== 'internal' && !WRANGLER) {
  console.log(`--server must be internal or wrangler (got ${SERVER})`);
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
  console.log(`steps ${later.join(', ')} do not run with --server ${SERVER}; it has ${BUILT.join(', ')}`);
  process.exit(2);
}
const WORKER = join(ROOT, 'worker');
const WRANGLER_JS = join(WORKER, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
if (WRANGLER) {
  // wrangler dev reads worker/.dev.vars and .env files on top of --var, so no
  // local secret, TEST_HOOKS or INVITE_TTL_MIN may reach a check run (12c).
  // The check never moves or deletes the file itself.
  const local = readdirSync(WORKER).filter((f) => f === '.dev.vars' || f.startsWith('.env'));
  if (local.length) {
    const f = local[0];
    const aside = f === '.dev.vars' ? '.dev.vars.off' : `${f.slice(1)}.off`; // a .env* name stays .env*, so drop the dot
    console.log(`FAIL worker/${f} exists: wrangler dev would read it on top of the check's --var values.`);
    console.log(`     Move it aside for the run and back after it: mv worker/${f} worker/${aside}`);
    process.exit(1);
  }
  if (!existsSync(WRANGLER_JS)) {
    console.log('FAIL worker/node_modules has no wrangler: run npm --prefix worker ci');
    process.exit(1);
  }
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
// wrangler mode: the base vars of 12c; a step's own var replaces the base
// value of the same name
function wranglerArgs(vars, persist) {
  const all = { SOCIAL_ON: '1', OPEN_TALK: '1', TEST_HOOKS: '1', ALLOWED_ORIGINS: new URL(BASE).origin, SOCIAL_SECRET: TEST_SECRET, STATS_TOKEN: TEST_TOKEN, ...vars };
  const args = [WRANGLER_JS, 'dev', '--local', '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--persist-to', persist, '--show-interactive-dev-session=false'];
  for (const [k, v] of Object.entries(all)) args.push('--var', `${k}:${v}`);
  return args;
}
// No Cloudflare credential from the shell reaches wrangler: local mode needs
// none, and without one nothing can talk to an account.
function localEnv(dir) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^(CLOUDFLARE_|CF_)/.test(k)) env[k] = v;
  return { ...env, WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: join(dir, 'logs'), NO_COLOR: '1', FORCE_COLOR: '0' };
}
async function startServer(extra = [], vars = {}) {
  await busyProbe();
  let proc, tmp = null;
  if (WRANGLER) {
    tmp = mkdtempSync(join(tmpdir(), 'check-social-wrangler-'));
    proc = spawn(process.execPath, wranglerArgs(vars, join(tmp, 'state')), { cwd: WORKER, env: localEnv(tmp), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  } else proc = spawn(process.execPath, [join(ROOT, 'scripts/social-dev-server.mjs'), '--open-talk', '--port', String(PORT), ...extra], { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  proc.stdout.on('data', (d) => (log += d));
  proc.stderr.on('data', (d) => (log += d));
  // wrangler runs workerd as a child: signal the whole process group
  const kill = (sig) => {
    try {
      if (WRANGLER) process.kill(-proc.pid, sig);
      else proc.kill(sig);
    } catch {}
  };
  const cleanup = () => {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
    tmp = null;
  };
  const t0 = Date.now();
  for (;;) {
    if (proc.exitCode !== null) {
      cleanup();
      throw new Error(`the social server exited ${proc.exitCode}: ${log.trim().slice(-300)}`);
    }
    // local mode needs no account; a login prompt is a fault, never answered
    if (WRANGLER && /wrangler login|not logged in|log in to|CLOUDFLARE_API_TOKEN/i.test(log)) {
      kill('SIGKILL');
      cleanup();
      throw new Error('wrangler dev asked for a Cloudflare login; the check runs local mode only');
    }
    try {
      const r = await fetch(`http://localhost:${PORT}/health`, { signal: AbortSignal.timeout(1000) });
      if ((await r.text()) === 'ok') break;
    } catch {}
    if (Date.now() - t0 > 20000) {
      kill('SIGKILL');
      cleanup();
      throw new Error(`the social server did not answer /health in 20 s: ${log.trim().slice(-300)}`);
    }
    await wait(200);
  }
  if (WRANGLER) note(`wrangler dev up in ${Date.now() - t0} ms${Object.keys(vars).length ? ` (${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(' ')})` : ''}`);
  return {
    log: () => log,
    async stop() {
      if (proc.exitCode === null) {
        const done = new Promise((r) => proc.once('exit', r));
        kill('SIGTERM');
        await Promise.race([done, wait(3000)]);
        if (proc.exitCode === null) kill('SIGKILL');
      }
      // the next step's busy probe must find the port free
      for (let i = 0; i < 25 && (await answers(PORT)); i++) await wait(200);
      cleanup();
    },
  };
}

// wrangler mode: the test hooks and /stats of the Worker (2b)
const hook = async (path, init = {}) => {
  const r = await fetch(`http://localhost:${PORT}${path}`, { ...init, signal: AbortSignal.timeout(5000) });
  const text = await r.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {}
  return { status: r.status, body, text };
};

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

// every WebSocket of the page as the page sees it (performance.now() times):
// made, open, and the close event with its code. Playwright's own socket
// close event follows the TCP connection, which wrangler dev's local proxy
// can hold open after the close handshake, so step m reads this log.
function watchSockets() {
  window.__wsLog = [];
  const WS = window.WebSocket;
  window.WebSocket = class extends WS {
    constructor(...a) {
      super(...a);
      const e = { url: String(a[0]), made: performance.now(), open: null, close: null, code: null };
      window.__wsLog.push(e);
      this.addEventListener('open', () => (e.open = performance.now()));
      this.addEventListener('close', (ev) => {
        e.close = performance.now();
        e.code = ev.code;
      });
    }
  };
}

// every RTCPeerConnection and every getUserMedia track of the page, so the
// voice steps can prove that teardown closed them (not only the debug state)
function watchMedia() {
  window.__pcs = [];
  window.__tracks = [];
  window.__gum = 0;
  const PC = window.RTCPeerConnection;
  if (PC) {
    window.RTCPeerConnection = class extends PC {
      constructor(...a) {
        super(...a);
        window.__pcs.push(this);
      }
    };
  }
  const md = navigator.mediaDevices;
  if (md?.getUserMedia) {
    const gum = md.getUserMedia.bind(md);
    md.getUserMedia = (c) => {
      window.__gum += 1;
      return gum(c).then((s) => {
        window.__tracks.push(...s.getTracks());
        return s;
      });
    };
  }
}

async function openPage(browser, { size = SIZES.desktop, lang = 'en', social = true, extra = '' } = {}) {
  const phone = isPhone(size);
  const perm = { permissions: ['microphone'] };
  const ctx = await browser.newContext(phone ? { ...perm, viewport: size, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { ...perm, viewport: size, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGLProgram|GLSL/i.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  // every WebSocket of the page with its frames and times (Node clock, ms)
  const sockets = [];
  page.on('websocket', (ws) => {
    const s = { url: ws.url(), opened: Date.now(), closed: null, frames: [] };
    sockets.push(s);
    ws.on('framereceived', (f) => {
      let m = null;
      try {
        m = JSON.parse(f.payload);
      } catch {}
      if (m) s.frames.push({ at: Date.now(), m });
    });
    ws.on('close', () => (s.closed ??= Date.now()));
    ws.on('socketerror', () => (s.closed ??= Date.now()));
  });
  await page.addInitScript(watchLines);
  await page.addInitScript(watchMedia);
  await page.addInitScript(watchSockets);
  // the lazy voice chunk (the resource timing buffer fills before a walk starts)
  const chunks = [];
  page.on('request', (r) => {
    if (/social-voice/.test(r.url())) chunks.push(r.url());
  });
  const q = social ? `&social=1&socialUrl=ws://localhost:${PORT}` : '';
  const url = `${BASE}play?intro=0&lang=${lang}${q}${extra}${probe.hash}`;
  return { ctx, page, errors, sockets, chunks, url, phone, size, lang };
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
async function stepZ(browser) {
  const p = await openPage(browser, { social: false });
  await start(p, { welcome: false });
  await p.page.waitForTimeout(3000);
  const r = await p.page.evaluate(() => ({
    social: window.__braga.social,
    dom: document.querySelectorAll('[class*="social-"]').length,
    cls: document.body.classList.contains('is-social'),
    mesh: !!window.__braga.scene.getObjectByName('social-figures'),
  }));
  ok(r.social === null && r.dom === 0 && !r.cls && !r.mesh, `z: without ?social=1: social ${r.social}, ${r.dom} .social-* elements, body.is-social ${r.cls}, figure mesh ${r.mesh}`);
  const m = await media(p.page);
  ok(m.gum === 0 && m.pcs.length === 0 && !(await voiceChunk(p)), `z: no getUserMedia (${m.gum}), no peer connection (${m.pcs.length}), no social-voice chunk`);
  ok(p.sockets.length === 0, `z: no WebSocket opened (${p.sockets.map((s) => s.url).join(', ') || 'none'})`);
  ok(p.errors.length === 0, `z: no page errors${p.errors.length ? ': ' + p.errors[0] : ''}`);
}

// ---- phase 3 helpers: a path along the walk lanes, chat through the UI

// a path of free points 1 m apart (8 neighbours, each step and its middle
// free for a body) from where the page stands, found breadth-first, that ends
// at least `away` metres in a straight line from the start. The start street
// has no straight 60 m run (54 m west at most), so step c needs the lanes.
// With `from` ({ x, z }, world units), "away" is measured from that point
// instead of the start (step e: away from the other walker).
async function lanePath(page, away, from = null) {
  return page.evaluate(({ mpu, away, from }) => {
    const w = window.__braga.walk;
    const s = w.position;
    const st = 1 / mpu;
    const free = (i, j) => w.free(s.x + i * st, s.z + j * st);
    const far = (i, j) => (from ? Math.hypot(s.x + i * st - from.x, s.z + j * st - from.z) * mpu : Math.hypot(i, j)) >= away;
    const prev = new Map([['0,0', null]]);
    const queue = [[0, 0]];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let h = 0; h < queue.length && h < 60000; h++) {
      const [i, j] = queue[h];
      if (far(i, j)) {
        const pts = [];
        for (let k = `${i},${j}`; k; k = prev.get(k)) {
          const [a, b] = k.split(',').map(Number);
          pts.unshift({ x: s.x + a * st, z: s.z + b * st });
        }
        let m = 0;
        for (let k = 1; k < pts.length; k++) m += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z) * mpu;
        return { pts: pts.slice(1), m: Math.round(m) };
      }
      for (const [di, dj] of dirs) {
        const ni = i + di, nj = j + dj, k = `${ni},${nj}`;
        if (prev.has(k) || !free(ni, nj) || !free(i + di / 2, j + dj / 2)) continue;
        prev.set(k, `${i},${j}`);
        queue.push([ni, nj]);
      }
    }
    return null;
  }, { mpu: MPU, away, from });
}

// walk the path, one point every 150 ms (at most 1.4 m per 150 ms, under
// the 15 m/s budget of 6c: every pose is a step)
async function glidePath(page, pts) {
  for (const p of pts) {
    const okp = await page.evaluate(({ x, z }) => window.__braga.walk.teleport(x, z), p);
    if (!okp) throw new Error('glide: the lane path is blocked');
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(400); // the last pose goes out (4 Hz)
}

// A and B started, then B glides 10 m along the lanes; each faces the other
async function near(A, B) {
  const path = await lanePath(B.page, 10);
  if (!path) throw new Error('no 10 m lane path from walk.probe.start');
  await glidePath(B.page, path.pts);
  const [pa, pb] = [await pose(A.page), await pose(B.page)];
  await face(A.page, pb.x, pb.z);
  await face(B.page, pa.x, pa.z);
  const both = (await until(A.page, (id) => !!window.__braga.social.state.peers[id], B.id, 3000)) && (await until(B.page, (id) => !!window.__braga.social.state.peers[id], A.id, 3000));
  if (!both) throw new Error('near: A and B do not see each other');
  return path;
}

async function tap(p, sel) {
  const loc = p.page.locator(sel).first();
  if (p.phone) {
    const b = await loc.boundingBox();
    if (!b) throw new Error(`tap: ${sel} is not on screen`);
    await p.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  } else await loc.click();
  await p.page.waitForTimeout(200);
}
async function openChatUi(p) {
  if (!(await p.page.locator('.social-chat-panel').isVisible())) await tap(p, '.social-chat');
}
// send a preset phrase with a tap on its chip
async function sayUi(p, phrase) {
  await openChatUi(p);
  await tap(p, `.social-chip[data-phrase="${phrase}"]`);
}
const bubbleOf = (page, id) => page.evaluate((id) => {
  const el = document.querySelector(`.social-tag[data-id="${id}"]:not([hidden]) .social-bubble:not([hidden])`);
  return el ? { main: el.querySelector('.social-bubble-main').textContent, sub: el.querySelector('.social-bubble-sub').hidden ? null : el.querySelector('.social-bubble-sub').textContent } : null;
}, id);
const saidFrames = (p, since = 0) => p.sockets.flatMap((s) => s.frames).filter((f) => f.m.t === 'said' && f.at >= since);
async function peopleRow(p, id) {
  if (!(await p.page.locator('.social-people-panel').isVisible())) await tap(p, '.social-people');
  return `.social-row[data-id="${id}"]`;
}

// ---- phase 4 helpers: the mic through the UI, "in a call", voice reads

const voiceChunk = async (p) => p.chunks.length > 0;
const media = (page) => page.evaluate(() => ({
  gum: window.__gum,
  pcs: window.__pcs.map((pc) => pc.connectionState),
  tracks: window.__tracks.map((t) => t.readyState),
}));

// tap the mic; the first time, check the 16+ box in the voice consent sheet
// and confirm; then wait for mic 'on'
async function micOn(p, { shot = null } = {}) {
  await tap(p, '.social-mic');
  const sheet = await until(p.page, () => document.querySelector('.social-voice')?.open === true, null, 2000);
  if (sheet) {
    const off = await p.page.locator('.social-voice .social-ok').isDisabled();
    if (!off) throw new Error('micOn: "Turn on the microphone" is enabled before the 16+ box is checked');
    await p.page.locator('.social-voice .social-ack').check();
    await p.page.waitForTimeout(150);
    if (shot) await p.page.screenshot({ path: join(OUT, shot) });
    await p.page.locator('.social-voice .social-ok').click();
  }
  if (!(await until(p.page, () => window.__braga.social.state.mic === 'on', null, 5000))) throw new Error(`micOn: the mic did not turn on (${(await S(p.page)).mic})`);
  return sheet;
}

// near, both turn voice on, and A's call with B connects within 8 s
async function inCall(A, B) {
  await near(A, B);
  await micOn(A);
  await micOn(B);
  const t0 = Date.now();
  const up = await until(A.page, (id) => window.__braga.social.state.peers[id]?.voice?.state === 'connected', B.id, 8000);
  if (!up) throw new Error(`in a call: A's peers[B].voice is ${JSON.stringify((await S(A.page)).peers[B.id]?.voice ?? null)} after 8 s`);
  return Date.now() - t0;
}

// the largest RMS (before the gain) and level (after the panner) A reads for
// id over ms, polled every 50 ms; the fake mic beeps, so the peak counts
async function levels(page, id, ms = 3000) {
  return page.evaluate(async ({ id, ms }) => {
    let rms = 0, level = 0, d = null, n = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      const v = window.__braga.social.state.peers[id]?.voice;
      if (v) {
        rms = Math.max(rms, v.rms);
        level = Math.max(level, v.level);
        d = v.d;
        n += 1;
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    return { rms, level, d, n };
  }, { id, ms });
}

// d. voice near
async function stepD(browser) {
  const A = await openPage(browser);
  const B = await openPage(browser);
  await Promise.all([start(A), start(B)]);
  const before = await media(A.page);
  const chunk0 = await voiceChunk(A);
  const s0 = await S(A.page);
  ok(before.gum === 0 && !chunk0 && !s0.voiceLoaded && s0.mic === 'off', `d: before a tap: no getUserMedia (${before.gum}), no social-voice chunk (${chunk0}), mic ${s0.mic}`);
  const btn = await A.page.locator('.social-mic').isVisible();
  ok(btn, 'd: the mic button shows where welcome.caps.voice');
  await near(A, B);
  await A.page.screenshot({ path: join(OUT, 'd-mic-off.png') });
  const sheet = await micOn(A, { shot: 'd-voice-consent.png' });
  ok(sheet, 'd: the first mic tap opens the voice consent sheet ("Turn on the microphone" waits for the 16+ box)');
  ok(await voiceChunk(A), 'd: the social-voice chunk loaded after the tap');
  await micOn(B);
  const t0 = Date.now();
  const up = await until(A.page, (id) => window.__braga.social.state.peers[id]?.voice?.state === 'connected', B.id, 8000);
  ok(up, `d: A's call with B is connected (${Date.now() - t0} ms after B's mic)`);
  const L1 = await levels(A.page, B.id, 3000);
  const sa = await S(A.page);
  const pb = sa.peers[B.id];
  ok(L1.rms > 0.02, `d: A's RMS for B is over 0.02 (peak ${L1.rms.toFixed(4)} over 3 s, ${L1.n} reads)`);
  const pan = pb?.voice?.panner;
  const off = pan ? Math.hypot(pan.x - pb.x * MPU, pan.z - pb.z * MPU) : Infinity;
  ok(off <= 0.5, `d: the panner is within 0.5 m of B's interpolated position (${off.toFixed(3)} m; y ${pan?.y})`);
  const glyph = await A.page.locator(`${tagOf(B.id)} .social-tag-mic:not([hidden])`).count();
  const glyphB = await B.page.locator(`${tagOf(A.id)} .social-tag-mic:not([hidden])`).count();
  ok(glyph === 1 && glyphB === 1 && pb?.mic === true, `d: each tag shows the other's mic glyph (A sees B ${glyph}, B sees A ${glyphB})`);
  const ring = await until(A.page, (id) => !!document.querySelector(`.social-tag[data-id="${id}"].is-speaking`), B.id, 3000);
  ok(ring, 'd: B\'s tag at A shows the speaking ring');
  await A.page.screenshot({ path: join(OUT, 'd-voice-A.png') });
  await until(B.page, (id) => !!document.querySelector(`.social-tag[data-id="${id}"].is-speaking`), A.id, 3000);
  await B.page.screenshot({ path: join(OUT, 'd-voice-B.png') });
  const micLabel = await A.page.locator('.social-mic.is-on .social-mic-on').isVisible();
  ok(micLabel, 'd: the mic button shows the red ring and "Microphone on"');
  // the gain vs distance: B walks to about 20 m from A, still paired (under 30 m)
  const pa = await pose(A.page);
  const path = await lanePath(B.page, 20, pa);
  if (!path) throw new Error('d: no lane path to 20 m from A');
  await glidePath(B.page, path.pts);
  const pb2 = await pose(B.page);
  await face(A.page, pb2.x, pb2.z);
  await A.page.waitForTimeout(800);
  const L2 = await levels(A.page, B.id, 3000);
  const lin = (d) => Math.max(0, Math.min(1, 1 - (Math.max(d, 2) - 2) / 23));
  note(`d: level after A's panner: ${L1.level.toFixed(4)} at ${L1.d} m (linear model ${lin(L1.d).toFixed(2)}), ${L2.level.toFixed(4)} at ${L2.d} m (model ${lin(L2.d).toFixed(2)}); RMS before the gain ${L1.rms.toFixed(4)} and ${L2.rms.toFixed(4)}`);
  ok(L2.n > 0 && L1.level > 0 && L2.level < L1.level, `d: the level drops with distance (${L1.level.toFixed(4)} at ${L1.d} m, ${L2.level.toFixed(4)} at ${L2.d} m)`);
  // M by e.code (hud-one-v1 Keys): a ru-layout M ("ь" on KeyM) reaches the
  // mic toggle; an "m" on another key does not. A second KeyM undoes the first.
  const mKey = await A.page.evaluate(() => {
    document.activeElement?.blur?.();
    const fire = (code, key) => {
      const e = new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    const dialog = !!document.querySelector('dialog[open]');
    const body = document.activeElement === document.body;
    const ru = fire('KeyM', 'ь');
    const undo = fire('KeyM', 'ь');
    const other = fire('KeyN', 'm');
    return { dialog, body, ru, undo, other };
  });
  ok(!mKey.dialog && mKey.body && mKey.ru && mKey.undo, `d: KeyM with key "ь" (ru layout) toggles the mic: defaultPrevented ${mKey.ru}, undone by a second KeyM (${mKey.undo})`);
  ok(!mKey.other, `d: KeyN with key "m" does not toggle the mic: defaultPrevented ${mKey.other}`);
  ok(A.errors.length + B.errors.length === 0, `d: no page errors${A.errors.length + B.errors.length ? ': ' + [...A.errors, ...B.errors][0] : ''}`);
  return { near: L1, mid: L2 };
}

// e. voice far
async function stepE(browser) {
  const A = await openPage(browser);
  const B = await openPage(browser);
  await Promise.all([start(A), start(B)]);
  await inCall(A, B);
  const pa = await pose(A.page);
  const path = await lanePath(B.page, 45, pa);
  if (!path) throw new Error('e: no lane path to 45 m from A');
  await glidePath(B.page, path.pts);
  const pb = await pose(B.page);
  const dist = Math.hypot(pb.x - pa.x, pb.z - pa.z) * MPU;
  const t0 = Date.now();
  const gone = await until(A.page, (id) => window.__braga.social.state.peers[id]?.voice === null || !window.__braga.social.state.peers[id], B.id, 3000);
  ok(gone, `e: within 3 s after the glide A has peers[B].voice === null (B ${dist.toFixed(1)} m away after ${path.m} m of lanes, ${Date.now() - t0} ms)`);
  const sa = await S(A.page);
  const sb = await S(B.page);
  ok(!sa.calls.includes(B.id) && !sb.calls.includes(A.id), `e: no peer connection between them (A ${JSON.stringify(sa.calls)}, B ${JSON.stringify(sb.calls)})`);
  const unp = A.sockets.flatMap((s) => s.frames).some((f) => f.m.t === 'unpair' && f.m.with === B.id);
  ok(unp, 'e: A got unpair for B');
  const L = await levels(A.page, B.id, 1500);
  note(`e: far: A reads ${L.n} voice samples for B (level 0, no call); mic still ${sa.mic}`);
  await face(A.page, pb.x, pb.z);
  await A.page.waitForTimeout(500);
  await A.page.screenshot({ path: join(OUT, 'e-far-A.png') });
  ok(A.errors.length + B.errors.length === 0, 'e: no page errors');
}

// l. voice teardown: the server stops in a call
async function stepL(browser, server) {
  const A = await openPage(browser);
  const B = await openPage(browser);
  await Promise.all([start(A), start(B)]);
  await inCall(A, B);
  const m0 = [await media(A.page), await media(B.page)];
  note(`l: before: A pcs ${JSON.stringify(m0[0].pcs)} tracks ${JSON.stringify(m0[0].tracks)}; B pcs ${JSON.stringify(m0[1].pcs)} tracks ${JSON.stringify(m0[1].tracks)}`);
  const t0 = Date.now();
  await server.stop();
  const quiet = () => {
    const s = window.__braga.social.state;
    return !Object.values(s.peers).some((p) => p.voice) && s.mic === 'off' && s.track === 'ended' && s.calls.length === 0 && window.__pcs.every((pc) => pc.connectionState === 'closed') && window.__tracks.every((t) => t.readyState === 'ended');
  };
  const [qa, qb] = await Promise.all([until(A.page, quiet, null, 2000), until(B.page, quiet, null, 2000)]);
  const ms = Date.now() - t0;
  const m1 = [await media(A.page), await media(B.page)];
  const [sa, sb] = [await S(A.page), await S(B.page)];
  ok(qa && qb, `l: within 2 s of the server stop (${ms} ms) both: mic ${sa.mic}/${sb.mic}, track ${sa.track}/${sb.track}, pcs A ${JSON.stringify(m1[0].pcs)} B ${JSON.stringify(m1[1].pcs)}, mic tracks A ${JSON.stringify(m1[0].tracks)} B ${JSON.stringify(m1[1].tracks)}`);
  ok(m0[0].pcs.length >= 1 && m0[1].pcs.length >= 1, 'l: each page had a peer connection to close');
  ok(A.errors.length + B.errors.length === 0, 'l: no page errors');
}

// b. chat near, en and pt
async function stepB(browser) {
  const A = await openPage(browser);
  const B = await openPage(browser);
  const C = await openPage(browser, { lang: 'pt' });
  await Promise.all([start(A), start(B), start(C)]);
  // one chip per distinct label: en "Thank you!" once, pt-PT Obrigado! and Obrigada!
  const thanks = (p) => p.page.evaluate(() => [...document.querySelectorAll('.social-chip[data-phrase^="thanks"]')].map((b) => b.textContent));
  const [ta, tc] = [await thanks(A), await thanks(C)];
  ok(ta.length === 1 && ta[0] === 'Thank you!' && tc.join() === 'Obrigado!,Obrigada!', `b: thanks chips en ${JSON.stringify(ta)}, pt ${JSON.stringify(tc)}`);
  const path = await lanePath(B.page, 10);
  if (!path) throw new Error('b: no 10 m lane path from walk.probe.start');
  // B and C glide along the same lane path: B 10 m, C 6 m
  const cut6 = path.pts.findIndex((q, i) => Math.hypot(q.x - path.pts[0].x, q.z - path.pts[0].z) * MPU >= 5 || i === path.pts.length - 1);
  await Promise.all([glidePath(B.page, path.pts), glidePath(C.page, path.pts.slice(0, Math.max(1, cut6)))]);
  const pb = await pose(B.page);
  await face(A.page, pb.x, pb.z);
  await face(C.page, pb.x, pb.z);
  await until(A.page, (id) => !!document.querySelector(`.social-tag[data-id="${id}"]:not([hidden])`), B.id, 3000);
  await until(C.page, (id) => !!document.querySelector(`.social-tag[data-id="${id}"]:not([hidden])`), B.id, 3000);
  const t0 = Date.now();
  await sayUi(B, 'hello');
  const gotA = await until(A.page, (id) => document.querySelector(`.social-tag[data-id="${id}"] .social-bubble:not([hidden]) .social-bubble-main`)?.textContent === 'Hello!', B.id, 2000);
  const msA = Date.now() - t0;
  const gotC = await until(C.page, (id) => document.querySelector(`.social-tag[data-id="${id}"] .social-bubble:not([hidden]) .social-bubble-main`)?.textContent === 'Olá!', B.id, 2000);
  const [ba, bc] = [await bubbleOf(A.page, B.id), await bubbleOf(C.page, B.id)];
  ok(gotA, `b: within 2 s A (en) shows B's bubble "Hello!" (${JSON.stringify(ba)}, ${msA} ms after the tap began)`);
  ok(gotC, `b: within 2 s C (pt) shows B's bubble "Olá!" (${JSON.stringify(bc)})`);
  ok(ba?.sub === 'Olá!' && bc?.sub == null, `b: the pt-PT line shows under the en bubble and not under the pt one (${ba?.sub}, ${bc?.sub})`);
  const own = await until(B.page, () => window.__braga.social.state.chat.some((e) => e.mine && e.main === 'Hello!'), null, 2000);
  ok(own, "b: B's own line shows in B's chat log");
  const la = await until(A.page, (id) => window.__braga.social.state.chat.some((e) => e.from === id && e.main === 'Hello!'), B.id, 1000);
  ok(la, "b: A's chat log holds B's line");
  await A.page.waitForTimeout(300);
  await A.page.screenshot({ path: join(OUT, 'b-en-bubble.png') });
  await C.page.screenshot({ path: join(OUT, 'b-pt-bubble.png') });
  await B.page.screenshot({ path: join(OUT, 'b-sender-chat.png') });
  // free text where caps.text (the internal server runs --open-talk): the
  // 16+ text consent opens on the first tap on the field
  await tap(B, '.social-input');
  const sheet = await until(B.page, () => document.querySelector('.social-consent')?.open === true, null, 2000);
  ok(sheet, 'b: the first tap on the text field opens the 16+ text consent');
  await B.page.screenshot({ path: join(OUT, 'b-text-consent.png') });
  await tap(B, '.social-consent .social-ack');
  await tap(B, '.social-consent .social-ok');
  await B.page.locator('.social-input').fill('Onde é a Sé?');
  await B.page.waitForTimeout(2100); // say: 1 per 2 s
  await B.page.locator('.social-send').click();
  const txt = await until(A.page, (id) => document.querySelector(`.social-tag[data-id="${id}"] .social-bubble:not([hidden]) .social-bubble-main`)?.textContent === 'Onde é a Sé?', B.id, 2000);
  ok(txt, 'b: B\'s free text "Onde é a Sé?" shows as a bubble at A within 2 s');
  // a filtered line goes nowhere; only the sender gets the notice
  const t1 = Date.now();
  await B.page.waitForTimeout(2100);
  await B.page.locator('.social-input').fill('ligue 912 345 678');
  await B.page.locator('.social-send').click();
  const filt = await until(B.page, () => window.__braga.social.state.notices.includes('filtered') && document.querySelector('.social-note:not([hidden])')?.textContent.startsWith('Not sent'), null, 2000);
  await A.page.waitForTimeout(800);
  const leak = saidFrames(A, t1).length;
  const mineLog = await B.page.evaluate(() => window.__braga.social.state.chat.some((e) => e.mine && e.main.includes('912')));
  ok(filt && leak === 0 && !mineLog, `b: a phone number is refused: B sees "Not sent: …" (${filt}), A gets no said (${leak}), B's own log does not show it (${!mineLog})`);
  await B.page.screenshot({ path: join(OUT, 'b-filtered.png') });
  ok(A.errors.length + B.errors.length + C.errors.length === 0, `b: no page errors${[...A.errors, ...B.errors, ...C.errors][0] ? ': ' + [...A.errors, ...B.errors, ...C.errors][0] : ''}`);
}

// c. chat far: B glides more than 30 m away along the lanes, then sends
async function stepC(browser) {
  const A = await openPage(browser);
  const B = await openPage(browser);
  await Promise.all([start(A), start(B)]);
  let path = await lanePath(B.page, 60);
  if (!path) {
    path = await lanePath(B.page, 45);
    if (path) note('c: no lane point 60 m away in a straight line; took one 45 m away');
  }
  if (!path) throw new Error('c: no lane path 45 m or more from walk.probe.start');
  await glidePath(B.page, path.pts);
  const [pa, pb] = [await pose(A.page), await pose(B.page)];
  const d = Math.hypot(pa.x - pb.x, pa.z - pb.z) * MPU;
  note(`c: B walked ${path.m} m of lanes and stands ${d.toFixed(1)} m from A`);
  await face(A.page, pb.x, pb.z);
  const t0 = Date.now();
  await sayUi(B, 'hello');
  await openChatUi(A);
  await A.page.waitForTimeout(3000);
  const got = saidFrames(A, t0);
  const own = await B.page.evaluate(() => ({ mine: window.__braga.social.state.chat.some((e) => e.mine), notices: window.__braga.social.state.notices }));
  ok(d > 30, `c: B stands beyond the 30 m chat radius (${d.toFixed(1)} m)`);
  ok(own.mine && !own.notices.includes('settling') && !own.notices.includes('slow'), `c: B's phrase went out (own line ${own.mine}, notices ${JSON.stringify(own.notices)})`);
  ok(got.length === 0, `c: A got no said frame within 3 s (${got.length})`);
  const peer = (await S(A.page)).peers[B.id];
  ok(!!peer, 'c: A still sees B (in the 120 m view set)');
  await A.page.screenshot({ path: join(OUT, 'c-far-receives-nothing.png') });
  await B.page.screenshot({ path: join(OUT, 'c-far-sender.png') });
  ok(A.errors.length + B.errors.length === 0, 'c: no page errors');
}

// f. mute (chat part) and the report sheet
async function stepF(browser, server) {
  const A = await openPage(browser);
  const B = await openPage(browser);
  await Promise.all([start(A), start(B)]);
  await near(A, B);
  const row = await peopleRow(A, B.id);
  await tap(A, `${row} [data-act="mute"]`);
  const muted = await A.page.evaluate((id) => window.__braga.social.state.muted.includes(id) && JSON.parse(sessionStorage.getItem('braga-social-v1')).muted.includes(id), B.id);
  ok(muted, 'f: A mutes B (state and sessionStorage)');
  const label = await A.page.locator(`${row} [data-act="mute"]`).textContent();
  ok(label === 'Unmute', `f: the row button now reads "Unmute" (${label})`);
  await tap(A, '.social-people-panel .social-close');
  const t0 = Date.now();
  await sayUi(B, 'hello');
  await A.page.waitForTimeout(2000);
  const frames = saidFrames(A, t0).length;
  const bubble = await bubbleOf(A.page, B.id);
  ok(frames >= 1 && bubble === null, `f: B's phrase reaches A (${frames} said) and no bubble shows (${JSON.stringify(bubble)})`);
  const logged = await A.page.evaluate((id) => window.__braga.social.state.chat.filter((e) => e.from === id).length, B.id);
  note(`f: A's log keeps ${logged} hidden line(s) of B; the panel does not show them`);
  await openChatUi(A);
  const seen = await A.page.locator('.social-chat-panel .social-msg').count();
  ok(seen === 0, `f: A's chat panel shows no line of B (${seen})`);
  ok(!!(await S(B.page)).peers[A.id], 'f: B still sees A');
  await A.page.screenshot({ path: join(OUT, 'f-muted.png') });
  // report: the sheet, a reason, the thanks line, the message to the owner
  await tap(A, '.social-chat-panel .social-close');
  await tap(A, `${await peopleRow(A, B.id)} [data-act="report"]`);
  const sheet = await until(A.page, () => document.querySelector('.social-report')?.open === true, null, 2000);
  ok(sheet, 'f: Report opens the report sheet');
  const okOff = await A.page.locator('.social-report .social-ok').isDisabled();
  ok(okOff, 'f: the sheet\'s Report button waits for a reason');
  await A.page.locator('.social-report input[value="spam"]').check();
  await A.page.waitForTimeout(150);
  await A.page.screenshot({ path: join(OUT, 'f-report-sheet.png') });
  await A.page.locator('.social-report .social-ok').click();
  const thanks = await until(A.page, () => window.__socialLines.includes('Thank you. The map\'s author will get the report.'), null, 2000);
  ok(thanks, 'f: A sees "Thank you. The map\'s author will get the report."');
  let sent = false;
  for (let i = 0; i < 20 && !sent; i++) {
    sent = /\[social\] braga · open · spam/.test(server.log()) && server.log().includes(`(id ${B.id})`);
    if (!sent) await wait(100);
  }
  ok(sent, 'f: the report reached the Telegram stand-in with the reason and the reported id');
  // voice part (phase 4): both turn voice on; A still has B muted
  await micOn(A);
  await micOn(B);
  const up = await until(A.page, (id) => window.__braga.social.state.peers[id]?.voice?.state === 'connected', B.id, 8000);
  ok(up, 'f: in a call with the muted B, A\'s call with B is connected');
  const L = await levels(A.page, B.id, 2000);
  const v = (await S(A.page)).peers[B.id]?.voice;
  ok(v?.gain === 0 && L.level === 0, `f: A's gain for B is 0 (${v?.gain}); level after A's panner ${L.level} while B's RMS reads ${L.rms.toFixed(4)}`);
  ok(A.errors.length + B.errors.length === 0, 'f: no page errors');
}

// g. block, in a call (the chat part of phase 3, the voice part of phase 4)
async function stepG(browser) {
  const A = await openPage(browser);
  const B = await openPage(browser);
  await Promise.all([start(A), start(B)]);
  await inCall(A, B);
  const row = await peopleRow(A, B.id);
  // the clock starts at the tap (tap() waits 200 ms after it)
  const t0 = Date.now();
  await tap(A, `${row} [data-act="block"]`);
  const goneA = await until(A.page, (id) => !window.__braga.social.state.peers[id], B.id, 2000);
  const goneB = await until(B.page, (id) => !window.__braga.social.state.peers[id], A.id, 2000);
  ok(goneA && goneB, `g: within 2 s neither has the other in peers (A ${goneA}, B ${goneB}, ${Date.now() - t0} ms)`);
  const unpaired = (p, id) => p.sockets.flatMap((s) => s.frames).find((f) => f.m.t === 'unpair' && f.m.with === id && f.at >= t0);
  const ua = unpaired(A, B.id), ub = unpaired(B, A.id);
  ok(!!ua && !!ub && ua.at - t0 <= 2000 && ub.at - t0 <= 2000, `g: each got unpair within 2 s (A ${ua ? ua.at - t0 : '-'} ms, B ${ub ? ub.at - t0 : '-'} ms)`);
  const [ma, mb] = [await media(A.page), await media(B.page)];
  const [ca, cb] = [(await S(A.page)).calls, (await S(B.page)).calls];
  ok(ca.length === 0 && cb.length === 0 && ma.pcs.every((s) => s === 'closed') && mb.pcs.every((s) => s === 'closed'), `g: no peer connection between them (calls A ${JSON.stringify(ca)}, B ${JSON.stringify(cb)}; pcs A ${JSON.stringify(ma.pcs)}, B ${JSON.stringify(mb.pcs)})`);
  const line = await A.page.evaluate(() => window.__socialLines.includes('You no longer see or hear each other.'));
  ok(line, 'g: A sees "You no longer see or hear each other."');
  const stored = await A.page.evaluate((id) => JSON.parse(sessionStorage.getItem('braga-social-v1')).blocked.includes(id), B.id);
  ok(stored, 'g: the block is kept in sessionStorage (resent in hello)');
  const t1 = Date.now();
  await sayUi(B, 'hello');
  await sayUi(A, 'bye');
  await A.page.waitForTimeout(2000);
  const fa = saidFrames(A, t1).length, fb = saidFrames(B, t1).length;
  const ba = await A.page.locator('.social-bubble:not([hidden])').count();
  const bb = await B.page.locator('.social-bubble:not([hidden])').count();
  ok(fa === 0 && fb === 0 && ba === 0 && bb === 0, `g: no said and no bubble either way (said A ${fa}, B ${fb}; bubbles A ${ba}, B ${bb})`);
  ok(A.errors.length + B.errors.length === 0, 'g: no page errors');
}

// h. scanner: a raw client with forged headers jumps 200 m every 200 ms
async function stepH(browser) {
  const A = await openPage(browser);
  await start(A);
  const origin = new URL(BASE).origin;
  const headers = { Origin: origin, 'x-social-net': 'abc', 'x-social-room': JSON.stringify({ city: 'braga', kind: 'invite', code: null, exp: 9e15 }) };
  // Node's WebSocket (undici) sends extra headers only with its non-standard
  // init object; a local echo server proves they go out (round 5 Nit
  // codebase_details-5-4), then the same call goes to the room server
  const http = await import('node:http');
  const got = await new Promise((resolve) => {
    const srv = http.createServer();
    srv.on('upgrade', (req, sock) => {
      resolve(req.headers);
      sock.destroy();
      srv.close();
    });
    srv.listen(0, () => {
      const w = new WebSocket(`ws://localhost:${srv.address().port}/ws/braga`, { headers });
      w.onerror = () => {};
    });
    setTimeout(() => resolve(null), 3000);
  });
  if (!ok(got && got.origin === origin && got['x-social-net'] === 'abc' && got['x-social-room']?.includes('"exp":9000000000000000'), `h: the raw client sends Origin and the forged x-social-* headers (${got ? 'seen' : 'none'})`)) return;
  const frames = [];
  let closed = null;
  const ws = new WebSocket(`ws://localhost:${PORT}/ws/braga`, { headers });
  ws.onmessage = (e) => {
    try {
      frames.push(JSON.parse(e.data));
    } catch {}
  };
  ws.onclose = (e) => (closed = { code: e.code, at: Date.now() });
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = () => j(new Error('h: the raw client could not connect'));
  });
  ws.send(JSON.stringify({ v: 1, t: 'hello', city: 'braga', room: null, lang: 'en', resume: null, view: 24, blocks: [], ack16: false }));
  const t0 = Date.now();
  while (!frames.some((m) => m.t === 'welcome') && Date.now() - t0 < 3000) await wait(50);
  const welcome = frames.find((m) => m.t === 'welcome');
  ok(!!welcome && welcome.exp === null, `h: the scanner's welcome.exp is null, so the forged room was ignored (${welcome ? JSON.stringify(welcome.exp) : 'no welcome'})`);
  // A says a phrase each second while the scanner jumps
  const pa = await pose(A.page);
  const sayer = setInterval(() => A.page.evaluate(() => window.__braga.social.send({ t: 'say', phrase: 'hello' })).catch(() => {}), 1000);
  const t1 = Date.now();
  for (let k = 0; k < 15 && !closed; k++) {
    if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'p', x: +(pa.x + (k * 200) / MPU).toFixed(2), z: +pa.z.toFixed(2), yaw: 0, ride: 0 }));
    await wait(200);
  }
  while (!closed && Date.now() - t1 < 4000) await wait(50);
  clearInterval(sayer);
  ok(!frames.some((m) => m.t === 'said'), `h: the scanner received no said (${frames.filter((m) => m.t === 'said').length})`);
  ok(closed?.code === 4008 && closed.at - t1 <= 2000, `h: the scanner is closed with 4008 within 2 s (${closed ? `${closed.code} after ${closed.at - t1} ms` : 'still open'})`);
  if (ws.readyState < 2) ws.close();
  ok(A.errors.length === 0, 'h: no page errors');
}

// m. invite, join by link, and the end of the invite
async function stepM(browser) {
  const A = await openPage(browser);
  await start(A);
  await tap(A, '.social-people');
  const label = await A.page.locator('.social-room').textContent();
  ok(label === 'Invite a friend', `m: the People panel offers "Invite a friend" (${label})`);
  await tap(A, '.social-room');
  const made = await until(A.page, () => !!window.__braga.social.state.inviteUrl && window.__braga.social.state.room && window.__braga.social.state.conn === 'open', null, 5000);
  const sa = await S(A.page);
  if (!ok(made, `m: A made an invite and is open in its room (${sa.inviteUrl})`)) return;
  const code = sa.room;
  A.id = sa.id; // a new room gives a new id (resume keys belong to one room)
  ok(sa.inviteUrl.startsWith(`${BASE}play?`) && sa.inviteUrl.includes(`room=${code}`), `m: the link starts with the page origin (${sa.inviteUrl})`);
  const aUrl = await A.page.evaluate(() => location.href);
  ok(aUrl.includes(`room=${code}`), 'm: A\'s URL carries room=<code> (replaceState)');
  const invWs = A.sockets.find((s) => s.url.includes(code));
  // the page's own view: the open-room socket that opened, its close event,
  // and the invite-room socket made after it
  const wsLog = await A.page.evaluate(() => window.__wsLog);
  const openLog = wsLog.filter((e) => !e.url.includes(code) && e.open !== null).pop();
  const invLog = wsLog.find((e) => e.url.includes(code));
  const gap = openLog?.close != null && invLog ? Math.round((invLog.open ?? invLog.made) - openLog.close) : null;
  ok(gap !== null && gap <= 1000, `m: A's invite-room socket opened ${gap ?? '?'} ms after the open-room socket closed (code ${openLog?.code}; no backoff)${gap === null ? `; sockets ${JSON.stringify(wsLog)}` : ''}`);
  await A.page.waitForTimeout(400);
  await A.page.screenshot({ path: join(OUT, 'm-invite-made.png') });
  // B opens the link
  const link = new URL(sa.inviteUrl);
  link.searchParams.set('intro', '0');
  link.searchParams.set('socialUrl', `ws://localhost:${PORT}`);
  link.hash = probe.hash;
  const B = await openPage(browser);
  B.url = link.href;
  await start(B);
  const sb = await S(B.page);
  ok(sb.room === code && sb.caps.text === true, `m: B is in the invite room (${sb.room === code}), free text on (${sb.caps.text})`);
  const see = (await until(A.page, (id) => !!window.__braga.social.state.peers[id], B.id, 3000)) && (await until(B.page, (id) => !!window.__braga.social.state.peers[id], A.id, 3000));
  ok(see, 'm: A and B see each other in the invite room');
  // "Go there" (invite rooms only): disabled while its 10 s timer runs
  await tap(B, '.social-people');
  const goBtn = `.social-row[data-id="${A.id}"] [data-act="go"]`;
  const goVis = await B.page.locator(goBtn).isVisible();
  ok(goVis, 'm: B\'s row for A has "Go there"');
  // the walk-start timer may have ended while B loaded; the check waits for
  // it, taps "Go there", and then checks that the tap restarted the timer
  const goAt = await B.page.evaluate(() => performance.now());
  await until(B.page, (sel) => !document.querySelector(sel)?.disabled, goBtn, 12000);
  note(`m: "Go there" enabled after ${Math.round((await B.page.evaluate(() => performance.now())) - goAt)} ms more`);
  const before = await pose(B.page);
  await tap(B, goBtn);
  const [after, pa] = [await pose(B.page), await pose(A.page)];
  const dGo = Math.hypot(after.x - pa.x, after.z - pa.z) * MPU;
  ok(dGo <= 6.5 && (after.x !== before.x || after.z !== before.z), `m: "Go there" puts B ${dGo.toFixed(1)} m from A`);
  await tap(B, '.social-people');
  const goOff = await B.page.locator(goBtn).isDisabled();
  ok(goOff, 'm: "Go there" is disabled again while its 10 s timer (from the tap) runs');
  await tap(B, '.social-people-panel .social-close');
  const linkLine = await A.page.locator('.social-invite').textContent();
  ok(/^(Link copied:|Copy this link:) /.test(linkLine) && linkLine.includes(code), `m: A's People panel shows the link line (${linkLine.slice(0, 40)}…)`);
  // the end: wait for exp (from the invite-room welcome frame) plus 10 s
  const welcome = invWs.frames.find((f) => f.m.t === 'welcome')?.m;
  if (!ok(Number.isFinite(welcome?.exp), `m: the invite-room welcome carries exp (${welcome?.exp})`)) return;
  const waitMs = welcome.exp + 10000 - Date.now();
  note(`m: waiting ${Math.round(waitMs / 1000)} s for the invite to end`);
  await wait(Math.max(0, waitMs));
  for (const [P, n] of [[A, 'A'], [B, 'B']]) {
    const s = await S(P.page);
    const lines = await P.page.evaluate(() => window.__socialLines);
    const url = await P.page.evaluate(() => location.href);
    ok(s.code === 4011 || P.sockets.some((x) => x.url.includes(code) && x.closed), `m: ${n} got 4011 (${s.code})`);
    ok(lines.includes('This invite has ended.'), `m: ${n} shows "This invite has ended."`);
    ok(!url.includes('room=') && s.room === null && s.conn === 'open', `m: ${n} has no room in its URL and is open in the open room (${s.conn}, room ${s.room})`);
  }
  await A.page.screenshot({ path: join(OUT, 'm-invite-ended.png') });
  const C = await openPage(browser);
  C.url = link.href;
  await start(C);
  const sc = await S(C.page);
  const lc = await C.page.evaluate(() => window.__socialLines);
  ok(lc.includes('This invite has ended.') && sc.room === null && sc.conn === 'open', `m: C opens the ended link: "This invite has ended." and the open room (${sc.conn}, room ${sc.room})`);
  if (WRANGLER) {
    // the exp alarm closed the sockets and called deleteAll (2d)
    const rows = await hook(`/test/rows?city=braga&code=${code}`);
    ok(rows.status === 200 && rows.body?.meta === 0 && rows.body?.resume === 0 && rows.body?.bans === 0, `m: the ended invite DO is empty: /test/rows ${rows.status} ${rows.text}`);
  }
  ok(A.errors.length + B.errors.length + C.errors.length === 0, 'm: no page errors');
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
    await C.page.locator('.social-people-panel .social-close').click();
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

// k (no server) and n (SOCIAL_ON "0"): the walk goes on alone
async function walkAlone(browser, id, why) {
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
  ok(s.conn !== 'open', `${id}: ${why}: social is ${s.conn}`);
  ok(w1 - w0 > 1, `${id}: the walk starts and moves (${(w1 - w0).toFixed(1)} m)`);
  ok(lines.includes(want), `${id}: "${want}" shows (${JSON.stringify(lines)})`);
  ok(A.errors.length === 0, `${id}: no page errors${A.errors.length ? ': ' + A.errors[0] : ''}`);
  return A;
}
async function stepK(browser) {
  await walkAlone(browser, 'k', 'no server');
}

// the HTTP status of a raw WebSocket upgrade (a browser cannot read it, 11d)
async function upgradeStatus(path, origin) {
  const http = await import('node:http');
  return new Promise((resolve) => {
    const req = http.request({ host: 'localhost', port: PORT, path, headers: { Connection: 'Upgrade', Upgrade: 'websocket', Origin: origin, 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==' } });
    req.on('upgrade', (res, sock) => {
      sock.destroy();
      resolve(res.statusCode);
    });
    req.on('response', (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', () => resolve(null));
    req.setTimeout(5000, () => {
      req.destroy();
      resolve(null);
    });
    req.end();
  });
}

// n. switched off: the kill switch of the Gates (wrangler, SOCIAL_ON "0")
async function stepN(browser) {
  const A = await walkAlone(browser, 'n', 'SOCIAL_ON "0"');
  ok(A.sockets.length >= 1 && A.sockets.every((s) => !s.frames.some((f) => f.m.t === 'welcome')), `n: the page tried the socket (${A.sockets.length} tries) and got no welcome`);
  const st = await upgradeStatus('/ws/braga', new URL(BASE).origin);
  ok(st === 503, `n: a raw upgrade to /ws/braga gets 503 (${st})`);
  const health = await hook('/health');
  ok(health.status === 200 && health.text === 'ok', 'n: /health still answers ok');
  const stats = await hook('/stats?city=braga', { headers: { Authorization: `Bearer ${TEST_TOKEN}` } });
  ok(stats.status === 200, `n: /stats does not read SOCIAL_ON (${stats.status})`);
}

const framesSince = (p, since, types) => p.sockets.flatMap((s) => s.frames).filter((f) => f.at >= since && types.includes(f.m.t));

// o. hibernation wake with live sockets: POST /test/reboot drops the core and
// runs boot() again, the path of a wake (2b, 2d)
async function stepO(browser, server) {
  const A = await openPage(browser);
  const B = await openPage(browser);
  await Promise.all([start(A), start(B)]);
  await inCall(A, B);
  // B says one phrase before the wake; it lives in B's attachment (lines)
  const tb = Date.now();
  await B.page.evaluate(() => window.__braga.social.send({ t: 'say', phrase: 'thanks-m' }));
  let heard = false;
  for (let i = 0; i < 20 && !heard; i++) {
    heard = saidFrames(A, tb).some((f) => f.m.phrase === 'thanks-m');
    if (!heard) await wait(100);
  }
  ok(heard, 'o: before the wake, B\'s phrase reaches A');
  await wait(2500); // past the 2 s pose save (2d), so the wake reads settled attachments
  const t0 = Date.now();
  const rb = await hook('/test/reboot?city=braga', { method: 'POST' });
  ok(rb.status === 200 && rb.body?.ok === true && rb.body?.n === 2, `o: /test/reboot rebuilt the core from meta and the attachments (${rb.status} ${rb.text})`);
  await wait(3000);
  const churn = [...framesSince(A, t0, ['join', 'leave', 'pair', 'unpair']), ...framesSince(B, t0, ['join', 'leave', 'pair', 'unpair'])];
  ok(churn.length === 0, `o: within 3 s of the wake no join, leave, pair or unpair reached A or B (${churn.map((f) => f.m.t).join(',') || 'none'})`);
  const t1 = Date.now();
  await A.page.evaluate(() => window.__braga.social.send({ t: 'say', phrase: 'hello' }));
  const bubble = await until(B.page, (id) => {
    const el = document.querySelector(`.social-tag[data-id="${id}"]:not([hidden]) .social-bubble:not([hidden]) .social-bubble-main`);
    return el?.textContent === 'Hello!';
  }, A.id, 2000);
  const got = saidFrames(B, t1).some((f) => f.m.from === A.id && f.m.phrase === 'hello');
  ok(got && bubble, `o: after the wake A's phrase reaches B (said ${got}) and B shows the bubble (${bubble}) within 2 s`);
  const v = (await S(A.page)).peers[B.id]?.voice;
  ok(v?.state === 'connected', `o: A's call with B is still connected (${v?.state})`);
  const t2 = Date.now();
  await A.page.evaluate(() => window.__braga.social.send({ t: 'ice' }));
  let ice = false;
  for (let i = 0; i < 30 && !ice; i++) {
    ice = framesSince(A, t2, ['ice']).length > 0;
    if (!ice) await wait(100);
  }
  await wait(500);
  ok(ice, `o: A's { t: 'ice' } after the wake gets an ice frame within 3 s (${framesSince(A, t2, ['ice']).length})`);
  ok(framesSince(A, t2, ['pair']).length === 0 && framesSince(B, t2, ['pair']).length === 0, 'o: and no second pair frame');
  // B's last line came back from its attachment: a report after the wake
  // carries it (round 5 Nit structural-5-7)
  await A.page.evaluate((id) => window.__braga.social.send({ t: 'report', id, reason: 'other' }), B.id);
  let line = false;
  for (let i = 0; i < 30 && !line; i++) {
    const log = server.log();
    const at = log.lastIndexOf('[social] braga · open · other');
    line = at >= 0 && log.slice(at).includes(`(id ${B.id})`) && /> Thank you!/.test(log.slice(at, at + 600));
    if (!line) await wait(100);
  }
  ok(line, 'o: a report after the wake carries B\'s line from before it ("Thank you!")');
  await A.page.screenshot({ path: join(OUT, 'o-after-wake.png') });
  ok(A.errors.length + B.errors.length === 0, 'o: no page errors');
}

// p. the cleanup alarm and /stats
async function stepP(browser) {
  const A = await openPage(browser);
  await start(A);
  const closedAt = Date.now();
  await A.ctx.close();
  await wait(1000);
  const r1 = await hook('/test/rows?city=braga');
  ok(r1.status === 200 && r1.body?.meta === 1 && r1.body?.resume === 1, `p: after A closes, /test/rows has one resume row (${r1.text})`);
  const st = await hook('/stats?city=braga', { headers: { Authorization: `Bearer ${TEST_TOKEN}` } });
  const today = new Date().toISOString().slice(0, 10);
  const row = st.body?.rows?.[0];
  const shape = st.body?.city === 'braga' && Array.isArray(st.body?.rows) && row && ['day', 'peak', 'sessions', 'full', 'reports', 'report_fail', 'bans', 'invites'].every((k) => k in row) && Object.keys(row).length === 8;
  ok(st.status === 200 && shape && row.day === today && row.sessions === 1, `p: /stats with the test token: ${st.status} ${st.text}`);
  const bad = await hook('/stats?city=braga', { headers: { Authorization: 'Bearer wrong' } });
  const none = await hook('/stats?city=braga');
  ok(bad.status === 401 && none.status === 401, `p: a wrong token gives 401 (${bad.status}), no token 401 (${none.status})`);
  const porto = await hook('/stats?city=porto', { headers: { Authorization: `Bearer ${TEST_TOKEN}` } });
  ok(porto.status === 404, `p: ?city=porto gives 404 (${porto.status})`);
  // the resume row lives 10 minutes after the close; the alarm deletes it
  const waitMs = closedAt + 10.5 * 60_000 - Date.now();
  note(`p: waiting ${Math.round(waitMs / 1000)} s for the cleanup alarm`);
  await wait(Math.max(0, waitMs));
  const r2 = await hook('/test/rows?city=braga');
  ok(r2.status === 200 && r2.body?.resume === 0 && r2.body?.meta === 1, `p: 10 min 30 s after the close the alarm deleted the resume row (${r2.text})`);
  ok(A.errors.length === 0, 'p: no page errors');
}

// ---- step j: layout
const HUD = ['.walk-exit', '.walk-view', '.walk-report', '.walk-place', '.walk-hint', '.walk-stick', '.sm-bar', '.sm-prompt', '.sm-dialog', '.bc-prompt', '.instruments', '.attribution'];
const SOCIAL = ['.social-col', '.social-count', '.social-toast', '#social-people-panel', '#social-chat-panel'];
const PANEL = { people: '#social-people-panel', chat: '#social-chat-panel' };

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

// the longest mission line of each language (src/street-missions-data.js)
function longestAsk() {
  const src = readFileSync(join(ROOT, 'src/street-missions-data.js'), 'utf8');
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
  for (const sel of Object.values(PANEL)) if (!p.phone && m.social['.social-col'] && m.social[sel] && meet(m.social['.social-col'], m.social[sel])) bad.push(`.social-col meets the open ${sel}`);
  if (panel && !m.social[PANEL[panel]]) bad.push(`the ${panel} panel is not open`);
  if (m.social[PANEL.people] && m.social[PANEL.chat]) bad.push('two panels are open at once');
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
    const b = document.querySelector('.social-panel:not([hidden]) .social-close').getBoundingClientRect();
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
  const closed = await p.page.evaluate(() => [...document.querySelectorAll('.social-panel')].every((e) => e.hidden) && !document.body.classList.contains('is-social-sheet'));
  ok(closed, `${tag}: a tap on Close closes the sheet`);
}

// kind: 'people' | 'chat'
async function openPeople(p, kind = 'people') {
  const btn = kind === 'chat' ? '.social-chat' : '.social-people';
  if (!(await p.page.locator(btn).isVisible())) {
    // a phone hides the column during a mission talk (7a); a name tag still
    // opens the People panel and Enter the chat, so the check opens them
    // through the same calls
    await p.page.evaluate((kind) => (kind === 'chat' ? window.__braga.social.openChat() : window.__braga.social.openPanel()), kind);
  } else if (p.phone) {
    const b = await p.page.locator(btn).boundingBox();
    await p.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  } else await p.page.locator(btn).click();
  await p.page.waitForTimeout(250);
}
async function closePeople(p, name) {
  if (p.phone) return sheetClose(p, name);
  await p.page.locator('.social-panel:not([hidden]) .social-close').click();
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
    // (1) the panels closed, the chat panel open, the People panel open
    await layoutState(p, '1-closed');
    await openPeople(p, 'chat');
    await layoutState(p, '1-chat', { panel: 'chat' });
    await closePeople(p, '1-chat');
    await openPeople(p);
    await layoutState(p, '1-people', { panel: 'people' });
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
    await openPeople(p, 'chat');
    await layoutState(p, '2-dialog-chat', { panel: 'chat', dialog: true });
    await closePeople(p, '2-dialog-chat');
    await openPeople(p);
    await layoutState(p, '2-dialog-people', { panel: 'people', dialog: true });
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
  z: { run: stepZ, server: [] },
  a: { run: stepA, server: [] },
  b: { run: stepB, server: [] },
  c: { run: stepC, server: [] },
  d: { run: stepD, server: [] },
  e: { run: stepE, server: [] },
  f: { run: stepF, server: [] },
  g: { run: stepG, server: [] },
  h: { run: stepH, server: [] },
  i: { run: stepI, server: ['--cap', '2'], vars: { OPEN_CAP: '2' } },
  j: { run: stepJ, server: [] },
  k: { run: stepK, server: null }, // no server
  l: { run: stepL, server: [] },
  m: { run: stepM, server: ['--invite-ttl-min', '1'], vars: { INVITE_TTL_MIN: '1' } },
  // wrangler only
  n: { run: stepN, server: [], vars: { SOCIAL_ON: '0' } },
  o: { run: stepO, server: [] },
  p: { run: stepP, server: [] },
};
for (const id of STEPS) {
  const s = STEP[id];
  const t0 = Date.now();
  console.log(`--- step ${id}`);
  let server = null;
  let browser = null;
  try {
    if (s.server) server = await startServer(s.server, s.vars);
    else await busyProbe();
    browser = await launch();
    await s.run(browser, server);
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
