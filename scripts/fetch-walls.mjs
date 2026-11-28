#!/usr/bin/env node
// The free-standing walls of the core: every OSM barrier=wall, city_wall and
// retaining_wall way in the core bbox, written as <data dir>/walls.json for
// src/walls.js. Before this file the map drew no wall outside a landmark
// model (scripts/check-land.mjs: 6308 OSM walls, 242 km, in the wide bbox).
//
// Node 22, no dependencies. Run: node scripts/fetch-walls.mjs [--city <id>] [--fetch] [--dry-run]
//   default: build from the cached reply (<data dir>/.cache/walls-raw.json.gz);
//   --fetch: one Overpass request (walls plus the gate nodes on them).
//
// Build rules:
//   - skipped: indoor, underground, a wall inside any landmark outline or
//     part (the models draw their own walls; footprints.json);
//   - a gap of GATE_M round each gate/entrance node on the wall, and of
//     ROAD_M round each place a road, path or steps line of roads.json
//     crosses it (the walker and the traffic pass where OSM says they do);
//   - simplified at 0.3 m; height from the height tag (src: osm), else the
//     kind default; width from the width tag, else the kind default.
// Output: { v, source, fetched, osm_base, origin, kinds, count, walls: [[k,
// h * 10, w * 10, x0, y0, dx, dy, ...]] }: points in 1e-6 degrees, the first
// relative to the origin, then deltas; k indexes `kinds`.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname } from 'node:path';
import { CITY, BBOX, ORIGIN, overpass, readReply, simplify, toXY, tagHeight, dataPath, cachePath, dataRel } from './geo-lib.mjs';

const OUT = dataPath('walls.json');
const RAW = cachePath('walls-raw.json.gz');
const KINDS = ['wall', 'city_wall', 'retaining_wall'];
// kind defaults: height and width in metres. Braga's garden and quinta walls
// are mostly granite, about head height; OSM's most common tag here is
// height=1 (2180 ways), then height=2 (707).
const DEF = { wall: { h: 1.6, w: 0.4 }, city_wall: { h: 6, w: 2.2 }, retaining_wall: { h: 1.2, w: 0.5 } };
const GATE_M = 1.6; // half gap round a gate node
const ROAD_M = 1.8; // half gap round a crossing line
const TOL_M = 0.3;
const MIN_M = 1.5; // drop pieces shorter than this

if (process.argv.includes('--dry-run')) {
  console.log(`city ${CITY.id}; bbox`, BBOX, `out ${dataRel('walls.json')}; cache ${dataRel('.cache/walls-raw.json.gz')}`);
  process.exit(0);
}

async function pull() {
  if (!process.argv.includes('--fetch') && existsSync(RAW)) return JSON.parse(gunzipSync(readFileSync(RAW)).toString('utf8'));
  const b = `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}`;
  const q = `[out:json][timeout:180];
way["barrier"~"^(wall|city_wall|retaining_wall)$"](${b})->.w;
.w out body geom qt;
node(w.w)["barrier"~"^(gate|entrance|lift_gate|swing_gate|sliding_gate|kissing_gate|stile)$"];
out body qt;
node(w.w)["entrance"];
out body qt;`;
  const reply = await overpass(q, { label: 'walls', rounds: 1, tries: 3, full: true, allowEmpty: true });
  mkdirSync(dirname(RAW), { recursive: true });
  writeFileSync(RAW, gzipSync(JSON.stringify(reply)));
  return reply;
}

function pointIn([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// segment a-b against c-d: t along a-b, or null
function cross(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den;
  const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

const reply = readReply(await pull());
const els = reply.elements;
const gates = new Set(els.filter((e) => e.type === 'node').map((e) => e.id));

// landmark outlines and parts (metres)
const lmPolys = [];
const fpFile = dataPath('footprints.json');
if (existsSync(fpFile)) {
  for (const v of Object.values(JSON.parse(readFileSync(fpFile, 'utf8')))) {
    if (v.outline?.length > 2) lmPolys.push(v.outline.map(toXY));
    for (const p of v.parts || []) if (p.pts?.length > 2) lmPolys.push(p.pts.map(toXY));
  }
}
const inLandmark = (p) => lmPolys.some((poly) => pointIn(p, poly));

// crossing lines from roads.json, in a 50 m grid
const CELL = 50;
const grid = new Map();
const roadsFile = dataPath('roads.json');
if (existsSync(roadsFile)) {
  for (const f of JSON.parse(readFileSync(roadsFile, 'utf8')).features || []) {
    if (!f.t?.hw) continue;
    const xy = f.pts.map(toXY);
    for (let i = 1; i < xy.length; i++) {
      const a = xy[i - 1], c = xy[i];
      for (let gx = Math.floor(Math.min(a[0], c[0]) / CELL); gx <= Math.floor(Math.max(a[0], c[0]) / CELL); gx++)
        for (let gy = Math.floor(Math.min(a[1], c[1]) / CELL); gy <= Math.floor(Math.max(a[1], c[1]) / CELL); gy++) {
          const k = gx * 100003 + gy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push([a, c]);
        }
    }
  }
} else console.warn(`${dataRel('roads.json')} missing: no gaps where roads cross walls`);
const linesNear = (a, b) => {
  const out = new Set();
  for (let gx = Math.floor(Math.min(a[0], b[0]) / CELL); gx <= Math.floor(Math.max(a[0], b[0]) / CELL); gx++)
    for (let gy = Math.floor(Math.min(a[1], b[1]) / CELL); gy <= Math.floor(Math.max(a[1], b[1]) / CELL); gy++) for (const s of grid.get(gx * 100003 + gy) || []) out.add(s);
  return out;
};

const q6 = (v) => Math.round(v * 1e6);
const o6 = [q6(ORIGIN.lat), q6(ORIGIN.lon)];
const M_LAT = 111320, M_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const toLL = ([x, y]) => [ORIGIN.lat + y / M_LAT, ORIGIN.lon + x / M_LON];

const stats = { ways: 0, kept: 0, pieces: 0, m: 0, skipLandmark: 0, skipOther: 0, gateGaps: 0, roadGaps: 0, tagH: 0 };
const out = [];
for (const e of els) {
  if (e.type !== 'way' || !KINDS.includes(e.tags?.barrier) || !(e.geometry?.length >= 2)) continue;
  stats.ways++;
  const t = e.tags;
  if (t.indoor === 'yes' || t.location === 'underground' || +t.layer < 0) {
    stats.skipOther++;
    continue;
  }
  const kind = t.barrier;
  const th = tagHeight(t);
  const h = Math.min(12, Math.max(0.4, th ? th.h : DEF[kind].h));
  if (th) stats.tagH++;
  const wTag = parseFloat(String(t.width || '').replace(',', '.'));
  const w = Math.min(4, Math.max(0.2, Number.isFinite(wTag) && wTag > 0 ? wTag : DEF[kind].w));
  const xy = e.geometry.map((g) => toXY([g.lat, g.lon]));
  // cut points along the way: [segment index, t] intervals to leave open
  const cuts = []; // [s0, s1] in metres along the way
  let along = 0;
  const pos = [0];
  for (let i = 1; i < xy.length; i++) pos.push((along += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1])));
  e.nodes.forEach((id, i) => {
    if (gates.has(id)) {
      cuts.push([pos[i] - GATE_M, pos[i] + GATE_M]);
      stats.gateGaps++;
    }
  });
  for (let i = 1; i < xy.length; i++) {
    for (const [c, d] of linesNear(xy[i - 1], xy[i])) {
      const tt = cross(xy[i - 1], xy[i], c, d);
      if (tt == null) continue;
      const s = pos[i - 1] + tt * (pos[i] - pos[i - 1]);
      cuts.push([s - ROAD_M, s + ROAD_M]);
      stats.roadGaps++;
    }
  }
  // the runs between the cuts
  cuts.sort((a, b) => a[0] - b[0]);
  const runs = [];
  let s0 = 0;
  for (const [a, b] of cuts) {
    if (a > s0) runs.push([s0, a]);
    s0 = Math.max(s0, b);
  }
  if (s0 < along) runs.push([s0, along]);
  const at = (s) => {
    let i = 1;
    while (i < pos.length - 1 && pos[i] < s) i++;
    const k = pos[i] - pos[i - 1] > 0 ? (s - pos[i - 1]) / (pos[i] - pos[i - 1]) : 0;
    return [xy[i - 1][0] + (xy[i][0] - xy[i - 1][0]) * k, xy[i - 1][1] + (xy[i][1] - xy[i - 1][1]) * k];
  };
  let keptAny = false;
  for (const [a, b] of runs) {
    if (b - a < MIN_M) continue;
    const pts = [at(a)];
    for (let i = 0; i < pos.length; i++) if (pos[i] > a && pos[i] < b) pts.push(xy[i]);
    pts.push(at(b));
    // inside a landmark: drop the run when its middle point is
    const mid = at((a + b) / 2);
    if (inLandmark(mid)) {
      stats.skipLandmark++;
      continue;
    }
    const ll = simplify(pts.map(toLL), TOL_M);
    const rec = [KINDS.indexOf(kind), Math.round(h * 10), Math.round(w * 10)];
    let px = null, py = null;
    for (const [la, lo] of ll) {
      const y = q6(la) - o6[0], x = q6(lo) - o6[1];
      if (px === null) rec.push(x, y);
      else if (x !== px || y !== py) rec.push(x - px, y - py);
      else continue;
      px = x;
      py = y;
    }
    if (rec.length < 7) continue;
    out.push(rec);
    stats.pieces++;
    stats.m += b - a;
    keptAny = true;
  }
  if (keptAny) stats.kept++;
}

const doc = {
  v: 1,
  source: '© OpenStreetMap contributors, ODbL 1.0 (Overpass API)',
  fetched: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  osm_base: reply.osm_base ?? null,
  origin: ORIGIN,
  bbox: BBOX,
  kinds: KINDS,
  count: out.length,
  walls: out,
};
const json = JSON.stringify(doc);
writeFileSync(OUT, json);
console.log(`Wrote ${dataRel('walls.json')}: ${out.length} runs of ${stats.kept} of ${stats.ways} ways, ${(stats.m / 1000).toFixed(1)} km, ${(json.length / 1024).toFixed(0)} KB (gzip ${(gzipSync(json).length / 1024).toFixed(0)} KB)`);
console.log(`skipped: in a landmark ${stats.skipLandmark} runs, indoor/underground ${stats.skipOther} ways; gaps: gates ${stats.gateGaps}, crossings ${stats.roadGaps}; height from OSM ${stats.tagH} ways`);
