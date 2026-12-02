#!/usr/bin/env node
// On ?net=slow no view may fetch a full-size assets/img/*.jpg; the small
// .sm.webp variant comes instead (src/net-adapt.js loadPhoto). Opens each view
// that shows a landmark photo and lists the full jpg requests it caused.
//
//   node scripts/check-photo-slow.mjs --base http://localhost:5881/ [--query 'net=slow'] [--shots dir]
//
// Needs a served build and playwright-core (env PLAYWRIGHT_CORE); exits 77 without them.
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  const v = i > 0 ? process.argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? d : v;
};
const BASE = arg('base', 'http://localhost:5881/').replace(/\/?$/, '/');
const NET = arg('net', 'slow');
const SHOTS = arg('shots', '/tmp/check-photo-slow');
const core = process.env.PLAYWRIGHT_CORE;
if (!core || !existsSync(core)) { console.log('skip: PLAYWRIGHT_CORE not set'); process.exit(77); }
const { chromium } = await import(pathToFileURL(core).href);
mkdirSync(SHOTS, { recursive: true });

const FULL = /\/assets\/img\/[^/?#]+\.(jpe?g|png)(\?|#|$)/i;
const SMALL = /\/assets\/img\/[^/?#]+\.sm\.webp(\?|#|$)/i;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const results = [];

// each view: query string, what to do after boot, and a selector that must show a photo
const VIEWS = [
  { name: 'places-thumbs', query: '', act: async (p) => { await p.waitForTimeout(3000); }, want: '.thumb img, .has-thumb img' },
  { name: 'discover-daily', query: '', act: async (p) => { await p.click('#tab-discover', { force: true }); await p.waitForSelector('.discover-photo', { timeout: 15000 }); }, want: '.discover-photo', shot: true },
  { name: 'place-detail', query: '#place=se-braga', act: async (p) => { await p.waitForTimeout(4000); }, want: '.thumb img, #detail img' },
  { name: 'quest', query: '#quest', act: async (p) => {
      for (let i = 0; i < 6 && !(await p.$('.quest-photo img')); i++) {
        const b = await p.waitForSelector('.quest .quest-btn.is-primary, .quest .quest-btn', { timeout: 30000 }).catch(() => null);
        if (b) await b.click().catch(() => {});
        await p.waitForTimeout(2500);
      }
    }, want: '.quest-photo img', shot: true },
  { name: 'tour', query: '#cinema', act: async (p) => { await p.waitForSelector('#cinema-photo img[src]', { state: 'attached', timeout: 60000 }).catch(() => {}); await p.waitForTimeout(9000); }, want: '#cinema-photo img', shot: true },
  {
    name: 'walk-place', query: '&hud=2#walk',
    act: async (p) => {
      await p.waitForFunction(() => window.__braga?.walk?.active, null, { timeout: 90000 });
      // stand next to Se de Braga (the walk-place state of scripts/check-hud.mjs), then press the place chip
      const near = await p.evaluate(async () => {
        const B = window.__braga;
        const M = Math.hypot(...(() => { const a = B.project(41.55, -8.427), b = B.project(41.55 + 1 / 111320, -8.427); return [a.x - b.x, a.z - b.z]; })());
        const c = B.project(41.54998, -8.42715);
        for (const [dx, dz] of [[-22, 0], [0, 22], [22, 0], [0, -22], [-30, 10], [30, -10]]) {
          const f = B.walk.freeNear(c.x + dx * M, c.z + dz * M, 6);
          if (!f || !B.walk.teleport(f.x, f.z)) continue;
          for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 100)); if (B.walk.state.near != null) return true; }
        }
        return false;
      });
      if (near) { await p.click('#hud .walk-place'); await p.waitForTimeout(800); }
    },
    want: '.walk-place-body img',
  },
  {
    name: 'mochila', query: '&festas=1&play3=mochila&hud=2#walk', ctx: { serviceWorkers: 'block' },
    seed: { 'braga-mochila-v1': { v: 1, items: {}, places: { 'se-braga': 20261001, 'arco-porta-nova': 20261001, 'bom-jesus': 20261001 } } },
    act: async (p) => {
      await p.waitForFunction(() => typeof window.__braga?.play3?.mochila?.open === 'function', null, { timeout: 90000 });
      await p.evaluate(() => window.__braga.play3.mochila.open());
      await p.waitForSelector('[data-sec="postcards"] .mo-slot:not(.is-empty)', { timeout: 15000 });
      await p.click('[data-sec="postcards"] .mo-slot:not(.is-empty)');
      await p.waitForTimeout(800);
    },
    want: '.mo-photo img', shot: true,
  },
];

for (const v of VIEWS) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...(v.ctx || {}) });
  if (v.seed) await ctx.addInitScript((seed) => { for (const [k, x] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(x)); }, v.seed);
  const page = await ctx.newPage();
  const full = [], small = [];
  page.on('request', (r) => { const u = r.url(); if (FULL.test(u)) full.push(u); else if (SMALL.test(u)) small.push(u); });
  const hashAt = v.query.indexOf('#');
  const extra = hashAt >= 0 ? v.query.slice(0, hashAt) : v.query;
  const hash = hashAt >= 0 ? v.query.slice(hashAt) : '';
  const url = `${BASE}?net=${NET}${extra}${hash}`;
  let note = '';
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__braga?.ready, null, { timeout: 60000 }).catch(() => { note = 'boot not ready'; });
    await v.act(page);
    await page.waitForTimeout(800);
    const shown = await page.evaluate((sel) => document.querySelectorAll(sel).length, v.want);
    if (!shown) note ||= 'view showed no photo (not exercised)';
    if (v.shot) await page.screenshot({ path: `${SHOTS}/${v.name}.png` });
  } catch (e) { note = `error: ${String(e.message).split('\n')[0]}`; }
  results.push({ name: v.name, full: [...new Set(full)], small: new Set(small).size, note });
  await ctx.close();
}
await browser.close();

let bad = 0;
for (const r of results) {
  console.log(`${r.full.length ? 'FAIL' : 'ok  '} ${r.name}: full jpg ${r.full.length}, small ${r.small}${r.note ? ` (${r.note})` : ''}`);
  for (const u of r.full) console.log(`       ${u}`);
  if (r.full.length) bad++;
}
process.exit(bad ? 1 : 0);
