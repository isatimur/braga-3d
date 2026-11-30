#!/usr/bin/env node
// Where do real buildings stand that the map does not draw? A grid over the
// streamed map (the tile grid), built floor area per cell: what the map draws
// against every open footprint source at hand. Measure only: it prints
// tables and never fails on the numbers. Node 22, no dependencies.
//
//   node scripts/check-coverage.mjs                     (cached sources)
//   --cell <m>          cell size (default 100)
//   --overture <file>   Overture buildings, a JSON list of { r: [[lat, lon]..], src }
//                       (pulled apart, see data/CREDITS.md; skipped when absent)
//   --extra <name>=<file>  one more source, a JSON list of { r: [[lat, lon]..] }
//   --write <file>      save the gap cells as JSON (for maps and follow-up)
//   --top <n>           print the n worst cells (default 25)
//   --city <id>         the city (default braga)
//
// Sources read from the cache (missing ones are skipped and named):
//   osm   <data dir>/.cache/land-check-raw.json.gz   building=* outlines over the wide bbox
//   ms    <data dir>/.cache/ms-raw/bbox.json         every Microsoft outline, before our filters
// Drawn: buildings.json + data/tiles (OSM), buildings-ms.json + data/tiles-ms
// (Microsoft, its remainders and the traced outlines), footprints.json
// (landmark outlines and parts).
//
// A cell's area comes from a 4 m lattice of points inside each outline, so a
// block-sized outline counts in every cell it covers. Classes:
//   empty   a source has >= 150 m² of building in the cell, the map draws < 10 m²
//   thin    the map draws under a quarter of the best source's area there
//   short   the map draws >= 1 500 m² less than the best source there
// "Urban" cells are those where a source has >= 150 m² (a built-up raster:
// >= 1 000 m²). One Microsoft outline over a whole block reads as a full
// cell, and a satellite raster counts yards and paving as built: a gap cell
// is a place to look at, not a count of missing houses.
// --extra also takes a raster: a JSON list of [lat, lon, m²] pixels.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { cityArg } from './city-lib.mjs';
import { CITY, ORIGIN, TILE_GRID, WIDE_BBOX, toXY, dataPath, cachePath, dataRel, M_LAT, M_LON } from './geo-lib.mjs';

const args = process.argv.slice(2);
cityArg(args);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const CELL = +opt('--cell', 100);
const STEP = 4;
const TOP = +opt('--top', 25);
const G = TILE_GRID.bbox;
const [X0, Y0] = toXY([G.s, G.w]);
const [X1, Y1] = toXY([G.n, G.e]);
const NX = Math.ceil((X1 - X0) / CELL);
const NY = Math.ceil((Y1 - Y0) / CELL);

// ------------------------------------------------------------ rasterise
// one Float32Array of m² per layer; points on a STEP lattice inside the ring
function addRing(grid, ringLL) {
  if (!Array.isArray(ringLL) || ringLL.length < 3) return;
  const xy = ringLL.map(toXY);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [x, y] of xy) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const n = xy.length;
  for (let y = Math.ceil(y0 / STEP) * STEP; y <= y1; y += STEP) {
    // crossings of the scan line with the ring
    const xs = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = xy[i];
      const [bx, by] = xy[j];
      if (ay > y !== by > y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    const cy = Math.floor((y - Y0) / CELL);
    if (cy < 0 || cy >= NY) continue;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k] / STEP) * STEP; x <= xs[k + 1]; x += STEP) {
        const cx = Math.floor((x - X0) / CELL);
        if (cx >= 0 && cx < NX) grid[cy * NX + cx] += STEP * STEP;
      }
    }
  }
}
const layer = () => new Float32Array(NX * NY);

function decodeTile(t) {
  const out = [];
  for (const rec of t.b || []) {
    const pts = [];
    let x = 0;
    let y = 0;
    for (let i = 2; i + 1 < rec.length; i += 2) {
      x += rec[i];
      y += rec[i + 1];
      pts.push([(t.o[0] + y) / 1e5, (t.o[1] + x) / 1e5]);
    }
    if (pts.length >= 3) out.push(pts);
  }
  return out;
}

// ------------------------------------------------------------ drawn
const drawn = layer();
const drawnBy = {};
const addDrawn = (name, rings) => {
  for (const r of rings) addRing(drawn, r);
  drawnBy[name] = (drawnBy[name] || 0) + rings.length;
};
for (const f of ['buildings.json', 'buildings-ms.json']) {
  const p = dataPath(f);
  if (existsSync(p)) addDrawn(f, JSON.parse(readFileSync(p, 'utf8')).buildings.map((b) => b.p));
}
for (const d of ['tiles', 'tiles-ms']) {
  const dir = dataPath(d);
  if (!existsSync(dir)) continue;
  const rings = [];
  for (const f of readdirSync(dir)) if (/^\d+_\d+\.json$/.test(f)) rings.push(...decodeTile(JSON.parse(readFileSync(join(dir, f), 'utf8'))));
  addDrawn(d, rings);
}
{
  const p = dataPath('footprints.json');
  if (existsSync(p)) {
    const rings = [];
    for (const v of Object.values(JSON.parse(readFileSync(p, 'utf8')))) {
      if (!v || typeof v !== 'object') continue;
      if (Array.isArray(v.outline)) rings.push(v.outline);
      for (const part of v.parts || []) if (Array.isArray(part.pts)) rings.push(part.pts);
    }
    addDrawn('footprints.json', rings);
  }
}

// ------------------------------------------------------------ sources
const sources = {};
const skipped = [];
{
  const p = cachePath('land-check-raw.json.gz');
  if (existsSync(p)) {
    const g = layer();
    let n = 0;
    for (const e of JSON.parse(gunzipSync(readFileSync(p))).elements) {
      if (!e.tags?.building) continue;
      if (e.type === 'way' && e.geometry) {
        addRing(g, e.geometry.map((q) => [q.lat, q.lon]));
        n++;
      } else if (e.type === 'relation') {
        for (const m of e.members || []) if (m.role !== 'inner' && m.geometry) addRing(g, m.geometry.map((q) => [q.lat, q.lon]));
        n++;
      }
    }
    sources.osm = { grid: g, n };
  } else skipped.push('osm (no land-check-raw.json.gz: node scripts/check-land.mjs --fetch)');
}
{
  const p = cachePath('ms-raw', 'bbox.json');
  if (existsSync(p)) {
    const g = layer();
    const polys = JSON.parse(readFileSync(p, 'utf8')).polys;
    for (const rec of polys) addRing(g, rec.r);
    sources.ms = { grid: g, n: polys.length };
  } else skipped.push('ms (no ms-raw/bbox.json: node scripts/fetch-ms-buildings.mjs --fetch)');
}
const extra = [];
for (let i = 0; i < args.length; i++) if (args[i] === '--extra') extra.push(args[i + 1].split('='));
if (opt('--overture')) extra.push(['overture', opt('--overture')]);
for (const [name, file] of extra) {
  if (!existsSync(file)) {
    skipped.push(`${name} (no ${file})`);
    continue;
  }
  const list = JSON.parse(readFileSync(file, 'utf8'));
  const g = layer();
  // a raster source: [lat, lon, m²] per pixel (built-up surface, e.g. GHSL)
  const raster = Array.isArray(list[0]);
  if (raster) {
    for (const [la, lo, m2] of list) {
      const [x, y] = toXY([la, lo]);
      const cx = Math.floor((x - X0) / CELL);
      const cy = Math.floor((y - Y0) / CELL);
      if (cx >= 0 && cx < NX && cy >= 0 && cy < NY) g[cy * NX + cx] += m2;
    }
  } else for (const rec of list) addRing(g, rec.r);
  sources[name] = { grid: g, n: list.length, raster };
}

// ------------------------------------------------------------ classify
const NAMES = Object.keys(sources);
const URBAN_M2 = 150;
const RASTER_M2 = 1000; // a satellite built-up raster is coarse: it counts from a tenth of a cell
const SHORT_M2 = 1500;
const minOf = (n) => (sources[n].raster ? RASTER_M2 : URBAN_M2);
const zoneOf = (cx, cy) => {
  const d = Math.hypot(X0 + (cx + 0.5) * CELL, Y0 + (cy + 0.5) * CELL);
  return d <= 1000 ? 'centre' : d <= 3000 ? 'ring' : 'outskirts';
};
const Z = ['centre', 'ring', 'outskirts', 'all'];
const stat = Object.fromEntries(Z.map((z) => [z, { urban: 0, empty: 0, thin: 0, short: 0, drawnHa: 0, bestHa: 0, bySrc: Object.fromEntries(NAMES.map((n) => [n, 0])) }]));
const cells = [];
for (let cy = 0; cy < NY; cy++) {
  for (let cx = 0; cx < NX; cx++) {
    const i = cy * NX + cx;
    const lat = ORIGIN.lat + (Y0 + (cy + 0.5) * CELL) / M_LAT;
    const lon = ORIGIN.lon + (X0 + (cx + 0.5) * CELL) / M_LON;
    // the map ends at the wide bbox; the tile grid runs a little past it
    if (lat < WIDE_BBOX.s || lat >= WIDE_BBOX.n || lon < WIDE_BBOX.w || lon >= WIDE_BBOX.e) continue;
    let best = 0;
    for (const n of NAMES) if (sources[n].grid[i] >= minOf(n)) best = Math.max(best, sources[n].grid[i]);
    if (!best) continue;
    const d = drawn[i];
    const kindFor = (a) => (d < 10 ? 'empty' : d < a / 4 ? 'thin' : a - d >= SHORT_M2 ? 'short' : null);
    const kind = kindFor(best);
    for (const z of [zoneOf(cx, cy), 'all']) {
      const s = stat[z];
      s.urban++;
      s.drawnHa += d / 1e4;
      s.bestHa += best / 1e4;
      if (kind) {
        s[kind]++;
        for (const n of NAMES) if (sources[n].grid[i] >= minOf(n) && kindFor(sources[n].grid[i])) s.bySrc[n]++;
      }
    }
    if (kind) cells.push({ kind, lat: +lat.toFixed(5), lon: +lon.toFixed(5), zone: zoneOf(cx, cy), drawn: Math.round(d), ...Object.fromEntries(NAMES.map((n) => [n, Math.round(sources[n].grid[i])])), missing: Math.round(best - d) });
  }
}

// ------------------------------------------------------------ report
console.log(`coverage: city ${CITY.id}, ${dataRel()}, ${NX} x ${NY} cells of ${CELL} m`);
console.log('drawn outlines:', drawnBy);
console.log('sources:', Object.fromEntries(NAMES.map((n) => [n, sources[n].n])));
for (const s of skipped) console.log('skipped:', s);
console.log('\nzone       urban cells  empty  thin  short   drawn ha  best-source ha   gap cells each source shows');
for (const z of Z) {
  const s = stat[z];
  console.log(`${z.padEnd(10)} ${String(s.urban).padStart(11)} ${String(s.empty).padStart(6)} ${String(s.thin).padStart(5)} ${String(s.short).padStart(6)} ${s.drawnHa.toFixed(1).padStart(10)} ${s.bestHa.toFixed(1).padStart(15)}   ${NAMES.map((n) => `${n} ${s.bySrc[n]}`).join(', ')}`);
}
cells.sort((a, b) => b.missing - a.missing);
console.log(`\nworst ${Math.min(TOP, cells.length)} cells (m² per cell):`);
for (const c of cells.slice(0, TOP)) console.log(`  ${c.kind.padEnd(5)} ${c.lat},${c.lon} ${c.zone.padEnd(9)} drawn ${String(c.drawn).padStart(5)}  ${NAMES.map((n) => `${n} ${String(c[n]).padStart(5)}`).join('  ')}`);
if (opt('--write')) {
  writeFileSync(opt('--write'), JSON.stringify({ city: CITY.id, cell: CELL, sources: NAMES, stat, cells }));
  console.log(`\nwrote ${opt('--write')} (${cells.length} gap cells)`);
}
