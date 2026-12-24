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
// The -all states (docs/specs/hud-one-v1.md, Phase 0: walk-all,
// walk-menu-all, guide-all, map-guide-all, calendar-all, map-calendar-all)
// load with every flag (ALL_QUERY, not --query) in their own seeded, clocked
// context; walk rows add the column `outside` (targets in no HUD root).
// --zero a,b: after the JSON is written, exit 1 when a row of a listed state
// has small, over, tiny, offscreen or outside entries, fails or is skipped;
// map states are refused (exit 2).
//
// Gate mode (the default, from phase 1): runs the states of --states (default:
// every built state; learn is skipped while src/learn.js does not exist;
// map and map-place measure the page's own targets) with ?hud=2 and exits 1 on any
// failed assertion of spec 6.3 that the state reaches: [1] tap size, [2]
// overlaps, [3] text size and nested dialogs, [4] targets inside the insets,
// [5] coverage, [6] the walker visible, [7] the banner, [8] no key letter on
// touch and the touch run ramp, [9] the centre third, [10] the place chip,
// [11] keys. The walk state injects an objective, a toast and a banner
// through __braga.hud. A state a later phase adds is refused (exit 2).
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
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { standCandidates } from './play3-stand.mjs';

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
// hud-one-v1 (docs/specs/hud-one-v1.md, Phase 0): the all-flags states. Their
// names end in -all; they run in report mode only, load with ALL_QUERY in
// place of --query and count as hud on.
const ALL_QUERY = 'hud=2&learn=1&festas=1&unreviewed=1&social=1&guide=1&socialUrl=ws://localhost:8790';
const ALL_STATES = ['walk-all', 'walk-menu-all', 'guide-all', 'map-guide-all', 'calendar-all', 'map-calendar-all'];
const isAll = (s) => s.endsWith('-all');
const REPORT_STATES = ['map', 'map-place', 'walk', 'walk-menu', 'walk-place', 'talk', 'mission', 'ride', 'game', 'chat', ...ALL_STATES];
const STATES = (arg('states', '') || REPORT_STATES.join(',')).split(',').filter(Boolean);
// --zero a,b (report mode): exit 1 when a row of a listed state has a fault
const ZERO = (arg('zero', '') || '').split(',').filter(Boolean);
// a target outside the HUD roots that G1 allows: the data credit and the labels
const OUTSIDE_EXEMPT = '.attribution, #labels';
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
  if (isAll(state)) {
    const q = `?intro=0&lang=${lang}&${ALL_QUERY}`;
    return state.startsWith('map') ? `${BASE}${q}#place=se-braga&${HASH}` : `${BASE}play${q}#walk&${HASH}`;
  }
  const extra = [QUERY, state === 'chat' ? `social=1&socialUrl=ws://localhost:${SOCIAL_PORT}` : ''].filter(Boolean).join('&');
  const q = `?intro=0&lang=${lang}${extra ? '&' + extra : ''}`;
  if (state === 'map') return `${BASE}${q}#${HASH}`;
  if (state === 'map-place') return `${BASE}${q}#place=se-braga&${HASH}`;
  if (state === 'game') return `${BASE}${q}#game&${HASH}`;
  return `${BASE}play${q}#walk&${HASH}`;
};
const isWalkState = (s) => !s.startsWith('map') && s !== 'game';

// runs in the page: the fault measure of spec 1.1. outside (hud-one-v1 G1,
// walk rows): the targets that sit in none of the HUD roots or a dialog
export const measure = ({ touch, outside: wantOutside, exemptSel = '.attribution, #labels' }) => {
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
  const exempt = (el) => !!el.closest(exemptSel);
  const small = touch ? inter.filter((el) => !exempt(el)).map((el) => ({ el: name(el), ...box(el.getBoundingClientRect()) })).filter((b) => b.w < 44 || b.h < 44) : [];
  const over = [];
  // the top-layer rule (hud-one-v1, Changes to the shell 3): the open menu
  // takes every tap in its box, so a pair with one target inside it is no fault
  const inMenu = (el) => !!el.closest('#hud-menu:popover-open');
  const clipBox = (el) => {
    const r = el.getBoundingClientRect();
    let l = r.left, t = r.top, rt = r.right, b = r.bottom;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (!/(auto|scroll|hidden)/.test(s.overflowX + s.overflowY) || p === document.body || p === document.documentElement) continue;
      const q = p.getBoundingClientRect();
      l = Math.max(l, q.left); t = Math.max(t, q.top); rt = Math.min(rt, q.right); b = Math.min(b, q.bottom);
    }
    return rt - l >= 1 && b - t >= 1 ? { left: l, top: t, right: rt, bottom: b } : null;
  };
  for (let i = 0; i < inter.length; i++) for (let j = i + 1; j < inter.length; j++) {
    const a = inter[i], b = inter[j];
    if (a.contains(b) || b.contains(a) || exempt(a) || exempt(b)) continue;
    if (inMenu(a) !== inMenu(b)) continue;
    // a target a scrolling ancestor clips away (a list row below the sheet's
    // fold) is not on screen: judge the clipped boxes, as the gate's probe does
    const ra = clipBox(a), rb = clipBox(b);
    if (!ra || !rb) continue;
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
  // a target inside a scrolling container is scrolled into view first, as the
  // gate's [4] does (hud-one-v1 Phase 2: the guide's sideways question row);
  // the scroll positions are put back afterwards
  const saved = new Map();
  const scrolledBox = (el) => {
    let sc = false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll)/.test(s.overflowX + s.overflowY) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) {
        if (!saved.has(p)) saved.set(p, [p.scrollLeft, p.scrollTop]);
        sc = true;
      }
    }
    if (sc) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return box(el.getBoundingClientRect());
  };
  const offscreen = inter.filter((el) => !exempt(el)).map((el) => ({ el: name(el), ...scrolledBox(el) })).filter((b) => b.x < 0 || b.y < 0 || b.x + b.w > vw || b.y + b.h > vh);
  for (const [p, [l, t]] of saved) { p.scrollLeft = l; p.scrollTop = t; }
  const outside = wantOutside ? inter.filter((el) => !exempt(el) && !el.closest('#hud, #hud-sheets, #hud-menu, dialog')).map((el) => ({ el: name(el), ...box(el.getBoundingClientRect()) })) : null;
  return {
    vw, vh,
    targets: inter.map((el) => ({ el: name(el), ...box(el.getBoundingClientRect()) })),
    small, over, tiny: tiny.slice(0, 40), offscreen, outside,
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
// hud-one-v1: menu item texts the all-flags states look for
const ASK_GUIDE = { en: 'Ask the guide', pt: 'Perguntar ao guia', ru: 'Спросить гида' };
const IN_CITY = { en: 'In the city', pt: 'Na cidade', ru: 'В городе' };
const MAP = { en: 'Map', pt: 'Mapa', ru: 'Карта' }; // the walk exit label under hud (F16, D1)
const SHOW_ON_MAP ={ en: 'Show on the map', pt: 'Mostrar no mapa', ru: 'Показать на карте' };
const GUIDE_Q = 'O que é isto?';
// the /api/guide stub (the reply shape of api/guide.js), before goto
const stubGuide = (page) => page.route('**/api/guide', (r) => r.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ answer: 'A Sé de Braga é a catedral mais antiga de Portugal.', actions: [{ type: 'fly_to', placeId: 'se-braga', name: 'Sé de Braga', lat: 41.5503, lon: -8.4270 }], sources: [{ title: 'Sé de Braga', url: 'https://example.org/se' }] }),
}));
// a press on a node by script (a report row measures faults, so a node under
// another one must still be reachable)
const pressBy = (page, sel) => page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return false; el.click(); return true; }, sel);
// the HUD menu item with this text; false when the menu does not hold it
async function pressMenuItem(page, text) {
  if (!(await pressBy(page, '#hud .hud-menu-btn'))) return false;
  await page.waitForTimeout(250);
  const hit = await page.evaluate((text) => {
    const b = [...document.querySelectorAll('#hud-menu [role^=menuitem]')].find((x) => x.textContent.trim() === text);
    if (!b) return false;
    b.click();
    return true;
  }, text);
  if (!hit) await page.keyboard.press('Escape');
  return hit;
}
// the Menu opener: #tools-toggle where it shows; on phones (phone-app-v2 stage 1b) it is
// hidden and the brand tile opens the Menu
const menuOpener = async (page) => ((await page.locator('#tools-toggle').isVisible()) ? '#tools-toggle' : (await page.locator('.brand-tile[role=button]').isVisible()) ? '.brand-tile[role=button]' : null);
// a map Menu tool on every size: the Menu opener when the tool is hidden (phones:
// the tools sit in the Menu sheet), then the tool
async function pressMapTool(page, id) {
  if (!(await until(page, (id) => !!document.getElementById(id), id, 15000))) return false;
  // phone-app-v2 stage 1b: a tool the tab bar carries (Today, Walk, Learn, Offline) is pressed there
  const TAB = { 'calendar-toggle': '#ph-today', 'walk-toggle': '#ph-walk', 'caderneta-toggle': '#ph-learn', 'offline-open': '#ph-offline' };
  if (TAB[id] && !(await page.locator(`#${id}`).isVisible()) && (await page.locator(TAB[id]).isVisible())) {
    await pressBy(page, TAB[id]);
    await page.waitForTimeout(400);
    return true;
  }
  const opener = !(await page.locator(`#${id}`).isVisible()) ? await menuOpener(page) : null;
  if (opener) {
    await pressBy(page, opener);
    await page.waitForTimeout(300);
  }
  await pressBy(page, `#${id}`);
  await page.waitForTimeout(400);
  return true;
}
// the stub question, then n answers in the log
async function askGuide(page, n = 1) {
  await page.fill('.guide-input', GUIDE_Q);
  await page.press('.guide-input', 'Enter');
  return until(page, (n) => document.querySelectorAll('.guide-a').length >= n, n, 8000);
}

// put the page in a state; returns false when the state does not exist here
async function enter(page, state, hud, lang = 'en') {
  if (state === 'walk-menu' || state === 'walk-place') {
    if (!hud) return false;
  }
  if (state === 'walk-menu-all') {
    if (!(await pressBy(page, '#hud .hud-menu-btn'))) return false;
    await page.waitForTimeout(300);
  }
  if (state === 'guide-all') {
    if (await page.evaluate(() => !!document.querySelector('.guide-fab'))) await pressBy(page, '.guide-fab');
    else if (!(await pressMenuItem(page, ASK_GUIDE[lang]))) return false;
    await page.waitForTimeout(400);
    if (!(await askGuide(page))) return false;
    await page.waitForTimeout(400);
  }
  if (state === 'calendar-all') {
    if (!(await pressMenuItem(page, IN_CITY[lang]))) return false;
    await page.waitForTimeout(600);
  }
  if (state === 'map-guide-all' || state === 'map-calendar-all') {
    if (!(await until(page, () => !!document.querySelector('.callout.is-open'), null, 8000))) return false;
    await page.waitForTimeout(300);
    if (state === 'map-guide-all') {
      if (!(await pressMapTool(page, 'guide-toggle'))) return false;
      if (!(await askGuide(page))) return false;
    } else {
      if (!(await pressMapTool(page, 'calendar-toggle'))) return false;
      if (!(await until(page, () => !!document.querySelector('.calendar-item'), null, 8000))) return false;
      await pressBy(page, '.calendar-item');
    }
    await page.waitForTimeout(600);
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
async function startSocial(bots = 0) {
  try {
    await fetch(`http://localhost:${SOCIAL_PORT}/health`, { signal: AbortSignal.timeout(1000) });
    return `port ${SOCIAL_PORT} is busy`;
  } catch { /* free */ }
  social = spawn(process.execPath, [join(ROOT, 'scripts/social-dev-server.mjs'), '--port', String(SOCIAL_PORT), ...(bots ? ['--bots', String(bots)] : [])], { stdio: ['ignore', 'pipe', 'pipe'] });
  return await new Promise((res) => {
    const t = setTimeout(() => res('social server did not start in 10 s'), 10000);
    social.stdout.on('data', (d) => { if (/ready/.test(String(d))) { clearTimeout(t); res(null); } });
    social.on('exit', (c) => { clearTimeout(t); res(`social server exited ${c}`); });
  });
}
const stopSocial = () => { if (social && social.exitCode == null) social.kill(); };
process.on('exit', stopSocial);

// ------------------------------------------------------------ run
async function newCtx(browser, sizeId, extra = {}) {
  const v = SIZES[sizeId];
  const ctx = await browser.newContext({
    ...extra,
    viewport: v.viewport, isMobile: !!v.isMobile, hasTouch: !!v.hasTouch, deviceScaleFactor: v.deviceScaleFactor,
    userAgent: v.isMobile ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' : undefined,
    reducedMotion: extra.reducedMotion ?? 'no-preference', timezoneId: 'Europe/Lisbon',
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
// report mode; runs at the end of the file, after every helper exists
async function runReport() {
  if (ZERO.some((s) => s.startsWith('map'))) {
    console.log(`--zero refuses map states (report-only, G8): ${ZERO.filter((s) => s.startsWith('map')).join(', ')}`);
    process.exit(2);
  }
  if (STATES.includes('chat') || STATES.some(isAll)) {
    const err = await startSocial();
    if (err) {
      console.log(`note chat and -all states skipped: ${err}`);
      for (const s of STATES.filter((s) => s === 'chat' || isAll(s))) STATES.splice(STATES.indexOf(s), 1);
    }
  }
  console.log(`${pad('state', 17)}${pad('size', 9)}${pad('lang', 5)}${pad('small', 6)}${pad('over', 6)}${pad('tiny', 6)}${pad('off', 5)}${pad('out', 5)}covered`);
  for (const sizeId of SIZE_IDS) {
    const v = SIZES[sizeId];
    const ctx = await newCtx(browser, sizeId);
    for (const lang of LANGS) {
      for (const state of STATES) {
        const key = `${state}.${sizeId}.${lang}`;
        const on = hudOn || isAll(state);
        if (!on && (state === 'walk-menu' || state === 'walk-place')) {
          rows[key] = { skipped: 'needs ?hud=2' };
          console.log(`${pad(state, 17)}${pad(sizeId, 9)}${pad(lang, 5)}skip (needs ?hud=2)`);
          continue;
        }
        // an -all state opens its own context, seeded and clocked as runFestas does
        let own = null;
        if (isAll(state)) {
          own = await newCtx(browser, sizeId);
          await own.addInitScript((seed) => {
            for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v));
            window.__festasEv = [];
            window.addEventListener('p3d:event', (e) => window.__festasEv.push(e.detail));
          }, FESTAS_SEED);
        }
        const page = await (own || ctx).newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
        try {
          if (own) await page.clock.setFixedTime(new Date(FESTAS_CLOCK['festas-daily']));
          if (state === 'guide-all' || state === 'map-guide-all') await stubGuide(page);
          await page.goto(urlFor(state, lang), { waitUntil: 'load', timeout: 90000 });
          await waitPage(page, state);
          if (!(await enter(page, state, on, lang))) {
            rows[key] = { skipped: on ? 'state not reached' : 'needs ?hud=2' };
            console.log(`${pad(state, 17)}${pad(sizeId, 9)}${pad(lang, 5)}skip (${rows[key].skipped})`);
            await page.close();
            await own?.close();
            continue;
          }
          const m = await page.evaluate(measure, { touch: !!v.hasTouch, outside: !state.startsWith('map'), exemptSel: OUTSIDE_EXEMPT });
          await page.screenshot({ path: join(SHOTS, `${key}.png`) });
          rows[key] = { ...m, errors };
          console.log(`${pad(state, 17)}${pad(sizeId, 9)}${pad(lang, 5)}${pad(m.small.length, 6)}${pad(m.over.length, 6)}${pad(m.tiny.length, 6)}${pad(m.offscreen.length, 5)}${pad(m.outside ? m.outside.length : '-', 5)}${m.covered}%${errors.length ? `  errors ${errors.length}` : ''}`);
        } catch (e) {
          rows[key] = { fail: String(e).slice(0, 200), errors };
          fails.push(key);
          console.log(`${pad(state, 17)}${pad(sizeId, 9)}${pad(lang, 5)}FAIL ${String(e).slice(0, 100)}`);
          try { await page.screenshot({ path: join(SHOTS, `${key}-fail.png`) }); } catch { /* gone */ }
        }
        await page.close();
        await own?.close();
      }
    }
    await ctx.close();
  }
  await browser.close();
  stopSocial();
  mkdirSync(dirname(JSON_OUT), { recursive: true });
  writeFileSync(JSON_OUT, JSON.stringify({ base: BASE, query: QUERY, date: new Date().toISOString().slice(0, 10), rows }, null, 1) + '\n');
  console.log(`report: ${Object.keys(rows).length} rows, ${fails.length} failed to load; written ${JSON_OUT}`);
  if (ZERO.length) {
    const bad = [];
    for (const s of ZERO) for (const sizeId of SIZE_IDS) for (const lang of LANGS) {
      const key = `${s}.${sizeId}.${lang}`;
      const r = rows[key];
      if (!r) { bad.push(`${key}: no row`); continue; }
      if (r.fail) { bad.push(`${key}: fail ${r.fail}`); continue; }
      if (r.skipped) { bad.push(`${key}: skipped (${r.skipped})`); continue; }
      const cols = ['small', 'over', 'tiny', 'offscreen', 'outside'].filter((c) => r[c]?.length);
      if (cols.length) bad.push(`${key}: ${cols.map((c) => `${c} ${JSON.stringify(r[c].map((x) => x.el || `${x.a} × ${x.b}`))}`).join('; ')}`);
    }
    for (const b of bad) console.log(`ZERO ${b}`);
    console.log(bad.length ? `--zero: ${bad.length} rows with a fault` : `--zero: ${ZERO.join(', ')} clean`);
    process.exit(bad.length ? 1 : 0);
  }
  process.exit(0);
}

// ------------------------------------------------------------ gate (6.3)
// Phase 1 states: walk (objective, toast and banner injected), walk-menu,
// walk-place. Later phases add theirs; a state this build does not have
// yet is refused (exit 2) rather than skipped.
// phase 1: walk, walk-menu, walk-place; phase 2: talk, mission, mission-pass,
// ride, chat; phase 3: map, map-place (F5, F6: the page's own targets) and
// game; learn v1 phase 4: learn (&learn=1: badge, Look, the learn sheet, the
// phrase book item, the errand in the mission sheet; skipped with a note
// while src/learn.js does not exist)
// festas (docs/specs/play-mobile-v2.md 6.9): phase 2 festas-off, caderneta,
// map-caderneta. Each runs in its own context (seeded saves, a pinned clock).
// phase 3 festas-find, festas-quiz, festas-stamp, festas-quiet; phase 4
// festas-daily.
// hud-one-v1 Phase 1: festas-find-guide (the festas-find set-up plus guide=1)
const FESTAS_STATES = ['festas-off', 'caderneta', 'map-caderneta', 'festas-find', 'festas-quiz', 'festas-stamp', 'festas-quiet', 'festas-daily', 'festas-find-guide', 'festas-find-learn', 'caderneta-learn', 'mochila', 'map-mochila', 'mochila-nodoc', 'mochila-pets', 'mission-daily'];
// hud-one-v1 Phase 2: guide (walk) and map-guide (map, #place=se-braga), with guide=1;
// Phase 3: walk-menu-learn (learn=1&festas=1&unreviewed=1); Phase 4: calendar
// (walk) and map-calendar (map, #place=se-braga), the date pinned to 2026-11-27
// play-mobile-v3 Phase 1: play3-off (no flag: nothing of play3 loads) and
// dress-natal (?play3=dress on Natal nights). Their own runner, runPlay3,
// builds its URL without hud=2 and without the fixed HASH (gateUrl is not used).
const PLAY3_STATES = ['play3-off', 'dress-natal', 'dress-map', 'postal', 'natal-entry', 'pets-scene'];
const GATE_STATES = ['map', 'map-place', 'walk', 'walk-menu', 'walk-place', 'talk', 'mission', 'mission-pass', 'ride', 'game', 'chat', 'learn', ...FESTAS_STATES, 'guide', 'map-guide', 'walk-menu-learn', 'calendar', 'map-calendar', ...PLAY3_STATES];
// hud-one-v1 gate states: one fixed extra query each (the Phase 0 table)
const STATE_FLAGS = {
  'festas-off': 'rodovia=0',
  'festas-find-guide': 'guide=1',
  guide: 'guide=1',
  'map-guide': 'guide=1',
  'walk-menu-learn': 'learn=1&festas=1&unreviewed=1',
  calendar: 'now=2026-11-27T12:00',
  'map-calendar': 'now=2026-11-27T12:00',
  'festas-find-learn': 'learn=1',
  'caderneta-learn': 'learn=1',
  'mission-daily': '',
  mochila: 'play3=mochila',
  'map-mochila': 'play3=mochila',
  'mochila-nodoc': 'play3=mochila',
  'mochila-pets': 'play3=mochila,pets',
};
const gateUrl = (state, lang) => {
  const festas = FESTAS_STATES.includes(state) && state !== 'festas-off' ? 'festas=1&unreviewed=1' : '';
  const ownParts = STATE_FLAGS[state]?.includes('play3=');
  const withoutParts = !ownParts && (state === 'walk-menu-learn' || FESTAS_STATES.includes(state)) ? 'play3=0' : '';
  const q = ['hud=2', QUERY, withoutParts, state === 'talk' || state === 'game' ? 'report=1' : '', state === 'chat' ? `social=1&socialUrl=ws://localhost:${SOCIAL_PORT}` : '', state === 'learn' ? 'learn=1' : '', festas, STATE_FLAGS[state] || ''].filter(Boolean).join('&');
  if (state === 'map' || state === 'map-caderneta') return `${BASE}?intro=0&lang=${lang}&${q}#${HASH}`;
  if (state === 'map-place' || state === 'map-guide' || state === 'map-calendar' || state === 'map-mochila') return `${BASE}?intro=0&lang=${lang}&${q}#place=se-braga&${HASH}`;
  if (state === 'game') return `${BASE}?intro=0&lang=${lang}&${q}#game&${HASH}`;
  return `${BASE}play?intro=0&lang=${lang}&${q}#walk&${HASH}`;
};
async function runGate() {
  const states = arg('states', '') ? STATES : GATE_STATES;
  const unknown = states.filter((s) => !GATE_STATES.includes(s));
  if (unknown.length) {
    console.log(`gate states not built yet: ${unknown.join(', ')}`);
    process.exit(2);
  }
  if (states.includes('learn') && !existsSync(join(ROOT, 'src/learn.js'))) {
    console.log('note learn skipped: src/learn.js does not exist (spec 6.3)');
    states.splice(states.indexOf('learn'), 1);
  }
  if (states.includes('chat')) {
    const err = await startSocial(3); // Phase 7: three bots, so name tags show
    if (err) { ok(false, `chat: ${err}`); states.splice(states.indexOf('chat'), 1); }
  }
  for (const sizeId of SIZE_IDS) {
    const ctx = await newCtx(browser, sizeId);
    const touch = !!SIZES[sizeId].hasTouch;
    for (const lang of LANGS) {
      for (const state of states) {
        const tag = `${state} ${sizeId} ${lang}`;
        if (FESTAS_STATES.includes(state)) {
          await runFestas(sizeId, lang, state, tag);
          continue;
        }
        if (PLAY3_STATES.includes(state)) {
          await runPlay3(sizeId, lang, state, tag); // returns at once unless the size and language match
          continue;
        }
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
        try {
          if (state === 'guide' || state === 'map-guide') await stubGuide(page);
          await page.goto(gateUrl(state, lang), { waitUntil: 'load', timeout: 90000 });
          const G = { page, tag, sizeId, touch, lang, errors };
          if (!isWalkState(state)) {
            await waitPage(page, state);
            if (state === 'game') await gateGame(G);
            else if (state === 'map-guide') await gateMapGuide(G);
            else if (state === 'map-calendar') await gateMapCalendar(G);
            else await gateMap(G, state);
            ok(errors.length === 0, `${tag}: no page error${errors.length ? ' — ' + errors[0] : ''}`);
            await page.close();
            continue;
          }
          await waitPage(page, ['talk', 'mission', 'mission-pass', 'ride', 'learn'].includes(state) ? 'talk' : 'walk');
          ok(await page.evaluate(() => !!window.__braga.hud && window.__braga.hud.state.mode === 'walk'), `${tag}: the HUD is on, mode walk`);
          ok(await page.evaluate((l) => window.__braga.hud.layout === l, sizeId), `${tag}: layout class ${sizeId}`);
          // the first-walk hint is a toast: let it go so the injected one shows
          await page.evaluate(() => { const h = window.__braga.hud; h.setMode('walk'); });
          if (state === 'walk') await gateWalk(page, tag, sizeId, touch, lang);
          if (state === 'walk-menu' || state === 'walk-menu-learn') await gateMenu(page, tag, sizeId, touch, lang, state);
          if (state === 'walk-place') await gatePlace(page, tag, sizeId, touch, lang);
          if (state === 'talk') await gateTalk(G);
          if (state === 'mission') await gateMission(G);
          if (state === 'mission-pass') await gatePass(G);
          if (state === 'ride') await gateRide(G);
          if (state === 'chat') await gateChat(G);
          if (state === 'learn') await gateLearn(G);
          if (state === 'guide') await gateGuideSheet(G, false);
          if (state === 'calendar') await gateCalendarSheet(G, false);
          ok(errors.length === 0, `${tag}: no page error${errors.length ? ' — ' + errors[0] : ''}`);
        } catch (e) {
          ok(false, `${tag}: ${String(e).slice(0, 160)}`);
          try { await page.screenshot({ path: join(SHOTS, `gate-${state}.${sizeId}.${lang}-fail.png`) }); } catch { /* gone */ }
        }
        await page.close();
      }
    }
    await ctx.close();
  }
}

function ok(cond, msg) {
  if (cond) passed++;
  else fails.push(msg);
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  return !!cond;
}

// runs in the page: what the assertions read
const probe = ({ touch, ins, page = false }) => {
  const vw = innerWidth, vh = innerHeight;
  const vis = (el) => {
    if (!el.isConnected) return false;
    for (let p = el; p && p !== document; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1;
  };
  const box = (r) => ({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) });
  const name = (el) => (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : el.tagName.toLowerCase()) + (el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label').slice(0, 20)}]` : '') + (el.textContent?.trim() ? ` "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 20)}"` : '');
  // map mode (phase 3): the page's own targets count too (assertions 1-4)
  const roots = (page ? [document.body] : ['#hud', '#hud-sheets', '#hud-menu'].map((s) => document.querySelector(s))).filter(Boolean);
  const SEL = 'button, a[href], [role=button], [role=menuitem], [role=menuitemcheckbox], [role=tab], input, select, textarea';
  // a node moved wholly off screen on purpose (the list sheet behind a docked
  // place card) is no target
  const onScreen = (el) => { const r = el.getBoundingClientRect(); return r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh; };
  const targets = [...new Set(roots.flatMap((r) => [...r.querySelectorAll(SEL)]))].filter((el) => vis(el) && (!page || onScreen(el)) && getComputedStyle(el).pointerEvents !== 'none' && !el.closest('.attribution, #labels') && (el.tagName !== 'INPUT' || el.type !== 'hidden'));
  // the part of a box its scrolling ancestors show (null: scrolled out of view)
  const scrollers = (el) => {
    const out = [];
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll|hidden)/.test(s.overflowX + s.overflowY)) out.push(p);
    }
    return out;
  };
  const clip = (el) => {
    let r = el.getBoundingClientRect();
    let x = r.left, y = r.top, rr = r.right, bb = r.bottom;
    for (const p of scrollers(el)) {
      const q = p.getBoundingClientRect();
      x = Math.max(x, q.left); y = Math.max(y, q.top); rr = Math.min(rr, q.right); bb = Math.min(bb, q.bottom);
    }
    return rr - x >= 1 && bb - y >= 1 ? { x: Math.round(x), y: Math.round(y), r: Math.round(rr), b: Math.round(bb) } : null;
  };
  const tb = targets.map((el) => ({ el: name(el), ...box(el.getBoundingClientRect()), shown: clip(el) }));
  const small = touch ? tb.filter((b) => b.w < 44 || b.h < 44) : [];
  const over = [];
  // the top-layer rule (hud-one-v1, Changes to the shell 3)
  const inMenu = (el) => !!el.closest('#hud-menu:popover-open');
  for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
    if (targets[i].contains(targets[j]) || targets[j].contains(targets[i])) continue;
    if (inMenu(targets[i]) !== inMenu(targets[j])) continue;
    const a = tb[i].shown, b = tb[j].shown;
    if (!a || !b) continue;
    const ix = Math.min(a.r, b.r) - Math.max(a.x, b.x), iy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
    if (ix > 4 && iy > 4) over.push(`${tb[i].el} × ${tb[j].el}`);
  }
  // assertion 4: a target in a scrolling container is scrolled into view
  // first; the scroll positions are put back afterwards
  const saved = new Map();
  const off = [];
  targets.forEach((el, i) => {
    const sc = scrollers(el).filter((p) => p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1);
    let b = tb[i];
    if (sc.length) {
      for (const p of sc) if (!saved.has(p)) saved.set(p, [p.scrollLeft, p.scrollTop]);
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      b = { el: tb[i].el, ...box(el.getBoundingClientRect()) };
      // map mode: a node a container moved wholly off screen on purpose is no target
      if (page && !onScreen(el)) return;
    }
    if (b.x < ins.l - 1 || b.y < ins.t - 1 || b.r > vw - ins.r + 1 || b.b > vh - ins.b + 1) off.push(`${b.el} ${b.x},${b.y},${b.w}x${b.h}`);
  });
  for (const [p, [l, t]] of saved) { p.scrollLeft = l; p.scrollTop = t; }
  // text
  const tiny = [];
  const smallBody = [];
  const textRoots = [...roots, document.querySelector('.hud-banner')].filter(Boolean);
  for (const r of textRoots) {
    const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement;
      if (!n.textContent.trim() || !el || el.closest('#labels, .attribution, script, style, noscript, template') || !vis(el) || (page && (!onScreen(el) || !clip(el)))) continue;
      // an icon's glyph (text in an aria-hidden svg: the compass letter) is
      // no text; the phase 0 measure skipped it too
      if (el.closest('svg[aria-hidden="true"]')) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 12) tiny.push(`${name(el)} ${fs}px`);
      if (el.closest('.hud-sheet-body') && fs < 14) smallBody.push(`${name(el)} ${fs}px`);
    }
  }
  const nested = [...document.querySelectorAll('[role=dialog] [role=dialog]')].length;
  // keys on touch (assertion 8)
  const hudText = roots.filter((r) => r.id === 'hud').map((r) => [...r.querySelectorAll('*')].filter((el) => vis(el) && [...el.childNodes].some((c) => c.nodeType === 3 && /\b[A-Z] · /.test(c.textContent))).map(name)).flat();
  const kbd = roots.flatMap((r) => [...r.querySelectorAll('kbd')]).filter(vis).length;
  // opaque boxes of #hud (assertion 5, 9): alpha >= 0.5, plus the stick
  const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 0; const p = m[1].split(',').map(Number); return p.length > 3 ? p[3] : 1; };
  const hud = document.querySelector('#hud');
  const opaque = [...hud.querySelectorAll('*')].filter((el) => vis(el) && (alpha(getComputedStyle(el).backgroundColor) >= 0.5 || el.classList.contains('walk-stick'))).map((el) => ({ el: name(el), ...box(el.getBoundingClientRect()) }));
  const sheet = document.querySelector('.hud-sheet');
  const sheetBox = sheet && vis(sheet) ? box(sheet.getBoundingClientRect()) : null;
  // 1 px cells: the union of the boxes, as the box sums of spec 6.3 [5] count
  // it (5 px cells rounded each box outward and added up to 1 % on phones)
  const cell = 1, cols = Math.ceil(vw / cell), rows = Math.ceil(vh / cell);
  const cover = (boxes) => {
    const g = new Uint8Array(cols * rows);
    for (const r of boxes) for (let y = Math.max(0, Math.floor(r.y / cell)); y < Math.min(rows, Math.ceil(r.b / cell)); y++) for (let x = Math.max(0, Math.floor(r.x / cell)); x < Math.min(cols, Math.ceil(r.r / cell)); x++) g[y * cols + x] = 1;
    return Math.round((g.reduce((a, b) => a + b, 0) / g.length) * 1000) / 10;
  };
  const covered = cover(sheetBox ? [...opaque, sheetBox] : opaque);
  const cx0 = vw * 0.33, cx1 = vw * 0.67, cy0 = vh * 0.33, cy1 = vh * 0.67;
  const centre = opaque.filter((b) => b.x < cx1 && b.r > cx0 && b.y < cy1 && b.b > cy0).map((b) => b.el);
  // the walker (assertion 6)
  const walking = !!window.__braga.walk?.active;
  const p = walking ? window.__braga.walk.screenPoint() : null;
  const under = !walking ? [] : p ?[...opaque, ...(sheetBox ? [{ el: 'sheet', ...sheetBox }] : [])].filter((b) => p.x >= b.x && p.x <= b.r && p.y >= b.y && p.y <= b.b).map((b) => b.el) : ['no screen point'];
  // the banner (assertion 7)
  const ban = document.querySelector('.hud-banner');
  const banBox = ban && vis(ban) ? box(ban.getBoundingClientRect()) : null;
  const meets = [];
  if (banBox) {
    for (const s of ['tc', 'tr', 'rc', 'br', 'bl', 'bc']) {
      const el = hud.querySelector(`[data-slot=${s}]`);
      for (const c of [el, ...el.children]) {
        if (!vis(c)) continue;
        const r = box(c.getBoundingClientRect());
        if (r.x < banBox.r && r.r > banBox.x && r.y < banBox.b && r.b > banBox.y) { meets.push(s); break; }
      }
    }
    if (sheetBox && sheetBox.x < banBox.r && sheetBox.r > banBox.x && sheetBox.y < banBox.b && sheetBox.b > banBox.y) meets.push('sheet');
  }
  return { tb, small, over, off, tiny, smallBody, nested, hudText, kbd, covered, centre, under, point: p, banBox, meets, sheetBox, opaque };
};

const LIMIT = { 'phone-p': 21, 'phone-l': 20, tablet: 10, desktop: 5 };
const LIMIT_SOCIAL = { 'phone-p': 24, 'phone-l': 23, tablet: 10, desktop: 5 };
async function common(page, tag, sizeId, touch, label, opts = {}) {
  const r = await page.evaluate(probe, { touch, ins: INSETS[sizeId], page: !!opts.page });
  ok(r.small.length === 0, `${tag}${label}: [1] targets 44x44 or more${r.small.length ? ' — ' + r.small.map((b) => `${b.el} ${b.w}x${b.h}`).join('; ') : ''}`);
  ok(r.over.length === 0, `${tag}${label}: [2] no overlapping targets${r.over.length ? ' — ' + r.over.join('; ') : ''}`);
  ok(r.tiny.length === 0 && r.smallBody.length === 0 && r.nested === 0, `${tag}${label}: [3] text 12 px+, sheet body 14 px+, no nested dialog${r.tiny.length + r.smallBody.length ? ' — ' + [...r.tiny, ...r.smallBody].join('; ') : ''}${r.nested ? ` — ${r.nested} nested` : ''}`);
  ok(r.off.length === 0, `${tag}${label}: [4] targets inside the viewport minus insets${r.off.length ? ' — ' + r.off.join('; ') : ''}`);
  if (touch && !opts.page) ok(r.hudText.length === 0 && r.kbd === 0, `${tag}${label}: [8] no key letter on touch${r.hudText.length ? ' — ' + r.hudText.join('; ') : ''}`);
  return r;
}
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

async function gateWalk(page, tag, sizeId, touch, lang) {
  await page.evaluate((lang) => {
    const h = window.__braga.hud;
    const text = { en: 'Take the cake to Dona Rosa · 120 m · 1:40', pt: 'Leva o bolo à Dona Rosa · 120 m · 1:40', ru: 'Отнеси торт доне Розе · 120 м · 1:40' }[lang];
    h.objective.set({ id: 'check', kind: 'mission', text });
    h.say({ en: 'A toast line for the check', pt: 'Uma linha de aviso para o teste', ru: 'Строка уведомления для проверки' }[lang], { ms: 60000 });
  }, lang);
  await page.waitForTimeout(400);
  const r = await common(page, tag, sizeId, touch, '');
  ok(r.covered <= LIMIT[sizeId], `${tag}: [5] coverage ${r.covered} % ≤ ${LIMIT[sizeId]} %`);
  ok(r.under.length === 0, `${tag}: [6] the walker (${r.point?.x},${r.point?.y}) is under no panel${r.under.length ? ' — ' + r.under.join('; ') : ''}`);
  ok(r.centre.length === 0, `${tag}: [9] no opaque HUD element in the centre third${r.centre.length ? ' — ' + r.centre.join('; ') : ''}`);
  const exit = await page.evaluate(() => document.querySelector('#hud .walk-exit')?.textContent.trim() ?? null);
  ok(exit === MAP[lang], `${tag}: [F16] the walk exit reads "${MAP[lang]}" (${exit})`);
  await shot(page, `walk.${sizeId}.${lang}`);
  // banner (assertion 7)
  await page.evaluate((lang) => window.__braga.hud.banner({ en: 'Mission accepted', pt: 'Missão aceite', ru: 'Задание принято' }[lang], { en: 'The cake for Dona Rosa', pt: 'O bolo da Dona Rosa', ru: 'Торт для доны Розы' }[lang], { s: 30 }), lang);
  await page.waitForTimeout(400);
  const b = await page.evaluate(probe, { touch, ins: INSETS[sizeId] });
  ok(!!b.banBox && b.meets.length === 0, `${tag}: [7] the banner meets no slot${b.meets.length ? ' — ' + b.meets.join(', ') : ''}${b.banBox ? '' : ' — no banner'}`);
  await shot(page, `walk-banner.${sizeId}.${lang}`);
  // a sheet ends the banner and its text goes to the toast (assertion 7)
  const s = await page.evaluate(() => {
    const h = window.__braga.hud;
    const el = document.createElement('div');
    el.innerHTML = '<p>check</p><button type="button">ok</button>';
    document.body.appendChild(el);
    h.open('place', el, { title: 'check' });
    const st = h.state;
    h.close('place');
    el.remove();
    return st;
  });
  ok(s.banner === null && /·/.test(s.toast || ''), `${tag}: [7] opening a sheet ends the banner; the toast holds "${s.toast}"`);
  // Phase 7 addition: a different sheet opens at the top of the shared body;
  // a same-id redraw keeps its place
  const sc = await page.evaluate(() => {
    const h = window.__braga.hud;
    const body = document.querySelector('#hud-sheets .hud-sheet-body');
    const tall = () => { const el = document.createElement('div'); el.style.height = '1600px'; el.innerHTML = '<button type="button">ok</button>'; document.body.appendChild(el); return el; };
    const a = tall(), b = tall(), c = tall();
    h.open('scroll-a', a, { title: 'check', height: 'full', focus: false });
    body.scrollTop = 120;
    const set = body.scrollTop;
    h.open('scroll-a', b, { title: 'check', height: 'full', focus: false });
    const same = body.scrollTop;
    h.open('scroll-b', c, { title: 'check', height: 'full', focus: false });
    const other = body.scrollTop;
    h.close('scroll-b');
    for (const el of [a, b, c]) el.remove();
    return { set, same, other };
  });
  ok(sc.set > 0 && sc.same === sc.set && sc.other === 0, `${tag}: a different sheet resets the body scrollTop; a same-id redraw keeps it (${JSON.stringify(sc)})`);
  if (touch && lang === 'en') await runRamp(page, tag);
  if (lang === 'en') {
    // Escape with no sheet and no menu still ends the walk (3.9)
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => !window.__braga.walk.active && window.__braga.hud.state.mode === 'map'), `${tag}: [11] Escape with nothing open ends the walk; mode map`);
  }
}

// hud-one-v1 Phase 3: the walk menu per flag set, as the sequence of its
// children (note, group titles by group key, items by data-menu-id)
const MENU_NOTE = { en: 'Preview: some texts are not reviewed', pt: 'Pré-visualização: alguns textos não estão revistos', ru: 'Предпросмотр: часть текстов не проверена' };
const GROUP_TITLE = { play: { en: 'Play', pt: 'Jogar', ru: 'Играть' }, city: { en: 'City', pt: 'Cidade', ru: 'Город' }, settings: { en: 'Settings', pt: 'Definições', ru: 'Настройки' } };
// Phase 4: "In the city" (city 10) joins both, with no flag (the calendar
// mounts when data/calendar.json has entries)
const MENU_GROUPS_OF = {
  'walk-menu': [['play', ['games', 'mochila', 'heroes', 'rides','caderneta', 'learn-book']], ['city', ['calendar']], ['settings', ['hand', 'offline']]],
  'walk-menu-learn': [['play', ['games', 'heroes', 'rides','caderneta', 'learn-book']], ['city', ['calendar']], ['settings', ['hand', 'offline']]],
};
const menuSeq = (state, lang) => {
  const groups = MENU_GROUPS_OF[state];
  const seq = [`note:${MENU_NOTE[lang]}`];
  for (const [g, ids] of groups) {
    if (groups.length > 1) seq.push(`title:${GROUP_TITLE[g][lang]}`);
    for (const id of ids) seq.push(`item:${id}`);
  }
  return seq;
};
async function gateMenu(page, tag, sizeId, touch, lang, state = 'walk-menu') {
  ok(await until(page, () => !!window.__braga.learn && !!window.__braga.caderneta, null, 30000), `${tag}: learn and the Caderneta are up`);
  if (state === 'walk-menu') ok(await until(page, () => !!window.__braga.play3?.mochila, null, 30000), `${tag}: the Mochila is up`);
  await page.waitForTimeout(300);
  ok(await until(page, () => !!document.getElementById('calendar-toggle'), null, 30000), `${tag}: the calendar is mounted (its tool and menu item)`);
  await page.click('.hud-menu-btn');
  await page.waitForTimeout(250);
  const st = await page.evaluate(() => ({ open: window.__braga.hud.state.menuOpen, items: [...document.querySelectorAll('#hud-menu [role^=menuitem]')].map((b) => [b.getAttribute('role'), b.textContent, b.getAttribute('aria-checked')]), focus: document.activeElement?.closest('#hud-menu') != null }));
  ok(st.open && st.items.length >= 1 && st.focus, `${tag}: the menu opens with the first item focused (${st.items.map((i) => i[1]).join(', ')})`);
  ok(!st.items.some((i) => /Report|Fix the map|Corrigir|Исправить/.test(i[1])), `${tag}: no Report item without ?report=1`);
  ok(st.items.some((i) => i[0] === 'menuitemcheckbox' && i[2] === 'false'), `${tag}: Left-handed is a menuitemcheckbox, off`);
  // groups, titles (only with two or more groups) and the one note
  const m = await page.evaluate(() => {
    const menu = document.getElementById('hud-menu');
    const seq = [...menu.children].map((n) => (n.classList.contains('hud-menu-note') ? `note:${n.textContent}` : n.classList.contains('hud-menu-group') ? `title:${n.textContent}` : n.dataset.menuId ? `item:${n.dataset.menuId}` : `other:${n.tagName}`));
    const tr = document.querySelector('#hud [data-slot=tr]').getBoundingClientRect();
    const items = [...menu.querySelectorAll('[role^=menuitem]')].map((b) => b.getBoundingClientRect());
    return { seq, notes: menu.querySelectorAll('.hud-menu-note').length, trW: Math.round(tr.width), minH: Math.min(...items.map((r) => r.height)), minW: Math.min(...items.map((r) => r.width)) };
  });
  const want = menuSeq(state, lang);
  ok(JSON.stringify(m.seq) === JSON.stringify(want), `${tag}: [F5] menu groups and items ${JSON.stringify(m.seq)}${JSON.stringify(m.seq) === JSON.stringify(want) ? '' : ' — want ' + JSON.stringify(want)}`);
  ok(m.notes === 1, `${tag}: [F8] ${m.notes} .hud-menu-note`);
  ok(m.trW <= 104, `${tag}: [F8] the tr box is ${m.trW} px wide (≤ 104)`);
  if (touch) ok(m.minH >= 44 && m.minW >= 44, `${tag}: [1] menu items ${m.minW}x${m.minH} px or more (≥ 44)`);
  // F14: the menu box stays inside the viewport; the last item is reachable by scroll
  const fit = await page.evaluate(() => {
    const menu = document.getElementById('hud-menu');
    const r = menu.getBoundingClientRect();
    const keep = menu.scrollTop;
    menu.scrollTop = menu.scrollHeight;
    const items = menu.querySelectorAll('[role^=menuitem]');
    const last = items[items.length - 1].getBoundingClientRect();
    const r2 = menu.getBoundingClientRect();
    menu.scrollTop = keep;
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, lastIn: last.top >= r2.top - 1 && last.bottom <= r2.bottom + 1 && last.bottom <= innerHeight + 1, oy: getComputedStyle(menu).overflowY };
  });
  ok(fit.top >= 0 && fit.bottom <= fit.vh + 1 && fit.lastIn && fit.oy === 'auto', `${tag}: [F14] the menu ${fit.top}..${fit.bottom} lies inside the viewport (${fit.vh}); the last item is reachable by scroll (${fit.lastIn}, overflow-y ${fit.oy})`);
  // the top-layer rule: a HUD target under the open menu cannot take a tap
  const occ = await page.evaluate(() => {
    const menu = document.getElementById('hud-menu');
    const mr = menu.getBoundingClientRect();
    const SEL = 'button, a[href], [role=button], input, select, textarea';
    const vis = (el) => { for (let p = el; p && p !== document; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; } const r = el.getBoundingClientRect(); return r.width >= 1 && r.height >= 1; };
    const bad = [];
    let n = 0;
    for (const root of ['#hud', '#hud-sheets'].map((s) => document.querySelector(s)).filter(Boolean)) for (const el of root.querySelectorAll(SEL)) {
      if (!vis(el) || getComputedStyle(el).pointerEvents === 'none') continue;
      const r = el.getBoundingClientRect();
      const x0 = Math.max(r.left, mr.left), x1 = Math.min(r.right, mr.right), y0 = Math.max(r.top, mr.top), y1 = Math.min(r.bottom, mr.bottom);
      if (x1 - x0 <= 4 || y1 - y0 <= 4) continue;
      n++;
      const hit = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
      if (!hit?.closest('#hud-menu')) bad.push(`${el.className || el.tagName} → ${hit ? hit.className || hit.tagName : 'null'}`);
    }
    return { n, bad };
  });
  ok(occ.bad.length === 0, `${tag}: [F14] the open menu takes the tap over ${occ.n} HUD target(s) under it${occ.bad.length ? ' — ' + occ.bad.join('; ') : ''}`);
  await common(page, tag, sizeId, touch, ' (menu open)');
  await shot(page, `${state}.${sizeId}.${lang}`);
  // Escape closes the menu; the walk goes on (assertion 11)
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => !window.__braga.hud.state.menuOpen && window.__braga.walk.active && document.activeElement?.classList.contains('hud-menu-btn')), `${tag}: [11] Escape closes the menu, focus back on "⋯", walk.active stays true`);
  if (lang !== 'en' || state !== 'walk-menu') return;
  // Left-handed mirrors bl and br and is saved
  await page.click('.hud-menu-btn');
  await page.click('#hud-menu [role=menuitemcheckbox]');
  await page.waitForTimeout(200);
  const left = await page.evaluate(() => {
    const st = window.__braga.hud.state;
    const exit = document.querySelector('#hud .walk-view').getBoundingClientRect();
    return { hand: st.hand, saved: JSON.parse(st.saved || 'null'), x: exit.left, w: exit.width, vw: innerWidth, attr: document.querySelector('#hud').dataset.hand };
  });
  // a desktop with a mouse only shows no br (3.2): then only the flag and the save
  ok(left.hand === 'left' && left.attr === 'left' && left.saved?.hand === 'left' && (left.w === 0 || left.x < left.vw / 2), `${tag}: Left-handed ${left.w ? 'moves br to the left' : 'is set (no br on a mouse-only desktop)'} and saves braga-hud-v1`);
  await shot(page, `walk-menu-left.${sizeId}.${lang}`);
  await page.click('.hud-menu-btn');
  await page.click('#hud-menu [role=menuitemcheckbox]');
  // a press outside closes it
  await page.click('.hud-menu-btn');
  await page.mouse.click(5, Math.round(SIZES[sizeId].viewport.height / 2));
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => !window.__braga.hud.state.menuOpen), `${tag}: a press outside closes the menu`);
}

// stand near the cathedral until a place is within reach
async function reachPlace(page) {
  return page.evaluate(async () => {
    const B = window.__braga;
    const M = Math.hypot(...(() => { const a = B.project(41.55, -8.427), b = B.project(41.55 + 1 / 111320, -8.427); return [a.x - b.x, a.z - b.z]; })());
    const c = B.project(41.54998, -8.42715);
    for (const [dx, dz] of [[-22, 0], [0, 22], [22, 0], [0, -22], [-30, 10], [30, -10]]) {
      const f = B.walk.freeNear(c.x + dx * M, c.z + dz * M, 6);
      if (!f || !B.walk.teleport(f.x, f.z)) continue;
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 100));
        if (B.walk.state.near != null) return true;
      }
    }
    return false;
  });
}

async function gatePlace(page, tag, sizeId, touch, lang) {
  ok(await reachPlace(page), `${tag}: a place is within reach`);
  await page.waitForTimeout(400);
  const chip = await page.evaluate(() => document.querySelector('#hud .walk-place')?.textContent || '');
  ok(/^ⓘ /.test(chip), `${tag}: the place chip reads "${chip}"`);
  const r0 = await common(page, tag, sizeId, touch, ' (chip)');
  ok(r0.covered <= LIMIT[sizeId], `${tag}: [5] coverage with the chip ${r0.covered} % ≤ ${LIMIT[sizeId]} %`);
  await page.click('#hud .walk-place');
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, height: window.__braga.hud.state.height, active: window.__braga.walk.active, title: document.querySelector('.hud-sheet-title')?.textContent }));
  ok(st.open === 'place' && st.active, `${tag}: [10] the chip opens the place sheet "${st.title}"; walk.active stays true`);
  const heights = sizeId === 'phone-p' ? ['peek', 'full'] : ['panel'];
  for (const h of heights) {
    if (h === 'full') {
      // the drag handle snaps up
      await page.evaluate(() => {
        const el = document.querySelector('.hud-sheet-handle');
        const r = el.getBoundingClientRect();
        const at = (y) => ({ pointerId: 9, clientX: r.left + r.width / 2, clientY: y, bubbles: true });
        el.dispatchEvent(new PointerEvent('pointerdown', at(r.top + 5)));
        el.dispatchEvent(new PointerEvent('pointerup', at(r.top - 80)));
      });
      await page.waitForTimeout(500);
      ok(await page.evaluate(() => window.__braga.hud.state.height === 'full'), `${tag}: the handle snaps to full`);
    }
    await page.waitForTimeout(400); // the view inset eases in 200 ms
    const r = await common(page, tag, sizeId, touch, ` (sheet ${h})`);
    if (h !== 'full') {
      if (sizeId === 'phone-p' || sizeId === 'phone-l') ok(r.covered <= 45, `${tag}: [5] coverage with the sheet ${r.covered} % ≤ 45 %`);
      ok(r.under.length === 0, `${tag}: [6] the walker (${r.point?.x},${r.point?.y}) stays visible with the sheet ${h}${r.under.length ? ' — under ' + r.under.join('; ') : ''}`);
    }
    await shot(page, `walk-place-${h}.${sizeId}.${lang}`);
  }
  if (lang === 'en') {
    // W moves the walker with the sheet open (assertion 11), at peek
    if (sizeId === 'phone-p') {
      await page.evaluate(() => {
        const el = document.querySelector('.hud-sheet-handle');
        const r = el.getBoundingClientRect();
        const at = (y) => ({ pointerId: 9, clientX: r.left + r.width / 2, clientY: y, bubbles: true });
        el.dispatchEvent(new PointerEvent('pointerdown', at(r.top + 5)));
        el.dispatchEvent(new PointerEvent('pointerup', at(r.top + 90)));
      });
      await page.waitForTimeout(300);
    }
    const free = await findFree(page);
    if (free) await page.evaluate((f) => window.__braga.walk.turn(f.yaw), free);
    await page.evaluate(() => document.activeElement?.blur());
    const w0 = await page.evaluate(() => window.__braga.walk.state.walkedM);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1200);
    await page.keyboard.up('KeyW');
    const w1 = await page.evaluate(() => ({ m: window.__braga.walk.state.walkedM, open: window.__braga.hud.state.openId, h: window.__braga.hud.state.height }));
    ok(w1.m > w0 + 0.3 && w1.open === 'place', `${tag}: [11] W moves the walker with the sheet open at ${w1.h} (${(w1.m - w0).toFixed(1)} m)`);
    // Escape closes the sheet, the walk goes on; a second Escape ends it
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    const esc = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, active: window.__braga.walk.active, view: !!window.__braga.camera.view?.enabled }));
    ok(esc.open === null && esc.active && !esc.view, `${tag}: [11] Escape closes the sheet; walk.active stays true; the view offset clears (${JSON.stringify(esc)})`);
    // "Show on the map" ends the walk and opens the card (assertion 10)
    await page.click('#hud .walk-place');
    await page.waitForTimeout(300);
    await page.click('.walk-place-map');
    await page.waitForTimeout(1500);
    const end = await page.evaluate(() => ({ active: window.__braga.walk.active, place: /place=/.test(location.hash), mode: window.__braga.hud.state.mode, open: window.__braga.hud.state.openId }));
    ok(!end.active && end.place && end.mode === 'map' && end.open === null, `${tag}: [10] "Show on the map" ends the walk and opens the map card (${end.place ? 'place in the link' : 'no place'})`);
  }
}

// assertion 8: the touch run ramp, read as speed
async function runRamp(page, tag) {
  const setup = await findFree(page);
  ok(!!setup, `${tag}: [8] a heading with 7 m free ahead`);
  if (!setup) return;
  await ramp(page, tag, setup);
}
// a heading from the walker with 7 m free ahead: { yaw, x, z } or null
function findFree(page) {
  return page.evaluate(() => {
    const B = window.__braga;
    const a = B.project(41.55, -8.427), b = B.project(41.55 + 1 / 111320, -8.427);
    const M = Math.hypot(a.x - b.x, a.z - b.z);
    const start = B.walk.position;
    for (let k = 0; k < 16; k++) {
      const yaw = (k / 16) * Math.PI * 2;
      const fx = Math.sin(yaw), fz = -Math.cos(yaw);
      let clear = true;
      for (let d = 0.5; d <= 7.5 && clear; d += 0.5) clear = B.walk.free(start.x + fx * d * M, start.z + fz * d * M);
      if (clear) return { yaw, x: start.x, z: start.z };
    }
    return null;
  });
}
async function ramp(page, tag, setup) {
  const speeds = [];
  // "at the ring" is 0.99 of it: a pixel rounding must not put it past
  for (const f of [0.5, 0.99, 1.5]) {
    const v = await page.evaluate(async ({ setup, f }) => {
      const B = window.__braga;
      B.walk.teleport(setup.x, setup.z);
      B.walk.turn(setup.yaw);
      const el = document.querySelector('#hud .walk-stick');
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const ring = Math.min(r.width, r.height) * 0.34;
      const ev = (type, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 41, pointerType: 'touch', clientX: cx, clientY: y, bubbles: true, cancelable: true }));
      ev('pointerdown', cy);
      ev('pointermove', cy - ring * f);
      await new Promise((res) => setTimeout(res, 1500));
      const s = B.walk.state;
      const gold = el.classList.contains('is-run');
      ev('pointerup', cy - ring * f);
      await new Promise((res) => setTimeout(res, 300));
      return { speed: s.speedM, run: s.runZone, gold };
    }, { setup, f });
    speeds.push(v);
  }
  ok(Math.abs(speeds[0].speed - 0.7) <= 0.1, `${tag}: [8] half the ring walks at ${speeds[0].speed} m/s (0.7 ± 0.1)`);
  ok(Math.abs(speeds[1].speed - 1.4) <= 0.1 && !speeds[1].run, `${tag}: [8] the ring walks at ${speeds[1].speed} m/s (1.4 ± 0.1)`);
  ok(speeds[2].speed >= 0.8 * 4.2 && speeds[2].run && speeds[2].gold && !speeds[1].gold, `${tag}: [8] 1.5 radii runs at ${speeds[2].speed} m/s (≥ 3.36), border gold: ${speeds[2].gold}`);
}

// ------------------------------------------------------------ phase 2 states
async function until(page, fn, a = null, ms = 5000) {
  try {
    await page.waitForFunction(fn, a, { timeout: ms, polling: 50 });
    return true;
  } catch {
    return false;
  }
}
const hudSt = (page) => page.evaluate(() => window.__braga.hud.state);
// a tap on touch sizes, a mouse click elsewhere
async function tapSel(G, sel) {
  if (sel.startsWith('#hud-menu ')) await G.page.locator(sel).first().scrollIntoViewIfNeeded({ timeout: 5000 });
  const b = await G.page.locator(sel).first().boundingBox();
  if (!b) throw new Error(`${sel} is not on screen`);
  if (G.touch) await G.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  else await G.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await G.page.waitForTimeout(250);
}
// the phone Menu sheet (#tools-toggle): wait out its 0.28 s slide-in, so a
// tap on a tool reads the tool's final box (a tap mid-slide missed it)
async function openToolsSheet(G) {
  await tapSel(G, (await menuOpener(G.page)) || '#tools-toggle');
  await until(G.page, () => !!document.querySelector('.tools-sheet.is-open'), null, 2000);
  await G.page.waitForTimeout(350);
}
// the context button on touch; its key on a fine pointer
async function pressAction(G, kbd) {
  if (G.touch) await tapSel(G, '#hud .hud-act');
  else {
    await G.page.evaluate(() => document.activeElement?.blur());
    await G.page.keyboard.press('Key' + kbd);
    await G.page.waitForTimeout(250);
  }
}
// the phone-p drag handle: up to full, down to peek
function snap(page, up) {
  return page.evaluate((up) => {
    const el = document.querySelector('.hud-sheet-handle');
    const r = el.getBoundingClientRect();
    const at = (y) => ({ pointerId: 9, clientX: r.left + r.width / 2, clientY: y, bubbles: true });
    el.dispatchEvent(new PointerEvent('pointerdown', at(r.top + 5)));
    el.dispatchEvent(new PointerEvent('pointerup', at(up ? r.top - 80 : r.top + 90)));
  }, up);
}
// the open sheet at each height: phone-p peek and full, a side panel elsewhere
async function sheetPass(G, name) {
  const { page, tag, sizeId, touch, lang } = G;
  const first = (await hudSt(page)).height;
  const heights = sizeId === 'phone-p' ? [first, first === 'full' ? 'peek' : 'full'] : ['panel'];
  for (const h of heights) {
    if (sizeId === 'phone-p' && h !== first) {
      await snap(page, h === 'full');
      await page.waitForTimeout(450);
      ok((await hudSt(page)).height === h, `${tag}: the handle snaps to ${h}`);
    } else await page.waitForTimeout(400);
    const r = await common(page, tag, sizeId, touch, ` (${name} sheet ${h})`);
    if (h !== 'full') {
      if (sizeId === 'phone-p' || sizeId === 'phone-l') ok(r.covered <= 45, `${tag}: [5] coverage with the ${name} sheet ${h} ${r.covered} % ≤ 45 %`);
      ok(r.under.length === 0, `${tag}: [6] the walker (${r.point?.x},${r.point?.y}) stays visible with the ${name} sheet ${h}${r.under.length ? ' — under ' + r.under.join('; ') : ''}`);
    }
    await shot(page, `${name}-${h}.${sizeId}.${lang}`);
  }
  if (heights.length > 1) {
    await snap(page, first === 'full');
    await page.waitForTimeout(300);
  }
}
// no sheet: assertions 1-4, 5 (coverage), 6 (the walker) and 9 (centre third)
async function noSheet(G, name, limit = LIMIT) {
  const { page, tag, sizeId, touch, lang } = G;
  const r = await common(page, tag, sizeId, touch, ` (${name})`);
  ok(r.covered <= limit[sizeId], `${tag}: [5] coverage ${r.covered} % ≤ ${limit[sizeId]} %`);
  ok(r.under.length === 0, `${tag}: [6] the walker (${r.point?.x},${r.point?.y}) is under no panel${r.under.length ? ' — ' + r.under.join('; ') : ''}`);
  ok(r.centre.length === 0, `${tag}: [9] no opaque HUD element in the centre third${r.centre.length ? ' — ' + r.centre.join('; ') : ''}`);
  await shot(page, `${name}.${sizeId}.${lang}`);
  return r;
}
// stand m metres from a mission person, facing them
function standNear(page, id, m = 2.5) {
  return page.evaluate(({ id, m }) => {
    const B = window.__braga;
    const a = B.project(41.55, -8.427), b = B.project(41.55 + 1 / 111320, -8.427);
    const M = Math.hypot(a.x - b.x, a.z - b.z);
    const p = B.missions.state.people.find((q) => q.id === id);
    if (!p) return false;
    for (const r of [m, m - 0.8, m + 0.8]) for (let k = 0; k < 16; k++) {
      const x = p.x + Math.cos((k / 16) * Math.PI * 2) * r * M, z = p.z + Math.sin((k / 16) * Math.PI * 2) * r * M;
      if (B.walk.free(x, z) && B.walk.teleport(x, z)) {
        B.walk.turn(Math.atan2(p.x - x, -(p.z - z)));
        return true;
      }
    }
    return false;
  }, { id, m });
}
const L10N = {
  talk: { en: 'Talk', pt: 'Falar', ru: 'Говорить' },
  off: { en: 'Off', pt: 'Descer', ru: 'Сойти' },
  ride: { en: 'Ride', pt: 'Montar', ru: 'Сесть' },
};

async function gateTalk(G) {
  const { page, tag, sizeId, touch, lang } = G;
  ok(await standNear(page, 'pasteleira'), `${tag}: the walker stands by Dona Rosa`);
  ok(await until(page, () => window.__braga.hud.state.action === 'mission-talk', null, 4000), `${tag}: the Talk action is registered`);
  const btn = await page.evaluate(() => {
    const a = document.querySelector('#hud .hud-act'), k = document.querySelector('#hud .hud-key');
    const shown = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    return { act: shown(a), label: a?.querySelector('.hud-act-label')?.textContent, aria: a?.getAttribute('aria-label'), key: shown(k) ? k.textContent : null, prompt: !!document.querySelector('.sm-prompt') };
  });
  if (touch) ok(btn.act && btn.label === L10N.talk[lang] && /Dona Rosa/.test(btn.aria), `${tag}: the context button reads "${btn.label}" (${btn.aria})`);
  else ok(btn.key === `E · ${L10N.talk[lang]}`, `${tag}: the key chip reads "${btn.key}"`);
  ok(!btn.prompt, `${tag}: no .sm-prompt is built under the flag`);
  await noSheet(G, 'talk-prompt');
  await pressAction(G, 'E');
  ok(await until(page, () => window.__braga.hud.state.openId === 'mission' && window.__braga.missions.state.talking === 'pasteleira', null, 3000), `${tag}: the context button opens the mission sheet`);
  const title = await page.evaluate(() => document.querySelector('.hud-sheet-title')?.textContent);
  ok(title === 'Dona Rosa', `${tag}: the sheet title is the speaker "${title}"`);
  await sheetPass(G, 'talk');
  if (lang !== 'en') return;
  // [12] a second say() with the sheet open updates the text; [11] focus
  const again = await page.evaluate(() => {
    const B = window.__braga;
    const before = document.querySelector('.hud-sheet-body .sm-text')?.textContent;
    B.missions.talk('pasteleira');
    return { open: B.hud.state.openId, same: document.querySelector('.hud-sheet-body .sm-text')?.textContent === before, focus: !!document.activeElement?.closest('.hud-sheet-body') };
  });
  ok(again.open === 'mission' && again.same && G.errors.length === 0, `${tag}: [12] a second say() keeps the sheet and its text, no page error`);
  ok(again.focus, `${tag}: [3.9] the sheet focuses its first action`);
  // [11] L does nothing while the mission sheet is open
  await page.keyboard.press('KeyL');
  ok((await hudSt(page)).openId === 'mission', `${tag}: [11] L with the mission sheet open does nothing`);
  // [11] Escape closes the mission sheet; the walk goes on
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const esc = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, talking: window.__braga.missions.state.talking, active: window.__braga.walk.active }));
  ok(esc.open === null && esc.talking === null && esc.active, `${tag}: [11] Escape closes the mission sheet; walk.active stays true (${JSON.stringify(esc)})`);
  // [11] a sheet and the report open: Escape closes the report, the sheet stays
  await pressAction(G, 'E');
  await until(page, () => window.__braga.hud.state.openId === 'mission', null, 2000);
  if (await page.evaluate(() => !!window.__braga.report)) {
    await page.evaluate(() => window.__braga.report.open());
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const rep = await page.evaluate(() => ({ dlg: !!document.querySelector('dialog[open]'), open: window.__braga.hud.state.openId }));
    ok(!rep.dlg && rep.open === 'mission', `${tag}: [11] with the sheet and the report open, Escape closes the report and the sheet stays`);
  } else ok(false, `${tag}: [11] the report needs ?report=1 (no __braga.report)`);
  // [11] Enter on a focused sheet button presses it (Accept) and opens no chat
  await page.evaluate(() => document.querySelector('.hud-sheet-body .sm-primary')?.focus());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const ent = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, run: window.__braga.missions.state.run?.id, chat: window.__braga.social?.state.panel ?? null }));
  ok(ent.open === null && ent.run === 'pasteis' && ent.chat === null, `${tag}: [11] Enter on the focused Accept presses it and opens no chat (${JSON.stringify(ent)})`);
  // [12] a walk exit and re-entry during a running mission shows the objective again within 0.5 s
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const back = await page.evaluate(async () => {
    const B = window.__braga;
    const gone = !B.walk.active && B.hud.state.objective === null;
    const at = B.walk.position;
    const t0 = performance.now();
    B.walk.start({ x: at.x, z: at.z });
    while (performance.now() - t0 < 2000) {
      await new Promise((r) => requestAnimationFrame(r));
      if (B.hud.state.objective?.kind === 'mission') return { gone, ms: Math.round(performance.now() - t0) };
    }
    return { gone, ms: null };
  });
  ok(back.gone && back.ms != null && back.ms <= 500, `${tag}: [12] after a walk exit and re-entry the mission objective is back in ${back.ms} ms (≤ 500)`);
  if (sizeId === 'desktop' || sizeId === 'phone-p') await coderCheck(G);
}

// [11] one T press opens the coder once; [12] Escape on coder leaves no bc-open
async function coderCheck(G) {
  const { page, tag, sizeId, lang } = G;
  const spot = await page.evaluate(() => {
    const B = window.__braga;
    const a = B.project(41.55, -8.427), b = B.project(41.55 + 1 / 111320, -8.427);
    const M = Math.hypot(a.x - b.x, a.z - b.z);
    const seat = B.coder?.seat;
    if (!seat) return 0;
    for (const m of [8, 12, 16, 20]) {
      const x = seat.x + seat.nx * m * M, z = seat.z + seat.nz * m * M;
      if (B.walk.teleport(x, z)) {
        B.walk.turn(Math.atan2(seat.x - x, -(seat.z - z)));
        return m;
      }
    }
    return 0;
  });
  if (!ok(spot > 0, `${tag}: the walker stands ${spot} m from the coder window`)) return;
  if (!ok(await until(page, () => window.__braga.hud.state.action === 'coder-chat', null, 15000), `${tag}: the coder-chat action is registered`)) return;
  ok(!(await page.evaluate(() => !!document.querySelector('.bc-prompt'))), `${tag}: no .bc-prompt is built under the flag`);
  await pressAction(G, 'T');
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, coder: window.__braga.coder.state.open, panels: document.querySelectorAll('.bc-panel').length, h: window.__braga.hud.state.height }));
  ok(st.open === 'coder' && st.coder && st.panels === 1, `${tag}: [11] one T opens the coder sheet once (${JSON.stringify(st)})`);
  await common(page, tag, sizeId, G.touch, ' (coder sheet)');
  await shot(page, `coder.${sizeId}.${lang}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const esc = await page.evaluate(() => ({ cls: document.body.classList.contains('bc-open'), open: window.__braga.hud.state.openId, active: window.__braga.walk.active }));
  ok(!esc.cls && esc.open === null && esc.active, `${tag}: [12] Escape on coder leaves no bc-open class, openId null, the walk goes on`);
}

async function gateMission(G) {
  const { page, tag, sizeId, touch, lang } = G;
  await page.evaluate(() => { const m = window.__braga.missions; m.talk('pasteleira'); m.accept(); });
  await page.waitForTimeout(350);
  const b = await page.evaluate(probe, { touch, ins: INSETS[sizeId] });
  const st = await hudSt(page);
  ok(!!b.banBox && b.meets.length === 0 && !!st.banner, `${tag}: [7] the start banner "${st.banner}" meets no slot${b.meets.length ? ' — ' + b.meets.join(', ') : ''}`);
  ok(st.openId === null && st.objective?.kind === 'mission' && (await page.evaluate(() => !!document.querySelector('#hud [data-slot=tc] .sm-bar'))), `${tag}: the mission bar is the objective in tc; no sheet open`);
  await shot(page, `mission-banner.${sizeId}.${lang}`);
  await page.waitForTimeout(2300); // the banner lasts 2.2 s
  ok((await hudSt(page)).banner === null, `${tag}: the banner has ended after 2.2 s`);
  await noSheet(G, 'mission');
  if (lang === 'en') {
    await page.evaluate(() => window.__braga.missions.setLeft(10));
    await page.waitForTimeout(300);
    const clock = await page.evaluate(() => document.querySelector('#hud .sm-clock')?.textContent);
    ok(/!$/.test(clock || ''), `${tag}: [3.9] the hurry clock adds "!" (${clock})`);
  }
}

async function gatePass(G) {
  const { page, tag, lang } = G;
  await page.evaluate(() => { const m = window.__braga.missions; m.talk('pasteleira'); m.accept(); });
  await page.waitForTimeout(400);
  ok(await standNear(page, 'pescador', 2), `${tag}: the walker reaches Sr. Joaquim`);
  ok(await until(page, () => window.__braga.hud.state.openId === 'mission' && window.__braga.missions.state.run === null, null, 4000), `${tag}: the pass opens the mission sheet`);
  const st = await hudSt(page);
  const passed = { en: 'Mission passed', pt: 'Missão cumprida', ru: 'Миссия выполнена' }[lang];
  ok(st.banner === null && (st.toast || '').startsWith(passed) && /\+\d+/.test(st.toast || ''), `${tag}: [7] the banner ended when the sheet opened; the toast holds "${st.toast}"`);
  await sheetPass(G, 'pass');
}

async function gateRide(G) {
  const { page, tag, touch, lang } = G;
  // a point by a scooter, out of talk range of every person (Talk outranks Ride)
  const okSpot = await page.evaluate(() => {
    const B = window.__braga;
    const a = B.project(41.55, -8.427), b = B.project(41.55 + 1 / 111320, -8.427);
    const M = Math.hypot(a.x - b.x, a.z - b.z);
    const st = B.missions.state;
    // the far side of a scooter: mount range 2.5 m, talk range 4.5 m
    for (const s of st.scooters) for (const r of [1.6, 2.0, 2.3, 2.45]) for (let k = 0; k < 32; k++) {
      const x = s.x + Math.cos((k / 32) * Math.PI * 2) * r * M, z = s.z + Math.sin((k / 32) * Math.PI * 2) * r * M;
      if (st.people.some((p) => Math.hypot(p.x - x, p.z - z) / M < 4.6)) continue;
      if (B.walk.free(x, z) && B.walk.teleport(x, z)) return true;
    }
    return false;
  });
  if (!ok(okSpot, `${tag}: the walker stands by a scooter, out of talk range`)) return;
  ok(await until(page, () => window.__braga.hud.state.action === 'mission-ride', null, 3000), `${tag}: the Ride action is registered`);
  await pressAction(G, 'F');
  ok(await until(page, () => !!window.__braga.walk.riding && window.__braga.hud.state.action === 'mission-off', null, 3000), `${tag}: the context button mounts the scooter; the action is Off`);
  // face the open street, so the camera does not sit in a wall for the screenshot
  const free = await findFree(page);
  if (free) await page.evaluate((f) => window.__braga.walk.turn(f.yaw), free);
  await page.waitForTimeout(600);
  const st = await page.evaluate(() => ({ status: window.__braga.hud.state.status, label: document.querySelector('#hud .hud-act-label')?.textContent, prompt: !!document.querySelector('.sm-prompt') }));
  ok(/km\/h$/.test(st.status || '') && !st.prompt, `${tag}: the speed "${st.status}" is the status line; no prompt`);
  if (touch) ok(st.label === L10N.off[lang], `${tag}: the context button reads "${st.label}"`);
  await noSheet(G, 'ride');
  await pressAction(G, 'F');
  ok(await until(page, () => !window.__braga.walk.riding, null, 3000), `${tag}: Off gets off the scooter`);
}

async function gateChat(G) {
  const { page, tag, sizeId, touch, lang } = G;
  if (!ok(await until(page, () => window.__braga.social?.state.conn === 'open', null, 20000), `${tag}: the social connection opens`)) return;
  await page.waitForTimeout(500);
  // Phase 7 (F9): stand at the probe start, where the bots walk; wait for a tag
  const start = play3Walk().probe.start;
  await page.evaluate((s) => { const w = window.__braga.walk; w.teleport(s.x, s.z); w.turn(s.yaw); }, start);
  const seen = await until(page, () => window.__braga.social?.state.shown > 0, null, 10000);
  ok(seen, `${tag}: [F9] a bot name tag shows within 10 s (shown ${await page.evaluate(() => window.__braga.social?.state.shown)})`);
  if (seen) {
    await page.waitForTimeout(300);
    const tg = await page.evaluate(() => {
      const tags = [...document.querySelectorAll('.social-tag')];
      return { n: tags.length, bad: tags.filter((el) => el.tagName !== 'DIV' || el.hasAttribute('tabindex') || !el.querySelector('.social-bubble')).length };
    });
    ok(tg.n > 0 && tg.bad === 0, `${tag}: [F9] every .social-tag is a DIV with no tabindex and keeps its bubble (${tg.n} tags, ${tg.bad} wrong)`);
    const m = await page.evaluate(measure, { touch, outside: true });
    const tagTargets = m.targets.filter((x) => x.el.startsWith('.social-tag'));
    ok(tagTargets.length === 0, `${tag}: [F9] no .social-tag in the targets${tagTargets.length ? ' — ' + tagTargets.map((x) => x.el).join('; ') : ''}`);
    // a shot with a tag on screen, when one comes into view within 8 s
    await until(page, () => [...document.querySelectorAll('.social-tag')].some((el) => !el.hidden && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().top > 0 && el.getBoundingClientRect().left > 0 && el.getBoundingClientRect().right < innerWidth), null, 12000);
    await shot(page, `chat-tags.${sizeId}.${lang}`);
  }
  const icon = await page.evaluate(() => [...document.querySelectorAll('#hud .social-chat svg path')].map((p) => p.getAttribute('d')).join('|'));
  ok(icon !== '' && !icon.includes('M4 5h16v10H10l-4 4v-4H4z'), `${tag}: [F10] the Chat icon is not the Talk icon (${icon.slice(0, 40)})`);
  ok(await page.evaluate(() => { const c = document.querySelector('#hud [data-slot=rc] .social-col'); return !!c && !c.hidden && c.getBoundingClientRect().width > 0; }), `${tag}: the social column sits in rc`);
  await page.evaluate((lang) => {
    const h = window.__braga.hud;
    h.objective.set({ id: 'check', kind: 'mission', text: { en: 'Take the cake to Dona Rosa · 120 m · 1:40', pt: 'Leva o bolo à Dona Rosa · 120 m · 1:40', ru: 'Отнеси торт доне Розе · 120 м · 1:40' }[lang] });
    h.say({ en: 'A toast line for the check', pt: 'Uma linha de aviso para o teste', ru: 'Строка уведомления для проверки' }[lang], { ms: 60000 });
  }, lang);
  await page.waitForTimeout(300);
  await noSheet(G, 'chat', LIMIT_SOCIAL);
  await tapSel(G, '#hud .social-chat');
  ok(await until(page, () => window.__braga.hud.state.openId === 'chat', null, 3000), `${tag}: the Chat button opens the chat sheet`);
  const st = await page.evaluate(() => {
    const c = document.querySelector('.social-chat-panel');
    return { h: window.__braga.hud.state.height, inSheet: !!c.closest('.hud-sheet-body'), shown: !c.hidden, focus: !!document.activeElement?.closest('.social-chat-panel'), title: document.querySelector('.hud-sheet-title')?.textContent };
  });
  ok(st.inSheet && st.shown && st.focus && (sizeId !== 'phone-p' || st.h === 'full'), `${tag}: the chat panel is the sheet "${st.title}" (${st.h}), focused`);
  await sheetPass(G, 'chat');
  ok(!(await page.evaluate(() => document.body.classList.contains('is-social-sheet'))), `${tag}: [12] is-social-sheet is never set`);
  // Phase 7 (F17): the phrase row marks the edge that scrolls on; Invite tops People
  if (sizeId === 'phone-p' || sizeId === 'phone-l') {
    const e0 = await page.evaluate(() => {
      const ph = document.querySelector('.social-chat-panel .social-phrases');
      const can = ph.scrollWidth > ph.clientWidth + 1;
      return { can, start: ph.classList.contains('is-scroll-start'), end: ph.classList.contains('is-scroll-end') };
    });
    if (e0.can) {
      ok(e0.end && !e0.start, `${tag}: [F17] the phrase row at rest has is-scroll-end only (${JSON.stringify(e0)})`);
      await page.evaluate(() => { const ph = document.querySelector('.social-chat-panel .social-phrases'); ph.scrollLeft = ph.scrollWidth; });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const e1 = await page.evaluate(() => { const ph = document.querySelector('.social-chat-panel .social-phrases'); return { start: ph.classList.contains('is-scroll-start'), end: ph.classList.contains('is-scroll-end') }; });
      ok(e1.start && !e1.end, `${tag}: [F17] scrolled to the end it has is-scroll-start only (${JSON.stringify(e1)})`);
      await page.evaluate(() => { document.querySelector('.social-chat-panel .social-phrases').scrollLeft = 0; });
      await shot(page, `chat-hint.${sizeId}.${lang}`);
    } else console.log(`note ${tag}: [F17] the phrase row does not scroll at this size; edge check skipped`);
  }
  ok(await page.evaluate(() => document.querySelector('.social-people-panel .social-panel-body')?.firstElementChild?.classList.contains('social-room')), `${tag}: [F17] the first child of the People body is the room button`);
  if (lang !== 'en') return;
  // [11] Escape closes the chat sheet; the walk goes on
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const esc = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, panel: window.__braga.social.state.panel, active: window.__braga.walk.active }));
  ok(esc.open === null && esc.panel === null && esc.active, `${tag}: [11] Escape closes the chat sheet; walk.active stays true (${JSON.stringify(esc)})`);
  // People at peek: a touch drag on the stick moves the walker
  await tapSel(G, '#hud .social-people');
  ok((await hudSt(page)).openId === 'people', `${tag}: the People button opens the people sheet`);
  await shot(page, `people.${sizeId}.${lang}`);
  if (touch) {
    const free = await findFree(page);
    if (free) await page.evaluate((f) => window.__braga.walk.turn(f.yaw), free);
    const moved = await page.evaluate(async () => {
      const B = window.__braga;
      const el = document.querySelector('#hud .walk-stick');
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const ev = (type, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 43, pointerType: 'touch', clientX: cx, clientY: y, bubbles: true, cancelable: true }));
      const w0 = B.walk.state.walkedM;
      ev('pointerdown', cy);
      ev('pointermove', cy - r.height * 0.3);
      await new Promise((res) => setTimeout(res, 1200));
      ev('pointerup', cy - r.height * 0.3);
      return { m: B.walk.state.walkedM - w0, open: B.hud.state.openId, h: B.hud.state.height };
    });
    ok(moved.m > 0.3 && moved.open === 'people', `${tag}: [11] a touch drag on the stick moves the walker with People open at ${moved.h} (${moved.m.toFixed(1)} m)`);
  }
  // [12] a People → Chat switch leaves the chat panel visible and focused
  await page.evaluate(() => window.__braga.social.openChat());
  await page.waitForTimeout(300);
  const sw = await page.evaluate(() => {
    const c = document.querySelector('.social-chat-panel'), p = document.querySelector('.social-people-panel');
    return { open: window.__braga.hud.state.openId, chat: !c.hidden && !!c.closest('.hud-sheet-body'), people: !p.hidden, focus: !!document.activeElement?.closest('.social-chat-panel') };
  });
  ok(sw.open === 'chat' && sw.chat && !sw.people && sw.focus, `${tag}: [12] a People → Chat switch leaves the chat panel visible and focused (${JSON.stringify(sw)})`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  ok((await hudSt(page)).openId === null, `${tag}: Escape closes it`);
}

// ------------------------------------------------------------ learn (learn v1 phase 4)
const LEARN_DATA = JSON.parse(readFileSync(join(ROOT, 'data/learn.json'), 'utf8'));
const L10N_LOOK = { en: 'Look', pt: 'Ver', ru: 'Смотреть' };
// stand by a sign or furniture candidate, facing it, until Look is the action
async function standLook(page) {
  const cands = await page.evaluate(() => window.__braga.learn.candidates(150).filter((c) => c.kind === 'sign' || c.kind === 'furniture').slice(0, 24));
  for (const c of cands) {
    const p = await page.evaluate((c) => {
      const B = window.__braga;
      for (const m of [3, 2.5, 2]) for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, r = m / 4;
        const x = c.x + Math.sin(a) * r, z = c.z - Math.cos(a) * r;
        if (B.walk.teleport(x, z)) { B.walk.turn(Math.atan2(c.x - x, -(c.z - z))); return { x, z }; }
      }
      return null;
    }, c);
    if (!p) continue;
    if (await until(page, () => window.__braga.hud.state.action === 'learn-look', null, 1500)) return c;
  }
  return null;
}
// hud-one-v1 Phase 6 (F12, Q9): the card with its content in view, no serif, one
// close control, and no Look action while the sheet is open
async function learnCardF12(G, when) {
  const { page, tag } = G;
  const m = await page.evaluate(() => {
    const b = document.querySelector('.hud-sheet-body');
    const br = b.getBoundingClientRect();
    const inView = (n) => { if (!n) return null; const r = n.getBoundingClientRect(); return r.height > 0 && r.top >= br.top - 1 && r.bottom <= br.bottom + 1; };
    const listen = document.querySelector('.hud-sheet-body .learn-word [data-learn=speak]');
    const fonts = [...document.querySelectorAll('#hud-sheets [class*="learn-"]')].map((n) => getComputedStyle(n).fontFamily).filter((f) => /cormorant|georgia/i.test(f));
    return {
      scrollTop: b.scrollTop,
      word: inView(document.querySelector('.hud-sheet-body .learn-word-pt')),
      listen: listen && !listen.hidden ? inView(listen) : null,
      fonts,
      closes: document.querySelectorAll('#hud-sheets .hud-sheet-close').length,
      own: document.querySelectorAll('#hud-sheets [data-learn="panel-close"]').length,
      action: window.__braga.hud.state.action,
    };
  });
  ok(m.scrollTop === 0 && m.word === true && m.listen !== false, `${tag}: [F12] ${when}: scrollTop ${m.scrollTop}, the word in view ${m.word}, Listen in view ${m.listen}`);
  ok(m.fonts.length === 0, `${tag}: [F12] no serif font on the learn text (${m.fonts.join(' | ')})`);
  ok(m.closes === 1 && m.own === 0, `${tag}: [F12] one close control: the sheet × (${m.closes}), no body Close (${m.own})`);
  ok(m.action !== 'learn-look', `${tag}: [F12] the action is not learn-look while the learn sheet is open (${m.action})`);
}
async function gateLearn(G) {
  const { page, tag, sizeId, touch, lang } = G;
  if (!ok(await until(page, () => !!window.__braga.learn, null, 30000), `${tag}: learn starts under the HUD`)) return;
  const L = (line) => line[lang] ?? line.en;
  const built = await page.evaluate(() => ({
    chip: !!document.querySelector('.learn-chip'), book: !!document.querySelector('.learn-book'),
    badge: document.querySelector('#hud [data-slot=tr] .learn-badge')?.textContent ?? null,
  }));
  ok(!built.chip && !built.book, `${tag}: no own chip or book button under the HUD`);
  // hud-one-v1 Phase 3 (D7): no pill in tr; the review mark is one menu note
  ok(built.badge === null, `${tag}: no .learn-badge in tr ("${built.badge}")`);
  // the phrase book is a HUD menu item and opens the learn sheet
  await page.click('.hud-menu-btn');
  await page.waitForTimeout(250);
  const notes = await page.evaluate(() => [...document.querySelectorAll('#hud-menu .hud-menu-note')].map((n) => n.textContent));
  ok(notes.length === 1 && notes[0] === MENU_NOTE[lang], `${tag}: the open menu has one .hud-menu-note (${JSON.stringify(notes)})`);
  const bookLabel = L(LEARN_DATA.ui.book);
  const item = await page.evaluate((l) => [...document.querySelectorAll('#hud-menu [role=menuitem]')].map((b) => b.textContent).find((t) => t.startsWith(l)) ?? null, bookLabel);
  ok(!!item, `${tag}: the menu holds "${item}"`);
  await common(page, tag, sizeId, touch, ' (menu with the phrase book)');
  if (item) {
    await page.evaluate((l) => [...document.querySelectorAll('#hud-menu [role=menuitem]')].find((b) => b.textContent.startsWith(l))?.click(), bookLabel);
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, title: document.querySelector('.hud-sheet-title')?.textContent }));
    ok(st.open === 'learn' && st.title === bookLabel, `${tag}: the item opens the learn sheet "${st.title}"`);
    ok(await page.evaluate(() => document.querySelectorAll('#hud-sheets .hud-foot').length) === 1, `${tag}: [F8] one .hud-foot in the learn book`);
    await sheetPass(G, 'learn-book');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    ok(await page.evaluate(() => window.__braga.hud.state.openId === null && window.__braga.walk.active), `${tag}: [11] Escape closes the learn sheet; the walk goes on`);
  }
  // Look: the context action at a sign or object; one press opens the card once
  const c = await standLook(page);
  if (ok(!!c, `${tag}: the Look action shows at a candidate${c ? ` (${c.id}, ${c.kind} ${c.type})` : ''}`)) {
    const btn = await page.evaluate(() => {
      const a = document.querySelector('#hud .hud-act'), k = document.querySelector('#hud .hud-key');
      const shown = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
      return { label: a?.querySelector('.hud-act-label')?.textContent, act: shown(a), key: shown(k) ? k.textContent : null };
    });
    if (touch) ok(btn.act && btn.label === L10N_LOOK[lang], `${tag}: the context button reads "${btn.label}"`);
    else ok(btn.key === `L · ${L10N_LOOK[lang]}`, `${tag}: the key chip reads "${btn.key}"`);
    await noSheet(G, 'learn-look');
    await pressAction(G, 'L');
    const st = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, panels: document.querySelectorAll('.learn-panel').length, word: document.querySelector('.hud-sheet-body .learn-word-pt')?.textContent }));
    ok(st.open === 'learn' && st.panels === 1 && !!st.word, `${tag}: [11] one Look press opens the glossary card once (${JSON.stringify(st)})`);
    ok(await page.evaluate(() => document.querySelectorAll('#hud-sheets .hud-foot').length) === 1, `${tag}: [F8] one .hud-foot in the learn card`);
    await learnCardF12(G, 'right after the card opens');
    await sheetPass(G, 'learn-card');
    await tapSel(G, '#hud-sheets .hud-sheet-close');
    await page.waitForTimeout(250);
    ok((await hudSt(page)).openId === null, `${tag}: the sheet × closes the learn card`);
    // Q9 (Phase 6): a sheet scrolled before must leave no offset on the card
    await page.evaluate(() => window.__braga.learn.openBook());
    await page.waitForTimeout(300);
    const pre = await page.evaluate(() => { const b = document.querySelector('.hud-sheet-body'); b.scrollTop = 9999; return b.scrollTop; });
    ok(sizeId !== 'phone-p' || pre > 0, `${tag}: [Q9] the book body is scrolled before the card (${pre} px)`);
    await page.evaluate(() => window.__braga.hud.close('learn'));
    if (ok(await until(page, () => window.__braga.hud.state.action === 'learn-look', null, 2000), `${tag}: [F12] Look is back after the sheet closes`)) {
      await pressAction(G, 'L');
      await until(page, () => window.__braga.hud.state.openId === 'learn' && !!document.querySelector('.hud-sheet-body .learn-word-pt'), null, 2000);
      await learnCardF12(G, 'after a scrolled sheet');
      await page.evaluate(() => window.__braga.hud.close('learn'));
    }
  }
  // the errand in the mission sheet
  await page.evaluate(() => { const m = window.__braga.missions; m.talk('musico'); m.accept(); });
  await page.waitForTimeout(300);
  ok((await page.evaluate(() => window.__braga.missions.state.run?.id)) === 'galao', `${tag}: the galão errand runs`);
  // D7: the mission's own lines carry the review mark; the Give up label does not
  const mark = ' · ' + L(LEARN_DATA.ui.badge_unreviewed);
  await page.evaluate(() => window.__braga.missions.talk('musico'));
  await page.waitForTimeout(300);
  const lines = await page.evaluate(() => ({
    title: document.querySelector('.sm-title')?.textContent ?? '',
    ask: document.querySelector('.sm-dialog .sm-text')?.textContent ?? '',
    giveup: document.querySelector('.sm-dialog [data-learn="giveup"]')?.textContent ?? null,
  }));
  ok(lines.title.endsWith(mark) && lines.ask.endsWith(mark) && lines.giveup != null && !lines.giveup.endsWith(mark), `${tag}: [D7] the bar title and the ask line end with "${mark}", Give up does not (${JSON.stringify(lines)})`);
  await page.evaluate(() => document.querySelector('.sm-dialog [data-learn="giveup-close"]')?.click());
  await page.waitForTimeout(300);
  // a player walks to Dona Rosa for longer than the start banner and its
  // toast last; the check teleports, so it lets them end first (with the D7
  // mark the toast is three lines on phone-l and would sit under the errand
  // sheet's [5] coverage measure, a state no walk reaches)
  ok(await until(page, () => { const s = window.__braga.hud.state; return !s.toast && !s.banner; }, null, 10000), `${tag}: the start banner and its toast end before the walk to Dona Rosa`);
  ok(await standNear(page, 'pasteleira', 3), `${tag}: the walker stands by Dona Rosa`);
  ok(await until(page, () => window.__braga.hud.state.openId === 'mission' && !!document.querySelector('.hud-sheet-body [data-learn="choice-right"]'), null, 4000), `${tag}: the errand opens in the mission sheet with the three replies`);
  await page.keyboard.press('KeyL');
  await page.waitForTimeout(250);
  ok((await hudSt(page)).openId === 'mission', `${tag}: [11] L with the errand sheet open does nothing`);
  await page.evaluate(() => document.querySelector('.hud-sheet-body [data-learn="choice-error"]')?.click());
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => !!document.querySelector('.hud-sheet-body .learn-fix-wrong')), `${tag}: the error card shows in the sheet`);
  await sheetPass(G, 'learn-errand');
  // the walk-away rule: a close by Dona Rosa holds until the walker leaves REACH_M
  await page.click('.hud-sheet-close');
  await page.waitForTimeout(1200);
  const held = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, run: window.__braga.missions.state.run }));
  ok(held.open === null && held.run?.waiting === true && held.run.held === true, `${tag}: closed by Dona Rosa, the sheet stays closed (${JSON.stringify(held)})`);
  await standNear(page, 'pasteleira', 9);
  await page.waitForTimeout(400);
  await standNear(page, 'pasteleira', 3);
  ok(await until(page, () => window.__braga.hud.state.openId === 'mission' && !!document.querySelector('.hud-sheet-body .learn-fix-wrong'), null, 3000), `${tag}: back from 9 m the sheet reopens at the error card`);
}

// ------------------------------------------------------------ phase 3 states
// map mode (F5, F6): assertions 1-4 over the page's own targets; no #hud
async function gateMap(G, state) {
  const { page, tag, sizeId, touch, lang } = G;
  const st = await page.evaluate(() => ({ hud: !!window.__braga.hud, mode: window.__braga.hud?.state.mode, cls: document.documentElement.dataset.hud }));
  ok(st.hud && st.mode === 'map' && st.cls === sizeId, `${tag}: the HUD is on, mode map, html[data-hud=${st.cls}]`);
  if (state === 'map-place') {
    ok(await until(page, () => document.body.classList.contains('is-callout') && !!document.querySelector('.callout.is-open'), null, 8000), `${tag}: the place card is open`);
    await page.waitForTimeout(500);
  }
  await common(page, tag, sizeId, touch, ` (${state})`, { page: true });
  if (state === 'map-place' && sizeId === 'phone-l') {
    // F6: a right panel min(340px, 40vw) wide, and the list tabs stay on screen
    const g = await page.evaluate(() => {
      const c = document.querySelector('.callout-inner').getBoundingClientRect();
      const tabs = [...document.querySelectorAll('.side-switch [role=tab]')].map((b) => b.getBoundingClientRect());
      return { w: Math.round(c.width), r: Math.round(innerWidth - c.right), tabs: tabs.length && tabs.every((r) => r.bottom <= innerHeight && r.top >= 0) };
    });
    ok(g.w <= Math.min(340, 0.4 * 844) + 1 && g.r <= 80 && g.tabs, `${tag}: [F6] the place card is a right panel ${g.w} px wide, ${g.r} px from the right; the tabs stay on screen: ${g.tabs}`);
  }
  await shot(page, `${state}.${sizeId}.${lang}`);
  if (state === 'map' && (sizeId === 'phone-p' || sizeId === 'phone-l')) {
    // F18: the Menu sheet on touch
    await openToolsSheet(G);
    const t = await page.evaluate(() => {
      const vis = (el) => { const r = el.getBoundingClientRect(); return r.width >= 1 && r.height >= 1 && getComputedStyle(el).visibility !== 'hidden'; };
      const h = (el) => Math.round(el.getBoundingClientRect().height * 10) / 10;
      return {
        tools: [...document.querySelectorAll('.tools-sheet .tool')].filter(vis).map(h),
        close: [...document.querySelectorAll('#tools-close')].filter(vis).map(h),
        titles: [...document.querySelectorAll('.tools-group-title')].filter(vis).map((el) => parseFloat(getComputedStyle(el).fontSize)),
      };
    });
    ok(t.tools.length > 0 && t.tools.every((v) => v >= 44) && t.close.length === 1 && t.close[0] >= 44, `${tag}: [F18] ${t.tools.length} Menu tools ≥ 44 px (min ${Math.min(...t.tools)}), close ${t.close[0]} px`);
    ok(t.titles.length > 0 && t.titles.every((v) => v >= 12), `${tag}: [F18] group titles ≥ 12 px (min ${Math.min(...t.titles)})`);
    await shot(page, `map-menu.${sizeId}.${lang}`);
  }
  if (state === 'map-place' && (sizeId === 'phone-p' || sizeId === 'phone-l')) {
    // F13: the method row wraps inside the card; the buttons are 44 px
    const c = await page.evaluate(() => {
      const card = document.querySelector('#callout').getBoundingClientRect();
      const w = document.querySelector('#callout-walk').getBoundingClientRect();
      const btns = [...document.querySelectorAll('#callout .callout-acts .btn-primary, #callout .callout-acts .btn-ghost')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => Math.round(b.getBoundingClientRect().height));
      return { dl: w.left - card.left, dr: card.right - w.right, dt: w.top - card.top, db: card.bottom - w.bottom, btns };
    });
    ok(c.dl >= -0.5 && c.dr >= -0.5 && c.dt >= -0.5 && c.db >= -0.5, `${tag}: [F13] "Walk there" lies inside the place card (${[c.dl, c.dr, c.dt, c.db].map((v) => v.toFixed(1)).join(', ')})`);
    ok(c.btns.length > 0 && c.btns.every((v) => v >= 44), `${tag}: [F13] the place card buttons are ≥ 44 px (${c.btns.join(', ')})`);
  }
}

// the game (3.4): every piece in its slot, the sheets, keys and lifecycle
async function gateGame(G) {
  const { page, tag, sizeId, touch, lang } = G;
  const phones = sizeId === 'phone-p' || sizeId === 'phone-l';
  // the load writes its own hash before the game chunk is in: ask again
  await page.evaluate(() => { if (!window.__braga.game?.active) location.hash = 'game'; });
  if (!ok(await until(page, () => window.__braga.game?.active && window.__braga.hud?.state.mode === 'game', null, 30000), `${tag}: the game runs, HUD mode game ${await page.evaluate(() => JSON.stringify({ game: !!window.__braga.game, active: window.__braga.game?.active, mode: window.__braga.hud?.state.mode, hash: location.hash.slice(0, 20) }))}`)) return;
  // the first-visit help opens after 1.1 s: let it, then close it
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__braga.game.helpOpen && window.__braga.game.hud.hideHelp());
  await page.waitForTimeout(300);
  const place = await page.evaluate(() => {
    const at = (sel) => document.querySelector(sel)?.closest('[data-slot]')?.dataset.slot ?? null;
    const shown = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && getComputedStyle(el).display !== 'none'; };
    const st = window.__braga.hud.state;
    return {
      exit: at('.game-exit'), chip: at('.game-chip'), mission: at('.game-mission'), orbit: at('.game-act[data-act="orbit"]'), go: at('.game-go'),
      stick: at('.game-stick'), lift: at('.game-lift'), flight: at('.game-flight'), objective: st.objective?.kind, status: st.status,
      top: shown('.game-top'), actions: shown('.game > .game-actions'), panel: shown('#hud .game-panel'), tcButton: document.querySelector('#hud [data-slot=tc]').getAttribute('role') === 'button',
      chipBox: (() => { const r = document.querySelector('.game-chip').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
    };
  });
  const want = { exit: 'tl', chip: 'tr', mission: 'tc', orbit: 'br', go: phones ? 'br' : 'tc', stick: 'bl', lift: phones ? 'br' : 'bl', flight: 'bc' };
  const wrong = Object.entries(want).filter(([k, v]) => place[k] !== v).map(([k]) => `${k} in ${place[k]}`);
  ok(wrong.length === 0 && !place.top && !place.actions, `${tag}: [3.4] every game piece sits in its slot${wrong.length ? ' — ' + wrong.join(', ') : ''}${place.top || place.actions ? ' — a game wrapper shows' : ''}`);
  ok(place.objective === 'game' && place.tcButton === phones && place.panel === !phones, `${tag}: [3.4] tc holds the clue (a button on phones: ${place.tcButton}); the tiles show on tablet and desktop only (${place.panel})`);
  ok(place.chipBox[0] <= 120 && place.chipBox[1] <= 48, `${tag}: [3.4] the score chip is ${place.chipBox.join(' x ')} px (max 120 x 48)`);
  const r = await common(page, tag, sizeId, touch, ' (game)');
  ok(r.centre.length === 0, `${tag}: [9] no opaque HUD element in the centre third${r.centre.length ? ' — ' + r.centre.join('; ') : ''}`);
  // G1: no outside target the Phase 0 game baseline did not have
  const base = JSON.parse(readFileSync(join(ROOT, 'docs/evidence/hud-one-v1/phase-0-game.json'), 'utf8')).rows[`game.${sizeId}.${lang}`];
  const known = new Set((base?.outside ?? []).map((x) => x.el));
  const gm = await page.evaluate(measure, { touch, outside: true, exemptSel: OUTSIDE_EXEMPT });
  const fresh = gm.outside.filter((x) => !known.has(x.el));
  ok(!!base && fresh.length === 0, `${tag}: [G1] no new outside target against Phase 0${base ? '' : ' (no baseline row)'}${fresh.length ? ' — ' + fresh.map((x) => x.el).join('; ') : ''}`);
  await shot(page, `game.${sizeId}.${lang}`);
  // the banner (assertion 7): the game's banner is the HUD's
  await page.evaluate(() => window.__braga.game.hud.banner('Azulejo!'));
  await page.waitForTimeout(350);
  const b = await page.evaluate(probe, { touch, ins: INSETS[sizeId] });
  ok(!!b.banBox && b.meets.length === 0, `${tag}: [7] the game banner meets no slot${b.meets.length ? ' — ' + b.meets.join(', ') : ''}${b.banBox ? '' : ' — no banner'}`);
  // the scan wins the status line, the flight returns after it
  const scan = await page.evaluate(async () => {
    const g = window.__braga.game.hud;
    g.setScan(0.5);
    const on = !!document.querySelector('#hud .hud-status .game-scan');
    g.setScan(null);
    return { on, back: !!document.querySelector('#hud .hud-status .game-flight') };
  });
  ok(scan.on && scan.back, `${tag}: [3.4] the scan takes the status line, the flight comes back (${JSON.stringify(scan)})`);
  // help: the menu item opens the game-help sheet
  await page.waitForTimeout(2700); // the banner ends
  await tapSel(G, '#hud .hud-menu-btn');
  const items = await page.evaluate(() => [...document.querySelectorAll('#hud-menu [role^=menuitem]')].map((b) => b.textContent));
  ok(items.length === 3 && !items.some((i) => /Fix the map|Corrigir|Исправить/.test(i)), `${tag}: the game menu holds Left-handed, Sound, Help and no Report (${items.join(', ')})`);
  await page.evaluate(() => [...document.querySelectorAll('#hud-menu [role^=menuitem]')].pop().click());
  await page.waitForTimeout(400);
  const help = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.hud-sheet-body .game-help-list li')].filter((li) => getComputedStyle(li).display !== 'none');
    return { open: window.__braga.hud.state.openId, helpOpen: window.__braga.game.helpOpen, touchRows: rows.filter((li) => li.classList.contains('game-touch-help')).length, keyRows: rows.filter((li) => li.classList.contains('game-key-help')).length };
  });
  ok(help.open === 'game-help' && help.helpOpen, `${tag}: the Help item opens the game-help sheet`);
  ok(touch ? help.touchRows >= 2 && help.keyRows === 0 : help.touchRows === 0 && help.keyRows >= 5, `${tag}: [3.4] help shows ${touch ? 'touch' : 'key'} rows only (touch ${help.touchRows}, keys ${help.keyRows})`);
  await sheetPass(G, 'game-help');
  ok(await page.evaluate(() => { const v = window.__braga.camera?.view; return !v || !v.enabled; }), `${tag}: [6] with game-help open camera.view is null or off`);
  if (lang === 'en') {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const esc = await page.evaluate(() => ({ help: window.__braga.game.helpOpen, open: window.__braga.hud.state.openId, active: window.__braga.game.active }));
    ok(!esc.help && esc.open === null && esc.active, `${tag}: [12] Escape on game-help gives helpOpen false, openId null, the game goes on (${JSON.stringify(esc)})`);
    await page.evaluate(() => window.__braga.game.hud.showHelp());
    await page.waitForTimeout(300);
  }
  await page.evaluate(() => document.querySelector('.hud-sheet-body .game-help-close').scrollIntoView({ block: 'nearest' }));
  await tapSel(G, '.hud-sheet-body .game-help-close');
  const got = await page.evaluate(() => ({ help: window.__braga.game.helpOpen, open: window.__braga.hud.state.openId }));
  ok(!got.help && got.open === null, `${tag}: [12] "Got it" gives helpOpen false and openId null (${JSON.stringify(got)})`);
  // phones: a tap on tc opens the clue sheet; the drone flies with it open
  if (phones) {
    await tapSel(G, '#hud [data-slot=tc]');
    const clue = await page.evaluate(() => ({ open: window.__braga.hud.state.openId, text: document.querySelector('.hud-sheet-body .game-clue-sheet-text')?.textContent, clue: document.querySelector('.game-clue')?.textContent }));
    ok(clue.open === 'game-clue' && !!clue.text && clue.text === clue.clue, `${tag}: a tap on tc opens the clue sheet with the clue "${(clue.text || '').slice(0, 40)}"`);
    await sheetPass(G, 'game-clue');
    if (lang === 'en') {
      await page.evaluate(() => document.activeElement?.blur());
      const p0 = await page.evaluate(() => window.__braga.camera ? window.__braga.camera.position.toArray() : null);
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(900);
      await page.keyboard.up('KeyW');
      const p1 = await page.evaluate(() => window.__braga.camera ? window.__braga.camera.position.toArray() : null);
      const moved = p0 && p1 ? Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) : 0;
      ok(moved > 0.5 && (await hudSt(page)).openId === 'game-clue', `${tag}: [11] with game-clue open and focus outside, W moves the drone (${moved.toFixed(1)} units)`);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    ok((await hudSt(page)).openId === null && (await page.evaluate(() => window.__braga.game.active)), `${tag}: Escape closes the clue sheet; the game goes on`);
  }
  if (lang !== 'en') return;
  // [12] the finale sheet closes itself about 7.5 s after it opens
  await page.evaluate(() => window.__braga.game.hud.finale('assets/game/mural.jpg', 1234));
  await page.waitForTimeout(400);
  const fin = await hudSt(page);
  ok(fin.openId === 'game-finale' && (sizeId !== 'phone-p' || fin.height === 'full'), `${tag}: the finale opens the game-finale sheet (${fin.height})`);
  await common(page, tag, sizeId, touch, ' (finale sheet)');
  await shot(page, `game-finale.${sizeId}.${lang}`);
  await page.waitForTimeout(7300);
  ok((await hudSt(page)).openId === null, `${tag}: [12] openId is null about 7.5 s after the finale`);
  // [12] lifecycle: game → walk → game
  const cycle = await page.evaluate(async () => {
    const B = window.__braga;
    const wait = async (fn, ms = 30000) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (fn()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
    const seen = (mode) => [...document.querySelectorAll(`#hud [data-hud-mode="${mode}"]`)].filter((n) => n.getBoundingClientRect().width > 0).length;
    B.game.stop();
    await wait(() => B.hud.state.mode === 'map');
    location.hash = 'walk';
    const walked = await wait(() => B.walk?.active && B.hud.state.mode === 'walk');
    await new Promise((r) => setTimeout(r, 600));
    const gameInWalk = seen('game');
    B.walk.stop();
    await wait(() => B.hud.state.mode === 'map');
    location.hash = 'game';
    const again = await wait(() => B.game.active && B.hud.state.mode === 'game');
    await new Promise((r) => setTimeout(r, 1500));
    if (B.game.helpOpen) B.game.hud.hideHelp();
    const walkInGame = seen('walk');
    const btn = document.querySelector('#hud .hud-menu-btn');
    btn.click();
    await new Promise((r) => setTimeout(r, 200));
    const report = [...document.querySelectorAll('#hud-menu [role^=menuitem]')].some((b) => /Fix the map/.test(b.textContent));
    btn.click();
    return { walked, gameInWalk, again, objective: B.hud.state.objective?.kind, walkInGame, report };
  });
  ok(cycle.walked && cycle.gameInWalk === 0, `${tag}: [12] walk after a game shows no data-hud-mode="game" node (${cycle.gameInWalk})`);
  ok(cycle.again && cycle.objective === 'game', `${tag}: [12] after a second game entry the objective kind is "${cycle.objective}"`);
  ok(cycle.walkInGame === 0 && !cycle.report, `${tag}: [12] game after a walk shows no "walk" node (${cycle.walkInGame}) and no Report item (${cycle.report})`);
}

// ------------------------------------------------------------ festas (play-mobile-v2 6.9)
const FESTAS_FOOT = { en: 'Text not yet reviewed by a native speaker', pt: 'Texto ainda não revisto por um falante nativo', ru: 'Текст ещё не проверен носителем языка' };
const FESTAS_WRONG = { en: 'Not yet. Try another answer.', pt: 'Ainda não. Tenta outra resposta.', ru: 'Пока нет. Попробуйте другой ответ.' };
const CADERNETA = { en: 'Stamp book', pt: 'Caderneta', ru: 'Кадернета' };
const SAVE_KEYS = ['braga-street-missions-v1', 'braga-quests-braga', 'braga-game-braga', 'braga-festas-v1', 'braga-mochila-v1'];
const BRACARA_FINDS = Object.fromEntries(['cidade', 'miliario', 'fonte', 'museu', 'termas'].map((f) => [`bracara/${f}`, 20261010]));
const FESTAS_SEED = {
  'braga-street-missions-v1': { pasteis: 450 },
  'braga-quests-braga': { v: 3, last: 'two-thousand-years', routes: { 'two-thousand-years': { visited: { 'termas-romanas': 1 }, tries: { 'termas-floor-heating': ['furnace-hot-air'] }, stamps: { 'termas-romanas': 'gold' } } } },
  'braga-game-braga': { found: { s1: 1, s2: 1 }, score: 0, best: 1200, bestCombo: 3 },
};
// the clock cells are Lisbon wall times, passed with the offset
const FESTAS_CLOCK = {
  'festas-off': '2026-10-14T12:00:00+01:00', caderneta: '2026-10-14T12:00:00+01:00', 'map-caderneta': '2026-10-14T12:00:00+01:00',
  'festas-find': '2026-10-14T12:00:00+01:00', 'festas-quiz': '2026-10-14T12:00:00+01:00', 'festas-stamp': '2026-06-20T12:00:00+01:00', 'festas-quiet': '2027-03-20T22:00:00+00:00',
  'festas-daily': '2026-10-13T12:00:00+01:00',
  'festas-find-guide': '2026-10-14T12:00:00+01:00',
  'festas-find-learn': '2026-10-14T12:00:00+01:00', 'caderneta-learn': '2026-10-14T12:00:00+01:00',
  mochila: '2026-10-14T12:00:00+01:00', 'map-mochila': '2026-10-14T12:00:00+01:00', 'mochila-nodoc': '2026-10-14T12:00:00+01:00', 'mochila-pets': '2026-10-14T12:00:00+01:00',
  'mission-daily': '2026-10-13T12:00:00+01:00',
};
const DAILY_TASK = { en: 'Daily task', pt: 'Tarefa do dia', ru: 'Задание дня' };
const FINDS_HEAD = { en: 'Finds', pt: 'Achados', ru: 'Находки' };
const DAYS_1 = { en: 'Days this week: 1', pt: 'Dias esta semana: 1', ru: 'Дней на этой неделе: 1' };
const FESTAS_DOC = JSON.parse(readFileSync(join(ROOT, 'data/festas.json'), 'utf8'));
const FIND_AT = { 'bracara/cidade': [41.55014, -8.42921], 'sao-joao/farnel': [41.54109, -8.42040] };
const PICK_LABEL = { en: 'Pick up', pt: 'Apanhar', ru: 'Взять' };
const STAMP_NOTE = { en: 'São João · 2026 stamp', pt: 'São João · Carimbo de 2026', ru: 'Сан-Жуан · Штамп 2026' };
const SJ_FINDS = Object.fromEntries(['alho-porro', 'martelinho', 'rusga', 'concertina', 'farnel'].map((f) => [`sao-joao/${f}`, 20250623]));
// play-mobile-v3 Phase 3: the Caderneta seed plus bracara/cidade, one 2025 stamp, a mochila save
const MOCHILA_SEED = {
  ...FESTAS_SEED,
  'braga-festas-v1': { v: 1, finds: { ...SJ_FINDS, 'bracara/cidade': 20261010 }, stamps: { 'sao-joao': [2025] } },
  'braga-mochila-v1': { v: 1, items: { martelinho: { first: 20260623, years: [2026] } }, places: { 'se-braga': 20261001, 'arco-porta-nova': 20261001 } },
};
const readSaves = (page) => page.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])), SAVE_KEYS);
// a tap or click on a node that may sit in a scrolling sheet
async function tapIn(G, sel) {
  await G.page.locator(sel).first().scrollIntoViewIfNeeded();
  await tapSel(G, sel);
}
async function openCadMenu(G) {
  await tapSel(G, '#hud .hud-menu-btn');
  await G.page.waitForTimeout(250);
  const items = await G.page.evaluate(() => [...document.querySelectorAll('#hud-menu [role^=menuitem]')].map((b) => b.textContent.trim()));
  const i = items.indexOf(CADERNETA[G.lang]);
  if (!ok(i >= 0, `${G.tag}: the HUD menu holds "${CADERNETA[G.lang]}" (${items.join(', ')})`)) return false;
  // by item, not by position: from hud-one-v1 Phase 3 the note and the group
  // titles are children of #hud-menu too
  await tapSel(G, '#hud-menu [data-menu-id="caderneta"]');
  return until(G.page, () => window.__braga.hud.openId === 'caderneta' && !!document.querySelector('.cad'), null, 8000);
}
async function cadFooter(G) {
  const f = await G.page.evaluate(() => [...document.querySelectorAll('.cad .fc-foot')].map((p) => p.textContent.trim()));
  ok(f.length >= 1 && f.every((s) => s === FESTAS_FOOT[G.lang]), `${G.tag}: the Caderneta ends with the footer "${FESTAS_FOOT[G.lang]}" (${f.length}: ${f[0]})`);
  // hud-one-v1 Phase 5 (F8): one footer per sheet, at the end of the body
  const hf = await G.page.evaluate(() => ({ n: document.querySelectorAll('#hud-sheets .hud-foot').length, last: document.querySelector('.cad')?.lastElementChild?.classList.contains('hud-foot') }));
  ok(hf.n === 1 && hf.last, `${G.tag}: [F8] one .hud-foot in the Caderneta sheet, last in the body (${hf.n}, last ${hf.last})`);
  await G.page.locator('.cad .fc-foot').first().scrollIntoViewIfNeeded();
  const vis = await G.page.evaluate(() => { const r = document.querySelector('.cad .fc-foot').getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; });
  ok(vis, `${G.tag}: the footer is on screen once scrolled to`);
  await G.page.evaluate(() => { document.querySelector('.hud-sheet-body').scrollTop = 0; });
}

async function runFestas(sizeId, lang, state, tag) {
  // the Mochila states route icon and data requests: a service worker would answer them first
  const ctx = await newCtx(browser, sizeId, /mochila/.test(state) ? { serviceWorkers: 'block' } : {});
  const touch = !!SIZES[sizeId].hasTouch;
  const four = Object.fromEntries(Object.entries(BRACARA_FINDS).filter(([k]) => k !== 'bracara/cidade'));
  const seed = {
    'festas-off': {}, 'festas-find': {}, 'festas-quiet': {}, 'festas-daily': {}, 'festas-find-guide': {}, 'festas-find-learn': {}, 'mission-daily': {},
    caderneta: FESTAS_SEED, 'caderneta-learn': FESTAS_SEED,
    'map-caderneta': { ...FESTAS_SEED, 'braga-festas-v1': { v: 1, finds: BRACARA_FINDS } },
    'festas-quiz': { 'braga-festas-v1': { v: 1, finds: four } },
    'festas-stamp': { 'braga-festas-v1': { v: 1, finds: SJ_FINDS } },
    mochila: MOCHILA_SEED, 'map-mochila': MOCHILA_SEED, 'mochila-nodoc': MOCHILA_SEED, 'mochila-pets': MOCHILA_SEED,
  }[state];
  await ctx.addInitScript((seed) => {
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v));
    window.__festasEv = [];
    window.addEventListener('p3d:event', (e) => window.__festasEv.push(e.detail));
  }, seed);
  const page = await ctx.newPage();
  const errors = [];
  const urls = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('request', (r) => urls.push(r.url()));
  const G = { page, tag, sizeId, touch, lang, errors, urls };
  try {
    await page.clock.setFixedTime(new Date(FESTAS_CLOCK[state]));
    if (state === 'mochila-nodoc') await page.route('**/data/mochila.json*',(r) => r.fulfill({ status: 404, body: '' }));
    // festas-stamp: the calendar answer waits until the check lets it go
    // (the spec's 2 s hold ends before the walk is up, so the hold is open-ended)
    let release = () => {};
    if (state === 'festas-stamp') {
      const held = new Promise((r) => { release = r; });
      await page.route('**/data/calendar.json*', async (route) => { await held; await route.continue(); });
    }
    G.release = () => release();
    await page.goto(gateUrl(state, lang), { waitUntil: 'load', timeout: 90000 });
    await waitPage(page, state === 'mission-daily' ? 'talk' : isWalkState(state) ? 'walk' : 'map');
    if (state === 'festas-off') await gateFestasOff(G, urls);
    if (state === 'caderneta') await gateCaderneta(G);
    if (state === 'map-caderneta') await gateMapCaderneta(G);
    if (state === 'festas-find') await gateFestasFind(G);
    if (state === 'festas-quiz') await gateFestasQuiz(G);
    if (state === 'festas-stamp') await gateFestasStamp(G);
    if (state === 'festas-quiet') await gateFestasQuiet(G);
    if (state === 'festas-daily') await gateFestasDaily(G);
    if (state === 'mission-daily') await gateMissionDaily(G);
    if (state === 'festas-find-guide') await gateFestasFindGuide(G);
    if (state === 'festas-find-learn') await gateFestasFindLearn(G);
    if (state === 'caderneta-learn') await gateCadernetaLearn(G);
    if (state === 'mochila') await gateMochila(G);
    if (state === 'mochila-pets') await gateMochila(G, true);
    if (state === 'map-mochila') await gateMapMochila(G);
    if (state === 'mochila-nodoc') await gateMochilaNoDoc(G, ctx);
    release();
    ok(errors.length === 0, `${tag}: no page error${errors.length ? ' — ' + errors[0] : ''}`);
  } catch (e) {
    ok(false, `${tag}: ${String(e).slice(0, 160)}`);
    try { await page.screenshot({ path: join(SHOTS, `gate-${state}.${sizeId}.${lang}-fail.png`) }); } catch { /* gone */ }
  }
  await ctx.close();
}

async function gateFestasOff(G, urls) {
  const { page, tag, sizeId, touch } = G;
  ok(await page.evaluate(() => window.__braga.walk?.active && window.__braga.hud?.state.mode === 'walk'), `${tag}: walk entry under ?hud=2 without festas`);
  await page.waitForTimeout(1500);
  await tapSel(G, '#hud .hud-menu-btn');
  await page.waitForTimeout(250);
  const items = await page.evaluate(() => [...document.querySelectorAll('#hud-menu [role^=menuitem]')].map((b) => b.textContent.trim()));
  await page.keyboard.press('Escape');
  ok(!items.includes(CADERNETA[G.lang]), `${tag}: no Caderneta menu item (${items.join(', ')})`);
  ok(await page.evaluate(() => !document.getElementById('caderneta-toggle') && !window.__braga.caderneta), `${tag}: no Caderneta tools button and no __braga.caderneta`);
  const bad = urls.filter((u) => /festas|caderneta|quest\.json/.test(u));
  ok(bad.length === 0, `${tag}: no festas.json, quest.json or festas chunk request${bad.length ? ' — ' + bad.join(', ') : ''}`);
  const ev = await page.evaluate(() => window.__festasEv.map((d) => d.name).filter((n) => /^festa_|^daily_done$/.test(n)));
  ok(ev.length === 0, `${tag}: no festa_* or daily_done event (${ev.join(', ')})`);
  await common(page, tag, sizeId, touch, ' (festas-off)');
}

async function gateCaderneta(G) {
  const { page, tag, sizeId, touch, lang } = G;
  if (!ok(await until(page, () => !!window.__braga.caderneta, null, 20000), `${tag}: __braga.caderneta exists`)) return;
  const before = await readSaves(page);
  if (!ok(await openCadMenu(G), `${tag}: the menu item opens the caderneta sheet`)) return;
  const m = await page.evaluate(() => ({
    secs: [...document.querySelectorAll('.cad-sec')].map((s) => s.dataset.sec),
    rows: Object.fromEntries([...document.querySelectorAll('.cad-sec')].map((s) => [s.dataset.sec, [...s.querySelectorAll('.cad-row, .cad-line')].map((r) => r.textContent.trim())])),
    height: window.__braga.hud.state.height,
  }));
  ok(m.secs.join() === 'festas,traditions,missions,routes,azulejo,words,week', `${tag}: sections in order (${m.secs.join(', ')})`);
  ok(/450/.test(m.rows.missions[0]) && m.rows.missions.slice(1).every((r) => /—$/.test(r)), `${tag}: missions rows equal the save (${m.rows.missions.join(' | ')})`);
  ok(/ 1\/5 /.test(m.rows.routes[0]) && /1$/.test(m.rows.routes[0]) && / 0\/5 /.test(m.rows.routes[1]), `${tag}: routes rows equal the quest save (${m.rows.routes.join(' | ')})`);
  ok(/2/.test(m.rows.azulejo[0]) && /1200/.test(m.rows.azulejo[0]), `${tag}: azulejo row equals the game save (${m.rows.azulejo[0]})`);
  ok(m.rows.festas.length === 2 && m.rows.festas.every((r) => / 0\/5$/.test(r)) && m.rows.traditions.length === 6, `${tag}: festas rows 0/5 and six traditions (${m.rows.festas.join(' | ')})`);
  ok(await page.evaluate(() => document.querySelectorAll('.cad-phrasebook').length) === 0, `${tag}: [F7] no phrase book button without learn=1`);
  await cadFooter(G);
  await common(page, tag, sizeId, touch, ' (caderneta sheet)');
  await shot(page, `caderneta.${sizeId}.${lang}`);
  await page.keyboard.press('Escape');
  ok(await until(page, () => window.__braga.hud.openId === null, null, 3000), `${tag}: Escape closes the Caderneta`);
  const after = await readSaves(page);
  const fest = (s) => { const o = s ? JSON.parse(s) : {}; return JSON.stringify([o.finds ?? {}, o.stamps ?? {}, o.quiz ?? {}]); };
  ok(SAVE_KEYS.slice(0, 3).every((k) => before[k] === after[k]) && fest(before['braga-festas-v1']) === fest(after['braga-festas-v1']), `${tag}: the missions, quest and game saves and festas finds, stamps and quiz are unchanged`);
}

async function gateMapCaderneta(G) {
  const { page, tag, sizeId, touch, lang } = G;
  if (!ok(await until(page, () => !!window.__braga.caderneta && !!document.getElementById('caderneta-toggle'), null, 20000), `${tag}: __braga.caderneta and the tools button exist`)) return;
  // hud-one-v1 G4: the Sé place card is open first; the Caderneta closes it
  await page.evaluate(() => { location.hash = 'place=se-braga'; });
  ok(await until(page, () => !!document.querySelector('.callout.is-open'), null, 8000), `${tag}: the Sé place card is open first`);
  if (!(await page.locator('#caderneta-toggle').isVisible())) await openToolsSheet(G);
  await tapSel(G, '#caderneta-toggle');
  if (!ok(await until(page, () => window.__braga.hud.openId === 'caderneta' && window.__braga.hud.state.mode === 'map' && !!document.querySelector('.cad'), null, 8000), `${tag}: the tools button opens the Caderneta in map mode`)) return;
  const legacy = await page.evaluate((sel) => document.querySelector(sel)?.id ?? null, LEGACY_PANELS);
  ok(legacy === null, `${tag}: [G4] no legacy map panel while the Caderneta is open (${legacy})`);
  await tapIn(G, '.cad-row[data-id="bracara"]');
  const q = await page.evaluate(() => ({ expanded: document.querySelector('.cad-row[data-id="bracara"]').getAttribute('aria-expanded'), tokens: [...document.querySelectorAll('.cad-quiz button[data-token]')].map((b) => b.dataset.token) }));
  ok(q.expanded === 'true' && q.tokens.length === 3 && q.tokens.includes('fim-seculo-i-ac'), `${tag}: the bracara row (5/5) holds the quiz (${q.tokens.join(', ')})`);
  ok(await page.evaluate(() => document.querySelectorAll('.cad-phrasebook').length) === 0, `${tag}: [F7] no phrase book button in map mode`);
  await cadFooter(G);
  await tapIn(G, '.cad-quiz button[data-token="seculo-xv"]');
  const w = await page.evaluate(() => { const b = document.querySelector('.cad-quiz button[data-token="seculo-xv"]'); return { tried: b.classList.contains('is-tried'), disabled: b.disabled, status: document.querySelector('.cad-quiz [role=status]').textContent.trim() }; });
  ok(w.tried && w.disabled && w.status === FESTAS_WRONG[lang], `${tag}: a wrong answer is .is-tried and disabled; status "${w.status}"`);
  await common(page, tag, sizeId, touch, ' (map-caderneta sheet)');
  await shot(page, `map-caderneta.${sizeId}.${lang}`);
  await tapIn(G, '.cad-quiz button[data-token="fim-seculo-i-ac"]');
  const r = await page.evaluate(() => ({
    stamp: JSON.parse(localStorage.getItem('braga-festas-v1') || '{}').quiz?.['bracara-fundacao']?.stamp,
    ev: window.__festasEv.filter((d) => d.name === 'festa_set_done').map((d) => ({ route: d.route, attempt: d.attempt, type: d.type })),
    right: document.querySelector('.cad-quiz button[data-token="fim-seculo-i-ac"]').classList.contains('is-right'),
    locked: [...document.querySelectorAll('.cad-quiz button[data-token]')].every((b) => b.disabled),
  }));
  ok(r.stamp === 'plain' && r.right && r.locked, `${tag}: right on the second try: stamp ${r.stamp}, .is-right ${r.right}, options locked ${r.locked}`);
  ok(r.ev.length === 1 && r.ev[0].route === 'bracara' && r.ev[0].attempt === 2 && r.ev[0].type === 'plain', `${tag}: festa_set_done ${JSON.stringify(r.ev)}`);
  await page.evaluate(() => document.getElementById('walk-toggle').click());
  ok(await until(page, () => window.__braga.walk?.active && window.__braga.hud.state.mode === 'walk' && window.__braga.hud.openId === null, null, 90000), `${tag}: walk entry closes the Caderneta`);
}

// ---- play-mobile-v3 Phase 3: the Mochila sheet (docs/specs/play-mobile-v3-phase-3.md, Gates 3 to 5)
const MO_DOC = JSON.parse(readFileSync(join(ROOT, 'data/mochila.json'), 'utf8'));
// Phase 4: the raw landmark rows (id, name_pt, name_ru, lat, lon, category) and the pt and en locale names
const LANDMARKS = JSON.parse(readFileSync(join(ROOT, 'data/landmarks.json'), 'utf8'));
const LOC = { en: (await import(pathToFileURL(join(ROOT, 'src/locales/en.js')).href)).landmarks, pt: (await import(pathToFileURL(join(ROOT, 'src/locales/pt.js')).href)).landmarks };
const NOT_REVIEWED = { pt: ' · Não revisto', en: ' · Not reviewed', ru: ' · Не проверено' };
const PLAY3_POSTAL = { pt: 'Postal novo: ', en: 'New postcard: ', ru: 'Новая открытка: ' };
const MO_TITLE = { en: 'Backpack', pt: 'Mochila', ru: 'Рюкзак' };
const MO_SECS = ['books', 'souvenirs', 'park', 'finds', 'stamps', 'postcards', 'words', 'badges'];
const MO_HEAD = {
  en: ['Books', 'Souvenirs', 'Parque da Rodovia', 'Finds', 'Stamps', 'Postcards', 'Words', 'Badges'],
  pt: ['Livros', 'Lembranças', 'Parque da Rodovia', 'Achados', 'Carimbos', 'Postais', 'Palavras', 'Emblemas'],
  ru: ['Книги', 'Сувениры', 'Парк Родовия', 'Находки', 'Штампы', 'Открытки', 'Слова', 'Значки'],
};
// Phase 6: with play3=mochila,pets the Amigos section stands after the postcards
const FRIENDS_AT = MO_SECS.indexOf('postcards') + 1;
const MO_SECS_PETS = MO_SECS.toSpliced(FRIENDS_AT, 0, 'friends');
const MO_HEAD_PETS = Object.fromEntries(Object.entries(MO_HEAD).map(([l, h]) => [l, h.toSpliced(FRIENDS_AT, 0, { en: 'Friends', pt: 'Amigos', ru: 'Друзья' }[l])]));
const PETS_DOC = JSON.parse(readFileSync(join(ROOT, 'data/pets.json'), 'utf8'));
const moCount = (lang, have, total) => ({ en: `${have} of ${total}`, pt: `${have} de ${total}`, ru: `${have} из ${total}` })[lang];
const moLine = (l, lang) => (l[lang] || l.en || '');
const moGloss = (l, lang) => (lang === 'ru' ? l.ru || l.en : l.en);
const MO_LOCALE = { pt: 'pt-PT', en: 'en-GB', ru: 'ru-RU' };
// the grid table of Body: sheet width, then [columns, slot width] for plain and for captioned slots
const MO_GRID = {
  'phone-p': { full: [390, 5, 64.8, 3, 113.3], peek: [366, 4, 77.0, 3, 105.3] },
  'phone-l': { panel: [288, 3, 79.3, 2, 123.0] },
  tablet: { panel: [328, 4, 67.5, 3, 92.7] },
  desktop: { panel: [340, 4, 70.5, 3, 96.7] },
};
const moEv = (page) => page.evaluate(() => window.__festasEv.filter((d) => d.name === 'mochila_open').map((d) => ({ type: d.type, route: d.route, stop: d.stop })));
const moOpen = (page, arg = '') => page.evaluate((a) => window.__braga.play3.mochila.open(a || undefined), arg);
const moUp = (page) => until(page, () => window.__braga.hud.openId === 'mochila' && !!document.querySelector('.mo'), null, 8000);

// the first row of a grid and its slot width, and the number of rows
const moGridRead = (page, sec) => page.evaluate((sec) => {
  const slots = [...document.querySelectorAll(`[data-sec="${sec}"] .mo-slot`)];
  const tops = slots.map((s) => Math.round(s.getBoundingClientRect().top));
  const first = tops[0];
  const row = tops.filter((t) => Math.abs(t - first) <= 1).length;
  const rows = new Set(tops.map((t) => Math.round(t / 4))).size;
  return { n: slots.length, row, rows, w: slots[0].getBoundingClientRect().width, sheet: document.querySelector('.hud-sheet').getBoundingClientRect().width };
}, sec);

async function moLayout(G, height, pets = false) {
  const { page, tag, sizeId } = G;
  const exp = MO_GRID[sizeId][height === 'full' || height === 'peek' ? height : 'panel'];
  const p = await moGridRead(page, 'postcards');
  if (pets) {
    // the friends grid is a plain .mo-grid like the postcards: the same first row and slot width
    const f = await moGridRead(page, 'friends');
    ok(f.n === 20 && f.row === exp[1] && Math.abs(f.w - exp[2]) <= 1 && f.rows === Math.ceil(20 / exp[1]), `${tag} ${height}: 20 friends, first row ${f.row} slots of ${f.w.toFixed(1)} px in ${f.rows} rows (want ${exp[1]}, ${exp[2]}, ${Math.ceil(20 / exp[1])})`);
  }
  const c = await moGridRead(page, 'badges');
  const b = await moGridRead(page, 'books');
  const near = (a, e) => Math.abs(a - e) <= 1;
  ok(near(p.sheet, exp[0]), `${tag} ${height}: the sheet is ${p.sheet} px wide (want ${exp[0]})`);
  ok(p.row === exp[1] && near(p.w, exp[2]), `${tag} ${height}: postcards first row ${p.row} slots of ${p.w.toFixed(1)} px (want ${exp[1]}, ${exp[2]})`);
  ok(c.row === exp[3] && near(c.w, exp[4]), `${tag} ${height}: badges first row ${c.row} slots of ${c.w.toFixed(1)} px (want ${exp[3]}, ${exp[4]})`);
  ok(b.row === Math.min(3, exp[3]) && b.n === 3, `${tag} ${height}: the books grid holds 3 and its first row ${b.row}`);
  const total = LANDMARKS.length + MO_DOC.sights.length; // 30 + N (Phase 4, P4-D19)
  const rows = Math.ceil(total / exp[1]); // 30 postcards were 6, 8, 10, 8, 8 rows: ceil(30 / columns)
  ok(p.n === total && p.rows === rows, `${tag} ${height}: ${total} postcards in ${p.rows} rows (want ${rows})`);
  const o = await page.evaluate(() => {
    const slots = [...document.querySelectorAll('.mo-slot')].map((s) => s.getBoundingClientRect());
    const body = document.querySelector('.hud-sheet-body');
    return {
      small: slots.filter((r) => r.width < 63.5 || r.height < 63.5).length,
      cap: [...document.querySelectorAll('.mo-cap')].filter((c) => c.scrollWidth > c.clientWidth + 1).length,
      hscroll: body.scrollWidth > body.clientWidth + 1,
    };
  });
  ok(o.small === 0 && o.cap === 0 && !o.hscroll, `${tag} ${height}: slots at least 64 px, no caption overflow, no horizontal scroll (${JSON.stringify(o)})`);
}

async function gateMochila(G, pets = false) {
  const { page, tag, sizeId, touch, lang } = G;
  const ui = MO_DOC.ui, L = (l) => moLine(l, lang);
  if (!ok(await until(page, () => window.__braga.walk?.active && !!window.__braga.learn && typeof window.__braga.play3?.mochila?.open === 'function', null, 90000), `${tag}: walk, learn and __braga.play3.mochila exist`)) return;
  // pets implies dress: both groups join the scene after the walk starts, so the names are read once both exist (edit 9)
  if (pets) ok(await until(page, () => !!window.__braga.play3.pets && !!window.__braga.play3.dressing, null, 30000), `${tag}: __braga.play3.pets and .dressing exist`);
  const before = await readSaves(page);
  const sceneNames = () => page.evaluate(() => window.__braga.scene.children.map((o) => o.name || o.type).sort());
  const names0 = await sceneNames();
  // 1. open: key B on desktop, the menu item on touch
  await tapSel(G, '#hud .hud-menu-btn');
  const kbd = await page.evaluate(() => { const k = document.querySelector('#hud-menu [data-menu-id="mochila"] kbd.hud-menu-kbd'); return k ? { text: k.textContent, shown: k.getBoundingClientRect().width > 0 } : null; });
  ok(kbd && (touch ? !kbd.shown : kbd.shown && kbd.text === 'B'), `${tag}: [1] the menu key hint is "B" and visible on desktop, hidden on touch (${JSON.stringify(kbd)})`);
  if (touch) await tapSel(G, '#hud-menu [data-menu-id="mochila"]');
  else {
    await page.keyboard.press('Escape');
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('KeyB');
  }
  if (!ok(await moUp(page), `${tag}: [1] the Mochila opens (${touch ? 'menu item' : 'key B'})`)) return;
  const s1 = await page.evaluate(() => ({ height: window.__braga.hud.state.height, title: document.querySelector('.hud-sheet-title').textContent.trim() }));
  ok((sizeId === 'phone-p' ? s1.height === 'full' : true) && s1.title === MO_TITLE[lang], `${tag}: [1] the sheet is full height with the title "${MO_TITLE[lang]}" (${JSON.stringify(s1)})`);
  const ev1 = await moEv(page);
  ok(ev1.length === 1 && ev1[0].type === null && ev1[0].route === null && ev1[0].stop === null, `${tag}: [1] one mochila_open, type, route and stop null (${JSON.stringify(ev1)})`);
  // 2. sections and headings
  const sec = await page.evaluate(() => [...document.querySelectorAll('.mo > section.mo-sec')].map((s) => {
    const ti = s.querySelector('.mo-title'), co = s.querySelector('.mo-count'), h = s.querySelector('h3.mo-h');
    return { id: s.dataset.sec, title: ti?.textContent, count: co?.textContent ?? null, sameTop: co ? ti.offsetTop === co.offsetTop : true, oneLine: h.getBoundingClientRect().height <= 1.5 * parseFloat(getComputedStyle(h).lineHeight) };
  }));
  const secWant = pets ? MO_SECS_PETS : MO_SECS, headWant = pets ? MO_HEAD_PETS : MO_HEAD;
  ok(sec.map((s) => s.id).join() === secWant.join(), `${tag}: [2] sections in order (${sec.map((s) => s.id).join()})`);
  ok(sec.every((s, i) => s.title === headWant[lang][i]), `${tag}: [2] titles in ${lang} (${sec.map((s) => s.title).join(' | ')})`);
  ok(sec.every((s) => s.sameTop && s.oneLine), `${tag}: [2] no heading wraps`);
  // 3. counts equal the seeds
  const cnt = Object.fromEntries(sec.map((s) => [s.id, s.count]));
  const want = { souvenirs: moCount(lang, 3, 12), finds: moCount(lang, 6, 10), postcards: moCount(lang, 2, LANDMARKS.length + MO_DOC.sights.length), ...(pets ? { friends: moCount(lang, 0, 20) } : {}), badges: moCount(lang, 0, MO_DOC.badges.length) };
  ok(JSON.stringify(Object.fromEntries(Object.keys(want).map((k) => [k, cnt[k]]))) === JSON.stringify(want) && cnt.books === null && cnt.stamps === null && cnt.words === null, `${tag}: [3] counts ${JSON.stringify(cnt)}`);
  if (!pets) ok(cnt.friends === undefined, `${tag}: [3] no friends section without play3=pets`);
  else {
    // 20 unmet tiles, the caption "?", the ids of data/pets.json in roster order, the aria-label, and the detail line
    const fr = await page.evaluate(() => [...document.querySelectorAll('[data-sec="friends"] .mo-slot')].map((b) => ({ id: b.dataset.id, empty: b.classList.contains('is-empty'), cap: b.querySelector('.mo-cap')?.textContent, label: b.getAttribute('aria-label') })));
    const label = `${MO_HEAD_PETS[lang][FRIENDS_AT]} · ${moLine(MO_DOC.ui.empty, lang)}`;
    ok(fr.length === 20 && fr.map((f) => f.id).join() === PETS_DOC.residents.map((r) => r.id).join() && fr.every((f) => f.empty && f.cap === '?' && f.label === label), `${tag}: [3] 20 unmet friend tiles in roster order, caption "?", aria-label "${label}" (${fr.length}, ${fr[0]?.label})`);
    await tapIn(G, '[data-sec="friends"] .mo-slot');
    const fd = await page.evaluate(() => document.querySelector('[data-sec="friends"] .mo-detail .mo-empty')?.textContent ?? null);
    ok(fd === moLine(MO_DOC.ui.empty, lang), `${tag}: [3] the friend detail shows ui.empty (${fd})`);
    await tapIn(G, '[data-sec="friends"] .mo-slot');
  }
  const held = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.mo-sec')].map((s) => [s.dataset.sec, [...s.querySelectorAll('.mo-slot:not(.is-empty)')].map((b) => b.dataset.id)])));
  ok(held.souvenirs.join() === 'pastel,azulejo,martelinho' || [...held.souvenirs].sort().join() === 'azulejo,martelinho,pastel', `${tag}: [3] held souvenirs are pastel, martelinho, azulejo (${held.souvenirs})`);
  ok(held.finds.length === 6 && held.finds.includes('bracara/cidade'), `${tag}: [3] six held finds incl. bracara/cidade (${held.finds.length})`);
  ok(held.postcards.sort().join() === 'arco-porta-nova,se-braga', `${tag}: [3] held postcards (${held.postcards})`);
  const stamps = await page.evaluate(() => [...document.querySelectorAll('[data-sec="stamps"] .mo-slot')].map((b) => [b.dataset.id, !b.classList.contains('is-empty')]));
  ok(JSON.stringify(stamps) === JSON.stringify([['sao-joao:quiz', false], ['sao-joao:2025', true], ['bracara:quiz', false], ['route:two-thousand-years', true], ['route:old-town-on-foot', false], ['shards', true]]), `${tag}: [3] six stamp slots (${JSON.stringify(stamps)})`);
  // 4. layout, at full and, on phone-p, at peek
  await moLayout(G, sizeId === 'phone-p' ? 'full' : 'panel', pets);
  if (sizeId === 'phone-p') {
    await snap(page, false);
    await page.waitForTimeout(450);
    ok((await hudSt(page)).height === 'peek', `${tag}: the handle snaps to peek`);
    await moLayout(G, 'peek', pets);
    await shot(page, `mochila.${sizeId}.${lang}.peek`);
    await snap(page, true);
    await page.waitForTimeout(450);
    ok((await hudSt(page)).height === 'full', `${tag}: the handle snaps back to full`);
  }
  // 5. detail
  const detail = (s) => page.evaluate((s) => {
    const d = document.querySelector(`[data-sec="${s}"] .mo-detail`);
    const q = (c) => d.querySelector(c)?.textContent ?? null;
    const h = (c) => d.querySelector(c)?.getBoundingClientRect().height ?? 0;
    return { word: q('.mo-word'), gloss: q('.mo-gloss'), sent: q('.mo-sent'), tr: q('.mo-tr'), years: q('.mo-years'), empty: q('.mo-empty'), hint: q('.mo-hint'), date: q('.mo-date'), say: d.querySelector('.mo-say') ? h('.mo-say') : null, src: d.querySelector('a.mo-src') ? { href: d.querySelector('a.mo-src').href, target: d.querySelector('a.mo-src').target, rel: d.querySelector('a.mo-src').rel, h: h('a.mo-src') } : null, imgs: d.querySelectorAll('figure.mo-photo img').length, cap: d.querySelector('figure.mo-photo figcaption')?.textContent ?? null, kids: d.children.length };
  }, s);
  const pressed = (id) => page.evaluate((id) => document.querySelector(`.mo-slot[data-id="${id}"]`).getAttribute('aria-pressed'), id);
  const item = (id) => MO_DOC.items.find((x) => x.id === id);
  await tapIn(G, '.mo-slot[data-id="pastel"]');
  let d = await detail('souvenirs');
  const pastel = item('pastel');
  ok(await pressed('pastel') === 'true' && d.word === pastel.word.pt && d.gloss === L(pastel.gloss) && d.sent === pastel.sentence.pt && d.src === null, `${tag}: [5] pastel detail (${d.word} | ${d.gloss} | ${d.sent})`);
  ok(lang === 'pt' ? d.tr === null : d.tr === moGloss(pastel.sentence, lang), `${tag}: [5] pastel translation line (${d.tr})`);
  ok(d.say === null || d.say >= 43.5, `${tag}: [5] Ouvir, when present, is 44 px high (${d.say})`);
  await shot(page, `mochila-detail-pastel.${sizeId}.${lang}`);
  await tapIn(G, '.mo-slot[data-id="martelinho"]');
  d = await detail('souvenirs');
  const mart = item('martelinho'), srcUrl = MO_DOC.sources.find((x) => x.id === mart.source)?.url;
  ok(d.years === ui.years[lang].replace('{list}', '2026') && d.src && d.src.href === srcUrl && d.src.target === '_blank' && /noopener/.test(d.src.rel) && d.src.h >= 43.5, `${tag}: [5] martelinho years and source link (${d.years} | ${JSON.stringify(d.src)})`);
  await tapIn(G, '.mo-slot[data-id="guitarra"]');
  d = await detail('souvenirs');
  ok(d.empty === L(ui.empty) && d.hint === L(item('guitarra').hint) && d.word === null && await pressed('martelinho') === 'false', `${tag}: [5] empty slot detail (${d.empty} | ${d.hint}) and the previous detail is cleared`);
  await shot(page, `mochila-detail-empty.${sizeId}.${lang}`);
  const imgReqs = () => G.urls.filter((u) => /\/assets\/img\//.test(u)).length;
  await tapIn(G, '.mo-slot[data-id="se-braga"]');
  await page.waitForTimeout(600);
  d = await detail('postcards');
  const expDate = await page.evaluate(([loc]) => new Intl.DateTimeFormat(loc, { dateStyle: 'long', timeZone: 'UTC' }).format(Date.UTC(2026, 9, 1)), [MO_LOCALE[lang]]);
  ok(d.date === expDate && d.imgs === 1 && d.cap, `${tag}: [5] postcard se-braga date "${d.date}" and one photo with a caption (${d.imgs} | ${d.cap})`);
  const r0 = imgReqs();
  await tapIn(G, '.mo-slot[data-id="arco-porta-nova"]');
  await page.waitForTimeout(600);
  d = await detail('postcards');
  ok(d.imgs === 1 && imgReqs() - r0 <= 1, `${tag}: [5] arco-porta-nova: one photo in the section, ${imgReqs() - r0} new image request(s)`);
  await tapIn(G, '.mo-slot[data-id="pastel"]');
  await tapIn(G, '.mo-slot[data-id="pastel"]');
  d = await detail('souvenirs');
  ok(d.kids === 0 && await pressed('pastel') === 'false', `${tag}: [5] a second press clears the detail and aria-pressed`);
  // 6. books
  await tapIn(G, '.mo-slot[data-id="caderneta"]');
  ok(await until(page, () => window.__braga.hud.openId === 'caderneta' && !document.querySelector('.mo'), null, 8000), `${tag}: [6] the Caderneta book opens the Caderneta and closes the Mochila`);
  await moOpen(page, 'postcards');
  ok(await moUp(page), `${tag}: [6] the Mochila reopens`);
  const ev6 = await moEv(page);
  ok(ev6.length === 2 && ev6[1].type === 'postcards', `${tag}: [6] mochila_open with type postcards (${JSON.stringify(ev6)})`);
  const guia = await page.evaluate(() => document.querySelector('.mo-slot[data-id="guia"]').getAttribute('aria-disabled'));
  await tapIn(G, '.mo-slot[data-id="guia"]');
  ok(guia === null && await until(page, () => window.__braga.hud.openId === 'learn' && !document.querySelector('.mo'), null, 8000), `${tag}: [6] Guia is enabled and opens the phrase book (aria-disabled ${guia})`);
  // 7. words
  await moOpen(page, 'words');
  await moUp(page);
  const w = await page.evaluate(() => ({ btn: [...document.querySelectorAll('[data-sec="words"] button.mo-learn')].map((b) => b.textContent), ring: document.querySelectorAll('.mo-ring').length, nolearn: document.querySelectorAll('p.mo-nolearn').length, guiaN: document.querySelectorAll('.mo-slot[data-id="guia"] .mo-n').length }));
  ok(w.btn.length === 1 && w.btn[0] === L(ui.open_book) && w.ring === 0 && w.nolearn === 0 && w.guiaN === 0, `${tag}: [7] Palavras holds the button "${L(ui.open_book)}" and no ring, no count (${JSON.stringify(w)})`);
  const ev7 = await moEv(page);
  ok(ev7.length === 3 && ev7[2].type === 'words', `${tag}: [7] mochila_open type words`);
  await tapIn(G, '[data-sec="words"] button.mo-learn');
  ok(await until(page, () => window.__braga.hud.openId === 'learn' && !document.querySelector('.mo'), null, 8000), `${tag}: [7] the Palavras button opens the phrase book`);
  await moOpen(page);
  ok(await moUp(page), `${tag}: [7] the Mochila reopens for the key steps`);
  // 8. keys (desktop)
  if (!touch) {
    const key = async (k) => { await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press(k); await page.waitForTimeout(500); };
    const oid = () => page.evaluate(() => window.__braga.hud.openId);
    await key('KeyB');
    ok(await oid() === null, `${tag}: [8] B closes the open sheet`);
    await key('KeyB');
    ok(await moUp(page), `${tag}: [8] B opens it again`);
    await shot(page, `mochila-key-b.${sizeId}.${lang}`);
    await page.keyboard.press('Escape');
    ok(await until(page, () => window.__braga.hud.openId === null, null, 3000), `${tag}: [8] Esc closes it`);
    await tapSel(G, '#hud .hud-menu-btn');
    await page.keyboard.press('KeyB');
    ok(await moUp(page) && await page.evaluate(() => !window.__braga.hud.state.menuOpen), `${tag}: [8] B with the menu open closes the menu and opens the sheet`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.evaluate(() => { const i = document.createElement('input'); i.id = 'mo-test-input'; document.body.append(i); i.focus(); });
    await page.keyboard.press('KeyB');
    await page.waitForTimeout(600);
    ok(await oid() === null, `${tag}: [8] B inside a text field does nothing`);
    await page.evaluate(() => { document.getElementById('mo-test-input').remove(); const d = document.createElement('div'); d.textContent = 'x'; window.__braga.hud.open('mission', d, {}); });
    await key('KeyB');
    ok(await oid() === 'mission', `${tag}: [8] B with a mission dialogue open does nothing`);
    await page.evaluate(() => window.__braga.hud.close('mission'));
    await page.evaluate(() => { const d = document.createElement('div'); d.textContent = 'x'; window.__braga.play3.mochila.open(); window.__braga.hud.open('mission', d, {}); });
    await page.waitForTimeout(1500);
    ok(await oid() === 'mission' && await page.evaluate(() => !document.querySelector('.mo')), `${tag}: [8] the race: a sheet that opened during the wait wins`);
    await page.evaluate(() => window.__braga.hud.close('mission'));
  } else await page.evaluate(() => window.__braga.hud.close('mochila'));
  // 9. saves
  const after = await readSaves(page);
  const fest = (s) => { const o = s ? JSON.parse(s) : {}; return JSON.stringify([o.finds ?? {}, o.stamps ?? {}, o.quiz ?? {}]); };
  ok(SAVE_KEYS.slice(0, 3).every((k) => before[k] === after[k]) && fest(before['braga-festas-v1']) === fest(after['braga-festas-v1']), `${tag}: [9] the missions, quest and game saves and festas finds, stamps and quiz are unchanged`);
  ok(after['braga-mochila-v1'] === JSON.stringify(MOCHILA_SEED['braga-mochila-v1']) && await page.evaluate(() => localStorage.getItem('braga-mochila-v1-bad')) === null, `${tag}: [9] braga-mochila-v1 equals its seed and no -bad copy exists`);
  await page.evaluate(() => window.__braga.caderneta.open());
  await until(page, () => !!document.querySelector('.cad'), null, 8000);
  const same = await page.evaluate(async () => JSON.stringify(await window.__braga.caderneta.buildModel()) === JSON.stringify(window.__braga.caderneta.model()));
  ok(same, `${tag}: [9] buildModel() equals model() after a Caderneta open`);
  const game = await page.evaluate(() => localStorage.getItem('braga-game-braga'));
  await page.evaluate(() => localStorage.setItem('braga-game-braga', JSON.stringify({ found: { s1: 1, s2: 1, s3: 1 }, score: 0, best: 1200, bestCombo: 3 })));
  const diff = await page.evaluate(async () => ({ built: (await window.__braga.caderneta.buildModel()).azulejo.found, kept: window.__braga.caderneta.model().azulejo.found }));
  ok(diff.built === 3 && diff.kept === 2, `${tag}: [9] buildModel() sees the new shard (${diff.built}) and leaves model() alone (${diff.kept})`);
  await page.evaluate(() => window.__braga.caderneta.open());
  await page.waitForTimeout(500);
  ok(await page.evaluate(async () => JSON.stringify(await window.__braga.caderneta.buildModel()) === JSON.stringify(window.__braga.caderneta.model())), `${tag}: [9] a second open() makes them equal again`);
  await page.evaluate((g) => localStorage.setItem('braga-game-braga', g), game);
  // 10. footer
  await moOpen(page);
  await moUp(page);
  const foot = await page.evaluate(() => { const f = [...document.querySelectorAll('.mo .fc-foot')]; return { n: f.length, last: f[0] === document.querySelector('.mo').lastElementChild, px: f[0] ? parseFloat(getComputedStyle(f[0]).fontSize) : 0 }; });
  ok(foot.n === 1 && foot.last && foot.px >= 14, `${tag}: [10] one .fc-foot, last child, ${foot.px} px`);
  // 11. images: every icon request aborted, then the glyphs
  const ICON_RE = /\/assets\/mochila\/[^/]+\.webp(\?v=\d+)?$/;
  await page.route(ICON_RE, (r) => r.abort());
  await moOpen(page);
  await moUp(page);
  const gone = await until(page, () => !document.querySelector('.mo img.mo-ic'), null, 8000);
  const slots = await page.evaluate(() => [...document.querySelectorAll('.mo-slot')].filter((b) => !b.querySelector('svg.mo-ic')).map((b) => b.dataset.id));
  ok(gone && slots.length === 0, `${tag}: [11] with every icon request aborted each slot shows its glyph (img left: ${!gone}; slots without a glyph: ${slots.join(',')})`);
  const uniq = [...new Set(G.urls.filter((u) => ICON_RE.test(u)))];
  const iconCap = 32 + (pets ? 2 : 0); // with Amigos shown cat.webp and dog.webp are requested too (they may 404 until the art lands)
  ok(uniq.length <= iconCap && uniq.every((u) => u.endsWith(`?v=${MO_DOC.icon_v}`)), `${tag}: [11] ${uniq.length} unique icon URLs (at most ${iconCap}), each with ?v=${MO_DOC.icon_v}`);
  await page.unroute(ICON_RE);
  await page.evaluate(() => window.__braga.hud.close('mochila'));
  // 12. the scene graph is unchanged
  await moOpen(page);
  await moUp(page);
  await until(page, () => [...document.images].filter((i) => i.closest('.mo')).every((i) => i.complete), null, 8000);
  // by name: a group that joins late (pets, dressing) no longer fails the check, a stray scene object still does
  const namesOpen = await sceneNames();
  await page.evaluate(() => window.__braga.hud.close('mochila'));
  const namesShut = await sceneNames();
  const extras = namesShut.filter((x) => !names0.includes(x));
  const okExtras = extras.every((x) => pets && (x === 'pets' || x === 'dressing'));
  ok(namesOpen.join() === namesShut.join() && names0.every((x) => namesShut.includes(x)) && okExtras, `${tag}: [12] scene names: ${names0.length} before, ${namesOpen.length} open, ${namesShut.length} closed, extras [${extras}]`);
  // 13. the shared sheet asserts and the screenshot
  await moOpen(page);
  await moUp(page);
  await until(page, () => [...document.images].filter((i) => i.closest('.mo')).every((i) => i.complete), null, 8000);
  await page.waitForTimeout(400);
  await common(page, tag, sizeId, touch, ' (mochila sheet)');
  await shot(page, `mochila.${sizeId}.${lang}`);
  await tapSel(G, sizeId === 'phone-l' ? '#hud-sheets .hud-sheet-close' : '#hud .hud-bag');
  ok(await until(page, () => window.__braga.hud.openId === null, null, 8000), `${tag}: [13] the Mochila closes from its button`);
  ok(await page.locator('#hud .hud-bag').isVisible(), `${tag}: [13] the backpack button shows in the walk`);
  await tapSel(G, '#hud .hud-bag');
  ok(await until(page, () => window.__braga.hud.openId === 'mochila', null, 8000), `${tag}: [13] the backpack button opens the Mochila`);
  // 14. last: the Mapa book ends the walk
  await tapIn(G, '.mo-slot[data-id="mapa"]');
  ok(await until(page, () => !window.__braga.walk?.active && window.__braga.hud.state.mode === 'map', null, 15000), `${tag}: [14] the Mapa book ends the walk (map mode)`);
}

async function gateMapMochila(G) {
  const { page, tag, sizeId, touch, lang } = G;
  const ui = MO_DOC.ui, L = (l) => moLine(l, lang);
  if (!ok(await until(page, () => !!document.getElementById('mochila-toggle') && typeof window.__braga.play3?.mochila?.open === 'function', null, 30000), `${tag}: __braga.play3.mochila and the tools button exist`)) return;
  await page.evaluate(() => { location.hash = 'place=se-braga'; });
  ok(await until(page, () => !!document.querySelector('.callout.is-open'), null, 8000), `${tag}: the Sé place card is open first`);
  if (!(await page.locator('#mochila-toggle').isVisible())) await openToolsSheet(G);
  await tapSel(G, '#mochila-toggle');
  if (!ok(await until(page, () => window.__braga.hud.openId === 'mochila' && window.__braga.hud.state.mode === 'map' && !!document.querySelector('.mo'), null, 8000), `${tag}: the tools button opens the Mochila in map mode`)) return;
  const legacy = await page.evaluate((sel) => document.querySelector(sel)?.id ?? null, LEGACY_PANELS);
  ok(legacy === null, `${tag}: [G4] no legacy map panel while the Mochila is open (${legacy})`);
  const b = await page.evaluate(() => ({ ids: [...document.querySelectorAll('[data-sec="books"] .mo-slot')].map((s) => s.dataset.id), guia: document.querySelector('.mo-slot[data-id="guia"]').getAttribute('aria-disabled') }));
  ok(b.ids.join() === 'caderneta,guia' && b.guia === 'true', `${tag}: the books are Caderneta and Guia, Guia disabled (${b.ids})`);
  await tapIn(G, '.mo-slot[data-id="guia"]');
  const r = await page.evaluate(() => document.querySelector('[data-sec="books"] .mo-detail .mo-reason')?.textContent ?? null);
  ok(r === L(ui.no_learn), `${tag}: Guia shows the no-learn line (${r})`);
  const wd = await page.evaluate(() => ({ line: document.querySelector('[data-sec="words"] p.mo-nolearn')?.textContent ?? null, btn: document.querySelectorAll('[data-sec="words"] button').length }));
  ok(wd.line === L(ui.no_learn) && wd.btn === 0, `${tag}: Palavras holds the no-learn line and no button (${wd.line})`);
  await common(page, tag, sizeId, touch, ' (map-mochila sheet)');
  await shot(page, `map-mochila.${sizeId}.${lang}`);
  await page.evaluate(() => document.getElementById('walk-toggle').click());
  ok(await until(page, () => window.__braga.walk?.active && window.__braga.hud.state.mode === 'walk' && window.__braga.hud.openId === null, null, 90000), `${tag}: walk entry closes the sheet`);
}

async function gateMochilaNoDoc(G, ctx) {
  const { page, tag, sizeId, touch } = G;
  // pass A: data/mochila.json answers 404
  await page.waitForTimeout(2500);
  ok(await page.evaluate(() => window.__braga.play3.mochila === null && !document.getElementById('mochila-toggle')), `${tag}: A: __braga.play3.mochila and the tools button are null`);
  await tapSel(G, '#hud .hud-menu-btn');
  const items = await page.evaluate(() => [...document.querySelectorAll('#hud-menu [data-menu-id]')].map((b) => b.dataset.menuId));
  await page.keyboard.press('Escape');
  ok(!items.includes('mochila') && items.includes('caderneta'), `${tag}: A: no Mochila menu item, the Caderneta item stays (${items})`);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => window.__braga.hud.openId === null), `${tag}: A: B opens nothing`);
  // pass B: the festas doc answers 404; a second page of the same context
  const p2 = await ctx.newPage();
  const errs = [];
  p2.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p2.clock.setFixedTime(new Date(FESTAS_CLOCK['mochila-nodoc']));
  await p2.route('**/data/festas.json*',(r) => r.fulfill({ status: 404, body: '' }));
  await p2.goto(gateUrl('mochila', G.lang), { waitUntil: 'load', timeout: 90000 });
  await waitPage(p2, 'walk');
  const G2 = { ...G, page: p2 };
  if (!ok(await until(p2, () => !!window.__braga.play3?.mochila, null, 30000), `${tag}: B: the part installs`)) { await p2.close(); return; }
  await moOpen(p2);
  ok(await moUp(p2), `${tag}: B: the sheet opens`);
  const s = await p2.evaluate(() => ({ secs: [...document.querySelectorAll('.mo > section.mo-sec')].map((x) => x.dataset.sec), finds: document.querySelectorAll('[data-sec="finds"] .mo-slot:not(.is-empty)').length, stamps: [...document.querySelectorAll('[data-sec="stamps"] .mo-slot')].map((x) => x.dataset.id) }));
  ok(s.secs.join() === MO_SECS.join() && s.finds === 0, `${tag}: B: every section, no find held (${s.secs.length}, ${s.finds})`);
  ok(s.stamps.join() === 'route:two-thousand-years,route:old-town-on-foot,shards', `${tag}: B: Carimbos shows only the route and shard slots (${s.stamps})`);
  ok(errs.length === 0, `${tag}: B: no page error${errs.length ? ' — ' + errs[0] : ''}`);
  void G2; void sizeId; void touch;
  await p2.close();
}

// ---- festas phase 3: walk play
const { spacingErrors } = await import(pathToFileURL(join(ROOT, 'src/festas-core.js')).href);
// put the walker at [lat, lon] (or the nearest free spot within 2 m)
function teleportTo(page, at) {
  return page.evaluate((at) => {
    const B = window.__braga;
    const p = B.project(at[0], at[1]);
    if (B.walk.teleport(p.x, p.z)) return true;
    const f = B.walk.freeNear(p.x, p.z, 2);
    return !!f && B.walk.teleport(f.x, f.z);
  }, at);
}
// the context button (touch) or key G (desktop), and in the same evaluate
// whether the burst is visible
function pressFesta(G) {
  return G.page.evaluate((touch) => {
    const F = window.__braga.festas;
    const before = F.objects.burst.visible;
    if (touch) document.querySelector('#hud .hud-act').click();
    else window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true }));
    return { before, after: F.objects.burst.visible };
  }, G.touch);
}
// the card note's text, and whether it is on screen inside the sheet body's
// visible box (a peek sheet clips what lies below its fold)
const noteSeen = (page) => page.evaluate(() => {
  const n = document.querySelector('#hud-sheets .fc-note');
  const r = n?.getBoundingClientRect();
  const b = n?.closest('.hud-sheet-body')?.getBoundingClientRect();
  return { text: n?.textContent.trim() ?? '', shown: !!r && !!b && r.height > 0 && r.top >= Math.max(0, b.top) && r.bottom <= Math.min(innerHeight, b.bottom) };
});
const festaSave = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('braga-festas-v1') || '{}'));
const festaEvents = (page) => page.evaluate(() => window.__festasEv.filter((d) => /^festa_|^daily_done$/.test(d.name)).map((d) => ({ name: d.name, route: d.route, stop: d.stop, attempt: d.attempt, type: d.type })));

async function gateFestasFind(G) {
  const { page, tag, sizeId, touch, lang } = G;
  await until(page, () => !!window.__braga.missions, null, 30000);
  if (!ok(await until(page, () => window.__braga.festas?.state.tokens > 0, null, 30000), `${tag}: festas draw tokens (${await page.evaluate(() => JSON.stringify(window.__braga.festas?.state ?? null)?.slice(0, 160))})`)) return;
  ok(await teleportTo(page, FIND_AT['bracara/cidade']), `${tag}: teleport to bracara/cidade`);
  const act = await until(page, () => window.__braga.hud.state.action === 'festa-pick', null, 3000);
  const a = await page.evaluate(() => {
    const k = document.querySelector('#hud .hud-key');
    const label = document.querySelector('#hud .hud-act-label')?.textContent ?? '';
    return { action: window.__braga.hud.state.action, label, chip: k?.textContent ?? '', chipShown: !!k && !k.hidden && getComputedStyle(k).display !== 'none', burst: window.__braga.festas.objects.burst.visible };
  });
  ok(act && a.action === 'festa-pick' && a.label === PICK_LABEL[lang] && a.label.length <= 8, `${tag}: action festa-pick "${a.label}" (8 characters or fewer)`);
  ok(!a.burst, `${tag}: the burst is not visible before the pickup`);
  if (touch) ok(!a.chipShown, `${tag}: no key chip at a touch size`);
  else ok(a.chipShown && a.chip === `G · ${PICK_LABEL[lang]}`, `${tag}: the key chip reads "${a.chip}"`);
  const pr = await pressFesta(G);
  ok(!pr.before && pr.after, `${tag}: the pickup shows the burst (${JSON.stringify(pr)})`);
  ok(await until(page, () => window.__braga.hud.openId === 'festa-card', null, 3000), `${tag}: the festa-card is open`);
  const s = await festaSave(page);
  ok(Number.isInteger(s.finds?.['bracara/cidade']) && s.finds['bracara/cidade'] === 20261014, `${tag}: the save has the find (${s.finds?.['bracara/cidade']})`);
  const ev = await festaEvents(page);
  ok(ev.length === 1 && ev[0].name === 'festa_find' && ev[0].route === 'bracara' && ev[0].stop === 'cidade' && ev[0].type === 'find', `${tag}: festa_find ${JSON.stringify(ev)}`);
  const foot = await page.evaluate(() => document.querySelector('#hud-sheets .fc .fc-foot')?.textContent.trim());
  ok(foot === FESTAS_FOOT[lang], `${tag}: the card footer "${foot}"`);
  ok(await page.evaluate(() => document.querySelectorAll('#hud-sheets .hud-foot').length) === 1, `${tag}: [F8] one .hud-foot in the festa card`);
  // a toast shown beside the open card (the first-walk hint) is not cut off
  const toast = await page.evaluate(() => {
    const n = document.querySelector('#hud .hud-toast');
    if (!n || n.hidden || getComputedStyle(n).display === 'none') return null;
    return { text: n.textContent.slice(0, 40), w: n.scrollWidth - n.clientWidth, h: n.scrollHeight - n.clientHeight };
  });
  if (toast) ok(toast.w <= 1 && toast.h <= 1, `${tag}: the toast "${toast.text}…" fits (overflow ${toast.w} x ${toast.h} px)`);
  await common(page, tag, sizeId, touch, ' (festa-card peek)');
  await shot(page, `festa-card.${sizeId}.${lang}`);
  const d = await page.evaluate(() => {
    const F = window.__braga.festas;
    const o = F.objects;
    return { draw: F.state.draw, shadows: [o.tokens, o.beam, o.burst].map((x) => x.castShadow) };
  });
  ok(d.draw.calls <= 3 && d.draw.tris <= 5000, `${tag}: draw ${JSON.stringify(d.draw)} (calls <= 3, tris <= 5000)`);
  ok(d.shadows.every((x) => x === false), `${tag}: tokens, beam and burst cast no shadow`);
  // every token point is free, and run-time spacing holds (metres)
  const sp = await page.evaluate(() => {
    const B = window.__braga;
    const mpu = B.projection.metresPerUnit;
    const pts = B.festas.state.points;
    const free = pts.filter((p) => !B.walk.free(p.x / mpu, p.z / mpu)).map((p) => `${p.set}/${p.find}`);
    const ms = B.missions?.state;
    const people = (ms?.people || []).map((p) => ({ id: p.id, x: p.x * mpu, z: p.z * mpu }));
    const scooters = (ms?.scooters || []).map((p, i) => ({ id: p.id ?? `s${i}`, x: p.x * mpu, z: p.z * mpu }));
    return { pts, free, people, scooters };
  });
  ok(sp.free.length === 0, `${tag}: every token point is walk.free${sp.free.length ? ' — not: ' + sp.free.join(', ') : ''}`);
  const se = spacingErrors(sp.pts, sp.people, sp.scooters);
  ok(sp.people.length > 0 && se.length === 0, `${tag}: spacingErrors empty (${sp.people.length} people, ${sp.scooters.length} scooters)${se.length ? ' — ' + se.join('; ') : ''}`);
  await page.evaluate(() => window.__braga.caderneta.open('festas'));
  ok(await until(page, () => / · 1\/5$/.test(document.querySelector('.cad-row[data-id="bracara"]')?.textContent || ''), null, 5000), `${tag}: the Caderneta shows bracara 1/5`);
  await page.evaluate(() => window.__braga.hud.close('caderneta'));
  // a Talk in range closes the card
  await page.evaluate(() => window.__braga.festas.openCard('find', 'bracara/cidade'));
  ok(await until(page, () => window.__braga.hud.openId === 'festa-card', null, 2000), `${tag}: openCard opens the cidade card again`);
  const avo = await page.evaluate(() => {
    const B = window.__braga;
    const p = B.missions?.state.people.find((q) => q.id === 'avo-minhota');
    if (!p) return false;
    const M = 1 / B.projection.metresPerUnit;
    for (const r of [3, 2.5, 3.5, 2, 4]) for (let k = 0; k < 12; k++) {
      const x = p.x + Math.cos((k * Math.PI) / 6) * r * M, z = p.z + Math.sin((k * Math.PI) / 6) * r * M;
      if (B.walk.teleport(x, z)) return true;
    }
    return false;
  });
  ok(avo, `${tag}: teleport within 4.5 m of the placed avo-minhota`);
  ok(await until(page, () => window.__braga.hud.openId === null && window.__braga.hud.state.action === 'mission-talk', null, 500), `${tag}: within 0.5 s the card closes and the action is mission-talk (${JSON.stringify(await page.evaluate(() => ({ open: window.__braga.hud.openId, action: window.__braga.hud.state.action })))})`);
  await page.evaluate(() => window.__braga.walk.stop());
  ok(await until(page, () => !window.__braga.walk.active && window.__braga.festas.state.draw.calls === 0 && window.__braga.festas.state.action === null, null, 5000), `${tag}: after walk exit draw.calls 0 and no festa action`);
}

// hud-one-v1 Phase 5 (F7, G6): a found festas word reaches the phrase book
async function gateFestasFindLearn(G) {
  const { page, tag, lang } = G;
  await until(page, () => !!window.__braga.missions, null, 30000);
  if (!ok(await until(page, () => !!window.__braga.learn, null, 30000), `${tag}: learn starts (festas on)`)) return;
  if (!ok(await until(page, () => window.__braga.festas?.state.tokens > 0, null, 30000), `${tag}: festas draw tokens`)) return;
  const before = await page.evaluate(() => window.__braga.learn.state.items);
  ok(await teleportTo(page, FIND_AT['bracara/cidade']), `${tag}: teleport to bracara/cidade`);
  ok(await until(page, () => window.__braga.hud.state.action === 'festa-pick', null, 3000), `${tag}: action festa-pick`);
  await pressFesta(G);
  ok(await until(page, () => window.__braga.hud.openId === 'festa-card', null, 3000), `${tag}: the festa-card is open`);
  const after = await page.evaluate(() => window.__braga.learn.state.items);
  ok(after === before + 1, `${tag}: learn items grow by 1 after the pickup (${before} -> ${after})`);
  await page.evaluate(() => { window.__braga.hud.close('festa-card'); window.__braga.learn.openBook(); });
  const word = FESTAS_DOC.sets.find((s) => s.id === 'bracara').finds.find((f) => f.id === 'cidade').word.pt;
  const box = `${LEARN_DATA.ui.box[lang]} 1`;
  ok(await until(page, () => window.__braga.hud.openId === 'learn', null, 3000), `${tag}: the phrase book opens`);
  const li = await page.evaluate(() => [...document.querySelectorAll('#hud-sheets .learn-item')].map((n) => ({ pt: n.querySelector('.learn-item-pt')?.textContent, box: n.querySelector('.learn-item-box')?.textContent })));
  ok(li.some((x) => x.pt === word && x.box === box), `${tag}: the book lists "${word}" at "${box}" (${JSON.stringify(li)})`);
  const ft = await page.evaluate(() => ({ learn: document.querySelectorAll('#hud-sheets .learn-footer').length, hud: document.querySelectorAll('#hud-sheets .hud-foot').length }));
  ok(ft.learn === 1 && ft.hud === 1, `${tag}: [F8] one .learn-footer and one .hud-foot in the book (${JSON.stringify(ft)})`);
  // the peek sheet on phone-p shows only the top: lift it to see the list
  if (G.sizeId === 'phone-p') { await snap(page, true); await page.waitForTimeout(450); }
  await page.waitForTimeout(400);
  await shot(page, `phrasebook-fed.${G.sizeId}.${lang}`);
}
async function gateCadernetaLearn(G) {
  const { page, tag, lang } = G;
  if (!ok(await until(page, () => !!window.__braga.caderneta, null, 20000), `${tag}: __braga.caderneta exists`)) return;
  if (!ok(await until(page, () => !!window.__braga.learn, null, 30000), `${tag}: learn starts (festas on)`)) return;
  if (!ok(await openCadMenu(G), `${tag}: the menu item opens the Caderneta`)) return;
  const n = await page.evaluate(() => ({ all: document.querySelectorAll('.cad-phrasebook').length, inWords: document.querySelectorAll('.cad-sec[data-sec="words"] > button.cad-btn.cad-phrasebook').length, text: document.querySelector('.cad-phrasebook')?.textContent }));
  ok(n.all === 1 && n.inWords === 1, `${tag}: [F7] one .cad-phrasebook at the end of Words ("${n.text}")`);
  await page.locator('.cad-phrasebook').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, `caderneta-phrasebook.${G.sizeId}.${lang}`);
  await tapIn(G, '.cad-phrasebook');
  ok(await until(page, () => window.__braga.hud.openId === 'learn', null, 3000), `${tag}: [F7] the button opens the phrase book (openId ${(await hudSt(page)).openId})`);
  ok(await page.evaluate(() => document.querySelectorAll('.cad').length) === 0, `${tag}: the learn sheet replaced the Caderneta`);
}

async function gateFestasQuiz(G) {
  const { page, tag, lang } = G;
  if (!ok(await until(page, () => window.__braga.festas?.state.tokens > 0, null, 30000), `${tag}: festas draw tokens`)) return;
  ok(await teleportTo(page, FIND_AT['bracara/cidade']), `${tag}: teleport to bracara/cidade`);
  ok(await until(page, () => window.__braga.hud.state.action === 'festa-pick', null, 3000), `${tag}: action festa-pick`);
  await pressFesta(G);
  ok(await until(page, () => !!document.querySelector('#hud-sheets .fc-answer'), null, 3000), `${tag}: the fifth find card has Responder`);
  await tapIn(G, '#hud-sheets .fc-answer');
  ok(await until(page, () => window.__braga.hud.openId === 'caderneta' && document.querySelector('.cad-row[data-id="bracara"]')?.getAttribute('aria-expanded') === 'true', null, 8000), `${tag}: Responder opens the Caderneta at bracara`);
  await tapIn(G, '.cad-quiz button[data-token="fim-seculo-i-ac"]');
  const s = await festaSave(page);
  ok(s.quiz?.['bracara-fundacao']?.stamp === 'gold', `${tag}: right on the first try: ${s.quiz?.['bracara-fundacao']?.stamp}`);
  const ev = (await festaEvents(page)).filter((e) => e.name === 'festa_set_done');
  ok(ev.length === 1 && ev[0].attempt === 1 && ev[0].type === 'gold', `${tag}: festa_set_done ${JSON.stringify(ev)}`);
  await shot(page, `festas-quiz.${G.sizeId}.${lang}`);
}

async function gateFestasStamp(G) {
  const { page, tag, lang } = G;
  await page.waitForTimeout(1500);
  const held = await page.evaluate(() => ({ tokens: window.__braga.festas?.state.tokens ?? 0, action: window.__braga.hud.state.action }));
  ok(held.tokens === 0 && !/^festa-/.test(held.action || ''), `${tag}: while the calendar is held: tokens ${held.tokens}, action ${held.action}`);
  G.release();
  if (!ok(await until(page, () => window.__braga.festas?.state.tokens > 0 && window.__braga.festas.state.open.includes('sao-joao'), null, 15000), `${tag}: after the calendar: tokens and sao-joao open`)) return;
  ok(await teleportTo(page, FIND_AT['sao-joao/farnel']), `${tag}: teleport to sao-joao/farnel`);
  ok(await until(page, () => window.__braga.hud.state.action === 'festa-stamp', null, 4000), `${tag}: action festa-stamp (${await page.evaluate(() => window.__braga.hud.state.action)})`);
  const label = await page.evaluate(() => document.querySelector('#hud .hud-act-label')?.textContent ?? '');
  ok(label.length > 0 && label.length <= 8, `${tag}: stamp label "${label}" (8 characters or fewer)`);
  await pressFesta(G);
  ok(await until(page, () => window.__braga.hud.openId === 'festa-card', null, 3000), `${tag}: the farnel card opens`);
  const s = await festaSave(page);
  ok((s.stamps?.['sao-joao'] || []).includes(2026) && s.finds?.['sao-joao/farnel'] === 20250623, `${tag}: stamps sao-joao ${JSON.stringify(s.stamps?.['sao-joao'])}, the find keeps its date`);
  const note = await noteSeen(page);
  ok(note.text === STAMP_NOTE[lang] && note.shown, `${tag}: the card note "${note.text}" is on screen: ${note.shown}`);
  const ev = await festaEvents(page);
  ok(ev.length === 1 && ev[0].name === 'festa_find' && ev[0].type === 'stamp' && ev[0].stop === 'farnel', `${tag}: festa_find type stamp ${JSON.stringify(ev)}`);
  ok(await until(page, () => window.__braga.festas.state.beam === null && window.__braga.festas.state.action === null, null, 3000), `${tag}: then no beam and no festa action`);
  await shot(page, `festas-stamp.${G.sizeId}.${lang}`);
}

async function gateFestasQuiet(G) {
  const { page, tag } = G;
  ok(await until(page, () => !!window.__braga.festas && (window.__braga.calendar.entries || []).length > 0, null, 30000), `${tag}: festas up, calendar entries loaded`);
  const ss = await page.evaluate(() => window.__braga.calendar.entries.find((e) => e.id === 'semana-santa' && e.year === 2027)?.start);
  ok(ss === '2027-03-21', `${tag}: semana-santa 2027 starts ${ss}`);
  await page.waitForTimeout(800);
  const st = await page.evaluate(() => ({ quiet: window.__braga.festas.state.quiet, tokens: window.__braga.festas.state.tokens, action: window.__braga.hud.state.action }));
  ok(st.quiet === true && st.tokens === 0 && !/^festa-/.test(st.action || ''), `${tag}: quiet ${st.quiet}, tokens ${st.tokens}, action ${st.action}`);
}

// ---- festas phase 4: the Tarefa do dia, Esta semana, the wall clock
// the chip text without the shell's "+n" mark (Phase 7)
const tcText = (page) => page.evaluate(() => {
  const tc = document.querySelector("#hud .hud-slot[data-slot='tc']");
  if (!tc) return '';
  const c = tc.cloneNode(true);
  c.querySelectorAll('.hud-objective-more').forEach((n) => n.remove());
  return c.textContent.trim();
});
// Phase 7 (F11): the "+n" mark on the mission chip while the daily task is live
const moreOf = (page) => page.evaluate(() => {
  const tc = document.querySelector("#hud .hud-slot[data-slot='tc']");
  const n = [...document.querySelectorAll('#hud .hud-objective-more')];
  return { n: n.length, text: n[0]?.textContent ?? null, inTc: n.every((x) => x.parentElement === tc), inMission: n.some((x) => !!x.closest('.sm-bar, .sm-obj, [class^=sm-]')), role: tc.getAttribute('role'), h: Math.round(tc.getBoundingClientRect().height), hidden: tc.hidden };
});
async function gateMissionDaily(G) {
  const { page, tag, sizeId, touch } = G;
  if (!ok(await until(page, () => window.__braga.festas?.state.today?.ymd === 20261013 && window.__braga.hud.state.objective?.id === 'festa-daily', null, 30000), `${tag}: the daily objective is live first`)) return;
  const k0 = await page.evaluate(() => window.__braga.hud.state.kinds);
  const m0 = await moreOf(page);
  ok(m0.n === (k0.includes('set') ? 1 : 0), `${tag}: the daily chip shows a mark only when a set is live (kinds ${k0.join(',')}; marks ${m0.n})`);
  await page.evaluate(() => { const m = window.__braga.missions; m.talk('pasteleira'); m.accept(); });
  if (!ok(await until(page, () => window.__braga.hud.state.objective?.kind === 'mission', null, 5000), `${tag}: the mission takes tc`)) return;
  await page.waitForTimeout(2600); // the start banner ends
  const S = (await page.evaluate(() => window.__braga.hud.state.kinds)).includes('set') ? 1 : 0;
  let mk = await moreOf(page);
  ok(mk.n === 1 && mk.inTc && !mk.inMission && mk.text === `+${1 + S}`, `${tag}: [F11] one mark in tc, outside the mission node, reads "+${1 + S}" (${JSON.stringify(mk)})`);
  if (S === 0) {
    await page.evaluate(() => window.__braga.hud.objective.set({ id: 'check-set', kind: 'set', text: 'x' }));
    mk = await moreOf(page);
    ok(mk.text === '+2', `${tag}: [F11] a set item makes the mark "+2" (${mk.text})`);
    await page.evaluate(() => window.__braga.hud.objective.clear('check-set'));
    mk = await moreOf(page);
    ok(mk.text === '+1', `${tag}: [F11] clearing it brings back "+1" (${mk.text})`);
  }
  ok(mk.role === 'button' && (!touch || mk.h >= 44), `${tag}: [F11] the chip is a button${touch ? ` of ${mk.h} px (≥ 44)` : ''} (${mk.role})`);
  await shot(page, `mission-more.${sizeId}.${G.lang}`);
  // a tap opens the Caderneta at This week
  await tapSel(G, "#hud .hud-slot[data-slot='tc']");
  ok(await until(page, () => window.__braga.hud.openId === 'caderneta' && !!document.querySelector('.cad-sec[data-sec="week"]'), null, 8000), `${tag}: [F11] a tap on the chip opens the Caderneta at This week`);
  await page.keyboard.press('Escape');
  await until(page, () => window.__braga.hud.openId === null, null, 3000);
  if (!touch) {
    // Enter on the focused chip does the same
    await page.evaluate(() => document.querySelector("#hud .hud-slot[data-slot='tc']").focus());
    await page.keyboard.press('Enter');
    ok(await until(page, () => window.__braga.hud.openId === 'caderneta' && !!document.querySelector('.cad-sec[data-sec="week"]'), null, 8000), `${tag}: [F11] Enter on the focused chip opens the Caderneta at This week`);
    await page.keyboard.press('Escape');
    await until(page, () => window.__braga.hud.openId === null, null, 3000);
  }
  // the mission ends: the mark is gone with no set, "+1" with one
  await page.evaluate(() => window.__braga.missions.setLeft(0.1));
  ok(await until(page, () => window.__braga.missions.state.run === null && window.__braga.hud.state.objective?.kind !== 'mission', null, 8000), `${tag}: the mission ends`);
  const S2 = (await page.evaluate(() => window.__braga.hud.state.kinds)).includes('set') ? 1 : 0;
  mk = await moreOf(page);
  ok(S2 === 0 ? mk.n === 0 : mk.text === '+1', `${tag}: [F11] after the mission the mark is ${S2 === 0 ? 'gone' : '"+1"'} (${JSON.stringify(mk)})`);
}

async function gateFestasDaily(G) {
  const { page, tag, sizeId, touch, lang } = G;
  const line = FESTAS_DOC.daily.find((d) => d.id === 'word-feira').line[lang];
  if (!ok(await until(page, () => window.__braga.festas?.state.today?.ymd === 20261013 && window.__braga.hud.state.objective?.id === 'festa-daily', null, 30000), `${tag}: objective festa-daily (${await page.evaluate(() => JSON.stringify({ today: window.__braga.festas?.state.today, obj: window.__braga.hud.state.objective }))})`)) return;
  const st = await page.evaluate(() => ({ today: window.__braga.festas.state.today, mark: window.__braga.festas.state.mark }));
  ok(st.today.id === 'word-feira' && st.today.done === false && st.mark === true, `${tag}: today is word-feira, not done, mark on (${JSON.stringify(st)})`);
  const t0 = await tcText(page);
  ok(t0 === DAILY_TASK[lang], `${tag}: the objective reads "${t0}" (the UI-language "${DAILY_TASK[lang]}" while mark)`);
  await common(page, tag, sizeId, touch, ' (festas-daily objective)');
  await shot(page, `festas-daily.${sizeId}.${lang}`);
  // tap: the word card opens, the task is done
  await tapSel(G, "#hud .hud-slot[data-slot='tc']");
  ok(await until(page, () => window.__braga.hud.openId === 'festa-card' && !!document.querySelector('#hud-sheets .fc'), null, 3000), `${tag}: the objective tap opens the word card`);
  const ev = (await festaEvents(page)).filter((e) => e.name === 'daily_done');
  ok(ev.length === 1 && ev[0].route === 'word-feira' && ev[0].type === 'word', `${tag}: daily_done ${JSON.stringify(ev)}`);
  const note = await noteSeen(page);
  ok(note.text.includes(DAYS_1[lang]) && note.shown, `${tag}: the card note "${note.text}" holds "${DAYS_1[lang]}", on screen: ${note.shown}`);
  const t1 = await tcText(page);
  ok(t1 === `✓ ${DAILY_TASK[lang]}`, `${tag}: the done objective reads "${t1}"`);
  await shot(page, `festas-daily-done.${sizeId}.${lang}`);
  ok(await until(page, () => window.__braga.hud.state.objective?.kind === 'set', null, 8000), `${tag}: then the objective shows set (${await page.evaluate(() => JSON.stringify(window.__braga.hud.state.objective))})`);
  // a pickup at cidade: the set objective counts bracara (1/5), not the
  // nearest token of the next set (sao-joao/rusga, 38 m away)
  ok(await teleportTo(page, FIND_AT['bracara/cidade']), `${tag}: teleport to bracara/cidade`);
  if (ok(await until(page, () => window.__braga.hud.state.action === 'festa-pick', null, 3000), `${tag}: action festa-pick at cidade`)) {
    await pressFesta(G);
    ok(await until(page, () => window.__braga.hud.openId === 'festa-card', null, 3000), `${tag}: the cidade card opens`);
    await page.waitForTimeout(600);
    const t2 = await tcText(page);
    ok(t2 === `${FINDS_HEAD[lang]} · 1/5`, `${tag}: after the pickup the objective reads "${t2}" (the set just played)`);
  }
  // the Caderneta: Esta semana
  await page.evaluate(() => window.__braga.caderneta.open('week'));
  if (ok(await until(page, () => window.__braga.hud.openId === 'caderneta' && !!document.querySelector('.cad-sec[data-sec="week"]'), null, 5000), `${tag}: the Caderneta opens at Esta semana`)) {
    const wk = await page.evaluate(() => [...document.querySelectorAll('.cad-sec[data-sec="week"] .cad-line')].map((p) => p.textContent.trim()));
    ok(wk[0] === `✓ ${line}` && wk[1] === DAYS_1[lang], `${tag}: Esta semana reads ${JSON.stringify(wk)}`);
    await page.locator('.cad-sec[data-sec="week"]').scrollIntoViewIfNeeded();
    await common(page, tag, sizeId, touch, ' (caderneta at Esta semana)');
    await shot(page, `festas-week.${sizeId}.${lang}`);
    await page.keyboard.press('Escape');
    await until(page, () => window.__braga.hud.openId === null, null, 3000);
  }
  // a calendar visit moves the scene clock, never festas' wall clock
  await page.evaluate(() => window.__braga.walk.stop());
  if (!ok(await until(page, () => !window.__braga.walk.active, null, 15000), `${tag}: walk exit`)) return;
  await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('calendar-toggle')?.click());
  if (!ok(await until(page, () => !!document.querySelector('.calendar-item[data-id="braga-e-natal"][data-year="2026"]'), null, 8000), `${tag}: the calendar lists Braga é Natal 2026`)) return;
  await page.evaluate(() => document.querySelector('.calendar-item[data-id="braga-e-natal"][data-year="2026"]').click());
  if (!ok(await until(page, () => !!document.getElementById('calendar-go'), null, 5000), `${tag}: the card has button#calendar-go`)) return;
  await page.evaluate(() => document.getElementById('calendar-go').click());
  if (!ok(await until(page, () => window.__braga.walk?.active && !!window.__braga.calendar.visit, null, 90000), `${tag}: the visit starts a walk`)) return;
  await page.waitForTimeout(1200);
  const v = await page.evaluate(() => ({ visit: !!window.__braga.calendar.visit, open: window.__braga.festas.state.open, ymd: window.__braga.festas.state.today?.ymd, days: JSON.parse(localStorage.getItem('braga-festas-v1') || '{}').days }));
  ok(v.visit && !v.open.includes('braga-e-natal') && v.ymd === 20261013 && JSON.stringify(v.days) === '[20261013]', `${tag}: during the visit open ${JSON.stringify(v.open)}, today.ymd ${v.ymd}, days ${JSON.stringify(v.days)}`);
}

// ---- hud-one-v1 Phase 1 (F2, keys): festas and the guide together
async function gateFestasFindGuide(G) {
  const { page, tag, sizeId, touch, lang } = G;
  await until(page, () => !!window.__braga.missions, null, 30000);
  ok(await until(page, () => !!window.__braga.guide, null, 30000), `${tag}: the guide is loaded (guide=1)`);
  if (!ok(await until(page, () => window.__braga.festas?.state.tokens > 0, null, 30000), `${tag}: festas draw tokens`)) return;
  ok(await teleportTo(page, FIND_AT['bracara/cidade']), `${tag}: teleport to bracara/cidade`);
  if (!ok(await until(page, () => window.__braga.hud.state.action === 'festa-pick', null, 3000), `${tag}: action festa-pick`)) return;
  const a = await page.evaluate(() => {
    const k = document.querySelector('#hud .hud-key'), b = document.querySelector('#hud .hud-act');
    const shown = (el) => !!el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    return { chip: k?.textContent ?? '', chipShown: shown(k), act: shown(b), label: b?.querySelector('.hud-act-label')?.textContent ?? '' };
  });
  if (touch) {
    ok(a.act && a.label === PICK_LABEL[lang], `${tag}: br shows "${a.label}"`);
    await shot(page, `festas-find-guide.${sizeId}.${lang}`);
  } else {
    ok(a.chipShown && a.chip === `G · ${PICK_LABEL[lang]}`, `${tag}: the key chip reads "${a.chip}"`);
    await shot(page, `festas-find-guide.${sizeId}.${lang}`);
    // a mouse click on the chip picks the token up
    const b = await page.locator('#hud .hud-key').boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    ok(await until(page, () => Number.isInteger(JSON.parse(localStorage.getItem('braga-festas-v1') || '{}').finds?.['bracara/cidade']), null, 3000), `${tag}: a mouse click on the chip writes the find to braga-festas-v1`);
    // a second token: G does the same, and the guide stays shut
    const termas = FESTAS_DOC.sets.find((s) => s.id === 'bracara').finds.find((f) => f.id === 'termas').at;
    const next = (await teleportTo(page, termas)) ? 'bracara/termas' : null;
    if (ok(!!next, `${tag}: teleport to a second token (${next})`)) {
      ok(await until(page, () => window.__braga.hud.state.action === 'festa-pick', null, 3000), `${tag}: action festa-pick at ${next}`);
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press('KeyG');
      ok(await until(page, (k) => Number.isInteger(JSON.parse(localStorage.getItem('braga-festas-v1') || '{}').finds?.[k]), next, 3000), `${tag}: G writes ${next} to braga-festas-v1`);
      await page.waitForTimeout(300);
      ok(await page.evaluate(() => window.__braga.guide.open === false), `${tag}: __braga.guide.open stays false after G`);
    }
  }
  const kc = await page.evaluate(() => window.__braga.hud.state.keyClashes);
  ok(Array.isArray(kc) && kc.length === 0, `${tag}: [11] hud.state.keyClashes is empty (${JSON.stringify(kc)})`);
}

// ---- hud-one-v1 Phase 2 (F1, F3, F4): the guide as a HUD sheet
const LEGACY_PANELS = '#callout.is-open, #detail.is-open, #route-panel.is-open, #search.is-open';
// the guide panel nodes in the document, where the one sheet sits, and the tool's aria-controls
const guideDom = (page) => page.evaluate(() => {
  const nodes = [...document.querySelectorAll('.guide-sheet, .guide-input, .guide-log')];
  const sheets = [...document.querySelectorAll('.guide-sheet')];
  const tool = document.getElementById('guide-toggle');
  return { n: nodes.length, sheets: sheets.length, inHud: sheets.length === 1 && !!sheets[0].closest('#hud-sheets'), controls: tool ? tool.hasAttribute('aria-controls') : null, fab: !!document.querySelector('.guide-fab') };
});
const guideSt = (page) => page.evaluate(() => ({
  openId: window.__braga.hud.state.openId,
  open: window.__braga.guide.open,
  hash: location.hash,
  card: !!document.querySelector('.callout.is-open'),
  legacy: document.querySelector('#callout.is-open, #detail.is-open, #route-panel.is-open, #search.is-open')?.id ?? null,
}));
// the entry: "⋯" › Ask the guide in walk, the map Menu tool in map mode
async function openGuide(G, map) {
  if (map) {
    if (!(await G.page.locator('#guide-toggle').isVisible())) await openToolsSheet(G);
    await tapSel(G, '#guide-toggle');
  } else {
    await tapSel(G, '#hud .hud-menu-btn');
    const items = await G.page.evaluate(() => [...document.querySelectorAll('#hud-menu [role^=menuitem]')].map((b) => b.textContent.trim()));
    const i = items.indexOf(ASK_GUIDE[G.lang]);
    if (!ok(i >= 0, `${G.tag}: the HUD menu holds "${ASK_GUIDE[G.lang]}" (${items.join(', ')})`)) return false;
    await tapSel(G, '#hud-menu [data-menu-id="guide"]');
  }
  return until(G.page, () => window.__braga.hud.state.openId === 'guide' && window.__braga.guide.open, null, 4000);
}
async function gateGuideSheet(G, map) {
  const { page, tag, sizeId, touch, lang } = G;
  const name = map ? 'map-guide' : 'guide';
  if (!ok(await until(page, () => !!window.__braga.guide, null, 30000), `${tag}: the guide is loaded (guide=1)`)) return;
  let d = await guideDom(page);
  ok(d.n === 0, `${tag}: after load no guide panel node is in the document (${d.n})`);
  ok(d.controls === false, `${tag}: #guide-toggle has no aria-controls (${d.controls})`);
  if (map) ok(await until(page, () => !!document.querySelector('.callout.is-open'), null, 8000), `${tag}: the Sé place card is open first`);
  if (!ok(await openGuide(G, map), `${tag}: the ${map ? 'map Menu tool' : 'menu item'} opens the guide sheet (openId ${(await hudSt(page)).openId})`)) return;
  d = await guideDom(page);
  ok(d.sheets === 1 && d.inHud, `${tag}: one .guide-sheet, inside #hud-sheets (${d.sheets}, ${d.inHud})`);
  ok(!d.fab, `${tag}: no .guide-fab`);
  let s = await guideSt(page);
  if (map) ok(!s.card && s.legacy === null, `${tag}: [G4] the place card is closed and no legacy panel shows (${s.legacy})`);
  await sheetPass(G, name);
  // one stub question: the sheet stays, the map does not move
  ok(await askGuide(page, 1), `${tag}: the stub answer shows`);
  await page.waitForTimeout(400);
  s = await guideSt(page);
  ok(s.openId === 'guide' && s.open && !/place=/.test(s.hash) && !s.card, `${tag}: after the answer the sheet stays (openId ${s.openId}), no place= in the link, #callout hidden (${s.card})`);
  if (map) ok(s.legacy === null, `${tag}: [G4] no legacy panel while the guide is open (${s.legacy})`);
  else {
    const m = await page.evaluate(measure, { touch, outside: true, exemptSel: OUTSIDE_EXEMPT });
    ok(m.outside.length === 0, `${tag}: [G1] no target outside the HUD roots${m.outside.length ? ' — ' + m.outside.map((x) => x.el).join('; ') : ''}`);
    const show = await page.evaluate((p) => [...document.querySelectorAll('.guide-sheet button')].filter((b) => b.textContent.startsWith(p)).length, SHOW_ON_MAP[lang]);
    ok(show === 0, `${tag}: no "${SHOW_ON_MAP[lang]}" button in walk (${show})`);
    const c = await page.evaluate(() => {
      const ctx = window.__braga.guide.last?.payload?.context || {};
      const w = window.__braga.walk.state;
      return { ctx, at: window.__braga.guide.unproject(w.x, w.z) };
    });
    const dv = c.ctx.viewCentre ? Math.max(Math.abs(c.ctx.viewCentre.lat - c.at.lat), Math.abs(c.ctx.viewCentre.lon - c.at.lon)) : Infinity;
    ok(!('placeId' in c.ctx) && dv <= 0.0005, `${tag}: the context has no placeId and viewCentre is the walker (${JSON.stringify(c.ctx.viewCentre)} vs ${JSON.stringify(c.at)})`);
  }
  // one scroller, at the open height
  ok(await askGuide(page, 2), `${tag}: a second answer shows`);
  await page.waitForTimeout(400);
  const sc = await page.evaluate(() => {
    const log = document.querySelector('.guide-sheet .guide-log');
    const as = [...log.querySelectorAll('.guide-a')];
    const r = (el) => el.getBoundingClientRect();
    const lb = r(log), ab = r(as[as.length - 1]), ib = r(document.querySelector('.guide-sheet .guide-input')), bb = r(document.querySelector('#hud-sheets .hud-sheet-body'));
    return {
      oy: getComputedStyle(log).overflowY,
      meets: ab.bottom > lb.top && ab.top < lb.bottom,
      inside: ib.left >= bb.left - 1 && ib.right <= bb.right + 1 && ib.top >= bb.top - 1 && ib.bottom <= bb.bottom + 1,
      height: window.__braga.hud.state.height,
    };
  });
  ok(sc.oy === 'auto' && sc.meets && sc.inside, `${tag}: one scroller at ${sc.height}: .guide-log overflow-y ${sc.oy}, the newest answer in view ${sc.meets}, the input inside the sheet body ${sc.inside}`);
  await shot(page, `${name}-answer.${sizeId}.${lang}`);
  if (map) {
    // arrows: with focus in the sheet they do not step the map
    const h0 = await page.evaluate(() => location.hash);
    await page.evaluate(() => (document.querySelector('.guide-sheet .guide-voice:not([hidden])') || document.querySelector('.guide-sheet .guide-sugg button')).focus());
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(400);
    const ar = await guideSt(page);
    ok(ar.openId === 'guide' && ar.hash === h0, `${tag}: ArrowRight in the sheet leaves openId ${ar.openId} and the link unchanged`);
  }
  // Esc closes; the next entry opens it again; × closes too
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  s = await guideSt(page);
  d = await guideDom(page);
  ok(s.openId === null && s.open === false && d.n === 0, `${tag}: Escape closes the sheet (openId ${s.openId}, guide.open ${s.open}); no panel node left (${d.n})`);
  if (!ok(await openGuide(G, map), `${tag}: the next entry opens the sheet again (R13)`)) return;
  await tapSel(G, '#hud-sheets .hud-sheet-close');
  await page.waitForTimeout(300);
  s = await guideSt(page);
  d = await guideDom(page);
  ok(s.openId === null && s.open === false && d.n === 0, `${tag}: × closes the sheet; no panel node left (${d.n})`);
  if (!map) return;
  // "Show on the map": the guide closes and the place card takes over
  await openGuide(G, map);
  const hit = await page.evaluate((p) => {
    const b = [...document.querySelectorAll('.guide-sheet .guide-acts button')].find((x) => x.textContent.startsWith(p));
    b?.scrollIntoView({ block: 'nearest' });
    return !!b;
  }, SHOW_ON_MAP[lang]);
  if (!ok(hit, `${tag}: a "${SHOW_ON_MAP[lang]}" button is in the sheet`)) return;
  await tapIn(G, `.guide-sheet .guide-acts button`);
  ok(await until(page, () => window.__braga.hud.state.openId === null && !!document.querySelector('.callout.is-open') && /place=se-braga/.test(location.hash), null, 4000), `${tag}: "${SHOW_ON_MAP[lang]}" closes the guide and shows the place card (${JSON.stringify(await guideSt(page))})`);
}
async function gateMapGuide(G) {
  const { page, tag, sizeId } = G;
  const st = await page.evaluate(() => ({ hud: !!window.__braga.hud, mode: window.__braga.hud?.state.mode, cls: document.documentElement.dataset.hud }));
  ok(st.hud && st.mode === 'map' && st.cls === sizeId, `${tag}: the HUD is on, mode map, html[data-hud=${st.cls}]`);
  await gateGuideSheet(G, true);
}

// ---- play-mobile-v3 Phase 1: the dressing (docs/specs/play-mobile-v3.md)
// runPlay3 has its own URL: no hud=2, no fixed HASH. Every step is a page load
// with its clock pinned before goto. The quality class is pinned (low on the
// phone sizes, ultra elsewhere) and the runner asserts perfSystem.lite first,
// so "phone" below means lite: one site at a time, else two. dress shows no
// text, so no HUD assert runs here.
const PLAY3_SITES_ROW = { phone: { calls: 2, tris: 12000 }, desktop: { calls: 4, tris: 60000 } }; // Budgets, Caps: `dress` sites
const PLAY3_SITE_TRIS = { phone: 12000, desktop: 30000 }; // per site (the per-kind table)
const play3Walk = () => JSON.parse(readFileSync(join(ROOT, 'perf/budgets.json'), 'utf8')).walk;
const play3Url = (sizeId, lang, extra, time) => `${BASE}play?intro=0&lang=${lang}&quality=${sizeId.startsWith('phone') ? 'low' : 'ultra'}${extra}#walk&time=${time}&weather=clear&live=0`;
// step id -> [page clock for page.clock.setFixedTime, time= of the hash]. The scene
// date comes from the clock, the scene hour from time= (PRESET_HOUR: morning 8.5,
// day 13, sunset 19, night 23.5). Steps 1 and 2 and the screenshots of step 6 share
// one page load or one clock.
const PLAY3_CLOCK = {
  'play3-off': ['2026-12-10T18:30:00+00:00', 'night'], // 20261210, 23.5: a Natal night, a leak would show
  'dress-natal-1': ['2026-12-10T18:30:00+00:00', 'night'], // Natal on, lights on (steps 1, 2 and 6)
  'dress-natal-3': ['2026-12-10T18:30:00+00:00', 'day'], // 20261210, 13: lights off by day
  'pets-scene-1': ['2026-05-13T12:00:00+01:00', 'day'], // the pets steps 1, 2, 3, 5, 6 and 7
  'pets-scene-2': ['2026-12-10T18:30:00+00:00', 'night'], // step 4: Natal on
  'dress-natal-4': ['2026-12-12T18:30:00+00:00', 'night'], // 20261212, 23.5: the one day natal/municipal has its prop
  'dress-natal-5': ['2026-05-13T12:00:00+01:00', 'night'], // 20260513, 23.5: no set on; the placement rule runs with no blocker
  // Phase 4 (postal, natal-entry)
  postal: ['2026-10-14T12:00:00+01:00', 'day'], // no festival: no blocker or dressing near the arch
  'natal-entry-1': ['2026-12-10T18:30:00+00:00', 'night'], // a Natal night (steps 1 to 4)
  'natal-entry-5': ['2026-05-13T12:00:00+01:00', 'night'], // step 5: no Natal set
  'natal-visit': ['2026-11-30T12:00:00+00:00', null], // step 6 (play3OpenMap): the visit sets the scene time
};
// Phase 4 init script, per page: the event log, the toast recorder, the burst sampler and the HUD save
// that keeps the first-walk hint out of the queue (P4-D18). stepId decides whether the HUD save is seeded.
const PLAY3_PHASE4_KEYS = ['postal', 'natal-entry-1', 'natal-entry-5', 'natal-visit'];
function play3Init(page, stepId, opts) {
  if (!PLAY3_PHASE4_KEYS.includes(stepId)) return Promise.resolve();
  return page.addInitScript((seedHint) => {
    window.__festasEv = [];
    window.addEventListener('p3d:event', (e) => window.__festasEv.push(e.detail));
    if (seedHint) { try { localStorage.setItem('braga-hud-v1', '{"v":1,"hand":"right","hintSeen":true}'); } catch { /* blocked */ } }
    // the toast recorder: one entry whenever the value changes to a non-null one
    window.__toastRec = [];
    let lastToast = null;
    setInterval(() => {
      const tx = window.__braga?.hud?.state?.toast ?? null;
      if (tx !== null && tx !== lastToast) window.__toastRec.push({ text: tx, at: performance.now() });
      lastToast = tx;
    }, 50);
    // the burst sampler: one record of one burst, from its first visible frame (clamped game time gt)
    window.__burstRec = null;
    let prev = 0, lastSampled = 0, v = null;
    const loop = (now) => {
      requestAnimationFrame(loop);
      const B = window.__braga, burst = B?.play3?.burst;
      let rec = window.__burstRec;
      if (!rec) {
        if (!(burst && burst.visible === true)) { prev = now; return; }
        rec = window.__burstRec = { at: now, calls: B.play3.draw.calls, bursts: B.play3.walk?.state.bursts ?? 0, frames: 0, live: 0, centroid: null, minDistM: Infinity, minDepthM: Infinity, maxCover: 0, gt: 0, fps: null, endAt: null };
        prev = now; lastSampled = now;
      } else if (rec.endAt === null) { rec.gt += Math.min((now - prev) / 1000, 1 / 30); prev = now; }
      if (rec.endAt !== null) return;
      if (burst.visible !== true) { rec.endAt = now; if (rec.frames >= 2) rec.fps = (rec.frames - 1) / ((lastSampled - rec.at) / 1000); return; }
      if (now - rec.at > 1500) return;
      const cam = B.camera, mpu = B.projection.metresPerUnit, W = innerWidth, H = innerHeight;
      v = v || new cam.position.constructor();
      const pos = burst.geometry.attributes.position.array, col = burst.geometry.attributes.color.array;
      let n = 0, cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < 800; i++) {
        if (col[i * 3] === 0) continue;
        n++;
        v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        cx += v.x; cy += v.y; cz += v.z;
        const distM = v.distanceTo(cam.position) * mpu;
        v.applyMatrix4(cam.matrixWorldInverse);
        const depthM = -v.z * mpu;
        v.applyMatrix4(cam.projectionMatrix);
        rec.minDistM = Math.min(rec.minDistM, distM);
        if (depthM > 0 && Math.abs(v.x) <= 1.5 && Math.abs(v.y) <= 1.5) rec.minDepthM = Math.min(rec.minDepthM, depthM);
        if (depthM > 0 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1) rec.maxCover = Math.max(rec.maxCover, (Math.PI / 4) * (0.45 * H / depthM) ** 2 / (W * H));
      }
      rec.frames++;
      lastSampled = now;
      rec.live = Math.max(rec.live, n);
      if (n && (rec.ys = rec.ys || []).length < 24) { // evidence: the centroid's NDC y over the first frames (the camera may still be settling)
        v.set(cx / n, cy / n, cz / n).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
        rec.ys.push(+v.y.toFixed(2));
      }
      // the first frame with the centroid on screen wins; a camera that is still settling after a teleport
      // (step 9) may show the first frame off screen, so a later frame replaces an off-screen record
      const onScreen = (c) => c && Math.abs(c.ndc.x) < 1 && Math.abs(c.ndc.y) < 1 && c.ndc.z < 1;
      if (n && !onScreen(rec.centroid)) {
        v.set(cx / n, cy / n, cz / n);
        const distM = v.distanceTo(cam.position) * mpu;
        v.applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
        rec.centroid = { ndc: { x: v.x, y: v.y, z: v.z }, distM };
      }
    };
    requestAnimationFrame(loop);
  }, !(opts.hint === 'fresh'));
}
async function play3Open(sizeId, lang, tag, extra, stepId, opts = {}) {
  const [clock, time] = PLAY3_CLOCK[stepId];
  const phone = sizeId.startsWith('phone');
  // context options: opts.ctx (postal) or a bare reducedMotion (pets-scene)
  const ctx = await newCtx(browser, sizeId, { ...(opts.reducedMotion ? { reducedMotion: opts.reducedMotion } : {}), ...opts.ctx });
  const page = await ctx.newPage();
  const errors = [], urls = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('request', (r) => urls.push(r.url()));
  await play3Init(page, stepId, opts);
  if (opts.before) await opts.before(page); // e.g. a page.route for postal step 10
  await page.clock.setFixedTime(new Date(clock));
  await page.goto(play3Url(sizeId, lang, extra, time), { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__braga?.walk?.active, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__braga?.ready === true, null, { timeout: 180000 });
  await page.waitForFunction(() => window.__braga.walk.state.lanes > 0, null, { timeout: 90000 });
  const lanesAt = Date.now(); // the street is in: the "within 3 s" of the pets steps starts here
  const lite = await page.evaluate(() => window.__braga.perfSystem.lite);
  ok(lite === phone, `${tag}: perfSystem.lite is ${lite} (want ${phone}) at ${clock.slice(0, 16)} ${time}`);
  return { ctx, page, errors, urls, phone, lanesAt };
}
const play3Stand = (page, p) => page.evaluate((p) => { const w = window.__braga.walk; const moved = w.teleport(p.x, p.z); w.turn(p.yaw, p.pitch || 0); return moved; }, p);
const play3Shown = (page, id, ms = 8000) => until(page, (id) => window.__braga.play3?.dressing?.state.sites.includes(id), id, ms);
// the dressing's state, the sum, the dressing meshes and the base of every prop against the drawn ground (metres)
const play3Read = (page) => page.evaluate(() => {
  const B = window.__braga, d = B.play3.dressing, st = d.state;
  const meshes = (B.scene.getObjectByName('dressing')?.children || []).map((m) => ({ name: m.name, visible: m.visible, cast: m.castShadow, receive: m.receiveShadow }));
  // the level-base contract (dressing-core levelBase over footprintPoints): the ground under a prop's footprint, centre + 8
  // outline points, read fresh from walk.standAt. The base top is the highest sample, the skirt reaches the lowest.
  const shapes = B.play3.dressing.placement();
  const foot = (p) => {
    const sh = shapes.find((s) => s.site === p.site && s.kind === p.kind && Math.abs(s.x - p.x) < 1e-6 && Math.abs(s.z - p.z) < 1e-6);
    if (!sh) return [[p.x, p.z]];
    const pts = [[sh.x, sh.z]];
    if (sh.r != null) for (let i = 0; i < 8; i++) pts.push([sh.x + Math.cos((i / 8) * 2 * Math.PI) * sh.r, sh.z + Math.sin((i / 8) * 2 * Math.PI) * sh.r]);
    else {
      const c = Math.cos(sh.ry || 0), s = Math.sin(sh.ry || 0);
      for (const [u, v] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) { const lx = (u * sh.w) / 2, lz = (v * sh.d) / 2; pts.push([sh.x + lx * c + lz * s, sh.z - lx * s + lz * c]); }
    }
    return pts;
  };
  let worst = 0, poke = 0, skirt = 0;
  const lowOf = new Map();
  for (const p of st.props) {
    const ys = foot(p).map(([x, z]) => B.walk.standAt(x, z).y), hi = Math.max(...ys), lo = Math.min(...ys);
    lowOf.set(p, lo);
    worst = Math.max(worst, Math.abs(p.y - hi) * 4); // base top vs the highest sample
    poke = Math.max(poke, (hi - p.y) * 4); // ground above the base top
    skirt = Math.max(skirt, Math.abs(p.y - (p.dropM ?? 0) / 4 - lo) * 4); // base top less the skirt depth vs the lowest sample
  }
  // culling (Browser part): the body mesh's bounding sphere is the site's own, in scene units (100 m = 25, 150 m = 37.5);
  // and the Kit really sits where the state says: min y of the geometry is within 0.1 m of the lowest ground sample under
  // the ground props' footprints, less the 0.6 m a base goes below its ground line
  const group = B.scene.getObjectByName('dressing');
  const spheres = {}, kitY = {};
  for (const id of st.sites) {
    const m = group.children.find((c) => c.name === `dress-${id}`);
    if (!m) continue;
    const g = m.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingBox) g.computeBoundingBox();
    const a = st.siteAt[id], c = g.boundingSphere.center;
    spheres[id] = { centreM: Math.hypot(c.x - a.x, c.z - a.z) * 4, radiusM: g.boundingSphere.radius * 4, culled: m.frustumCulled };
    const ground = st.props.filter((p) => p.site === id && p.kind !== 'grinalda');
    if (ground.length) kitY[id] = Math.abs(g.boundingBox.min.y - (Math.min(...ground.map((p) => lowOf.get(p))) - 0.15)) * 4;
  }
  // the shown props by site and kind (a two-anchor row counts twice: one entry per anchor)
  const kinds = {};
  for (const p of st.props) { const k = (kinds[p.site] ??= {}); k[p.kind] = (k[p.kind] || 0) + 1; }
  return { sets: st.sets, sites: st.sites, siteAt: st.siteAt, draw: st.draw, sum: B.play3.draw, siteTris: st.siteTris, buildMs: st.buildMs, blockers: st.blockers, walkBlockers: B.walk.state.blockers, props: st.props.length, kinds, worst, poke, skirt, meshes, spheres, kitY };
});
// gap and hgap (Placement rule step 6), metres: for each solid prop of a site, the largest spread of walk.standAt (gap)
// and of heightAt (hgap) over its centre and 8 outline points; keys are "<site id>/<kind>/<index among the site's solids>"
const play3Gaps = (page, siteId) => page.evaluate((siteId) => {
  const B = window.__braga, out = {}, n = {};
  for (const p of B.play3.dressing.placement()) {
    if (p.site !== siteId) continue;
    const pts = [[0, 0]];
    if (p.r != null) for (let i = 0; i < 8; i++) pts.push([Math.cos((i * Math.PI) / 4) * p.r, Math.sin((i * Math.PI) / 4) * p.r]);
    else {
      const c = Math.cos(p.ry), s = Math.sin(p.ry), hw = p.w / 2, hd = p.d / 2;
      for (const [a, b] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, -hd], [hw, 0], [0, hd], [-hw, 0]]) pts.push([a * c + b * s, -a * s + b * c]);
    }
    const sa = pts.map(([a, b]) => B.walk.standAt(p.x + a, p.z + b).y), ha = pts.map(([a, b]) => B.heightAt(p.x + a, p.z + b));
    const key = `${p.site}/${p.kind}/${n[p.kind] = (n[p.kind] ?? -1) + 1}`;
    out[key] = { gap: +(Math.max(...sa.map((y) => Math.abs(y - sa[0]))) * 4).toFixed(2), hgap: +(Math.max(...ha.map((y) => Math.abs(y - ha[0]))) * 4).toFixed(2) };
  }
  return out;
}, siteId);
// the assertions that every built site shares: bounding sphere, the Kit at the state's heights, gap and hgap
async function play3SiteAsserts(page, st, ids, step, gapLog) {
  for (const id of ids) {
    const sp = st.spheres[id];
    if (ok(!!sp, step(`${id} has a body mesh`))) {
      ok(sp.centreM <= 100 && sp.radiusM < 150 && sp.culled === true, step(`${id} bounding sphere centre ${sp.centreM.toFixed(1)} m from siteAt (<= 100), radius ${sp.radiusM.toFixed(1)} m (< 150), frustumCulled ${sp.culled}`));
    }
    if (st.kitY[id] != null) ok(st.kitY[id] <= 0.1, step(`${id} the Kit's skirt reaches the lowest ground sample under the footprints, within 0.1 m (${st.kitY[id].toFixed(2)} m)`));
    const gaps = await play3Gaps(page, id);
    for (const [k, v] of Object.entries(gaps)) {
      ok(v.gap <= 0.6 && v.hgap <= 0.6, step(`${k} gap ${v.gap} m, hgap ${v.hgap} m (both <= 0.6, the skirt)`));
      gapLog[k] = v;
    }
  }
}

// ---- play-mobile-v3 Phase 4: postcards and sights (docs/specs/play-mobile-v3-phase-4.md, Gates 3)
const POSTAL_EXTRA = '&play3=mochila&hud=2&festas=1&learn=1&unreviewed=1';
const POSTAL_CELLS = [['phone-p', 'pt'], ['phone-p', 'en'], ['phone-p', 'ru'], ['desktop', 'en']];
const POSTAL_SHOTS = arg('postal-shots', '/tmp/postal-shots');
const play3Retried = [];
const POSTAL_VISIT_SEED = JSON.stringify({ v: 1, items: {}, pets: {}, places: { 'arco-porta-nova': 20261001 }, sorte: { off: false, day: null, years: {} }, seen: {} });
function play3Name(id, lang) {
  const s = MO_DOC.sights.find((x) => x.id === id);
  if (s) return moLine(s.name, lang);
  const l = LANDMARKS.find((x) => x.id === id);
  return LOC[lang]?.[id]?.name || (lang === 'ru' ? l.name_ru : l.name_pt || l.name_ru || id);
}
const play3Text = (id, lang) => PLAY3_POSTAL[lang] + play3Name(id, lang) + (MO_DOC.sights.some((s) => s.id === id) ? NOT_REVIEWED[lang] : '');
// [{ id, x, z, r, religious }] in metres: landmarks in file order, then the sights
const play3Places = (page) => page.evaluate(({ lms, sights, lr }) => {
  const B = window.__braga, mpu = B.projection.metresPerUnit, out = [];
  for (const l of lms) { const q = B.project(l.lat, l.lon); out.push({ id: l.id, x: q.x * mpu, z: q.z * mpu, r: lr[l.id] ?? 40, religious: l.category === 'religious' }); }
  for (const s of sights) { const q = B.project(s.at[0], s.at[1]); out.push({ id: s.id, x: q.x * mpu, z: q.z * mpu, r: s.r_m ?? 40, religious: s.religious }); }
  return out;
}, { lms: LANDMARKS.map((l) => ({ id: l.id, lat: l.lat, lon: l.lon, category: l.category })), sights: MO_DOC.sights, lr: MO_DOC.landmark_r_m || {} });
async function play3StandAt(page, places, id, d, mode) {
  const X = places.find((p) => p.id === id);
  const cands = standCandidates(places, id, d, mode);
  let tried = 0;
  for (const c of cands) {
    tried++;
    const moved = await page.evaluate(({ c, X }) => {
      const B = window.__braga, M = 1 / B.projection.metresPerUnit, w = B.walk;
      if (!w.free(c.x * M, c.z * M)) return null;
      const m = w.teleport(c.x * M, c.z * M);
      if (m) w.turn(Math.atan2(X.x - c.x, -(X.z - c.z)), 0);
      return m;
    }, { c, X });
    if (moved === null) continue;
    if (moved === true) return c;
    throw new Error(`play3StandAt: teleport returned false (${id} ${mode} ${d}, ${cands.length} clear candidates, ${tried} tried)`);
  }
  throw new Error(`play3StandAt: no free candidate (${id} ${mode} ${d}, ${cands.length} clear candidates, ${tried} tried; only the collider can refuse)`);
}
const play3Recorded = (page, text) => page.evaluate((t) => window.__toastRec.filter((e) => e.text === t), text);
const play3Events = (page) => page.evaluate(() => window.__festasEv.filter((e) => e.name === 'place_visit'));
const play3Save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('braga-mochila-v1') || '{"places":{}}'));
const play3WalkState = (page) => page.evaluate(() => ({ ...window.__braga.play3.walk.state }));
async function play3Shot(page, name) {
  mkdirSync(POSTAL_SHOTS, { recursive: true });
  await page.screenshot({ path: join(POSTAL_SHOTS, `${name}.png`) });
}
// wait until no toast is up and no burst lives, then two ticks more, and read both again
async function play3Quiet(page, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await until(page, () => window.__braga.hud.state.toast === null && window.__braga.play3?.burst?.visible !== true, null, Math.max(100, end - Date.now()))) {
      await page.waitForTimeout(1200);
      if (await page.evaluate(() => window.__braga.hud.state.toast === null && window.__braga.play3?.burst?.visible !== true)) return;
    }
  }
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 1000) r(n); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  throw new Error(`play3Quiet: not quiet after ${ms} ms (measured ${fps} fps)`);
}
// the one list of assertions for a burst record (steps 1 and 9)
function play3BurstOk(tag, step, rec, lite, bursts, want) {
  const s = (w) => `${tag} step ${step}: burst ${w}`;
  if (!ok(!!rec, s('record exists'))) return;
  const sum = JSON.stringify(rec);
  ok(rec.calls >= 1 && bursts === want, s(`drew (calls ${rec.calls}) and state.bursts is ${bursts} (want ${want})`));
  ok(rec.frames >= 1 && rec.live === (lite ? 20 : 40), s(`seen in ${rec.frames} frames with ${rec.live} live points (want ${lite ? 20 : 40})`));
  const c = rec.centroid;
  ok(!!c && Math.abs(c.ndc.x) < 1 && Math.abs(c.ndc.y) < 1 && c.ndc.z < 1 && c.distM <= 14, s(`the centroid is on screen and within 14 m ${c ? JSON.stringify(c) : 'none'}`));
  ok(rec.minDistM >= 3.9 && rec.minDepthM >= 1.0 && rec.maxCover <= 0.10, s(`never toward the lens: dist ${rec.minDistM?.toFixed?.(2)} m (>= 3.9), depth ${rec.minDepthM?.toFixed?.(2)} m (>= 1.0), cover ${(rec.maxCover * 100).toFixed(2)} % (<= 10) ${sum}`));
  ok(rec.endAt !== null && rec.gt <= 2.2 && rec.endAt - rec.at <= 20000, s(`ended in ${rec.gt?.toFixed?.(2)} s of game time (<= 2.2), ${rec.endAt === null ? 'never' : (rec.endAt - rec.at).toFixed(0) + ' ms'} of wall time (<= 20000), fps ${rec.fps?.toFixed?.(1)}`));
  console.log('PLAY3_EVIDENCE burst', JSON.stringify({ step, minDistM: rec.minDistM, minDepthM: rec.minDepthM, maxCover: rec.maxCover, live: rec.live, gt: rec.gt, fps: rec.fps }));
}
const play3Lite = (page) => page.evaluate(() => window.__braga.perfSystem.lite);

async function play3OpenMap(sizeId, lang, tag, extra, stepId, opts = {}) {
  const [clock] = PLAY3_CLOCK[stepId];
  const ctx = await newCtx(browser, sizeId);
  const page = await ctx.newPage();
  const errors = [], urls = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('request', (r) => urls.push(r.url()));
  await play3Init(page, stepId, opts);
  // /play starts a walk by itself (at the Arco): seed the Arco as held so that walk saves nothing,
  // and the visit assertions read "the save is exactly the seed" (a deviation from "null": the spec expected a map page)
  await page.addInitScript((s) => { try { if (localStorage.getItem('braga-mochila-v1') === null) localStorage.setItem('braga-mochila-v1', s); } catch { /* blocked */ } }, POSTAL_VISIT_SEED);
  await page.clock.setFixedTime(new Date(clock));
  await page.goto(`${BASE}play?intro=0&lang=${lang}&quality=${sizeId.startsWith('phone') ? 'low' : 'ultra'}${extra}`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__braga?.ready === true, null, { timeout: 180000 });
  // /play starts the walk by itself; "Go there" shows in map mode only, so leave it first
  if (await until(page, () => !!window.__braga.walk?.active, null, 20000)) {
    await page.evaluate(() => window.__braga.walk.stop());
    await until(page, () => !window.__braga.walk.active, null, 15000);
    await page.waitForTimeout(300);
  }
  return { ctx, page, errors, urls, phone: sizeId.startsWith('phone') };
}

async function gatePostal(sizeId, lang, tag) {
  const en = lang === 'en', phoneP = sizeId === 'phone-p';
  const S = (n, w) => `${tag} step ${n}: ${w}`;
  const N = MO_DOC.sights.length, TOTAL = LANDMARKS.length + N;
  const has = (id) => LANDMARKS.some((l) => l.id === id) || MO_DOC.sights.some((s) => s.id === id);
  const arcoText = play3Text('arco-porta-nova', lang);
  // ---- 1: the start grant, the hint order, the burst (page A, a fresh device)
  let A = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    A = await play3Open(sizeId, lang, tag, POSTAL_EXTRA, 'postal', { hint: 'fresh' });
    const g = await until(A.page, () => window.__braga.play3.walk?.state.granted === 1, null, 30000);
    const got = await until(A.page, (t) => window.__braga.hud.state.toast === t, arcoText, 30000); // the live toast (it shows 8 s after the hint's start)
    if (got && phoneP && en) await play3Shot(A.page, 'postal.phone-p.en');
    // the live poll (50 ms) can see the toast before the 50 ms recorder does, and at 12 fps (desktop, cold shaders) the
    // recorder may not have run when the reads below start: wait for the recorder to hold the line (it shows 3.2 s)
    if (got) await until(A.page, (t) => window.__toastRec.some((e) => e.text === t), arcoText, 2000);
    if (g && got) break;
    if (attempt === 0 && g && !got) { play3Retried.push('postal-1'); await A.ctx.close(); A = null; continue; }
    break;
  }
  try {
    const page = A.page, lite = await play3Lite(page);
    const save = await play3Save(page), ev = await play3Events(page), ws = await play3WalkState(page);
    ok(ws.granted === 1 && save.places['arco-porta-nova'] === 20261014, S(1, `start grant: granted ${ws.granted}, places ${JSON.stringify(save.places)}`));
    ok(ev.length === 1 && ev[0].stop === 'arco-porta-nova', S(1, `one place_visit for the arco ${JSON.stringify(ev)}`));
    const rec1 = await play3Recorded(page, arcoText);
    const all = await page.evaluate(() => window.__toastRec);
    ok(rec1.length >= 1, S(1, `the recorder holds "${arcoText}" (recorded: ${JSON.stringify(all.map((e) => e.text.slice(0, 50)))})`));
    ok(all.length > 0 && all[0].text !== arcoText && rec1.length > 0 && rec1[0].at - all[0].at >= 7000, S(1, `the hint comes first (${all[0]?.text?.slice(0, 40)}) and the line follows it by ${rec1[0] ? (rec1[0].at - all[0].at).toFixed(0) : '?'} ms (>= 7000; the spec says 7800, but the 50 ms recorder timer runs late on a loaded page and logged 7583 ms once)`));
    await until(page, () => window.__burstRec !== null && window.__burstRec.endAt !== null, null, 20000);
    const rec = await page.evaluate(() => window.__burstRec);
    if (rec && rec1[0]) console.log('PLAY3_EVIDENCE first_run', JSON.stringify({ burst_to_toast_ms: Math.round(rec1[0].at - rec.at) }));
    play3BurstOk(tag, 1, rec, lite, (await play3WalkState(page)).bursts, 1);
  } catch (e) {
    ok(false, `${tag}: postal 1: ${String(e).slice(0, 220)}`);
  }
  const places = await play3Places(A.page);
  const page = A.page;
  try {
    // ---- 2: the Sé, religious
    await play3Quiet(page);
    await play3StandAt(page, places, 'se-braga', 45, 'out');
    await page.waitForTimeout(1200);
    let save = await play3Save(page);
    const n2 = (await page.evaluate(() => window.__toastRec.length));
    ok(!save.places['se-braga'], S(2, 'no postcard at 45 m'));
    const b0 = (await play3WalkState(page)).bursts;
    await play3StandAt(page, places, 'se-braga', 35, 'in');
    ok(await until(page, (t) => window.__toastRec.some((e) => e.text === t), play3Text('se-braga', lang), 8000), S(2, `the recorder holds "${play3Text('se-braga', lang)}" (was ${n2} entries)`));
    save = await play3Save(page);
    ok(save.places['se-braga'] === 20261014, S(2, 'se-braga saved'));
    ok((await play3WalkState(page)).bursts === b0 && (await page.evaluate(() => window.__braga.play3.burst?.visible !== true)), S(2, 'no burst for a religious place'));

    // ---- 4: a second pass
    await play3Quiet(page);
    const g4 = (await play3WalkState(page)).granted, r4 = await page.evaluate(() => window.__toastRec.length);
    await play3StandAt(page, places, 'arco-porta-nova', 80, 'out');
    await page.waitForTimeout(1200);
    await play3StandAt(page, places, 'arco-porta-nova', 35, 'in');
    await page.waitForTimeout(1500);
    ok((await play3WalkState(page)).granted === g4 && (await page.evaluate(() => window.__toastRec.length)) === r4, S(4, 'a second pass: no new line, granted unchanged'));
    ok((await play3Events(page)).length === (await play3WalkState(page)).granted, S(4, 'one place_visit per grant'));

    // ---- 5: a sight, and r_m
    if (has('casa-crivos')) {
      await play3Quiet(page);
      const b5 = (await play3WalkState(page)).bursts;
      await play3StandAt(page, places, 'casa-crivos', 20, 'in');
      ok(await until(page, (t) => window.__toastRec.some((e) => e.text === t), play3Text('casa-crivos', lang), 8000), S(5, 'casa-crivos line recorded'));
      save = await play3Save(page);
      ok(!!save.places['casa-crivos'] && (await play3WalkState(page)).bursts === b5 + 1 && (await play3Events(page)).some((e) => e.stop === 'casa-crivos'), S(5, 'casa-crivos saved, one burst, one event'));
    }
    if (has('misericordia')) {
      await play3Quiet(page);
      const r5 = await page.evaluate(() => window.__toastRec.length);
      await play3StandAt(page, places, 'misericordia', 25, 'out');
      await page.waitForTimeout(1500);
      ok((await page.evaluate(() => window.__toastRec.length)) === r5 && !(await play3Save(page)).places.misericordia, S(5, 'misericordia at 25 m: outside its 20 m circle'));
      await play3StandAt(page, places, 'misericordia', 15, 'in');
      ok(await until(page, (t) => window.__toastRec.some((e) => e.text === t), play3Text('misericordia', lang), 8000), S(5, 'misericordia at 15 m: the line'));
    }

    // ---- 6: a sheet open, no hold
    await play3Quiet(page);
    const held = Object.keys((await play3Save(page)).places);
    const here = await page.evaluate(() => { const p = window.__braga.walk.position; return { x: p.x * window.__braga.projection.metresPerUnit, z: p.z * window.__braga.projection.metresPerUnit }; });
    const unheld = places.filter((p) => !held.includes(p.id)).sort((a, b) => Math.hypot(a.x - here.x, a.z - here.z) - Math.hypot(b.x - here.x, b.z - here.z));
    if (ok(unheld.length > 0, S(6, 'an unheld place exists'))) {
      const X = unheld[0];
      await page.evaluate(() => window.__braga.play3.mochila.open());
      await moUp(page);
      await play3StandAt(page, places, X.id, Math.min(35, X.r - 5), 'in');
      const t6 = play3Text(X.id, lang);
      ok(await until(page, (t) => window.__toastRec.some((e) => e.text === t) && window.__braga.hud.openId === 'mochila', t6, 4000 + 12000), S(6, `"${t6}" is recorded while the Mochila is open`));
      ok(!!(await play3Save(page)).places[X.id], S(6, `${X.id} saved`));
      await page.keyboard.press('Escape');
      await until(page, () => window.__braga.hud.openId === null, null, 3000);
      await play3Quiet(page);
      ok((await play3Recorded(page, t6)).length === 1, S(6, 'the line was said once (no second say after the close)'));
    }
  } catch (e) {
    ok(false, `${tag}: postal 2-6: ${String(e).slice(0, 220)}`);
  }
  // ---- 7: the sheet
  try {
    const heldN = Object.keys((await play3Save(page)).places).length;
    await page.evaluate(() => window.__braga.play3.mochila.open());
    await moUp(page);
    const want = moCount(lang, heldN, TOTAL);
    const cnt = await page.evaluate(() => document.querySelector('[data-sec="postcards"] .mo-count')?.textContent?.trim());
    ok(cnt === want, S(7, `the count reads "${cnt}" (want "${want}")`));
    ok((await moGridRead(page, 'postcards')).n === TOTAL, S(7, `${TOTAL} postcard slots`));
    if (has('casa-crivos')) {
      const slot = page.locator('.mo-slot[data-id="casa-crivos"]');
      await slot.scrollIntoViewIfNeeded();
      await slot.click();
      const d = await page.evaluate(() => { const q = (s) => document.querySelector(`[data-sec="postcards"] .mo-detail ${s}`); return { word: q('.mo-word')?.textContent, date: q('.mo-date')?.textContent, img: !!q('img'), src: q('a.mo-src') ? { text: q('a.mo-src').textContent, href: q('a.mo-src').href, target: q('a.mo-src').target, rel: q('a.mo-src').rel } : null }; });
      ok(d.word === play3Name('casa-crivos', lang), S(7, `detail name "${d.word}"`));
      const wantDate = new Intl.DateTimeFormat(MO_LOCALE[lang], { dateStyle: 'long', timeZone: 'UTC' }).format(Date.UTC(2026, 9, 14));
      ok(d.date === wantDate && !d.img, S(7, `detail date "${d.date}" (want "${wantDate}"), no photo`));
      if (en) {
        const sg = MO_DOC.sights.find((s) => s.id === 'casa-crivos');
        const url = MO_DOC.sources.find((s) => s.id === sg.source).url;
        ok(d.src && d.src.text === 'visitbraga.travel' && d.src.href === url && d.src.target === '_blank' && /noopener/.test(d.src.rel), S(7, `source link ${JSON.stringify(d.src)}`));
      }
      if (phoneP && lang === 'pt') {
        await page.locator('[data-sec="postcards"]').scrollIntoViewIfNeeded();
        await play3Shot(page, 'postal.mochila.phone-p.pt');
      }
    }
    await page.keyboard.press('Escape');
    ok(P_errs(A, tag), S(7, 'no page error'));
  } catch (e) {
    ok(false, `${tag}: postal 7: ${String(e).slice(0, 220)}`);
  } finally {
    await A.ctx.close();
  }
  // ---- 3: reduced motion (page B)
  try {
    const B = await play3Open(sizeId, lang, tag, POSTAL_EXTRA + '&reduced=1', 'postal');
    try {
      await until(B.page, () => window.__braga.play3.walk?.state.granted === 1, null, 30000);
      const ok3 = await until(B.page, (t) => window.__toastRec.some((e) => e.text === t), arcoText, 30000);
      const x = await B.page.evaluate(() => ({ b: window.__braga.play3.walk.state.bursts, burst: window.__braga.play3.burst, rec: window.__burstRec, obj: window.__braga.scene.getObjectByName('play3-burst') === undefined, calls: window.__braga.play3.draw.calls }));
      ok(ok3 && (await play3Save(B.page)).places['arco-porta-nova'] === 20261014, S(3, 'reduced motion: the line and the save'));
      ok(x.b === 0 && x.burst === null && x.rec === null && x.obj && x.calls === 0, S(3, `reduced motion: no burst object ${JSON.stringify(x)}`));
    } finally { await B.ctx.close(); }
  } catch (e) { ok(false, `${tag}: postal 3: ${String(e).slice(0, 220)}`); }
  if (!(en && (phoneP || sizeId === 'desktop'))) return;
  if (phoneP) await gatePostalReach(sizeId, lang, tag, TOTAL, N);
  await gatePostalBurst(sizeId, lang, tag);
  if (phoneP) await gatePostalChunk(sizeId, lang, tag);
}
const P_errs = (P, tag) => { if (P.errors.length) console.log(`${tag}: page errors ${P.errors[0]}`); return P.errors.length === 0; };

// 8: every place is reachable and grants once
async function gatePostalReach(sizeId, lang, tag, TOTAL, N) {
  const S = (n, w) => `${tag} step ${n}: ${w}`;
  const P = await play3Open(sizeId, lang, tag, POSTAL_EXTRA, 'postal');
  try {
    const places = await play3Places(P.page);
    await until(P.page, () => window.__braga.play3.walk?.state.granted >= 1, null, 30000);
    const faults = [];
    for (const X of places) {
      const r = await P.page.evaluate(({ X }) => {
        const B = window.__braga, M = 1 / B.projection.metresPerUnit, w = B.walk;
        const p = w.freeNear(X.x * M, X.z * M, X.r - 2); // maxM is in metres
        if (!p) return { null: true };
        return { p, moved: w.teleport(p.x, p.z), m: M };
      }, { X });
      if (r.null) { faults.push(`${X.id}: freeNear null`); continue; }
      if (!r.moved) { faults.push(`${X.id}: teleport false`); continue; }
      const k = places.filter((Y) => Y.id !== X.id && Math.hypot(r.p.x / r.m - Y.x, r.p.z / r.m - Y.z) <= Y.r).length;
      if (!(await until(P.page, (id) => !!JSON.parse(localStorage.getItem('braga-mochila-v1') || '{"places":{}}').places[id], X.id, ((k + 2) * 0.5 + 5) * 1000))) faults.push(`${X.id}: no grant (k ${k})`);
    }
    const save = await play3Save(P.page), ev = await play3Events(P.page), ws = await play3WalkState(P.page);
    ok(faults.length === 0, S(8, `no fault ${faults.join('; ')}`));
    ok(Object.keys(save.places).length === TOTAL && ev.length === TOTAL && ws.granted === TOTAL, S(8, `${TOTAL} places saved (${Object.keys(save.places).length}), ${ev.length} events, granted ${ws.granted}`));
    const nearest = Object.fromEntries(places.map((X) => { const o = places.filter((Y) => Y.id !== X.id).map((Y) => ({ id: Y.id, m: Math.round(Math.hypot(X.x - Y.x, X.z - Y.z) * 10) / 10 })).sort((a, b) => a.m - b.m)[0]; return [X.id, o]; }));
    console.log('PLAY3_EVIDENCE nearest', JSON.stringify(nearest));
    console.log('PLAY3_EVIDENCE reach_all', JSON.stringify({ places: TOTAL, granted: ws.granted, events: ev.length, faults }));
    console.log('PLAY3_EVIDENCE sights', JSON.stringify({ n: N, ids: MO_DOC.sights.map((s) => s.id) }));
    ok(P.errors.length === 0, S(8, 'no page error'));
  } catch (e) { ok(false, `${tag}: postal 8: ${String(e).slice(0, 220)}`); } finally { await P.ctx.close(); }
}

// 9: a burst at a typical grant distance, by day, with the sampler
async function gatePostalBurst(sizeId, lang, tag) {
  const S = (n, w) => `${tag} step ${n}: ${w}`;
  const P = await play3Open(sizeId, lang, tag, POSTAL_EXTRA, 'postal');
  try {
    const page = P.page, lite = await play3Lite(page);
    const places = await play3Places(page);
    await until(page, () => window.__braga.play3.walk?.state.granted >= 1, null, 30000);
    await play3Quiet(page);
    const cands = places.filter((p) => !p.religious && p.id !== 'arco-porta-nova' && !places.some((Y) => Y.id !== p.id && Math.hypot(Y.x - p.x, Y.z - p.z) <= 120));
    if (!ok(cands.length > 0, S(9, 'a non-religious place with no neighbour within 120 m'))) return;
    for (let k = 0; k < Math.min(2, cands.length); k++) {
      const X = cands[k];
      console.log('PLAY3_EVIDENCE burst_place', JSON.stringify(X.id));
      const b0 = (await play3WalkState(page)).bursts;
      await page.evaluate(() => { window.__burstRec = null; });
      await play3StandAt(page, places, X.id, Math.min(35, X.r - 5), 'in');
      const seen = await until(page, () => window.__braga.play3.burst?.visible === true, null, 8000);
      await page.waitForTimeout(250);
      const name = `postal.burst.${sizeId}.${lang}`;
      if (seen) await play3Shot(page, name);
      const still = await page.evaluate(() => window.__braga.play3.burst?.visible === true);
      if (!still && k + 1 < Math.min(2, cands.length)) { await play3Quiet(page); continue; }
      ok(seen && still, S(9, `the burst is visible after the grant at ${X.id} and still after the screenshot`));
      await until(page, () => window.__burstRec && window.__burstRec.endAt !== null, null, 20000);
      const rec = await page.evaluate(() => window.__burstRec);
      play3BurstOk(tag, 9, rec, lite, (await play3WalkState(page)).bursts, b0 + 1);
      break;
    }
    ok(P.errors.length === 0, S(9, 'no page error'));
  } catch (e) { ok(false, `${tag}: postal 9: ${String(e).slice(0, 220)}`); } finally { await P.ctx.close(); }
}

// 10: the game-vfx chunk stalls, fails or throws; the part does not depend on it
async function gatePostalChunk(sizeId, lang, tag) {
  const S = (n, w) => `${tag} step ${n}: ${w}`;
  const arcoText = play3Text('arco-porta-nova', lang);
  const cases = [
    ['a stalled', (page) => page.route(/game-vfx/, () => {})],
    ['an aborted', (page) => page.route(/game-vfx/, (r) => r.abort())],
    ['a throwing', (page) => page.route(/game-vfx/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export function createGameVfx() { throw new Error("forced"); }' }))],
  ];
  for (const [name, before] of cases) {
    let P = null;
    try {
      // the preview build registers a service worker, which page.route cannot see: block it for this step
      P = await play3Open(sizeId, lang, tag, POSTAL_EXTRA, 'postal', { before, ctx: { serviceWorkers: 'block' } });
      const page = P.page;
      ok(P.urls.some((u) => /game-vfx/.test(u)), S(10, `${name} chunk: a game-vfx request was made`));
      await until(page, () => window.__braga.play3.walk?.state.granted >= 1, null, 30000);
      await until(page, (t) => window.__toastRec.some((e) => e.text === t), arcoText, 30000);
      const x = await page.evaluate(() => ({ b: window.__braga.play3.walk?.state.bursts, burst: window.__braga.play3.burst === null ? null : 'object', obj: window.__braga.scene.getObjectByName('play3-burst') === undefined, live: window.__braga.play3.walk !== null }));
      const save = await play3Save(page), ev = await play3Events(page);
      ok(save.places['arco-porta-nova'] === 20261014 && ev.length === 1 && ev[0].stop === 'arco-porta-nova' && (await play3Recorded(page, arcoText)).length >= 1, S(10, `${name} chunk: the save, the event and the line`));
      ok(x.b === 0 && x.burst === null && x.obj && x.live, S(10, `${name} chunk: no burst, the part still on ${JSON.stringify(x)}`));
      if (name === 'a throwing') {
        const places = await play3Places(page);
        await play3Quiet(page);
        const id = has2('casa-crivos') ? 'casa-crivos' : places.find((p) => !p.religious && p.id !== 'arco-porta-nova' && !places.some((Y) => Y.id !== p.id && Math.hypot(Y.x - p.x, Y.z - p.z) <= 60))?.id;
        await play3StandAt(page, places, id, 20, 'in');
        ok(await until(page, (i) => !!JSON.parse(localStorage.getItem('braga-mochila-v1')).places[i], id, 8000), S(10, `a throwing chunk: ${id} saved after a second burstAt threw`));
        const y = await page.evaluate(() => ({ g: window.__braga.play3.walk?.state.granted, b: window.__braga.play3.walk?.state.bursts, on: window.__braga.play3.walk !== null }));
        ok(y.g === 2 && y.b === 0 && y.on && (await play3Events(page)).length === 2, S(10, `a throwing chunk: granted 2, no burst, the part not disposed ${JSON.stringify(y)}`));
      }
      ok(P.errors.length === 0, S(10, `${name} chunk: no page error${P.errors[0] ? ' ' + P.errors[0] : ''}`));
    } catch (e) { ok(false, `${tag}: postal 10 (${name}): ${String(e).slice(0, 220)}`); } finally { if (P) await P.ctx.close(); }
  }
}
const has2 = (id) => LANDMARKS.some((l) => l.id === id) || MO_DOC.sights.some((s) => s.id === id);

async function gateNatalEntry(sizeId, lang, tag) {
  const en = lang === 'en', S = (n, w) => `${tag} step ${n}: ${w}`;
  const line = moLine(MO_DOC.ui.entry_natal, lang) + NOT_REVIEWED[lang];
  const EXTRA = '&hud=2&festas=1&learn=1&play3=dress,mochila&unreviewed=1';
  const countOf = (page, t) => page.evaluate((x) => window.__toastRec.filter((e) => e.text === x).length, t);
  // ---- 1 (and 2): the entry line
  let P = await play3Open(sizeId, lang, tag, EXTRA, 'natal-entry-1');
  try {
    const page = P.page;
    ok(await until(page, (t) => window.__toastRec.some((e) => e.text === t), line, 40000), S(1, `the recorder holds the Natal line "${line}"`));
    ok((await play3WalkState(page)).entry === 1, S(1, 'state.entry is 1'));
    await page.waitForTimeout(30000);
    ok((await play3WalkState(page)).entry === 1 && (await countOf(page, line)) === 1, S(1, `30 s later: entry ${(await play3WalkState(page)).entry}, recorded ${await countOf(page, line)} time(s)`));
    if (en) {
      await page.evaluate(() => window.__braga.walk.stop());
      await until(page, () => !window.__braga.walk.active, null, 15000);
      await page.evaluate(() => document.getElementById('walk-toggle').click());
      await until(page, () => window.__braga.walk.active && window.__braga.walk.state.lanes > 0, null, 60000);
      ok(await until(page, (t) => window.__toastRec.filter((e) => e.text === t).length >= 2, line, 25000), S(2, 're-entry says the Natal line again'));
      ok((await play3WalkState(page)).entry === 2, S(2, `state.entry is ${(await play3WalkState(page)).entry} (want 2)`));
    }
    ok(P.errors.length === 0, S(1, 'no page error'));
  } catch (e) { ok(false, `${tag}: natal-entry 1-2: ${String(e).slice(0, 220)}`); } finally { await P.ctx.close(); }
  if (en) {
    // ---- 3: dress alone
    try {
      P = await play3Open(sizeId, lang, tag, '&hud=2&festas=1&learn=1&play3=dress&unreviewed=1', 'natal-entry-1');
      await P.page.waitForTimeout(22000);
      ok(await P.page.evaluate(() => window.__braga.play3.walk === null), S(3, 'play3=dress alone: no walk part'));
      ok(!P.urls.some((u) => /play3-walk/.test(u)), S(3, 'no request for play3-walk'));
      ok((await countOf(P.page, line)) === 0, S(3, 'the line is never said'));
    } catch (e) { ok(false, `${tag}: natal-entry 3: ${String(e).slice(0, 220)}`); } finally { await P.ctx.close(); }
    // ---- 4: mochila alone
    try {
      P = await play3Open(sizeId, lang, tag, '&hud=2&festas=1&learn=1&play3=mochila&unreviewed=1', 'natal-entry-1');
      await P.page.waitForTimeout(22000);
      ok((await play3WalkState(P.page)).entry === 0 && (await countOf(P.page, line)) === 0, S(4, 'play3=mochila alone: no Natal line'));
      const places = await play3Places(P.page);
      await play3Quiet(P.page);
      await play3StandAt(P.page, places, 'se-braga', 35, 'in');
      ok(await until(P.page, () => !!JSON.parse(localStorage.getItem('braga-mochila-v1') || '{"places":{}}').places['se-braga'], null, 8000), S(4, 'a postcard still grants (the Sé)'));
    } catch (e) { ok(false, `${tag}: natal-entry 4: ${String(e).slice(0, 220)}`); } finally { await P.ctx.close(); }
    // ---- 5: 13 May, no Natal set
    try {
      P = await play3Open(sizeId, lang, tag, EXTRA, 'natal-entry-5');
      await P.page.waitForTimeout(22000);
      ok((await play3WalkState(P.page)).entry === 0 && (await countOf(P.page, line)) === 0, S(5, '13 May: no Natal line'));
    } catch (e) { ok(false, `${tag}: natal-entry 5: ${String(e).slice(0, 220)}`); } finally { await P.ctx.close(); }
  }
  // ---- 6: the visit
  if (sizeId === 'phone-p' && en) {
    try {
      P = await play3OpenMap(sizeId, lang, tag, '&hud=2&festas=1&learn=1&play3=dress,mochila&unreviewed=1', 'natal-visit');
      const page = P.page;
      await page.evaluate(() => document.getElementById('calendar-toggle')?.click());
      if (!ok(await until(page, () => !!document.querySelector('.calendar-item[data-id="braga-e-natal"][data-year="2026"]'), null, 8000), S(6, 'the calendar lists Braga é Natal 2026'))) throw new Error('no calendar item');
      await page.evaluate(() => document.querySelector('.calendar-item[data-id="braga-e-natal"][data-year="2026"]').click());
      if (!ok(await until(page, () => !!document.getElementById('calendar-go'), null, 8000), S(6, `the card has #calendar-go (openId ${await page.evaluate(() => window.__braga.hud.openId)}, sheet: ${await page.evaluate(() => (document.querySelector('#hud-sheets')?.innerText || '').replace(/\s+/g, ' ').slice(0, 300))})`))) throw new Error('no #calendar-go');
      await page.evaluate(() => document.getElementById('calendar-go').click());
      ok(await until(page, () => window.__braga.walk?.active && !!window.__braga.calendar.visit && window.__braga.walk.state.lanes > 0, null, 90000), S(6, 'the visit starts a walk'));
      ok(await until(page, (t) => window.__toastRec.some((e) => e.text === t), line, 40000) && (await countOf(page, line)) === 1 && (await play3WalkState(page)).entry === 1, S(6, 'the Natal line once'));
      const places = await play3Places(page);
      await play3StandAt(page, places, 'se-braga', 35, 'in');
      const vl = moLine(MO_DOC.ui.visit_line, 'en') + NOT_REVIEWED.en;
      ok(await until(page, () => window.__braga.play3.walk.state.visitLine === 1, null, 10000), S(6, 'the visit line was said'));
      ok((await countOf(page, vl)) === 1, S(6, `the visit line is recorded once (${await countOf(page, vl)})`));
      const raw = await page.evaluate(() => [localStorage.getItem('braga-mochila-v1'), localStorage.getItem('braga-mochila-v1-bad')]);
      ok(raw[0] === POSTAL_VISIT_SEED && raw[1] === null && (await play3WalkState(page)).granted === 0, S(6, `the save is still exactly the seed and nothing was granted in a visit ${JSON.stringify(raw)}`));
      await play3StandAt(page, places, 'se-braga', 80, 'out');
      await page.waitForTimeout(1500);
      await play3StandAt(page, places, 'se-braga', 35, 'in');
      await page.waitForTimeout(1500);
      ok((await play3WalkState(page)).visitLine === 1 && (await countOf(page, vl)) === 1, S(6, 'a second pass adds no second line'));
      await page.evaluate(() => window.__braga.walk.stop());
      await until(page, () => !window.__braga.walk.active, null, 15000);
      await page.evaluate(() => document.getElementById('walk-toggle').click());
      await until(page, () => window.__braga.walk.active && window.__braga.walk.state.lanes > 0, null, 60000);
      await play3StandAt(page, places, 'se-braga', 35, 'in');
      ok(await until(page, () => !!JSON.parse(localStorage.getItem('braga-mochila-v1') || '{"places":{}}').places['se-braga'], null, 8000), S(6, 'after the visit a normal walk grants the Sé'));
    } catch (e) { ok(false, `${tag}: natal-entry 6: ${String(e).slice(0, 220)}`); } finally { await P.ctx.close(); }
  }
}

async function gateDressMap(sizeId, lang, tag) {
  const visit = async (clock, check) => {
    const ctx = await newCtx(browser, sizeId, {});
    const page = await ctx.newPage();
    const errors = [], files = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    page.on('request', (r) => { if (/\/(dressing-models|carousel|ferris)[-.]/.test(r.url())) files.push(r.url()); });
    await page.clock.setFixedTime(new Date(clock));
    try {
      await page.goto(`${BASE}?intro=0&lang=${lang}#time=night&weather=clear&live=0`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => window.__braga?.ready === true, null, { timeout: 180000 });
      await check(page, files);
      ok(errors.length === 0, `${tag}: no page error${errors.length ? ' — ' + errors[0] : ''}`);
    } finally {
      await ctx.close();
    }
  };
  const flyToTheSquare = (page) => page.evaluate(() => {
    const { rig, project } = window.__braga;
    const { x, z } = project(41.551283, -8.422872);
    const V = rig.controls.target.constructor;
    rig.flyTo(new V(x, 30, z + 40), new V(x, 2, z), 0.2);
  });
  const squareIsDressed = (page) => until(page, () => {
    const { scene, play3 } = window.__braga;
    let node = scene.getObjectByName('dress-natal/republica');
    if (!node) return false;
    for (; node; node = node.parent) if (!node.visible) return false;
    return !!play3.carousel?.state.site && !!play3.ferris?.state.site;
  }, null, 40000);

  await visit('2026-12-10T18:30:00+00:00', async (page, files) => {
    await page.waitForTimeout(3000);
    ok(files.length === 0, `${tag}: the whole-city view loads no festive file`);
    await flyToTheSquare(page);
    ok(await squareIsDressed(page), `${tag}: with no walk before, the tree, the carousel and the wheel stand on the map`);
    ok(!(await page.evaluate(() => window.__braga.walk?.active)), `${tag}: the page is still the map`);
    ok(files.length > 0, `${tag}: the festive files load at the square`);
    const heights = () => page.evaluate(() => window.__braga.play3.dressing.state.props.filter((p) => p.site === 'natal/republica').map((p) => p.y));
    const walkTo = (lat, lon) => page.evaluate(([lat, lon]) => { const { walk, project } = window.__braga, { x, z } = project(lat, lon); walk.teleport(x + 6, z + 6); }, [lat, lon]);
    const fromMap = await heights();
    await page.evaluate(() => document.getElementById('walk-toggle').click());
    await until(page, () => window.__braga.walk?.active && window.__braga.walk.state.lanes > 0, null, 60000);
    await walkTo(41.55375, -8.40262);
    ok(await until(page, () => !window.__braga.play3.dressing.state.sites.includes('natal/republica'), null, 15000), `${tag}: the square leaves when the walker is far`);
    await walkTo(41.551283, -8.422872);
    await squareIsDressed(page);
    const fromWalk = await heights();
    const worstM = Math.max(...fromMap.map((y, i) => Math.abs(y - fromWalk[i]) * 4));
    ok(fromMap.length > 0 && fromMap.length === fromWalk.length && worstM < 0.05, `${tag}: the map and the walk put every prop at the same height (${fromMap.length} props, worst ${worstM.toFixed(2)} m)`);
  });
  await visit('2026-05-13T12:00:00+01:00', async (page, files) => {
    await flyToTheSquare(page);
    await page.waitForTimeout(6000);
    ok(files.length === 0, `${tag}: in May the square loads no festive file`);
  });
}

async function runPlay3(sizeId, lang, state, tag) {
  if (state === 'postal' || state === 'natal-entry') {
    if (!POSTAL_CELLS.some(([s, l]) => s === sizeId && l === lang)) return;
    try {
      if (state === 'postal') await gatePostal(sizeId, lang, tag);
      else await gateNatalEntry(sizeId, lang, tag);
    } catch (e) { ok(false, `${tag}: ${String(e).slice(0, 220)}`); }
    return;
  }
  // dress shows no text: a phone and a desktop, language `en`; any other cell returns at once (no page load, no fault)
  if (!['phone-p', 'desktop'].includes(sizeId) || lang !== 'en') return;
  try {
    if (state === 'play3-off') await gatePlay3Off(sizeId, lang, tag);
    else if (state === 'pets-scene') await gatePetsScene(sizeId, lang, tag);
    else if (state === 'dress-map') await gateDressMap(sizeId, lang, tag);
    else await gateDressNatal(sizeId, lang, tag);
  } catch (e) {
    ok(false, `${tag}: ${String(e).slice(0, 200)}`);
  }
}

// ---- play-mobile-v3 Phase 6: the pets in the scene (docs/specs/play-mobile-v3-phase-6.md, Gate 4)
const PETS_Q = '&play3=1&hud=2&festas=1&learn=1&unreviewed=1';
const petsState = (page) => page.evaluate(() => { const s = window.__braga.play3.pets.state; return { shown: s.shown, cap: s.cap, draw: s.draw, time: s.time, idle: s.idle, programs: s.programs, compileMs: s.compileMs, cpuMs: s.cpuMs }; });
// one stop of the tour: teleport to the resident, wait for the pet and two ticks, then the asserts of step 3.
// The y assert compares with the same standAt that pets.js calls: it is a plumbing check (the value reaches the
// instance), not an independent measure of the ground. The pose sheet (Gate 7) is the independent look at the feet.
async function petsStop(P, tag, i, id, home) {
  const { page } = P;
  const moved = await page.evaluate((i) => { const p = window.__braga.play3.pets.state.pets[i]; return window.__braga.walk.teleport(p.x, p.z); }, i);
  const shownIn = await until(page, (i) => window.__braga.walk.state.lanes > 0 && window.__braga.play3.pets.state.pets[i].slot >= 0, i, 3000);
  await page.waitForTimeout(500);
  const r = await page.evaluate(({ i, home }) => {
    const B = window.__braga, st = B.play3.pets.state, rows = st.pets, p = rows[i], S = 0.25;
    const g = B.walk.standAt(p.x, p.z);
    const w = B.walk.position;
    const d = rows.map((q) => Math.hypot(q.x - w.x, q.z - w.z) * 4);
    const near = d.filter((x) => x <= 59.9).length, far = d.filter((x) => x <= 66.1).length;
    return {
      roofed: g.roofed, dy: Math.abs(p.y - g.y), slot: p.slot, draw: st.draw, shown: st.shown, cap: st.cap, near, far,
      inside: rows.every((q, k) => (d[k] <= 59.9 ? q.slot >= 0 : true) && (d[k] > 66.1 ? q.slot === -1 : true)), S,
    };
  }, { i, home });
  const bad = [];
  if (!moved) bad.push('teleport refused');
  if (!shownIn) bad.push('no slot within 3 s');
  if (r.roofed) bad.push('roofed');
  if (!(r.dy < 0.01)) bad.push(`y differs by ${r.dy}`);
  if (!(r.draw.calls === (r.shown > 0 ? 1 : 0) && r.draw.tris === 144 * r.shown)) bad.push(`draw ${JSON.stringify(r.draw)} for ${r.shown} shown`);
  if (!r.inside) bad.push('a resident inside 59.9 m is hidden or one beyond 66.1 m is shown');
  if (!(r.shown >= r.near && r.shown <= r.far && r.shown <= r.cap)) bad.push(`shown ${r.shown} outside [${r.near}, ${r.far}] or over the cap ${r.cap}`);
  ok(bad.length === 0, `${tag} step 3: ${id}: teleport, not roofed, y matches, draw 1 call / ${144 * r.shown} tris, bracket ${r.near}..${r.far} holds with shown ${r.shown}${bad.length ? ' - ' + bad.join('; ') : ''}`);
}

async function gatePetsScene(sizeId, lang, tag) {
  const walkB = play3Walk();
  const kind = sizeId.startsWith('phone') ? 'phone' : 'desktop';
  const step = (n, what) => `${tag} step ${n}: ${what}`;
  const { freezeGovernor } = await import('./frame-budget.mjs');
  // steps 1, 2, 3, 6 and 7 on clock 1
  let P = await play3Open(sizeId, lang, tag, PETS_Q, 'pets-scene-1');
  try {
    const gov = await freezeGovernor(P.page);
    const shownMs = (await until(P.page, () => window.__braga.play3?.pets?.state.shown >= 2, null, 3000)) ? Date.now() - P.lanesAt : null;
    ok(shownMs !== null, step(1, `shown >= 2 ${shownMs} ms after lanes > 0 (at most 3000)`));
    await P.page.waitForTimeout(600);
    const s1 = await petsState(P.page);
    ok(s1.draw.calls === 1 && s1.draw.tris === 144 * s1.shown, step(1, `state.draw is { calls: 1, tris: 144 x ${s1.shown} } (${JSON.stringify(s1.draw)})`));
    const mesh = await P.page.evaluate(() => { const m = window.__braga.scene.getObjectByName('pets-mesh'); return m ? { cast: m.castShadow, receive: m.receiveShadow, name: m.name, group: m.parent?.name } : null; });
    ok(!!mesh && mesh.cast === false && mesh.receive === true && mesh.group === 'pets', step(1, `pets-mesh in the group pets: castShadow false, receiveShadow true (${JSON.stringify(mesh)})`));
    const prog = () => P.page.evaluate(() => ({ pets: window.__braga.renderer.info.programs.filter((p) => p.cacheKey.includes('pets-v1')).length, total: window.__braga.renderer.info.programs.length, level: window.__braga.governor?.level }));
    const p1 = await prog();
    // R1: the phone compiles at load (state.programs 1); desktop does not (a compile there builds the srgb variant, the fx target needs srgb-linear)
    ok(p1.pets === 1 && s1.programs === (kind === 'phone' ? 1 : 0), step(1, `exactly one pets-v1 program at the first visible frame (${p1.pets}), state.programs ${s1.programs}, governor level ${p1.level} (${JSON.stringify(gov)})`));
    await P.page.evaluate(() => new Promise((res) => { let n = 0; const f = () => (++n >= 300 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
    const p2 = await prog();
    ok(p2.pets === 1, step(1, `still exactly one pets-v1 program after 300 frames (${p2.pets}), governor level ${p2.level}; total programs ${p1.total} then ${p2.total}`));
    const pc = await P.page.evaluate(() => window.__braga.petsCompile ?? null);
    console.log(`info ${tag}: compileMs ${s1.compileMs.toFixed(1)}, programs before the compile call ${pc?.before}, after ${pc?.after}, total now ${p2.total}; cpuMs ${(await petsState(P.page)).cpuMs.toFixed(3)} (300 frames)`);
    const cpu = (await petsState(P.page)).cpuMs;
    ok(cpu <= 0.5, step(1, `cpuMs ${cpu.toFixed(3)} is at most 0.5 ms (the tripwire)`));
    // step 2
    ok(s1.cap === (kind === 'phone' ? 8 : 16), step(2, `state.cap is ${s1.cap} (want ${kind === 'phone' ? 8 : 16})`));
    // step 3: the tour of all 20
    const doc = JSON.parse(readFileSync(join(ROOT, 'data/pets.json'), 'utf8'));
    for (let i = 0; i < doc.residents.length; i++) await petsStop(P, tag, i, doc.residents[i].id, doc.residents[i].home_m);
    // step 7: the draw cap at the three budget poses
    const poses = [['start', walkB.probe.start], ['avenida-central', walkB.sites['avenida-central']], ['se-braga', walkB.sites['se-braga']]];
    for (const [name, pose] of poses) {
      const moved = await play3Stand(P.page, { x: pose.x, z: pose.z, yaw: pose.yaw });
      await until(P.page, () => window.__braga.walk.state.lanes > 0 && window.__braga.play3.pets.state.shown > 0, null, 3000);
      await P.page.waitForTimeout(600);
      const s = await petsState(P.page);
      ok(moved && s.shown >= 2 && s.shown <= s.cap && s.draw.calls === 1 && s.draw.tris === 144 * s.shown, step(7, `${name}: shown ${s.shown} (>= 2, <= ${s.cap}), draw ${JSON.stringify(s.draw)} (one call, 144 x shown)`));
    }
    ok(P.errors.length === 0, `${tag}: no page error${P.errors.length ? ' - ' + P.errors[0] : ''}`);
  } finally {
    await P.ctx.close();
  }
  // step 5: reduced motion, and the default context
  P = await play3Open(sizeId, lang, `${tag} motion`, PETS_Q, 'pets-scene-1');
  try {
    await until(P.page, () => window.__braga.play3?.pets?.state.shown >= 1, null, 5000);
    const a = await petsState(P.page);
    await P.page.waitForTimeout(1000);
    const b = await petsState(P.page);
    ok(a.time !== b.time && a.idle === 1 && b.idle === 1, step(5, `default context: time ${a.time.toFixed(2)} then ${b.time.toFixed(2)} differ, idle ${b.idle}`));
  } finally {
    await P.ctx.close();
  }
  P = await play3Open(sizeId, lang, `${tag} reduced`, PETS_Q, 'pets-scene-1', { reducedMotion: 'reduce' });
  try {
    await until(P.page, () => window.__braga.play3?.pets?.state.shown >= 1, null, 5000);
    const a = await petsState(P.page);
    await P.page.waitForTimeout(1000);
    const b = await petsState(P.page);
    ok(a.time === 0 && b.time === 0 && a.idle === 0, step(5, `reduced motion: time ${a.time} then ${b.time}, idle ${a.idle}`));
  } finally {
    await P.ctx.close();
  }
  // step 4: clock 2 (Natal on): the residents of republica and avenida, and every resident against dressing.placement()
  P = await play3Open(sizeId, lang, `${tag} natal`, PETS_Q, 'pets-scene-2');
  try {
    const doc = JSON.parse(readFileSync(join(ROOT, 'data/pets.json'), 'utf8'));
    await until(P.page, () => !!window.__braga.play3.pets && !!window.__braga.play3.dressing, null, 30000);
    for (let i = 0; i < doc.residents.length; i++) if (['republica', 'avenida'].includes(doc.residents[i].zone)) await petsStop(P, `${tag} natal`, i, doc.residents[i].id, doc.residents[i].home_m);
    const gaps = await P.page.evaluate(() => {
      const B = window.__braga;
      return { props: B.play3.dressing.placement(), pets: B.play3.pets.state.pets.map((p) => ({ id: p.id, x: p.x, z: p.z })) };
    });
    const homes = Object.fromEntries(doc.residents.map((r) => [r.id, r.home_m]));
    let least = Infinity, who = '';
    for (const pet of gaps.pets) for (const pr of gaps.props) {
      const ext = pr.r != null ? pr.r : Math.hypot(pr.w, pr.d) / 2;
      const g = Math.hypot(pet.x - pr.x, pet.z - pr.z) * 4 - ext * 4 - homes[pet.id];
      if (g < least) { least = g; who = `${pet.id} / ${pr.site} ${pr.kind}`; }
    }
    ok(gaps.props.length > 0 && least >= 1.5, step(4, `all 20 residents keep at least 1.5 m from the extent of every solid prop of ${gaps.props.length} (least ${least.toFixed(2)} m: ${who})`));
    ok(P.errors.length === 0, `${tag} natal: no page error${P.errors.length ? ' - ' + P.errors[0] : ''}`);
  } finally {
    await P.ctx.close();
  }
}

// CUJ 12, dress part: without the flag nothing of play3 loads. Structure only
// (the absolute limits of the default check-walk run cover the draw count).
async function gatePlay3Off(sizeId, lang, tag) {
  const P = await play3Open(sizeId, lang, tag, '&hud=2&festas=1&learn=1&play3=0', 'play3-off');
  try {
    await P.page.waitForTimeout(3000);
    const bad = P.urls.filter((u) => /\/(dressing|mochila|pets)/.test(u));
    ok(bad.length === 0, `${tag}: no request for dressing.json, mochila.json, pets.json or a dressing, mochila or pets chunk${bad.length ? ' — ' + bad.join(', ') : ''}`);
    ok(await P.page.evaluate(() => window.__braga.play3 === undefined), `${tag}: __braga.play3 is undefined`);
    ok(await P.page.evaluate(() => window.__braga.scene.getObjectByName('dressing') === undefined), `${tag}: the scene has no dressing object`);
    ok(!P.urls.some((u) => /play3-walk/.test(u)) && await P.page.evaluate(() => window.__braga.scene.getObjectByName('play3-burst') === undefined), `${tag}: no request matching /play3-walk/, no play3-burst object`);
    ok(await P.page.evaluate(() => window.__braga.scene.getObjectByName('pets') === undefined && window.__braga.scene.getObjectByName('pets-mesh') === undefined), `${tag}: the scene has no pets group and no pets-mesh`);
    ok(await P.page.evaluate(() => document.querySelector('[data-sec="friends"]') === null), `${tag}: no friends section in the DOM`);
    ok(await P.page.evaluate(() => [0, undefined].includes(window.__braga.walk.state.blockers)), `${tag}: walk.state.blockers is 0 or absent`);
    await play3NoMochila(P, tag);
    ok(P.errors.length === 0, `${tag}: no page error${P.errors.length ? ' — ' + P.errors[0] : ''}`);
  } finally {
    await P.ctx.close();
  }
  // pass 2: play3=dress alone (the mochila part is not in the list): the dressing loads, the mochila does not
  const t2 = `${tag} dress`;
  const Q = await play3Open(sizeId, lang, t2, '&hud=2&festas=1&learn=1&play3=dress', 'play3-off');
  try {
    await Q.page.waitForTimeout(3000);
    ok(Q.urls.some((u) => /\/dressing/.test(u)), `${t2}: at least one dressing request (the flag took effect)`);
    ok(Q.urls.filter((u) => /\/mochila/.test(u)).length === 0, `${t2}: no request matching /mochila/ (data, chunk, image)`);
    ok(Q.urls.filter((u) => /\/pets/.test(u)).length === 0, `${t2}: no request matching /pets/ (data, chunk)`);
    ok(await Q.page.evaluate(() => window.__braga.play3?.pets == null && window.__braga.scene.getObjectByName('pets') === undefined && window.__braga.scene.getObjectByName('pets-mesh') === undefined), `${t2}: __braga.play3.pets is null and the scene has no pets or pets-mesh`);
    ok(await Q.page.evaluate(() => window.__braga.play3?.mochila === null), `${t2}: __braga.play3.mochila is null (part off)`);
    ok(!Q.urls.some((u) => /play3-walk/.test(u)) && await Q.page.evaluate(() => window.__braga.play3?.walk === null && window.__braga.play3?.burst === null && window.__braga.scene.getObjectByName('play3-burst') === undefined), `${t2}: no /play3-walk/ request, play3.walk and play3.burst null, no play3-burst object`);
    await play3NoMochila(Q, t2);
    ok(Q.errors.length === 0, `${t2}: no page error${Q.errors.length ? ' — ' + Q.errors[0] : ''}`);
  } finally {
    await Q.ctx.close();
  }
}

// the Mochila asserts that hold in both play3-off passes: no tools button, no menu item, B opens nothing
async function play3NoMochila(P, tag) {
  ok(await P.page.evaluate(() => document.getElementById('mochila-toggle') === null), `${tag}: no #mochila-toggle`);
  await P.page.click('#hud .hud-menu-btn');
  await P.page.waitForTimeout(300);
  ok(await P.page.evaluate(() => document.querySelector('[data-menu-id="mochila"]') === null), `${tag}: the menu holds no Mochila item`);
  await P.page.keyboard.press('Escape');
  await P.page.evaluate(() => document.activeElement?.blur());
  await P.page.keyboard.press('KeyB');
  await P.page.waitForTimeout(400);
  ok(await P.page.evaluate(() => window.__braga.hud.openId === null), `${tag}: B opens nothing`);
}

async function gateDressNatal(sizeId, lang, tag) {
  const walkB = play3Walk();
  const poses = walkB.sites;
  const kind = sizeId.startsWith('phone') ? 'phone' : 'desktop';
  const row = PLAY3_SITES_ROW[kind], siteCap = PLAY3_SITE_TRIS[kind];
  const doc = JSON.parse(readFileSync(join(ROOT, 'data/dressing.json'), 'utf8'));
  const sites = doc.sets.find((s) => s.id === 'natal').sites;
  const { onProps: dressOnProps } = await import(pathToFileURL(join(ROOT, 'src/dressing-core.js')).href);
  const dressEntry = JSON.parse(readFileSync(join(ROOT, 'data/calendar.json'), 'utf8')).entries.find((e) => e.id === 'braga-e-natal' && e.year === 2026);
  const BUILD_MS_MAX = 40;
  const step = (n, what) => `${tag} step ${n}: ${what}`;

  // ---- 1 and 2: night at the praca-republica pose; the tree is solid
  // a hero prop that cannot be placed is waived for its site (Placement rule step 4): the steps that need the tree are
  // skipped, the evidence names them, and step 1 then runs at the avenida-central pose on natal/avenida
  const phase1 = JSON.parse(readFileSync(join(ROOT, 'docs/evidence/play-mobile-v3/phase-1.json'), 'utf8'));
  const treeWaived = (phase1.hero_waivers || []).some((w) => w.kind === 'arvore-natal');
  const site1 = treeWaived ? 'natal/avenida' : 'natal/republica', pose1 = treeWaived ? 'avenida-central' : 'praca-republica';
  if (treeWaived) console.log(`note ${tag}: arvore-natal is waived (hero_waivers): steps 1 (tree part), 2 and the tree part of 5 are skipped`);
  const gapLog = {};
  let P = await play3Open(sizeId, lang, tag, '&play3=dress', 'dress-natal-1');
  try {
    const { page } = P;
    ok(await play3Stand(page, poses[pose1]), step(1, `the ${pose1} pose is a free cell`));
    ok(await play3Shown(page, site1, 5000), step(1, `${site1} is shown within 5 s`));
    await page.waitForTimeout(2200); // the next site (desktop) builds on a later tick
    const st = await play3Read(page);
    ok(st.sets.join() === 'natal', step(1, `state.sets is ['natal'] (${st.sets.join()})`));
    ok(kind === 'phone' ? st.draw.calls === 2 : st.draw.calls >= 2 && st.draw.calls <= 4, step(1, `draw.calls ${st.draw.calls} (${kind === 'phone' ? '2: one site, body and lights' : 'at most 4'})`));
    ok(st.siteTris[site1] > 0 && st.siteTris[site1] <= siteCap, step(1, `siteTris ${site1} ${st.siteTris[site1]} (limit ${siteCap})`));
    ok(st.draw.calls <= row.calls && st.draw.tris <= row.tris, step(1, `gate 1: draw ${st.draw.calls} calls / ${st.draw.tris} tris within the dress sites row (${row.calls} / ${row.tris})`));
    ok(st.sum.calls === st.draw.calls && st.sum.tris === st.draw.tris, step(1, '__braga.play3.draw is the dressing draw'));
    const names = st.meshes.map((m) => m.name);
    ok(names.includes(`dress-${site1}`) && names.includes(`dress-${site1}-lights`), step(1, `the scene holds dress-${site1} and its -lights (${names.join(', ')})`));
    ok(st.meshes.every((m) => !m.cast && !m.receive), step(1, 'no dressing mesh casts or receives a shadow'));
    ok(!!st.meshes.find((m) => m.name === `dress-${site1}-lights`)?.visible, step(1, 'the lights mesh is visible at night'));
    ok(st.worst <= 0.1 && st.poke <= 0.1 && st.skirt <= 0.1, step(1, `every prop base top is within 0.1 m of the highest fresh walk.standAt under its footprint (worst ${st.worst.toFixed(2)} m), no ground above it (${st.poke.toFixed(2)} m), skirt to the lowest (${st.skirt.toFixed(2)} m)`));
    const one = await page.evaluate(() => window.__braga.play3.dressing.state.props.filter((p) => p.kind === 'arvore-natal').length);
    if (!treeWaived) ok(one === 1, step(1, `state.props holds the arvore-natal (${one})`));
    await play3SiteAsserts(page, st, [site1], (w) => step(1, w), gapLog);
    console.log(`note ${tag}: buildMs ${st.buildMs} (evidence, not gated); site tris ${JSON.stringify(st.siteTris)}`);
    if (!treeWaived) {
      // step 2: the tree is solid. A teleport into it is refused; from 14 m along compass 262 (the pose-rule bearing),
      // 3 s of walking at SPEED 1.4 m/s (4.2 m, more than the 2.2 m needed) stops at the stage, 11.4 + GROW 0.4 m
      const solid = await page.evaluate(() => {
        const B = window.__braga, S = 0.25;
        const tree = B.play3.dressing.state.props.find((p) => p.kind === 'arvore-natal');
        const b = (262 * Math.PI) / 180;
        const into = B.walk.teleport(tree.x, tree.z);
        const q = { x: tree.x + 14 * S * Math.sin(b), z: tree.z - 14 * S * Math.cos(b) };
        const p = B.walk.freeNear(q.x, q.z, 3);
        if (!p) return { into, start: null, tree };
        B.walk.teleport(p.x, p.z);
        B.walk.turn(Math.atan2(tree.x - p.x, -(tree.z - p.z)), 0);
        B.walk.setInput(0, 1);
        return { into, start: p, tree };
      });
      ok(solid.into === false, step(2, 'walk.teleport into the tree returns false'));
      if (ok(solid.start !== null, step(2, 'walk.freeNear finds a start 14 m from the tree on compass 262'))) {
        await page.waitForTimeout(3000);
        const d = await page.evaluate((t) => { const B = window.__braga; B.walk.setInput(0, 0); const p = B.walk.position; return Math.hypot(p.x - t.x, p.z - t.z) * 4; }, solid.tree);
        // the stage (solid_r 11.4) stops the walker with the body edge on its circle: 11.4 + GROW 0.4 = 11.8 m
        ok(d >= 11 && d <= 12.5, step(2, `3 s of walking into the tree ends ${d.toFixed(2)} m from its centre (11 to 12.5 m, the stage)`));
      }
    }
    ok(P.errors.length === 0, step(1, `no page error${P.errors.length ? ' — ' + P.errors[0] : ''}`));
  } finally {
    await P.ctx.close();
  }

  // ---- 3: the same pose by day: the lights hide, a phone draws one call
  P = await play3Open(sizeId, lang, tag, '&play3=dress', 'dress-natal-3');
  try {
    const { page } = P;
    await play3Stand(page, poses[pose1]);
    ok(await play3Shown(page, site1, 5000), step(3, `${site1} is shown by day`));
    await page.waitForTimeout(1500);
    const st = await play3Read(page);
    ok(!st.meshes.find((m) => /-lights$/.test(m.name))?.visible, step(3, 'the lights mesh is hidden by day'));
    ok(kind === 'phone' ? st.draw.calls === 1 : st.draw.calls >= 1, step(3, `draw.calls ${st.draw.calls} by day${kind === 'phone' ? ' (1)' : ''}`));
    ok(P.errors.length === 0, step(3, `no page error${P.errors.length ? ' — ' + P.errors[0] : ''}`));
  } finally {
    await P.ctx.close();
  }

  // ---- 4: 12 December night: every site builds once, one teleport each
  P = await play3Open(sizeId, lang, tag, '&play3=dress', 'dress-natal-4');
  try {
    const { page } = P;
    for (const site of sites) {
      // the site point comes from state.siteAt (every site of the data, shown or not)
      const moved = await page.evaluate((id) => {
        const B = window.__braga, a = B.play3.dressing.state.siteAt[id];
        const f = a && B.walk.freeNear(a.x, a.z, 40);
        if (!f) return false;
        B.walk.teleport(f.x, f.z);
        return true;
      }, site.id);
      ok(moved, step(4, `${site.id}: a free cell within 40 m of the site origin`));
      if (!ok(await play3Shown(page, site.id, 8000), step(4, `${site.id} is shown after a teleport`))) continue;
      // buildMs holds the latest build: read it before anything else builds (on a phone one site shows, so it is this site's)
      const buildMs = await page.evaluate(() => window.__braga.play3.dressing.state.buildMs);
      if (kind === 'phone') ok(buildMs <= BUILD_MS_MAX, step(4, `${site.id} buildMs ${buildMs} (limit ${BUILD_MS_MAX}; a host tripwire, not a phone measure)`));
      else console.log(`note ${tag}: ${site.id} buildMs ${buildMs} (desktop: logged, not gated)`);
      await page.waitForTimeout(1500); // the drawn surface around the walker settles before gap and hgap are read
      const st = await play3Read(page);
      // the shown props by kind: the data's rows that are on at the scene clock (12 December, 23.5 h); a two-anchor row counts twice
      const want = {};
      for (const i of dressOnProps(site, dressEntry, 20261212, 23.5)) { const p = site.props[i]; want[p.kind] = (want[p.kind] || 0) + 1 + (p.dx2 != null ? 1 : 0); }
      ok(JSON.stringify(Object.entries(st.kinds[site.id] || {}).sort()) === JSON.stringify(Object.entries(want).sort()), step(4, `${site.id} shows ${JSON.stringify(st.kinds[site.id] || {})}, the data wants ${JSON.stringify(want)}`));
      const lights = st.meshes.find((m) => m.name === `dress-${site.id}-lights`);
      // natal/municipal holds the rink (it has bulbs) since the rink left Campo da Vinha; the bolo-rei table has none
      ok(!!lights?.visible, step(4, `${site.id} has a visible lights mesh at night`));
      ok(st.siteTris[site.id] > 0 && st.siteTris[site.id] <= siteCap, step(4, `${site.id} siteTris ${st.siteTris[site.id]} (limit ${siteCap})`));
      ok(st.worst <= 0.1 && st.poke <= 0.1 && st.skirt <= 0.1, step(4, `${site.id} every prop base top is within 0.1 m of the highest walk.standAt under its footprint (worst ${st.worst.toFixed(2)} m), no ground above it (${st.poke.toFixed(2)} m), skirt to the lowest (${st.skirt.toFixed(2)} m)`));
      await play3SiteAsserts(page, st, [site.id], (w) => step(4, w), gapLog);
      console.log(`note ${tag}: ${site.id} buildMs ${st.buildMs}, ${st.draw.calls} calls, siteTris ${st.siteTris[site.id]}, ${st.props} props shown`);
      if (site.id === 'natal/souto') {
        const free = await page.evaluate(() => { const B = window.__braga; return B.play3.dressing.state.props.filter((p) => p.kind === 'grinalda').map((p) => B.walk.free(p.x, p.z)); });
        ok(free.length === 13 && free.every(Boolean), step(4, `the ${free.length} garland centres of natal/souto are walk.free`));
      }
    }
    console.log(`info ${tag} gap/hgap (m) ${JSON.stringify(gapLog)}`);
    ok(P.errors.length === 0, step(4, `no page error${P.errors.length ? ' — ' + P.errors[0] : ''}`));
  } finally {
    await P.ctx.close();
  }

  // ---- 5: no window (13 May): nothing draws, nothing blocks; then the placement rule
  P = await play3Open(sizeId, lang, tag, '&play3=dress', 'dress-natal-5');
  try {
    const { page } = P;
    await play3Stand(page, poses['praca-republica']);
    await page.waitForTimeout(2500);
    const st = await play3Read(page);
    ok(st.walkBlockers === 0, step(5, `walk.state.blockers is ${st.walkBlockers} (0)`));
    ok(st.sets.length === 0 && st.sites.length === 0 && st.draw.calls === 0 && st.draw.tris === 0, step(5, `no set on 2026-05-13: draw ${st.draw.calls} calls / ${st.draw.tris} tris`));
    const rule = await page.evaluate(() => {
      const B = window.__braga, S = 0.25;
      const lanes = B.life?.street?.built?.lanes;
      const out = [];
      for (const p of B.play3.dressing.placement()) {
        const pts = [[0, 0]];
        if (p.r != null) for (let i = 0; i < 8; i++) pts.push([Math.cos((i * Math.PI) / 4) * p.r, Math.sin((i * Math.PI) / 4) * p.r]);
        else {
          const c = Math.cos(p.ry), s = Math.sin(p.ry), hw = p.w / 2, hd = p.d / 2;
          for (const [a, b] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, -hd], [hw, 0], [0, hd], [-hw, 0]]) pts.push([a * c + b * s, -a * s + b * c]);
        }
        // an over_fountain prop (the tree and its stage, owner ask of 2026-12-02) stands on the basin, which blocks the
        // walker, and so does the fountain's outer step, which blocks out to 11.5 m on its north side: the points of an
        // over_fountain prop within 11.5 m of its centre are not asked to be free; every other point of every prop is
        // (the stage outline is 11.4 m, so its points are all waived here; rules 16-20 of check-play3 still judge its place)
        const bad = pts.filter(([a, b]) => !(p.overFountain && Math.hypot(a, b) <= 11.5 * S) &&!B.walk.free(p.x + a, p.z + b)).length;
        let lane = null;
        if (lanes?.X) {
          lane = 0;
          for (let i = 0; i < lanes.X.length; i++) {
            const dx = lanes.X[i] - p.x, dz = lanes.Z[i] - p.z;
            const inside = p.r != null ? Math.hypot(dx, dz) < p.r : (() => { const c = Math.cos(p.ry), s = Math.sin(p.ry); return Math.abs(dx * c - dz * s) < p.w / 2 && Math.abs(dx * s + dz * c) < p.d / 2; })();
            if (inside) lane++;
          }
        }
        out.push({ site: p.site, kind: p.kind, x: +p.x.toFixed(3), z: +p.z.toFixed(3), blockedPoints: bad, lanePoints: lane });
      }
      return out;
    });
    for (const r of rule) ok(r.blockedPoints === 0, step(5, `placement ${r.site} ${r.kind}: ${r.blockedPoints} of 9 points blocked; ${r.lanePoints ?? 'n/a'} lane points inside`));
    console.log(`info ${tag} placement ${JSON.stringify(rule)}`);
    // a hero prop (arvore-natal, pista-gelo) missing from the data needs an entry in hero_waivers; a waiver does not fail
    const inData = new Set(sites.flatMap((s) => s.props.map((p) => p.kind)));
    for (const hero of ['arvore-natal', 'pista-gelo']) {
      const waived = (phase1.hero_waivers || []).some((w) => w.kind === hero);
      ok(inData.has(hero) || waived, step(5, `hero prop ${hero} is in the data${waived ? ' (waived: listed in hero_waivers)' : ''}`));
    }
    // the step-out test: every solid prop of 3 m or more (the tree, the wheel, the carousel, the rink)
    const stepOut = await page.evaluate(() => {
      const B = window.__braga, GROW = 0.1; // RIDE_BODY, scene units
      const hit = (s, x, z) => {
        const a = x - s.x, b = z - s.z;
        if (s.r != null) return Math.hypot(a, b) <= s.r + GROW;
        const c = Math.cos(s.ry), n = Math.sin(s.ry);
        return Math.abs(a * c - b * n) <= s.w / 2 + GROW && Math.abs(a * n + b * c) <= s.d / 2 + GROW;
      };
      const out = [], seen = new Set();
      for (const p of B.play3.dressing.placement()) {
        const extent = p.r != null ? p.r / 0.25 : Math.hypot(p.w, p.d) / 2 / 0.25;
        // every solid of 3 m or more, and the first entry of every other kind (a gate end, a pole, a chalet)
        if (extent < 3 && seen.has(p.kind)) continue;
        seen.add(p.kind);
        const shape = p.r != null ? { x: p.x, z: p.z, r: p.r } : { x: p.x, z: p.z, w: p.w, d: p.d, ry: p.ry };
        // an over_fountain prop has the basin under its centre, where no walker can stand: it starts from a free point on its
        // own outline (the stage drum, 11.4 m) and the test asks that the grown shape pushes the walker out. The tree shares its centre and is covered by the stage.
        if (p.overFountain && !B.walk.free(p.x, p.z)) {
          const rM = p.r / 0.25 - 0.3;
          let start = null;
          for (let i = 0; i < 16 && p.r / 0.25 > 10 && !start; i++) { const a = (i * Math.PI) / 8, x = p.x + Math.cos(a) * rM * 0.25, z = p.z + Math.sin(a) * rM * 0.25; if (B.walk.free(x, z)) start = [x, z]; }
          if (!start) { seen.delete(p.kind); continue; }
          B.walk.teleport(...start);
        }
        const moved = p.overFountain && !B.walk.free(p.x, p.z) ? true : B.walk.teleport(p.x, p.z);
        const off = B.walk.addBlocker(shape);
        const q = B.walk.position;
        const dist = Math.hypot(q.x - p.x, q.z - p.z) * 4;
        const res = { kind: p.kind, site: p.site, moved, outside: !hit(shape, q.x, q.z), free: B.walk.free(q.x, q.z), dist: +dist.toFixed(1), blockersIn: B.walk.state.blockers };
        off();
        res.blockersOut = B.walk.state.blockers;
        out.push(res);
      }
      return out;
    });
    ok(stepOut.length >= 4, step(5, `the step-out test covers ${stepOut.length} solids (every one of 3 m or more, and the first of each other kind:${stepOut.map((r) => r.kind).join(', ')})`));
    for (const r of stepOut) ok(r.moved !== false && r.outside && r.free && r.blockersOut === 0, step(5, `step-out ${r.site} ${r.kind}: the walker ends ${r.dist} m from the centre, outside the grown shape, on a free point, blockers ${r.blockersIn} then ${r.blockersOut}`));
    // the blocker survives a street rebuild: a teleport never rebuilds the collider, so walk.rebuildStreet() forces one.
    // The test fails if `also` was baked into the first createCollider only (the mutation check: inBlocker removed from the second call)
    const survive = await page.evaluate(() => {
      const B = window.__braga, S = 0.25;
      // the tree stands on the fountain basin, which blocks its centre before any dressing: the test takes the carousel (free paving)
      const t = B.play3.dressing.placement().find((p) => p.kind === 'carrossel') || B.play3.dressing.placement().find((p) => p.r != null && !p.overFountain);
      const out = { freeBefore: B.walk.free(t.x, t.z) };
      B.walk.teleport(t.x, t.z);
      for (let b = 0; b < 360; b += 15) {
        const r = (b * Math.PI) / 180, px = t.x + Math.sin(r) * (7 + 5) * S, pz = t.z - Math.cos(r) * (7 + 5) * S;
        if (B.walk.free(px, pz)) { out.far = { x: px, z: pz }; break; }
      }
      B.walk.teleport(out.far.x, out.far.z);
      const off = B.walk.addBlocker({ x: t.x, z: t.z, r: 7 * S });
      out.blocked = !B.walk.free(t.x, t.z); out.n1 = B.walk.state.blockers;
      B.walk.rebuildStreet();
      out.blockedAfter = !B.walk.free(t.x, t.z);
      out.outsideFree = B.walk.free(out.far.x, out.far.z);
      out.n2 = B.walk.state.blockers;
      off();
      out.freeAfterOff = B.walk.free(t.x, t.z);
      return out;
    });
    ok(survive.freeBefore && survive.blocked && survive.n1 === 1, step(5, `rebuild test: free before, blocked after addBlocker, blockers ${survive.n1}`));
    ok(survive.blockedAfter && survive.outsideFree && survive.n2 === 1, step(5, `rebuild test: after walk.rebuildStreet() the centre still blocks, a point 5 m outside is free, blockers ${survive.n2}`));
    ok(survive.freeAfterOff, step(5, 'rebuild test: off() frees the centre again'));
  } finally {
    await P.ctx.close();
  }

  // ---- 6: screenshots at night: the tree, the market, the garlands of the Rua do Souto
  P = await play3Open(sizeId, lang, tag, '&play3=dress', 'dress-natal-1');
  try {
    const { page } = P;
    const shots = [];
    // a pose in the frame of a site (+z along its heading, +x to its right, metres), looking at (tdx, tdz); free ground within 10 m
    const sitePose = (id, dx, dz, tdx, tdz, pitch) => page.evaluate(([id, dx, dz, tdx, tdz, pitch]) => {
      const B = window.__braga, S = 0.25, t = B.play3.dressing.state.siteAt[id], h = (82 * Math.PI) / 180;
      const at = (a, b) => ({ x: t.x + (Math.sin(h) * b + Math.cos(h) * a) * S, z: t.z + (-Math.cos(h) * b + Math.sin(h) * a) * S });
      const p = at(dx, dz), q = at(tdx, tdz), f = B.walk.freeNear(p.x, p.z, 10) || p;
      return { x: f.x, z: f.z, yaw: Math.atan2(q.x - f.x, -(q.z - f.z)), pitch };
    }, [id, dx, dz, tdx, tdz, pitch]);
    shots.push(['market', 'natal/republica', await sitePose('natal/republica', -10.8, 20, -9, 60, 0.05)]);
    shots.push(['south-row', 'natal/avenida', await sitePose('natal/avenida', 25.4, -14, 24.5, 30, 0.05)]);
    // the tunnel of crossed strings (natal-v2.md, Gate edits step 6): 8 m before the first X pair (site dx 0, dz -56), looking east
    shots.push(['tunnel', 'natal/mercado', { x: -38.627, z: -29.399, yaw: 1.4312, pitch: 0.3 }]);
    // the north garden (natal-v2.md, Gate edits step 6, v2c): on the promenade (site dx -4, dz 0), looking at the middle of the garden (dx -21, dz 15)
    shots.push(['garden', 'natal/mercado', await sitePose('natal/mercado', -4, 0, -21, 15, 0.1)]);
    // close views for the ship-look: the nativity scene from 9 m on the promenade side, the house and reindeer from 9 m
    shots.push(['presepio', 'natal/mercado', await sitePose('natal/mercado', -10, 4, -21, 8, 0.12)]);
    shots.push(['casa', 'natal/mercado', await sitePose('natal/mercado', -9, 14, -21, 22, 0.12)]);
    if (!treeWaived) {
      // a 28 m tree is taller than the level view at 75 m: the screenshot looks up a little (pitch 0.3)
      shots.unshift(['tree', 'natal/republica', { ...poses['praca-republica'], pitch: 0.3 }]);
      // dream round: the tree stands on the Praça fountain (site dx -12.66, dz -16.22), the gate at dz 16 (dx -14 to -2), the carousel at (14, -12)
      // the market gate (natal-v2.md, Gate edits step 6): 24 m west of it (site dx -8, dz -8), looking east along the axis;
      // the tree stands on the left of the view and the carousel on the right
      shots.push(['gate', 'natal/republica', await sitePose('natal/republica', -8, -8, -8, 16, 0.15)]);
      // the carousel (photos 47 and 48): from the west, 33 m off, looking at it with the Turismo corner (dx 31, dz 15) behind it
      shots.push(['carousel', 'natal/republica', await sitePose('natal/republica', 0, -32, 14, -12, 0.1)]);
      // the red stage under the tree (photos 58 and 62): 30 m out on the promenade side, looking at the foot of the tree
      shots.push(['stage', 'natal/republica', await sitePose('natal/republica', -6, 14, -12.66, -16.22, 0.08)]);
      // from the edge of the square, for the proportion of a 28 m tree (TREE_H, a look choice) to the square
      shots.push(['tree-square', 'natal/republica', await page.evaluate(() => {
        const B = window.__braga, S = 0.25, t = B.play3.dressing.placement().find((p) => p.kind === 'arvore-natal');
        const b = (82 * Math.PI) / 180, f = B.walk.freeNear(t.x + Math.sin(b) * 55 * S, t.z - Math.cos(b) * 55 * S, 10) || t;
        return { x: f.x, z: f.z, yaw: Math.atan2(t.x - f.x, -(t.z - f.z)), pitch: 0.3 };
      })]);
    }
    const souto = sites.find((s) => s.id === 'natal/souto');
    shots.push(['souto', 'natal/souto', await page.evaluate(([at, h]) => { const B = window.__braga, c = B.project(at[0], at[1]); const f = B.walk.freeNear(c.x - Math.sin((h * Math.PI) / 180) * 50 * 0.25, c.z + Math.cos((h * Math.PI) / 180) * 50 * 0.25, 20) || c; return { x: f.x, z: f.z, yaw: (h * Math.PI) / 180 }; }, [souto.at, souto.heading_deg])]);
    // the Arco da Porta Nova outline: 28 m out along the site heading (the rich west face), looking back at the gate
    const pn = sites.find((s) => s.id === 'natal/porta-nova');
    shots.push(['porta-nova', 'natal/porta-nova', await page.evaluate(([at, h]) => { const B = window.__braga, c = B.project(at[0], at[1]), r = (h * Math.PI) / 180; const f = B.walk.freeNear(c.x + Math.sin(r) * 28 * 0.25, c.z - Math.cos(r) * 28 * 0.25, 20) || c; return { x: f.x, z: f.z, yaw: r + Math.PI }; }, [pn.at, pn.heading_deg])]);
    for (const [name, id, pose] of shots) {
      await play3Stand(page, pose);
      ok(await play3Shown(page, id, 8000), step(6, `${id} is shown for the ${name} screenshot`));
      await page.waitForTimeout(1200);
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `play3-${name}-night.${sizeId}.png`) });
    }
    ok(P.errors.length === 0, step(6, `no page error${P.errors.length ? ' — ' + P.errors[0] : ''}`));
    // the same views by day (the evidence of natal-v2.md compares both), on the day clock of step 3
    const D = await play3Open(sizeId, lang, tag, '&play3=dress', 'dress-natal-3');
    try {
      for (const [name, id, pose] of shots) {
        await play3Stand(D.page, pose);
        ok(await play3Shown(D.page, id, 8000), step(6, `${id} is shown for the ${name} day screenshot`));
        await D.page.waitForTimeout(1200);
        await D.page.screenshot({ path: join(SHOTS, `play3-${name}-day.${sizeId}.png`) });
      }
      ok(D.errors.length === 0, step(6, `no page error by day${D.errors.length ? ' — ' + D.errors[0] : ''}`));
    } finally {
      await D.ctx.close();
    }
  } finally {
    await P.ctx.close();
  }
}

// ---- hud-one-v1 Phase 4 (F5 calendar part, F6): the calendar as a HUD sheet
const NATAL = '.calendar-item[data-id="braga-e-natal"][data-year="2026"]';
const calSt = (page) => page.evaluate((sel) => ({
  openId: window.__braga.hud.state.openId,
  height: window.__braga.hud.state.height,
  card: !!document.querySelector('.callout.is-open'),
  legacy: document.querySelector(sel)?.id ?? null,
  inHud: !!document.querySelector('#hud-sheets .calendar-sheet'),
  panel: !document.getElementById('calendar')?.hidden,
}), LEGACY_PANELS);
// the entry: "⋯" › In the city in walk; the map Menu tool in map mode
async function openCalendar(G, map) {
  if (map) {
    // phones (phone-app-v2 stage 1b): the Today tab carries the entry; the old Menu tool is hidden there
    if (await G.page.locator('#ph-today').isVisible()) await tapSel(G, '#ph-today');
    else {
      if (!(await G.page.locator('#calendar-toggle').isVisible())) await openToolsSheet(G);
      await tapSel(G, '#calendar-toggle');
    }
  } else {
    await tapSel(G, '#hud .hud-menu-btn');
    const items = await G.page.evaluate(() => [...document.querySelectorAll('#hud-menu [role^=menuitem]')].map((b) => b.textContent.trim()));
    if (!ok(items.includes(IN_CITY[G.lang]), `${G.tag}: the HUD menu holds "${IN_CITY[G.lang]}" (${items.join(', ')})`)) return false;
    await tapSel(G, '#hud-menu [data-menu-id="calendar"]');
  }
  return until(G.page, () => window.__braga.hud.state.openId === 'calendar' && !!document.querySelector('#hud-sheets .calendar-sheet .calendar-item'), null, 4000);
}
async function gateCalendarSheet(G, map) {
  const { page, tag, sizeId, touch, lang } = G;
  const name = map ? 'map-calendar' : 'calendar';
  if (!ok(await until(page, () => !!document.getElementById('calendar-toggle') && (window.__braga.calendar?.entries?.length ?? 0) > 0, null, 30000), `${tag}: the calendar is mounted`)) return;
  if (map) ok(await until(page, () => !!document.querySelector('.callout.is-open'), null, 8000), `${tag}: the Sé place card is open first`);
  if (!ok(await openCalendar(G, map), `${tag}: the ${map ? 'map Menu tool' : 'menu item'} opens the calendar sheet (openId ${(await hudSt(page)).openId})`)) return;
  let s = await calSt(page);
  ok(s.inHud && !s.panel, `${tag}: the list sits in #hud-sheets; the legacy panel stays hidden`);
  if (map) {
    ok(!s.card && s.legacy === null, `${tag}: [G4] the place card is closed and no legacy panel shows (${s.legacy})`);
    ok(sizeId !== 'phone-p' || s.height === 'peek', `${tag}: the sheet opens at peek (${s.height})`);
  }
  await page.waitForTimeout(400);
  await common(page, tag, sizeId, touch, ` (${name} list)`);
  await shot(page, `${name}-list.${sizeId}.${lang}`);
  // one scroller: .calendar-sheet scrolls; a card and the list open at the top
  const sc1 = await page.evaluate(() => {
    const sh = document.querySelector('#hud-sheets .calendar-sheet');
    const oy = getComputedStyle(sh).overflowY;
    sh.scrollTop = sh.scrollHeight;
    const items = sh.querySelectorAll('.calendar-item');
    items[items.length - 1].click();
    const b = sh.getBoundingClientRect();
    const inside = (el) => { const r = el.getBoundingClientRect(); return r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1; };
    return { oy, top: sh.scrollTop, back: inside(sh.querySelector('.calendar-to-list')), h3: inside(sh.querySelector('.calendar-card h3')) };
  });
  ok(sc1.oy === 'auto' && sc1.top === 0 && sc1.back && sc1.h3, `${tag}: one scroller: .calendar-sheet overflow-y ${sc1.oy}; the last card opens at scrollTop ${sc1.top}, "back" ${sc1.back} and the title ${sc1.h3} inside the sheet`);
  const sc2 = await page.evaluate(() => {
    const sh = document.querySelector('#hud-sheets .calendar-sheet');
    sh.querySelector('.calendar-to-list').click();
    return sh.scrollTop;
  });
  ok(sc2 === 0, `${tag}: "back to the list" opens the list at scrollTop ${sc2}`);
  // R13: one Esc closes the sheet; the next tap opens it again
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  s = await calSt(page);
  ok(s.openId === null && (map || (await page.evaluate(() => window.__braga.walk.active))), `${tag}: one Escape closes the sheet (openId ${s.openId})${map ? '' : '; the walk goes on'}`);
  if (!ok(await openCalendar(G, map), `${tag}: the next tap opens it again (R13)`)) return;
  // the Natal card
  await tapIn(G, `#hud-sheets ${NATAL}`);
  ok(await until(page, () => !!document.querySelector('#hud-sheets .calendar-card[data-id="braga-e-natal"]'), null, 3000), `${tag}: the Natal card shows in the sheet`);
  const c = await page.evaluate(() => ({ go: !!document.getElementById('calendar-go'), unrev: document.querySelectorAll('#hud-sheets .calendar-unreviewed').length, openId: window.__braga.hud.state.openId }));
  ok(c.openId === 'calendar', `${tag}: openId calendar with the card (${c.openId})`);
  ok(c.go === map, `${tag}: [D9] "Go there" ${map ? 'shows in map mode' : 'is absent in walk'} (${c.go})`);
  ok(c.unrev === (lang === 'ru' ? 0 : 1), `${tag}: ${c.unrev} .calendar-unreviewed (want ${lang === 'ru' ? 0 : 1})`);
  const cf = await page.evaluate(() => document.querySelectorAll('#hud-sheets .hud-foot').length);
  ok(cf === (lang === 'ru' ? 0 : 1), `${tag}: [F8] ${cf} .hud-foot in the calendar card (want ${lang === 'ru' ? 0 : 1})`);
  await page.waitForTimeout(300);
  await common(page, tag, sizeId, touch, ` (${name} card)`);
  await shot(page, `${name}-card.${sizeId}.${lang}`);
  if (!map) {
    // × closes; one menu tap opens it again
    await tapSel(G, '#hud-sheets .hud-sheet-close');
    await page.waitForTimeout(300);
    ok((await calSt(page)).openId === null, `${tag}: × closes the sheet`);
    ok(await openCalendar(G, false), `${tag}: after × one menu tap opens it again`);
    return;
  }
  ok((await calSt(page)).legacy === null, `${tag}: [G4] no legacy panel while the card is open`);
  // "Go there" closes the sheet, starts the walk and the visit
  await tapIn(G, '#hud-sheets #calendar-go');
  ok(await until(page, () => window.__braga.hud.state.openId !== 'calendar', null, 3000), `${tag}: "Go there" closes the sheet`);
  ok(await until(page, () => !!window.__braga.walk?.active && !!window.__braga.calendar.visit, null, 90000), `${tag}: "Go there" starts the walk and the visit`);
}
async function gateMapCalendar(G) {
  const { page, tag, sizeId } = G;
  const st = await page.evaluate(() => ({ hud: !!window.__braga.hud, mode: window.__braga.hud?.state.mode, cls: document.documentElement.dataset.hud }));
  ok(st.hud && st.mode === 'map' && st.cls === sizeId, `${tag}: the HUD is on, mode map, html[data-hud=${st.cls}]`);
  await gateCalendarSheet(G, true);
}

// gate mode runs here, after every helper above exists
if (REPORT) await runReport();
await runGate();
await browser.close();
console.log(fails.length ? `check-hud: ${fails.length} FAILED` : `check-hud: OK (${passed} assertions)`);
process.exit(fails.length ? 1 : 0);
