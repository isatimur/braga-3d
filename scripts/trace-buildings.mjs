#!/usr/bin/env node
// Buildings no open footprint source has, traced by hand over the open
// orthophotos of the Direção-Geral do Território (Ortofotos 2021, 25 cm,
// CC BY 4.0, WMS without a login). Node 22, no dependencies; --view needs
// ImageMagick (`magick`).
//
//   node scripts/trace-buildings.mjs            build <data dir>/buildings-traced.json
//   node scripts/trace-buildings.mjs --view <name> <s> <w> <n> <e> [m/px]
//                                               the orthophoto window with a pixel grid,
//                                               the drawn outlines (yellow OSM, cyan
//                                               Microsoft and traced, green landmarks)
//                                               and the traced ones (magenta), into
//                                               <data dir>/.cache/trace/<name>-view.jpg;
//                                               prints the window to paste into a source file
//   --city <id>                                 the city (default braga)
//
// Source files: <data dir>/traced/*.json (authored), one per block:
//   { "area": "...", "windows": { "<name>": { s, w, n, e, W, H } },
//     "items": [ { "win": "<name>", "px": [[x, y], ...], "h": <metres>, "note": "..." } ] }
// An outline is a list of pixel corners in one window (x east, y south).
// Heights are estimates from the floors and shadows in the image.
// scripts/fetch-ms-buildings.mjs --build merges the result into
// buildings-ms.json (k "dgt"): OSM and the landmarks win over a traced
// outline, a traced outline wins over a Microsoft one.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { cityArg } from './city-lib.mjs';
import { CITY, ORIGIN, USER_AGENT, dataPath, cachePath, dataRel, r6 } from './geo-lib.mjs';

const WMS = 'https://cartografia.dgterritorio.gov.pt/wms/ortos2021';
const LAYER = 'Ortos2021-RGB';
const SRC_DIR = dataPath('traced');
const OUT = dataPath('buildings-traced.json');
const args = process.argv.slice(2);
cityArg(args);

const toLL = (w, [x, y]) => [r6(w.n - (y / w.H) * (w.n - w.s)), r6(w.w + (x / w.W) * (w.e - w.w))];

function readSources() {
  const buildings = [];
  if (!existsSync(SRC_DIR)) return buildings;
  for (const f of readdirSync(SRC_DIR).filter((n) => n.endsWith('.json')).sort()) {
    const doc = JSON.parse(readFileSync(join(SRC_DIR, f), 'utf8'));
    for (const [i, it] of (doc.items || []).entries()) {
      if (it.ll) {
        if (it.ll.length < 3 || !(it.h > 0)) throw new Error(`${f} item ${i}: needs ll (3+ corners) and h > 0`);
        buildings.push({ p: it.ll, h: it.h, area: doc.area, note: it.note || '', file: f });
        continue;
      }
      const w = doc.windows?.[it.win];
      if (!w) throw new Error(`${f} item ${i}: no window "${it.win}"`);
      if (!Array.isArray(it.px) || it.px.length < 3 || !(it.h > 0)) throw new Error(`${f} item ${i}: needs px (3+ corners) and h > 0`);
      buildings.push({ p: it.px.map((q) => toLL(w, q)), h: it.h, area: doc.area, note: it.note || '', file: f });
    }
  }
  return buildings;
}

if (args[0] === '--view') {
  const [name, s, w, n, e] = [args[1], ...args.slice(2, 6).map(Number)];
  const mpp = +(args[6] || 0.15);
  if (!name || [s, w, n, e].some((v) => !Number.isFinite(v))) throw new Error('usage: --view <name> <s> <w> <n> <e> [m/px]');
  const W = Math.round(((e - w) * 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180)) / mpp);
  const H = Math.round(((n - s) * 111320) / mpp);
  const dir = cachePath('trace');
  mkdirSync(dir, { recursive: true });
  const raw = join(dir, `${name}.png`);
  if (!existsSync(raw)) {
    const url = `${WMS}?service=WMS&version=1.3.0&request=GetMap&layers=${LAYER}&styles=&crs=EPSG:4326&bbox=${s},${w},${n},${e}&width=${W}&height=${H}&format=image/png`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`WMS ${res.status}`);
    writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  }
  const px = ([lat, lon]) => [((lon - w) / (e - w)) * W, ((n - lat) / (n - s)) * H];
  const draw = [];
  const add = (rings, color, sw = 1.5) => {
    for (const r of rings) {
      if (!Array.isArray(r) || r.length < 3 || !Array.isArray(r[0])) continue;
      const p = r.map(px);
      if (p.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y)) || p.every(([x, y]) => x < 0 || y < 0 || x > W || y > H)) continue;
      draw.push(`stroke ${color} fill none stroke-width ${sw} polygon ${p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}`);
    }
  };
  const J = (f) => (existsSync(dataPath(f)) ? JSON.parse(readFileSync(dataPath(f), 'utf8')) : null);
  add((J('buildings.json')?.buildings || []).map((b) => b.p), 'yellow');
  add((J('buildings-ms.json')?.buildings || []).map((b) => b.p), 'cyan');
  const marks = [];
  for (const v of Object.values(J('footprints.json') || {})) {
    if (!v || typeof v !== 'object') continue;
    marks.push(v.outline);
    for (const part of v.parts || []) marks.push(part.pts);
  }
  add(marks, 'lime');
  add(readSources().map((b) => b.p), 'magenta', 2);
  for (let x = 0; x <= W; x += 50) draw.push(`stroke rgba(255,255,255,${x % 100 ? 0.25 : 0.6}) stroke-width 1 line ${x},0 ${x},${H}`);
  for (let y = 0; y <= H; y += 50) draw.push(`stroke rgba(255,255,255,${y % 100 ? 0.25 : 0.6}) stroke-width 1 line 0,${y} ${W},${y}`);
  const text = [];
  for (let x = 100; x < W; x += 100) for (let y = 100; y < H; y += 200) text.push(`text ${x + 2},${y - 2} '${x},${y}'`);
  const out = join(dir, `${name}-view.jpg`);
  execFileSync('magick', [raw, '-draw', draw.join(' '), '-fill', 'white', '-stroke', 'black', '-strokewidth', '0.4', '-pointsize', '11', '-draw', text.join(' '), '-quality', '90', out]);
  console.log(out);
  console.log(`"${name}": ${JSON.stringify({ s, w, n, e, W, H })}`);
} else {
  const buildings = readSources();
  const doc = {
    city: CITY.id,
    about: 'Buildings traced by hand, and rows of houses cut out of the DGT LiDAR building map by scripts/street-rows.mjs (file street-rows.json); built by scripts/trace-buildings.mjs from data/traced/*.json. Do not edit.',
    imagery: 'Ortofotos 2021 (25 cm), Direção-Geral do Território, CC BY 4.0, https://cartografia.dgterritorio.gov.pt/wms/ortos2021',
    survey: 'Mapa de Construções LiDAR 2024, Direção-Geral do Território, CC BY 4.0',
    credit: 'Informação geográfica cedida pela Direção-Geral do Território',
    buildings,
  };
  writeFileSync(OUT, JSON.stringify(doc));
  const by = {};
  for (const b of buildings) by[b.file] = (by[b.file] || 0) + 1;
  console.log(`${dataRel('buildings-traced.json')}: ${buildings.length} outlines`, by);
}
