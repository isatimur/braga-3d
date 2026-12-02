#!/usr/bin/env node
// S4 labelled sample of the Microsoft (MS) outlines (docs/specs/osm-buildings-v1.md, Section 8).
//
//   node scripts/ms-label-sample.mjs [--city braga] [--seed N] [--n 250] [--tag name] [--from file]
//       draws the sample, writes sample[-tag].json and sheet[-tag].html
//       --exclude <sample.json> drops the ids of that sample from the population before the draw
//   node scripts/ms-label-sample.mjs --score [--tag name] [--present]
//       reads the label files, prints the false rate and writes score[-tag].json
//       (--tag crown also writes crown-decision.json)
//   node scripts/ms-label-sample.mjs --fetch [--tag name]
//       downloads each card's orthophoto, one request at a time, to output/ortho[-tag]/<id>.png
//       (gitignored; the repo keeps no imagery)
//   node scripts/ms-label-sample.mjs --local [--tag name] [--only ids.json] [--per 6] [--size 300]
//       writes output/ortho[-tag]/review-<k>.html from the fetched crops, for a labeller to screenshot
//
// Imagery: Ortofotos 2021, DGT, CC BY 4.0 (WMS Ortos2021-RGB, open, no login).
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './city-lib.mjs';
import { dataPath, centroid, ringArea } from './geo-lib.mjs';
import { outlineId, outlineKey, normRing, tracedKeys, decodeTile } from './ms-gates.mjs';
import { drawSample, allocate, dedupe, orthoUrl, svgPoint, score, wilson } from './ms-label-lib.mjs';

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const tag = opt('tag', '');
const sfx = tag ? `-${tag}` : '';
const EV = join(ROOT, 'docs/evidence/osm-buildings');
const ev = (base, ext = 'json') => join(EV, `${base}${sfx}.${ext}`);
const OUT = join(ROOT, 'output', `ortho${sfx}`);
const read = (f, d = null) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);
const write = (f, v) => { mkdirSync(EV, { recursive: true }); writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v, null, 1) + '\n'); };
const pct = (v) => (v * 100).toFixed(2) + ' %';
const die = (m) => { console.error(m); process.exit(1); };

function loadPopulation() {
  const traced = tracedKeys(read(dataPath('buildings-traced.json'), { buildings: [] }));
  const mk = (ll, stratum) => {
    const c = centroid(ll);
    return { id: outlineId(ll), stratum, lat: c[0], lon: c[1], area_m2: Math.round(Math.abs(ringArea(ll)) * 10) / 10, ring: ll };
  };
  const core = [];
  for (const b of read(dataPath('buildings-ms.json')).buildings) if (b.k === 'ms') core.push(mk(b.p, 'core'));
  const ring = [];
  for (const f of readdirSync(dataPath('tiles-ms')).sort()) {
    if (f === 'index.json' || !f.endsWith('.json')) continue;
    for (const b of decodeTile(read(join(dataPath('tiles-ms'), f)))) {
      if (!traced.has(outlineKey(normRing(b.p)))) ring.push(mk(b.p, 'ring'));
    }
  }
  return { core: dedupe(core), ring: dedupe(ring) };
}

function sheetHtml(sample) {
  const cards = sample.rows.map((r) => {
    const pts = r.ring.map((v) => svgPoint(v, r.lat, r.lon).map((x) => x.toFixed(1)).join(',')).join(' ');
    const u = orthoUrl(r.lat, r.lon);
    return `<div class="card" data-n="${r.n}"><div class="h">#${r.n} &middot; ${Math.round(r.area_m2)} m&sup2;</div>
<div class="p"><img src="${u}" alt=""></div>
<div class="p"><img src="${u}" alt=""><svg viewBox="0 0 480 480"><polygon points="${pts}" fill="none" stroke="#ff2d55" stroke-width="2"/></svg></div></div>`;
  }).join('\n');
  return `<!doctype html><meta charset="utf-8"><title>MS outline sample${sfx}</title>
<style>body{font:14px sans-serif;margin:8px}.card{display:inline-block;margin:6px;vertical-align:top}.h{font-weight:600}
.p{position:relative;display:inline-block;width:320px;height:320px}.p img,.p svg{position:absolute;left:0;top:0;width:320px;height:320px}
.none{background:#eee;display:flex;align-items:center;justify-content:center}</style>
<p>Ortofotos 2021, DGT, CC BY 4.0. Left: the image. Right: the same image with the outline.</p>
${cards}
<script>
// retry twice after 2 s, then "no image"
for (const img of document.images) {
  let t = 0;
  img.addEventListener('error', () => { if (t++ < 2) setTimeout(() => { img.src = img.src.split('&r=')[0] + '&r=' + t; }, 2000); else { img.replaceWith(Object.assign(document.createElement('div'), { className: 'none', textContent: 'no image', style: 'width:320px;height:320px' })); } });
}
</script>`;
}

async function fetchCrops(sample) {
  mkdirSync(OUT, { recursive: true });
  let ok = 0, bad = 0;
  for (const r of sample.rows) {
    const f = join(OUT, `${r.id}.png`);
    if (existsSync(f)) { ok++; continue; }
    let done = false;
    for (let t = 0; t < 3 && !done; t++) {
      try {
        const res = await fetch(r.ortho, { headers: { 'User-Agent': 'osm-buildings-label-sample/1.0' } });
        const buf = Buffer.from(await res.arrayBuffer());
        if (res.ok && res.headers.get('content-type')?.startsWith('image/')) { writeFileSync(f, buf); done = true; ok++; }
      } catch { /* retry */ }
      if (!done) await new Promise((r2) => setTimeout(r2, 2000));
    }
    if (!done) { bad++; console.warn(`no image for row ${r.n} ${r.id}`); }
    await new Promise((r2) => setTimeout(r2, 250));
  }
  console.log(`fetched ${ok}, failed ${bad}, into ${OUT}`);
  if (bad > sample.rows.length * 0.1) die('more than 10 % of the cards have no image');
}

function localSheets(sample) {
  const only = opt('only') ? new Set(read(opt('only'))) : null;
  const per = Number(opt('per', 6));
  const px = Number(opt('size', 300)); // panel size in px; the page holds two cards per row
  const rows = sample.rows.filter((r) => !only || only.has(r.id));
  let k = 0;
  const files = [];
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per);
    const cards = chunk.map((r) => {
      const pts = r.ring.map((v) => svgPoint(v, r.lat, r.lon).map((x) => x.toFixed(1)).join(',')).join(' ');
      const src = existsSync(join(OUT, `${r.id}.png`)) ? `${r.id}.png` : '';
      return `<div class="c"><b>#${r.n} ${Math.round(r.area_m2)} m2</b><br><div class="p"><img src="${src}"></div><div class="p"><img src="${src}"><svg viewBox="0 0 480 480"><polygon points="${pts}" fill="none" stroke="#ff2d55" stroke-width="2"/></svg></div></div>`;
    }).join('');
    const name = `review-${++k}.html`;
    writeFileSync(join(OUT, name), `<!doctype html><meta charset="utf-8"><style>body{margin:4px;font:13px sans-serif;width:${px * 4 + 40}px}.c{display:inline-block;margin:2px 6px}.p{position:relative;display:inline-block;width:${px}px;height:${px}px}.p img,.p svg{position:absolute;left:0;top:0;width:${px}px;height:${px}px}</style>${cards}`);
    files.push(name);
  }
  writeFileSync(join(OUT, 'review-index.json'), JSON.stringify(files));
  console.log(`${files.length} review pages in ${OUT}`);
}

function report(s, label) {
  console.log(`${label}: n ${s.n}; building ${s.building}, false ${s.false}, unclear ${s.unclear}; agreement of passes 1 and 2: ${pct(s.agreement)}`);
  for (const [k, v] of Object.entries(s.strata)) {
    const w = v.wilson ? `; rate ${pct(v.rate)} Wilson [${pct(v.wilson[0])}, ${pct(v.wilson[1])}], worst ${pct(v.worst)}; N ${Math.round(v.N)}` : '';
    console.log(`  ${k}: n ${v.n}; building ${v.building}, false ${v.false}, unclear ${v.unclear}${w}`);
  }
  if (s.pooled) console.log(`  pooled: rate ${pct(s.pooled.rate)} Wilson [${pct(s.pooled.wilson[0])}, ${pct(s.pooled.wilson[1])}], worst ${pct(s.pooled.worst)}, n ${s.pooled.n}`);
  console.log('  kinds:', JSON.stringify(s.kinds));
  if (s.gone.length) console.log(`  ids gone from the data: ${s.gone.join(' ')}`);
  console.log(`  rows to read (differ or false): ${s.review.length}`);
  for (const r of s.review) console.log(`    #${r.n} ${r.id} ${Math.round(r.area_m2)} m2 ${r.labels.join('/')}`);
}

async function main() {
  if (flag('score') || flag('fetch') || flag('local')) {
    const sample = read(ev('sample'));
    if (!sample) die(`${ev('sample')} is missing`);
    if (flag('fetch')) return fetchCrops(sample);
    if (flag('local')) return localSheets(sample);
    let present = null;
    if (flag('present')) {
      const pop = loadPopulation();
      present = new Set([...pop.core, ...pop.ring].map((r) => r.id));
    }
    const s = score(sample, read(ev('labels'), []), read(ev('labels2'), []), read(ev('labels3'), []), read(ev('resolved'), []), { present, tag });
    if (!present) {
      const { decision, ...rest } = s;
      write(ev('score'), rest);
      if (decision) write(join(EV, 'crown-decision.json'), decision);
    }
    report(s, `score${sfx}${present ? ' (present)' : ''}`);
    if (s.decision) console.log('  crown decision:', JSON.stringify(s.decision));
    return;
  }
  const from = opt('from');
  if (from && !tag) die('--from needs --tag');
  const seed = Number(opt('seed', 20261201));
  const n = Number(opt('n', 250));
  const head = { v: 1, built: new Date().toISOString().slice(0, 10), git: execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim() };
  let sample;
  if (from) {
    const flagged = read(from).flagged;
    const rows = flagged.map((r, i) => ({ n: i + 1, id: r.id, stratum: r.stratum, lat: r.lat, lon: r.lon, area_m2: r.area_m2, ring: r.ring, ortho: orthoUrl(r.lat, r.lon) }));
    sample = { v: 1, from: from.split('/').pop(), n: rows.length, built: head.built, git: head.git, rows };
  } else {
    const pop = loadPopulation();
    const exclude = opt('exclude');
    if (exclude) {
      const gone = new Set(read(exclude).rows.map((r) => r.id));
      for (const s of Object.keys(pop)) pop[s] = pop[s].filter((r) => !gone.has(r.id));
      console.log(`excluded ${gone.size} ids of ${exclude}`);
    }
    const rows = drawSample(pop, n, seed).map((r, i) => ({ n: i + 1, id: r.id, stratum: r.stratum, lat: r.lat, lon: r.lon, area_m2: r.area_m2, ring: r.ring, ortho: orthoUrl(r.lat, r.lon) }));
    sample = { v: 1, seed, n: rows.length, built: head.built, git: head.git, pop: { core: pop.core.length, ring: pop.ring.length }, rows };
    console.log(`population core ${pop.core.length}, ring ${pop.ring.length}; allocation`, JSON.stringify(allocate({ core: pop.core.length, ring: pop.ring.length }, n)));
  }
  write(ev('sample'), sample);
  write(ev('sheet', 'html'), sheetHtml(sample));
  console.log(`wrote ${ev('sample')} and ${ev('sheet', 'html')} (${sample.rows.length} rows)`);
}

void wilson;
main();
