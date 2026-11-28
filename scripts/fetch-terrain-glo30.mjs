#!/usr/bin/env node
// Sharpen the terrain with the Copernicus DEM GLO-30 outside the town
// centre. Reads <data dir>/terrain.json (EU-DEM 25 m on a ~110 m lattice,
// scripts/fetch-terrain.mjs) and writes it back on the same lattice.
//
// Why: OSM spot heights (survey points and peaks, scripts/check-land.mjs)
// stand on average 13 m above the map's ground; the EU-DEM itself is 12 m
// low on the summits, GLO-30 only 2-3 m (2026-11-28 baseline).
//
// Rules:
//   - inside KEEP_M of the projection origin every height stays bit for bit
//     (the datum, the walk districts, the landmark pads of the centre and
//     the fountains measured on them); from KEEP_M to KEEP_M + FADE_M the
//     GLO-30 share eases in (smoothstep);
//   - GLO-30 is a surface model: roofs count. A lattice node within
//     BLD_M of a drawn building (buildings.json, buildings-ms.json,
//     data/tiles, data/tiles-ms) takes the median GLO-30 - EU-DEM difference
//     of the clean nodes round it (5 x 5), else keeps the EU-DEM height;
//   - the EU-DEM base is kept in <data dir>/.cache/terrain-eudem.json the
//     first time, so a re-run starts from it, not from its own output.
//     After a new scripts/fetch-terrain.mjs run, delete that cache.
// The GLO-30 tiles (1 x 1 degree, ~40 MB each) come from the AWS open data
// bucket copernicus-dem-30m into <data dir>/.cache/glo30/ (once).
// Licence: Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence
// and Space GmbH 2014-2018 provided under COPERNICUS by the European Union
// and ESA; all rights reserved (free licence, attribution; data/CREDITS.md).
//
// Node 22, no dependencies. Run: node scripts/fetch-terrain-glo30.mjs [--city <id>] [--report] [--dry-run]
//   --report: print the GLO-30 - EU-DEM difference by node class, write nothing
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CITY, ORIGIN, toXY, dataPath, cachePath, dataRel } from './geo-lib.mjs';
import { readGeoTiff } from './geotiff-lite.mjs';

// Braga: the walk district ends 0.9 km from the origin; Monte do Picoto's
// summit (298 m, EU-DEM 33 m low) is 1.5 km out
const KEEP_M = 1000;
const FADE_M = 400;
const BLD_M = 12;
const FILE = dataPath('terrain.json');
const BASE = cachePath('terrain-eudem.json');
const TIF_DIR = cachePath('glo30');
const report = process.argv.includes('--report');

const cur = JSON.parse(readFileSync(FILE, 'utf8'));
let base;
if (existsSync(BASE)) base = JSON.parse(readFileSync(BASE, 'utf8'));
else {
  if (cur.glo30) throw new Error(`${dataRel('terrain.json')} already holds GLO-30 and ${dataRel('.cache/terrain-eudem.json')} is missing: run scripts/fetch-terrain.mjs first`);
  base = cur;
  if (!report) {
    mkdirSync(cachePath(), { recursive: true });
    writeFileSync(BASE, JSON.stringify(base));
  }
}
const { cols, rows, bbox, spacing_deg: sp } = base;
const latOf = (r) => bbox.s + r * sp.lat;
const lonOf = (c) => bbox.w + c * sp.lon;

// ---- GLO-30 tiles -------------------------------------------------------
const name = (la, lo) => {
  const ns = la >= 0 ? `N${String(la).padStart(2, '0')}` : `S${String(-la).padStart(2, '0')}`;
  const ew = lo >= 0 ? `E${String(lo).padStart(3, '0')}` : `W${String(-lo).padStart(3, '0')}`;
  return `Copernicus_DSM_COG_10_${ns}_00_${ew}_00_DEM`;
};
const need = new Set();
for (const la of [Math.floor(bbox.s), Math.floor(bbox.n)]) for (const lo of [Math.floor(bbox.w), Math.floor(bbox.e)]) need.add(name(la, lo));
if (process.argv.includes('--dry-run')) {
  console.log(`city ${CITY.id}; ${cols} x ${rows}; tiles ${[...need].join(', ')}; keep ${KEEP_M} m + fade ${FADE_M} m`);
  process.exit(0);
}
mkdirSync(TIF_DIR, { recursive: true });
const rasters = [];
for (const n of need) {
  const f = join(TIF_DIR, `${n}.tif`);
  if (!existsSync(f)) {
    const url = `https://copernicus-dem-30m.s3.amazonaws.com/${n}/${n}.tif`;
    console.log(`GET ${url}`);
    const r = await fetch(url, { headers: { 'User-Agent': CITY.userAgent } });
    if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  rasters.push(readGeoTiff(readFileSync(f)));
}
const glo = (lat, lon) => {
  for (const r of rasters) {
    const v = r.at(lat, lon);
    if (Number.isFinite(v)) return v;
  }
  return NaN;
};

// ---- building mask ------------------------------------------------------
const dirty = new Uint8Array(cols * rows);
const toLLc = (x, y) => [ORIGIN.lat + y / 111320, ORIGIN.lon + x / (111320 * Math.cos((ORIGIN.lat * Math.PI) / 180))];
void toLLc;
function markPoly(ll) {
  if (ll.length < 3) return;
  let s = Infinity, n = -Infinity, w = Infinity, e = -Infinity;
  for (const [la, lo] of ll) {
    if (la < s) s = la;
    if (la > n) n = la;
    if (lo < w) w = lo;
    if (lo > e) e = lo;
  }
  const dLa = BLD_M / 111320;
  const dLo = BLD_M / (111320 * Math.cos((ORIGIN.lat * Math.PI) / 180));
  const r0 = Math.max(0, Math.ceil((s - dLa - bbox.s) / sp.lat));
  const r1 = Math.min(rows - 1, Math.floor((n + dLa - bbox.s) / sp.lat));
  const c0 = Math.max(0, Math.ceil((w - dLo - bbox.w) / sp.lon));
  const c1 = Math.min(cols - 1, Math.floor((e + dLo - bbox.w) / sp.lon));
  if (r0 > r1 || c0 > c1) return;
  const xy = ll.map(toXY);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const p = toXY([latOf(r), lonOf(c)]);
      let inside = false;
      let d = Infinity;
      for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
        const [xi, yi] = xy[i];
        const [xj, yj] = xy[j];
        if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
        const dx = xj - xi, dy = yj - yi;
        const L2 = dx * dx + dy * dy;
        const t = L2 ? Math.max(0, Math.min(1, ((p[0] - xi) * dx + (p[1] - yi) * dy) / L2)) : 0;
        d = Math.min(d, Math.hypot(p[0] - xi - t * dx, p[1] - yi - t * dy));
      }
      if (inside || d <= BLD_M) dirty[r * cols + c] = 1;
    }
}
const decodeTile = (t) =>
  t.b.map((b) => {
    const pts = [];
    let x = 0, y = 0;
    for (let i = 2; i + 1 < b.length; i += 2) {
      x += b[i];
      y += b[i + 1];
      pts.push([(t.o[0] + y) / 1e5, (t.o[1] + x) / 1e5]);
    }
    return pts;
  });
let nb = 0;
for (const f of ['buildings.json', 'buildings-ms.json']) {
  if (!existsSync(dataPath(f))) continue;
  for (const b of JSON.parse(readFileSync(dataPath(f), 'utf8')).buildings) {
    markPoly(b.p);
    nb++;
  }
}
for (const dir of ['tiles', 'tiles-ms']) {
  if (!existsSync(dataPath(dir))) continue;
  for (const f of readdirSync(dataPath(dir))) {
    if (!/^\d+_\d+\.json$/.test(f)) continue;
    for (const p of decodeTile(JSON.parse(readFileSync(dataPath(dir, f), 'utf8')))) {
      markPoly(p);
      nb++;
    }
  }
}

// ---- blend --------------------------------------------------------------
const delta = new Float32Array(cols * rows);
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) delta[r * cols + c] = glo(latOf(r), lonOf(c)) - base.heights[r * cols + c];
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const out = new Array(cols * rows);
const st = { kept: 0, clean: 0, filled: 0, fallback: 0, nan: 0 };
const zone = { centre: [], ring: [], out: [] };
for (let r = 0; r < rows; r++)
  for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    const [x, y] = toXY([latOf(r), lonOf(c)]);
    const d = Math.hypot(x, y);
    const w = smooth((d - KEEP_M) / FADE_M);
    if (w === 0) {
      out[i] = base.heights[i];
      st.kept++;
      continue;
    }
    let dl = delta[i];
    if (!Number.isFinite(dl)) {
      st.nan++;
      dl = 0;
    } else if (dirty[i]) {
      const v = [];
      for (let rr = r - 2; rr <= r + 2; rr++)
        for (let cc = c - 2; cc <= c + 2; cc++) {
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
          const j = rr * cols + cc;
          if (!dirty[j] && Number.isFinite(delta[j])) v.push(delta[j]);
        }
      if (v.length >= 3) {
        v.sort((a, b) => a - b);
        dl = v[v.length >> 1];
        st.filled++;
      } else {
        dl = 0;
        st.fallback++;
      }
    } else st.clean++;
    out[i] = Math.round((base.heights[i] + w * dl) * 10) / 10;
    (d <= 3000 ? zone.ring : zone.out).push(out[i] - base.heights[i]);
  }
const summary = (v) => {
  if (!v.length) return '-';
  const a = v.map(Math.abs).sort((p, q) => p - q);
  return `n ${v.length}, mean ${(v.reduce((p, q) => p + q, 0) / v.length).toFixed(2)} m, median abs ${a[a.length >> 1].toFixed(1)} m, p95 abs ${a[Math.floor(0.95 * (a.length - 1))].toFixed(1)} m, max abs ${a.at(-1).toFixed(1)} m`;
};
console.log(`buildings read ${nb}; nodes within ${BLD_M} m of a building ${dirty.reduce((p, q) => p + q, 0)} of ${cols * rows}`);
console.log(`kept (centre) ${st.kept}, GLO-30 ${st.clean}, building nodes filled from neighbours ${st.filled}, kept EU-DEM ${st.fallback}, no GLO-30 ${st.nan}`);
console.log(`change 1.2-3 km: ${summary(zone.ring)}`);
console.log(`change beyond 3 km: ${summary(zone.out)}`);
if (report) {
  const cls = { building: [], open: [] };
  for (let i = 0; i < delta.length; i++) if (Number.isFinite(delta[i])) (dirty[i] ? cls.building : cls.open).push(delta[i]);
  console.log(`GLO-30 - EU-DEM at building nodes: ${summary(cls.building)}`);
  console.log(`GLO-30 - EU-DEM at open nodes:     ${summary(cls.open)}`);
  process.exit(0);
}

let mn = Infinity, mx = -Infinity;
for (const v of out) {
  if (v < mn) mn = v;
  if (v > mx) mx = v;
}
const sample = (lat, lon) => {
  const fc = (lon - bbox.w) / sp.lon, fr = (lat - bbox.s) / sp.lat;
  const c0 = Math.floor(fc), r0 = Math.floor(fr), tc = fc - c0, tr = fr - r0;
  const h = (r, c) => out[r * cols + c];
  return (h(r0, c0) * (1 - tc) + h(r0, c0 + 1) * tc) * (1 - tr) + (h(r0 + 1, c0) * (1 - tc) + h(r0 + 1, c0 + 1) * tc) * tr;
};
const sanity = {};
for (const [k, p] of Object.entries(base.sanity || {})) {
  const at = CITY.terrain?.probes?.[k];
  sanity[k] = { point_m: p.point_m, grid_m: at ? Math.round(sample(at[0], at[1])) : p.grid_m };
}
const doc = {
  ...base,
  source: `${base.source} + copernicus-glo30`,
  min_m: mn,
  max_m: mx,
  sanity,
  glo30: {
    note: 'heights beyond keep_m of the origin blend in the Copernicus DEM GLO-30 (scripts/fetch-terrain-glo30.mjs); inside keep_m they are the EU-DEM ones',
    keep_m: KEEP_M,
    fade_m: FADE_M,
    building_m: BLD_M,
    tiles: [...need],
    built: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  },
  heights: out,
};
writeFileSync(FILE, JSON.stringify(doc));
console.log(`Wrote ${dataRel('terrain.json')}: ${cols} x ${rows}, ${mn}..${mx} m, sanity ${JSON.stringify(sanity)}`);
