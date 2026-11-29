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
// Gate mode (the default, from phase 1): runs the states of --states (default:
// the phase 1 set walk, walk-menu, walk-place) with ?hud=2 and exits 1 on any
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

// ------------------------------------------------------------ gate (6.3)
// Phase 1 states: walk (objective, toast and banner injected), walk-menu,
// walk-place. Later phases add theirs; a state this build does not have
// yet is refused (exit 2) rather than skipped.
async function runGate() {
  const known = ['walk', 'walk-menu', 'walk-place'];
  const states = arg('states', '') ? STATES : known;
  const unknown = states.filter((s) => !known.includes(s));
  if (unknown.length) {
    console.log(`gate states not built yet: ${unknown.join(', ')}`);
    process.exit(2);
  }
  for (const sizeId of SIZE_IDS) {
    const ctx = await newCtx(browser, sizeId);
    const touch = !!SIZES[sizeId].hasTouch;
    for (const lang of LANGS) {
      for (const state of states) {
        const tag = `${state} ${sizeId} ${lang}`;
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
        try {
          const q = ['hud=2', QUERY].filter(Boolean).join('&');
          await page.goto(`${BASE}play?intro=0&lang=${lang}&${q}#walk&${HASH}`, { waitUntil: 'load', timeout: 90000 });
          await waitPage(page, 'walk');
          ok(await page.evaluate(() => !!window.__braga.hud && window.__braga.hud.state.mode === 'walk'), `${tag}: the HUD is on, mode walk`);
          ok(await page.evaluate((l) => window.__braga.hud.layout === l, sizeId), `${tag}: layout class ${sizeId}`);
          // the first-walk hint is a toast: let it go so the injected one shows
          await page.evaluate(() => { const h = window.__braga.hud; h.setMode('walk'); });
          if (state === 'walk') await gateWalk(page, tag, sizeId, touch, lang);
          if (state === 'walk-menu') await gateMenu(page, tag, sizeId, touch, lang);
          if (state === 'walk-place') await gatePlace(page, tag, sizeId, touch, lang);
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
}

// runs in the page: what the assertions read
const probe = ({ touch, ins }) => {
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
  const roots = ['#hud', '#hud-sheets', '#hud-menu'].map((s) => document.querySelector(s)).filter(Boolean);
  const SEL = 'button, a[href], [role=button], [role=menuitem], [role=menuitemcheckbox], input, select, textarea';
  const targets = roots.flatMap((r) => [...r.querySelectorAll(SEL)]).filter((el) => vis(el) && getComputedStyle(el).pointerEvents !== 'none' && !el.closest('.attribution'));
  // a target in a scrolling sheet body is scrolled into view first (assertion 4)
  const body = document.querySelector('.hud-sheet-body');
  const tb = targets.map((el) => {
    if (body?.contains(el)) el.scrollIntoView({ block: 'nearest' });
    return { el: name(el), ...box(el.getBoundingClientRect()) };
  });
  if (body) body.scrollTop = 0;
  const small = touch ? tb.filter((b) => b.w < 44 || b.h < 44) : [];
  const over = [];
  for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
    if (targets[i].contains(targets[j]) || targets[j].contains(targets[i])) continue;
    const a = tb[i], b = tb[j];
    const ix = Math.min(a.r, b.r) - Math.max(a.x, b.x), iy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
    if (ix > 4 && iy > 4) over.push(`${a.el} × ${b.el}`);
  }
  const off = tb.filter((b) => b.x < ins.l - 1 || b.y < ins.t - 1 || b.r > vw - ins.r + 1 || b.b > vh - ins.b + 1).map((b) => `${b.el} ${b.x},${b.y},${b.w}x${b.h}`);
  // text
  const tiny = [];
  const smallBody = [];
  const textRoots = [...roots, document.querySelector('.hud-banner')].filter(Boolean);
  for (const r of textRoots) {
    const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement;
      if (!n.textContent.trim() || !el || !vis(el)) continue;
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
  const cell = 5, cols = Math.ceil(vw / cell), rows = Math.ceil(vh / cell);
  const cover = (boxes) => {
    const g = new Uint8Array(cols * rows);
    for (const r of boxes) for (let y = Math.max(0, Math.floor(r.y / cell)); y < Math.min(rows, Math.ceil(r.b / cell)); y++) for (let x = Math.max(0, Math.floor(r.x / cell)); x < Math.min(cols, Math.ceil(r.r / cell)); x++) g[y * cols + x] = 1;
    return Math.round((g.reduce((a, b) => a + b, 0) / g.length) * 1000) / 10;
  };
  const covered = cover(sheetBox ? [...opaque, sheetBox] : opaque);
  const cx0 = vw * 0.33, cx1 = vw * 0.67, cy0 = vh * 0.33, cy1 = vh * 0.67;
  const centre = opaque.filter((b) => b.x < cx1 && b.r > cx0 && b.y < cy1 && b.b > cy0).map((b) => b.el);
  // the walker (assertion 6)
  const p = window.__braga.walk.screenPoint();
  const under = p ? [...opaque, ...(sheetBox ? [{ el: 'sheet', ...sheetBox }] : [])].filter((b) => p.x >= b.x && p.x <= b.r && p.y >= b.y && p.y <= b.b).map((b) => b.el) : ['no screen point'];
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
async function common(page, tag, sizeId, touch, label) {
  const r = await page.evaluate(probe, { touch, ins: INSETS[sizeId] });
  ok(r.small.length === 0, `${tag}${label}: [1] targets 44x44 or more${r.small.length ? ' — ' + r.small.map((b) => `${b.el} ${b.w}x${b.h}`).join('; ') : ''}`);
  ok(r.over.length === 0, `${tag}${label}: [2] no overlapping targets${r.over.length ? ' — ' + r.over.join('; ') : ''}`);
  ok(r.tiny.length === 0 && r.smallBody.length === 0 && r.nested === 0, `${tag}${label}: [3] text 12 px+, sheet body 14 px+, no nested dialog${r.tiny.length + r.smallBody.length ? ' — ' + [...r.tiny, ...r.smallBody].join('; ') : ''}${r.nested ? ` — ${r.nested} nested` : ''}`);
  ok(r.off.length === 0, `${tag}${label}: [4] targets inside the viewport minus insets${r.off.length ? ' — ' + r.off.join('; ') : ''}`);
  if (touch) ok(r.hudText.length === 0 && r.kbd === 0, `${tag}${label}: [8] no key letter on touch${r.hudText.length ? ' — ' + r.hudText.join('; ') : ''}`);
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
  if (touch && lang === 'en') await runRamp(page, tag);
  if (lang === 'en') {
    // Escape with no sheet and no menu still ends the walk (3.9)
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => !window.__braga.walk.active && window.__braga.hud.state.mode === 'map'), `${tag}: [11] Escape with nothing open ends the walk; mode map`);
  }
}

async function gateMenu(page, tag, sizeId, touch, lang) {
  await page.click('.hud-menu-btn');
  await page.waitForTimeout(250);
  const st = await page.evaluate(() => ({ open: window.__braga.hud.state.menuOpen, items: [...document.querySelectorAll('#hud-menu [role^=menuitem]')].map((b) => [b.getAttribute('role'), b.textContent, b.getAttribute('aria-checked')]), focus: document.activeElement?.closest('#hud-menu') != null }));
  ok(st.open && st.items.length >= 1 && st.focus, `${tag}: the menu opens with the first item focused (${st.items.map((i) => i[1]).join(', ')})`);
  ok(!st.items.some((i) => /Report|Fix the map|Corrigir|Исправить/.test(i[1])), `${tag}: no Report item without ?report=1`);
  ok(st.items.some((i) => i[0] === 'menuitemcheckbox' && i[2] === 'false'), `${tag}: Left-handed is a menuitemcheckbox, off`);
  await common(page, tag, sizeId, touch, ' (menu open)');
  await shot(page, `walk-menu.${sizeId}.${lang}`);
  // Escape closes the menu; the walk goes on (assertion 11)
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => !window.__braga.hud.state.menuOpen && window.__braga.walk.active && document.activeElement?.classList.contains('hud-menu-btn')), `${tag}: [11] Escape closes the menu, focus back on "⋯", walk.active stays true`);
  if (lang !== 'en') return;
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

// gate mode runs here, after every helper above exists
await runGate();
await browser.close();
console.log(fails.length ? `check-hud: ${fails.length} FAILED` : `check-hud: OK (${passed} assertions)`);
process.exit(fails.length ? 1 : 0);
