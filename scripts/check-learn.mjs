#!/usr/bin/env node
// Learning v1 check (docs/specs/learn-v1.md, "Test plan") in a real browser.
//
//   node scripts/check-learn.mjs [--base http://localhost:5471/] [--out dir]
//        [--profile desktop|phone|small]
//
// Profiles: desktop 1280×800, phone (Pixel 7), small 360×740 touch; default
// all three. Every context runs in Europe/Lisbon with a ru-RU locale and no
// service worker (the preview is a production build: share.js registers
// public/sw.js, and page.route does not see what a service worker answers).
// An init script stubs the whole speech API with one pt-BR voice, so no real
// voice speaks and the tests can switch voices.
//
// Steps per profile (spec): desktop 1-9 and 11, phone 1-9, small 1, 2, 3, 4,
// 6, 10. Built so far (phase 1): step 8, the street-missions regression
// (pasteis to a pass without ?learn=1). Needs a served build (npm run build,
// npx vite preview) and playwright-core with a Chromium; without them it
// exits 77 (skip). Env: PLAYWRIGHT_CORE. Does not run the walk budget.
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// a value flag: the next token, unless it is the next flag
const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  const v = i > 0 ? process.argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? d : v;
};
const BASE = arg('base', 'http://localhost:5471/');
const OUT = arg('out', '');
const PROFILE = arg('profile', '');
const PROFILES = ['desktop', 'phone', 'small'];
if (PROFILE && !PROFILES.includes(PROFILE)) { console.log(`--profile must be one of ${PROFILES.join(', ')} (got ${PROFILE})`); process.exit(2); }
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium, devices } = await import(pathToFileURL(CORE).href);
if (OUT) mkdirSync(OUT, { recursive: true });

// the steps each profile runs, as far as they are built (phase 4 adds the rest)
const STEPS = { desktop: [8], phone: [8], small: [] };
const HASH = 'time=day&weather=clear&live=0';

const fails = [];
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) fails.push(msg);
};
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const contextFor = (profile) => {
  const base = { timezoneId: 'Europe/Lisbon', locale: 'ru-RU', serviceWorkers: 'block' };
  if (profile === 'phone') return { ...devices['Pixel 7'], ...base };
  if (profile === 'small') return { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, ...base };
  return { viewport: { width: 1280, height: 800 }, ...base };
};
// page errors, and shader errors (three.js logs a shader that does not compile
// and throws nothing), as check-walk.mjs
const watch = (page, errors) => {
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGLProgram|GLSL/i.test(m.text())) errors.push(m.text().slice(0, 200));
  });
};
// the stub of the whole speech API (spec, "Init script"): a plain voice object is valid
const speechStub = () => {
  window.__voices = [{ lang: 'pt-BR', name: 'BR', voiceURI: 'BR', localService: true, default: false }];
  window.__spoken = [];
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; } };
  if (!window.speechSynthesis) Object.defineProperty(window, 'speechSynthesis', { value: new EventTarget(), configurable: true });
  const synth = window.speechSynthesis;
  synth.getVoices = () => window.__voices;
  synth.speak = (u) => { window.__spoken.push({ text: u.text, lang: u.lang, voiceLang: u.voice?.lang ?? null }); };
  synth.cancel = () => {};
};
async function until(page, fn, a = null, ms = 5000) {
  try {
    await page.waitForFunction(fn, a, { timeout: ms, polling: 50 });
    return true;
  } catch {
    return false;
  }
}
async function shot(page, name) {
  if (OUT) await page.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 80 });
}
// wait until the frame loop has drawn n more frames
async function frames(page, n) {
  const f0 = await page.evaluate(() => window.__braga.frames || 0);
  await page.waitForFunction((f) => (window.__braga.frames || 0) >= f, f0 + n, { timeout: 20000, polling: 30 });
}

// goNear(target, metres = 2, minM = metres - 1): target is a person id or a
// point { x, z } in world units. The 24 points on a circle of m metres, in
// order, until a teleport succeeds; if all are blocked, m - 0.1 down to minM.
// Never past `metres`, so a call within REACH_M stays within it.
async function goNear(page, target, metres = 2, minM = metres - 1) {
  const p = await page.evaluate(({ target, metres, minM }) => {
    const B = window.__braga;
    const c = typeof target === 'string' ? B.missions.state.people.find((q) => q.id === target) : target;
    if (!c) return null;
    for (let m = metres; m >= minM - 1e-9; m = +(m - 0.1).toFixed(3)) {
      const r = m / 4; // METRES_PER_UNIT
      for (let k = 0; k < 24; k++) {
        const a = (k * 15 * Math.PI) / 180;
        const px = c.x + r * Math.sin(a), pz = c.z - r * Math.cos(a);
        if (B.walk.teleport(px, pz)) return { x: px, z: pz, m };
      }
    }
    return null;
  }, { target, metres, minM });
  if (!p) throw new Error(`goNear(${typeof target === 'string' ? target : JSON.stringify(target)}, ${metres}): no free point in ${minM}-${metres} m`);
  await frames(page, 2);
  return p;
}

async function openPlay(page, query) {
  await page.goto(`${BASE}play?intro=0&${query}#walk&${HASH}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__braga?.walk?.active, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__braga?.ready === true, null, { timeout: 180000 });
  await page.waitForFunction(() => window.__braga?.missions, null, { timeout: 30000 });
  await frames(page, 10);
}

// step 8: the four missions keep their path; pasteis runs to a pass without ?learn=1
async function step8(browser, profile) {
  const tag = `${profile} 8`;
  const ctx = await browser.newContext(contextFor(profile));
  await ctx.addInitScript(speechStub);
  const page = await ctx.newPage();
  const errors = [];
  watch(page, errors);
  try {
    await openPlay(page, 'lang=ru');
    await goNear(page, 'pasteleira');
    await page.evaluate(() => { const m = window.__braga.missions; m.talk('pasteleira'); m.accept(); });
    const st = await page.evaluate(() => window.__braga.missions.state.run);
    ok(st?.id === 'pasteis' && st.left > 0 && st.waiting === false, `${tag}: pasteis runs, clock ${st?.left} s, not waiting`);
    ok(await page.evaluate(() => { const c = document.querySelector('.sm-clock'); return !!c && !c.hidden && /\d:\d\d/.test(c.textContent); }), `${tag}: the clock shows`);
    await goNear(page, 'pescador');
    ok(await until(page, () => window.__braga.missions.state.run === null, null, 5000), `${tag}: the run ends at Sr. Joaquim`);
    const saved = await page.evaluate(() => window.__braga.missions.state.saved.pasteis);
    ok(saved > 0, `${tag}: pasteis passed, saved ${saved} points`);
    await shot(page, `step8-pass.${profile}`);
    ok(!(await page.evaluate(() => !!document.querySelector('.learn-root'))), `${tag}: no learn element without ?learn=1`);
  } catch (e) {
    ok(false, `${tag}: ${String(e.message || e).slice(0, 200)}`);
  }
  ok(errors.length === 0, `${tag}: no page or shader errors${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

const RUN = { 8: step8 };
for (const profile of PROFILE ? [PROFILE] : PROFILES) {
  const steps = STEPS[profile];
  if (!steps.length) {
    console.log(`info ${profile}: no step built yet for this profile`);
    continue;
  }
  const browser = await launch();
  try {
    for (const n of steps) await RUN[n](browser, profile);
  } finally {
    await browser.close();
  }
}
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall passed');
process.exit(fails.length ? 1 : 0);
