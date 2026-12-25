#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { BBOX, M_LAT, M_LON, USER_AGENT, cachePath, dataPath, wait } from './geo-lib.mjs';
import { decodePng } from './png-lib.mjs';
import { asTileOrGrey, encodeRoofs, exposureTo, fromHex, hazeOf, luma, makePalette, roofColour } from './roof-colour-lib.mjs';

const WMS = 'https://geo.dgterritorio.gov.pt/wms/ortos2025';
const CREDIT = 'Ortofotos 2025 (25 cm), Direção-Geral do Território, CC BY 4.0, https://geo.dgterritorio.gov.pt/wms/ortos2025';
const RES_M = 0.75;
const SHEET_PX = 2400;
const OVERLAP_PX = 200;
const PAUSE_MS = 1500;
const COLOURS = 64;
const TILE_LUMA = luma(fromHex('#a85d40'));
const FILES = ['buildings.json', 'buildings-ms.json'];

const latPx = RES_M / M_LAT;
const lonPx = RES_M / M_LON;
const step = SHEET_PX - OVERLAP_PX;
const cols = Math.ceil((BBOX.e - BBOX.w) / lonPx / step);
const rows = Math.ceil((BBOX.n - BBOX.s) / latPx / step);
const cache = cachePath('ortos2025');
mkdirSync(cache, { recursive: true });

async function sheet(col, row) {
  const file = join(cache, `${col}_${row}.png`);
  if (!existsSync(file)) {
    const w = BBOX.w + col * step * lonPx;
    const n = BBOX.n - row * step * latPx;
    const box = [w, n - SHEET_PX * latPx, w + SHEET_PX * lonPx, n].map((v) => v.toFixed(8)).join(',');
    const url = `${WMS}?service=WMS&version=1.1.1&request=GetMap&layers=Ortos2025-RGB&styles=&srs=EPSG:4326&bbox=${box}&width=${SHEET_PX}&height=${SHEET_PX}&format=image/png`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(90000) });
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/png')) throw new Error(`sheet ${col}_${row}: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    await wait(PAUSE_MS);
  }
  return decodePng(readFileSync(file));
}

const docs = FILES.map((name) => ({ name, doc: JSON.parse(readFileSync(dataPath(name), 'utf8')) }));
const bySheet = new Map();
for (const d of docs) {
  d.colours = new Array(d.doc.buildings.length).fill(null);
  d.doc.buildings.forEach((b, i) => {
    const ring = b.p.map(([lat, lon]) => [(lon - BBOX.w) / lonPx, (BBOX.n - lat) / latPx]);
    const x = Math.min(...ring.map((p) => p[0]));
    const y = Math.min(...ring.map((p) => p[1]));
    const col = Math.max(0, Math.min(cols - 1, Math.floor(x / step)));
    const row = Math.max(0, Math.min(rows - 1, Math.floor(y / step)));
    const key = `${col}_${row}`;
    if (!bySheet.has(key)) bySheet.set(key, { col, row, list: [] });
    bySheet.get(key).list.push({ d, i, ring: ring.map(([px, py]) => [px - col * step, py - row * step]) });
  });
}
const histograms = [0, 1, 2].map(() => new Float64Array(256));
for (const { col, row, list } of bySheet.values()) {
  const { w, h, rgb } = await sheet(col, row);
  for (let i = 0; i < rgb.length; i++) histograms[i % 3][rgb[i]]++;
  const pixel = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return null;
    const at = (y * w + x) * 3;
    return [rgb[at], rgb[at + 1], rgb[at + 2]];
  };
  for (const { d, i, ring } of list) d.colours[i] = roofColour(ring, pixel);
  console.log(`sheet ${col}_${row}: ${list.length} buildings`);
}
const haze = hazeOf(histograms);
for (const d of docs) d.colours = d.colours.map((c) => c && c.map((v, k) => Math.max(0, v - haze[k]) / (1 - haze[k])));
const gain = exposureTo(docs.flatMap((d) => d.colours), TILE_LUMA);
for (const d of docs) d.colours = d.colours.map((c) => c && asTileOrGrey(c.map((v) => v * gain)));
const roofPalette = makePalette(docs.flatMap((d) => d.colours.filter(Boolean)), COLOURS);
for (const { name, doc, colours } of docs) {
  const { buildings, roofs, roofPalette: before, roofSource, ...head } = doc;
  writeFileSync(dataPath(name), JSON.stringify({ ...head, roofSource: CREDIT, roofPalette, roofs: encodeRoofs(colours, roofPalette), buildings }));
  console.log(`${name}: ${colours.filter(Boolean).length} of ${colours.length} roofs seen`);
}
console.log(`haze ${haze.map((v) => v.toFixed(3))}, exposure ${gain.toFixed(2)}, palette ${roofPalette.join(' ')}`);
