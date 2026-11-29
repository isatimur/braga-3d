#!/usr/bin/env node
// HUD check for docs/specs/play-mobile-v1.md (6.3) in a real browser.
//
//   node scripts/check-hud.mjs --base http://localhost:5471/ [--report]
//        [--states a,b] [--sizes phone-p,phone-l,tablet,desktop]
//        [--langs en,pt,ru] [--query 'k=v&...'] [--shots dir] [--json file]
//
// --report (phase 0): runs every state, prints one row per state, size and
// language (targets under 44 px, overlaps, text under 12 px, off-screen
// targets, coverage), writes docs/evidence/play-mobile-v1/baseline.json
// (or --json) and exits 0. Without --query it measures today's HUD (no
// flag); --query hud=2 measures the new one.
//
// The measure is the one of spec 1.1: visible interactive targets under
// 44x44 CSS px (touch sizes only), target overlaps over 4x4 px, text under
// 12 px, targets outside the viewport, and the share of the screen under
// opaque fixed panels (10 px grid). One screenshot per row goes to --shots
// (default /tmp/check-hud). The chat state starts
// scripts/social-dev-server.mjs on port 8790 and stops it at exit.
//
// Needs a served build (npm run build, npx vite preview) and playwright-core
// with a Chromium; without them it exits 77 (skip). Env: PLAYWRIGHT_CORE.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const flag = (k) => process.argv.includes('--' + k);
const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  const v = i > 0 ? process.argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? d : v;
};
const BASE = arg('base', 'http://localhost:5471/').replace(/\/?$/, '/');
const REPORT = flag('report');
const QUERY = arg('query', '');
const SHOTS = arg('shots', '/tmp/check-hud');
const JSON_OUT = arg('json', join(ROOT, 'docs/evidence/play-mobile-v1/baseline.json'));
const SOCIAL_PORT = 8790;

export const SIZES = {
  'phone-p': { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  'phone-l': { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
// spec 3.8: Playwright cannot emulate a notch, so the test sets iPhone insets
const INSETS = {
  'phone-p': { t: 59, r: 0, b: 34, l: 0 },
  'phone-l': { t: 0, r: 59, b: 21, l: 59 },
  tablet: { t: 0, r: 0, b: 0, l: 0 },
  desktop: { t: 0, r: 0, b: 0, l: 0 },
};
const REPORT_STATES = ['map', 'map-place', 'walk', 'walk-menu', 'walk-place', 'talk', 'mission', 'ride', 'game', 'chat'];
const STATES = (arg('states', '') || REPORT_STATES.join(',')).split(',').filter(Boolean);
const SIZE_IDS = (arg('sizes', '') || Object.keys(SIZES).join(',')).split(',').filter(Boolean);
const LANGS = (arg('langs', '') || 'en,pt,ru').split(',').filter(Boolean);

const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE || !existsSync(CORE)) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const { chromium } = await import(pathToFileURL(CORE).href);
mkdirSync(SHOTS, { recursive: true });

const HASH = 'time=day&weather=clear&live=0';
const urlFor = (state, lang) => {
  const extra = [QUERY, state === 'chat' ? `social=1&socialUrl=ws://localhost:${SOCIAL_PORT}` : ''].filter(Boolean).join('&');
  const q = `?intro=0&lang=${lang}${extra ? '&' + extra : ''}`;
  if (state === 'map') return `${BASE}${q}#${HASH}`;
  if (state === 'map-place') return `${BASE}${q}#place=se-braga&${HASH}`;
  if (state === 'game') return `${BASE}${q}#game&${HASH}`;
  return `${BASE}play${q}#walk&${HASH}`;
};
const isWalkState = (s) => !['map', 'map-place', 'game'].includes(s);

// runs in the page: the fault measure of spec 1.1
export const measure = (touch) => {
  const vw = innerWidth, vh = innerHeight;
  const vis = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; }
    return r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
  };
  const name = (el) => (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : el.tagName.toLowerCase()) + (el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label').slice(0, 24)}]` : '') + (el.textContent?.trim() ? ` "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 28)}"` : '');
  const box = (r) => ({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
  const inter = [...document.querySelectorAll('button, a[href], [role=button], input, select, textarea, summary, [tabindex="0"]')].filter((el) => !el.closest('#labels') && vis(el) && getComputedStyle(el).pointerEvents !== 'none');
  const exempt = (el) => !!el.closest('.attribution');
  const small = touch ? inter.filter((el) => !exempt(el)).map((el) => ({ el: name(el), ...box(el.getBoundingClientRect()) })).filter((b) => b.w < 44 || b.h < 44) : [];
  const over = [];
  for (let i = 0; i < inter.length; i++) for (let j = i + 1; j < inter.length; j++) {
    const a = inter[i], b = inter[j];
    if (a.contains(b) || b.contains(a) || exempt(a) || exempt(b)) continue;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ix > 4 && iy > 4) over.push({ a: name(a), b: name(b), area: Math.round(ix * iy) });
  }
  const tiny = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent.trim();
    if (!t || t.length < 2) continue;
    const el = n.parentElement;
    if (!el || seen.has(el) || el.closest('#labels, script, style, noscript, .attribution')) continue;
    seen.add(el);
    if (!vis(el)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 12) tiny.push({ el: name(el), fs, text: t.slice(0, 30) });
  }
  const panels = [...document.body.querySelectorAll('*')].filter((el) => {
    if (el.closest('#labels') || el.id === 'scene' || el.id === 'app' || el.tagName === 'CANVAS') return false;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'absolute') return false;
    if (!vis(el)) return false;
    const bg = cs.backgroundColor, img = cs.backgroundImage;
    const opaque = (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') || (img && img !== 'none');
    const r = el.getBoundingClientRect();
    return opaque && r.width * r.height > 1500 && r.width * r.height < vw * vh * 0.98;
  });
  const cell = 10, cols = Math.ceil(vw / cell), rows = Math.ceil(vh / cell), g = new Uint8Array(cols * rows);
  for (const el of panels) { const r = el.getBoundingClientRect(); for (let y = Math.max(0, Math.floor(r.top / cell)); y < Math.min(rows, Math.ceil(r.bottom / cell)); y++) for (let x = Math.max(0, Math.floor(r.left / cell)); x < Math.min(cols, Math.ceil(r.right / cell)); x++) g[y * cols + x] = 1; }
  const covered = g.reduce((a, b) => a + b, 0) / g.length;
  const offscreen = inter.filter((el) => !exempt(el)).map((el) => ({ el: name(el), ...box(el.getBoundingClientRect()) })).filter((b) => b.x < 0 || b.y < 0 || b.x + b.w > vw || b.y + b.h > vh);
  return {
    vw, vh,
    targets: inter.map((el) => ({ el: name(el), ...box(el.getBoundingClientRect()) })),
    small, over, tiny: tiny.slice(0, 40), offscreen,
    panels: panels.map((el) => ({ el: name(el).slice(0, 60), ...box(el.getBoundingClientRect()) })).slice(0, 40),
    covered: Math.round(covered * 100),
    viewportMeta: document.querySelector('meta[name=viewport]')?.content,
  };
};

// ------------------------------------------------------------ states
const DONA_ROSA = { lat: 41.55052, lon: -8.42661 };
async function waitPage(page, state) {
  if (isWalkState(state)) await page.waitForFunction(() => window.__braga?.walk?.active, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__braga?.ready === true, null, { timeout: 180000 });
  await page.waitForTimeout(isWalkState(state) ? 4000 : 3000);
  if (['mission', 'talk', 'ride'].includes(state)) await page.waitForFunction(() => window.__braga?.missions, null, { timeout: 30000 });
}
// put the page in a state; returns false when the state does not exist here
async function enter(page, state, hud) {
  if (state === 'walk-menu' || state === 'walk-place') {
    if (!hud) return false;
  }
  if (state === 'mission') {
    await page.evaluate(() => { const m = window.__braga.missions; m.talk('pasteleira'); m.accept(); });
    await page.waitForTimeout(700);
  }
  if (state === 'talk') {
    await page.evaluate(({ lat, lon }) => { const B = window.__braga; const c = B.project(lat - 3 / 111320, lon); B.walk.teleport(c.x, c.z); B.walk.turn(0); }, DONA_ROSA);
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.__braga.missions.talk('pasteleira'));
    await page.waitForTimeout(800);
  }
  if (state === 'ride') {
    const ok = await page.evaluate(() => {
      const B = window.__braga;
      const s = B.missions.state.scooters[0];
      if (!s) return false;
      const free = B.walk.freeNear(s.x, s.z, 2.4);
      return !!free && B.walk.teleport(free.x, free.z);
    });
    if (!ok) return false;
    await page.waitForTimeout(700);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(800);
    if (!(await page.evaluate(() => !!window.__braga.walk.riding))) return false;
  }
  return true;
}

// ------------------------------------------------------------ social server
let social = null;
async function startSocial() {
  try {
    await fetch(`http://localhost:${SOCIAL_PORT}/health`, { signal: AbortSignal.timeout(1000) });
    return `port ${SOCIAL_PORT} is busy`;
  } catch { /* free */ }
  social = spawn(process.execPath, [join(ROOT, 'scripts/social-dev-server.mjs'), '--port', String(SOCIAL_PORT)], { stdio: ['ignore', 'pipe', 'pipe'] });
  return await new Promise((res) => {
    const t = setTimeout(() => res('social server did not start in 10 s'), 10000);
    social.stdout.on('data', (d) => { if (/ready/.test(String(d))) { clearTimeout(t); res(null); } });
    social.on('exit', (c) => { clearTimeout(t); res(`social server exited ${c}`); });
  });
}
const stopSocial = () => { if (social && social.exitCode == null) social.kill(); };
process.on('exit', stopSocial);

// ------------------------------------------------------------ run
async function newCtx(browser, sizeId) {
  const v = SIZES[sizeId];
  const ctx = await browser.newContext({
    viewport: v.viewport, isMobile: !!v.isMobile, hasTouch: !!v.hasTouch, deviceScaleFactor: v.deviceScaleFactor,
    userAgent: v.isMobile ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' : undefined,
    reducedMotion: 'no-preference', timezoneId: 'Europe/Lisbon',
  });
  const ins = INSETS[sizeId];
  await ctx.addInitScript((i) => {
    // beats hud.css's html[data-hud] defaults
    const css = `html[data-hud]:root{--sa-t:${i.t}px;--sa-r:${i.r}px;--sa-b:${i.b}px;--sa-l:${i.l}px}`;
    const add = () => { const s = document.createElement('style'); s.dataset.checkHud = 'insets'; s.textContent = css; document.head.appendChild(s); };
    if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
  }, ins);
  return ctx;
}
const hudOn = REPORT ? new URLSearchParams(QUERY).get('hud') === '2' : true;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const rows = {};
const fails = [];
let passed = 0;
const pad = (s, n) => String(s).padEnd(n);
if (REPORT && STATES.includes('chat')) {
  const err = await startSocial();
  if (err) { console.log(`note chat skipped: ${err}`); STATES.splice(STATES.indexOf('chat'), 1); }
}
if (REPORT) console.log(`${pad('state', 12)}${pad('size', 9)}${pad('lang', 5)}${pad('small', 6)}${pad('over', 6)}${pad('tiny', 6)}${pad('off', 5)}covered`);
for (const sizeId of REPORT ? SIZE_IDS : []) {
  const v = SIZES[sizeId];
  const ctx = await newCtx(browser, sizeId);
  for (const lang of LANGS) {
    for (const state of STATES) {
      const key = `${state}.${sizeId}.${lang}`;
      if (!hudOn && (state === 'walk-menu' || state === 'walk-place')) {
        rows[key] = { skipped: 'needs ?hud=2' };
        console.log(`${pad(state, 12)}${pad(sizeId, 9)}${pad(lang, 5)}skip (needs ?hud=2)`);
        continue;
      }
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
      try {
        await page.goto(urlFor(state, lang), { waitUntil: 'load', timeout: 90000 });
        await waitPage(page, state);
        if (!(await enter(page, state, hudOn))) {
          rows[key] = { skipped: hudOn ? 'state not reached' : 'needs ?hud=2' };
          console.log(`${pad(state, 12)}${pad(sizeId, 9)}${pad(lang, 5)}skip (${rows[key].skipped})`);
          await page.close();
          continue;
        }
        const m = await page.evaluate(measure, !!v.hasTouch);
        await page.screenshot({ path: join(SHOTS, `${key}.png`) });
        rows[key] = { ...m, errors };
        console.log(`${pad(state, 12)}${pad(sizeId, 9)}${pad(lang, 5)}${pad(m.small.length, 6)}${pad(m.over.length, 6)}${pad(m.tiny.length, 6)}${pad(m.offscreen.length, 5)}${m.covered}%${errors.length ? `  errors ${errors.length}` : ''}`);
      } catch (e) {
        rows[key] = { fail: String(e).slice(0, 200), errors };
        fails.push(key);
        console.log(`${pad(state, 12)}${pad(sizeId, 9)}${pad(lang, 5)}FAIL ${String(e).slice(0, 100)}`);
        try { await page.screenshot({ path: join(SHOTS, `${key}-fail.png`) }); } catch { /* gone */ }
      }
      await page.close();
    }
  }
  await ctx.close();
}
if (REPORT) {
  await browser.close();
  stopSocial();
  mkdirSync(dirname(JSON_OUT), { recursive: true });
  writeFileSync(JSON_OUT, JSON.stringify({ base: BASE, query: QUERY, date: new Date().toISOString().slice(0, 10), rows }, null, 1) + '\n');
  console.log(`report: ${Object.keys(rows).length} rows, ${fails.length} failed to load; written ${JSON_OUT}`);
  process.exit(0);
}

console.log('gate mode arrives in phase 1; use --report');
await browser.close();
process.exit(2);
