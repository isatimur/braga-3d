#!/usr/bin/env node
// Accessibility check of the 2D interface with axe-core, in a real browser.
//
//   PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs \
//     node scripts/check-a11y.mjs --base http://localhost:5304/ [--shots dir] [--json file] [--pages map,about] [--static]
//
// --static runs only the three static pages (about, privacy, accessibility);
// it needs no WebGL. An unknown --pages name exits 2.
//
// Loads the main page in map mode on a desktop (1366x800) and a phone
// (390x844) viewport, waits for the 3D scene to start, then runs axe
// (WCAG 2.0/2.1 A and AA plus axe best practices). It does the same for the
// static trust pages (about, privacy, accessibility). It prints every
// violation with its selector. Exit 1 on any violation, 77 when
// PLAYWRIGHT_CORE is not set (skip).
//
// It needs a served build (npm run build, npx vite preview --port 5304: the
// dev server answers /about/ with the app, not with the static page) and a
// Chromium with WebGL (software rendering is enough, but slow: minutes). So
// it is not part of `npm run verify`: run it by hand or in a job that has a
// browser. Env: PLAYWRIGHT_CORE.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  const v = i > 0 ? process.argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? d : v;
};
const BASE = arg('base', 'http://localhost:5304/').replace(/\/?$/, '/');
const SHOTS = arg('shots', '');
const JSON_OUT = arg('json', '');
const STATIC = process.argv.includes('--static');
const ONLY = STATIC ? ['about', 'privacy', 'accessibility'] : arg('pages', '').split(',').filter(Boolean);
const ALL_PAGES = [
  { name: 'map', path: '?lang=en&intro=0', scene: true },
  { name: 'home', path: '?lang=en', ready: '#home.is-ready .hm-event:not([hidden])', size: 'phone' },
  { name: 'home play', path: '?lang=en', ready: '#home.is-ready', open: '.hm-door-play', wait: '.hm-game', size: 'phone' },
  { name: 'home learn', path: '?lang=en', ready: '#home.is-ready', open: '.hm-door-learn', wait: '.hm-card', size: 'phone' },
  { name: 'about', path: 'about/' },
  { name: 'privacy', path: 'privacy.html' },
  { name: 'accessibility', path: 'accessibility/' },
];
const unknown = ONLY.filter((n) => !ALL_PAGES.some((p) => p.name === n));
if (unknown.length) {
  console.error(`unknown page: ${unknown.join(', ')} (known: ${ALL_PAGES.map((p) => p.name).join(', ')})`);
  process.exit(2);
}
const CORE = process.env.PLAYWRIGHT_CORE;
if (!CORE) {
  console.log('skip: set PLAYWRIGHT_CORE to playwright-core/index.mjs');
  process.exit(77);
}
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const { chromium } = await import(pathToFileURL(CORE).href);

const SIZES = {
  desktop: { viewport: { width: 1366, height: 800 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
};
const PAGES = ALL_PAGES.filter((p) => !ONLY.length || ONLY.includes(p.name));
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const rows = [];
let total = 0;
for (const [sizeName, opts] of Object.entries(SIZES)) {
  const ctx = await browser.newContext(opts);
  for (const pg of PAGES.filter((p) => !p.size || p.size === sizeName)) {
    const page = await ctx.newPage();
    await page.goto(BASE + pg.path, { waitUntil: pg.scene ? 'domcontentloaded' : 'load', timeout: 180000 });
    if (pg.scene) {
      await page.waitForSelector('canvas', { timeout: 60000 }).catch(() => {});
      // wait until the opening flight is over (it hides the panels) and the city is counted
      await page.waitForFunction(() => !document.body.classList.contains('is-intro') && document.querySelector('#count')?.textContent, null, { timeout: 120000 }).catch(() => {});
      await page.waitForTimeout(2500);
    }
    if (pg.ready) await page.waitForSelector(pg.ready, { timeout: 30000 });
    if (pg.open) {
      await page.click(pg.open);
      await page.waitForSelector(pg.wait, { timeout: 30000 });
      await page.waitForTimeout(600);
    }
    await page.evaluate(axeSource);
    const res = await page.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    const label = `${pg.name} / ${sizeName}`;
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      // software WebGL is slow: give the screenshot time, and do not fail the run on it
      await page.screenshot({ path: join(SHOTS, `${pg.name}-${sizeName}.png`), timeout: 180000 })
        .catch((e) => console.log(`  (no screenshot: ${e.message.split('\n')[0]})`));
    }
    const nodes = res.violations.reduce((n, v) => n + v.nodes.length, 0);
    console.log(`${label}: ${res.violations.length} violation(s), ${nodes} node(s)`);
    for (const v of res.violations) {
      console.log(`  [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length})`);
      for (const n of v.nodes.slice(0, 6)) console.log(`      ${n.target.join(' ')}`);
    }
    total += res.violations.length;
    rows.push({ label, violations: res.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) })) });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
if (JSON_OUT) {
  mkdirSync(dirname(JSON_OUT), { recursive: true });
  writeFileSync(JSON_OUT, JSON.stringify(rows, null, 2));
}
console.log(total ? `FAIL: ${total} violation(s)` : 'PASS: no violations');
process.exit(total ? 1 : 0);
