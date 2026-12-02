#!/usr/bin/env node
// Overlay crops for the fair re-measure of the MS false rate (docs/specs/osm-buildings-v1.md, Section 8).
//
//   PLAYWRIGHT_CORE=<path to playwright-core/index.mjs> node scripts/ms-overlay.mjs [--tag name]
//
// For every sample row: copy output/ortho[-tag]/<id>.png to output/ortho-overlay[-tag]/<id>.png with
// the MS outline as a 2 px magenta polygon and every OSM outline inside the crop as a 1 px cyan polygon.
// output/ is gitignored; the repo keeps no imagery.
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './city-lib.mjs';
import { dataPath } from './geo-lib.mjs';
import { toPixel, osmPolygons } from './ms-overlay-lib.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const tag = opt('tag', '');
const sfx = tag ? `-${tag}` : '';
const IN = join(ROOT, 'output', `ortho${sfx}`);
const OUT = join(ROOT, 'output', `ortho-overlay${sfx}`);
const sample = JSON.parse(readFileSync(join(ROOT, 'docs/evidence/osm-buildings', `sample${sfx}.json`), 'utf8'));
const osm = JSON.parse(readFileSync(dataPath('buildings.json'), 'utf8')).buildings.map((b) => b.p);
const core = process.env.PLAYWRIGHT_CORE;
if (!core) { console.error('set PLAYWRIGHT_CORE'); process.exit(1); }
const { chromium } = await import(pathToFileURL(core).href);

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id="c" width="480" height="480"></canvas>');
let done = 0, missing = 0, osmDrawn = 0;
for (const r of sample.rows) {
  const src = join(IN, `${r.id}.png`);
  if (!existsSync(src)) { missing++; continue; }
  const ms = r.ring.map((v) => toPixel(v, r.lat, r.lon));
  const cyan = osmPolygons(osm, r.lat, r.lon);
  osmDrawn += cyan.length;
  const url = 'data:image/png;base64,' + readFileSync(src).toString('base64');
  const out = await page.evaluate(async ({ url, ms, cyan }) => {
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    const c = document.getElementById('c');
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 480, 480);
    const path = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); };
    g.strokeStyle = '#00e5ff'; g.lineWidth = 1; cyan.forEach(path);
    g.strokeStyle = '#ff00ff'; g.lineWidth = 2; path(ms);
    return c.toDataURL('image/png').split(',')[1];
  }, { url, ms, cyan });
  writeFileSync(join(OUT, `${r.id}.png`), Buffer.from(out, 'base64'));
  done++;
}
await browser.close();
console.log(`wrote ${done} overlays to ${OUT}; ${missing} crops missing; ${osmDrawn} OSM outlines drawn`);
