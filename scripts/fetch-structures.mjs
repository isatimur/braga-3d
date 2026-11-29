#!/usr/bin/env node
// The free-standing structures of the whole streamed map (the wide bbox) that
// no other layer draws: masts (radio and floodlight), antennas on the ground,
// chimneys, towers, water towers, storage tanks, silos, obelisks, memorials
// and monuments. Written as <data dir>/structures.json for src/structures.js
// (simple merged shapes, one draw call).
//
// Node 22, no dependencies. Run: node scripts/fetch-structures.mjs [--city <id>] [--fetch] [--dry-run]
//   default: build from the cached reply of scripts/check-land.mjs
//   (<data dir>/.cache/land-check-raw.json.gz), else its own cache
//   (structures-raw.json.gz); --fetch: one Overpass request of its own.
//
// Build rules:
//   - an OSM object with a building tag is skipped (the building layers
//     draw it), and so is one inside a landmark outline or part;
//   - antennas and radio masts inside a core building outline stand on the
//     roof: skipped (the roof height is not known here), as is anything
//     tagged location=roof, wall, underground or indoor, or a layer below 0;
//   - bell and clock towers (church and town-hall towers: the buildings draw
//     them) and memorial=plaque are skipped;
//   - height from the height tag, else the kind default (DEF); diameter of
//     a tank or a silo from its outline, else the default.
// Output: { v, source, fetched, osm_base, origin, kinds, count, items: [[k,
// dlat, dlon, h * 10, d * 10, id]] }: dlat/dlon in 1e-6 degrees from the
// origin, k indexes `kinds`, id the OSM id ("n123", "w456").
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname } from 'node:path';
import { CITY, WIDE_BBOX, ORIGIN, overpass, readReply, toXY, tagHeight, dataPath, cachePath, dataRel } from './geo-lib.mjs';

const OUT = dataPath('structures.json');
const LAND = cachePath('land-check-raw.json.gz');
const RAW = cachePath('structures-raw.json.gz');
// kind: default height and diameter (m)
const DEF = {
  mast: { h: 30, d: 1.4 },
  floodlight: { h: 22, d: 0.8 },
  antenna: { h: 12, d: 0.5 },
  chimney: { h: 28, d: 2.6 },
  tower: { h: 18, d: 4 },
  water_tower: { h: 24, d: 9 },
  storage_tank: { h: 9, d: 12 },
  silo: { h: 18, d: 6 },
  obelisk: { h: 7, d: 1.2 },
  memorial: { h: 3.2, d: 1.4 },
  cross: { h: 4, d: 1.2 },
};
const KINDS = Object.keys(DEF);

if (process.argv.includes('--dry-run')) {
  console.log(`city ${CITY.id}; wide bbox`, WIDE_BBOX, `out ${dataRel('structures.json')}; cache ${dataRel('.cache/land-check-raw.json.gz')} or ${dataRel('.cache/structures-raw.json.gz')}`);
  process.exit(0);
}

async function pull() {
  const fetch = process.argv.includes('--fetch');
  if (!fetch && existsSync(LAND)) return JSON.parse(gunzipSync(readFileSync(LAND)).toString('utf8'));
  if (!fetch && existsSync(RAW)) return JSON.parse(gunzipSync(readFileSync(RAW)).toString('utf8'));
  const W = WIDE_BBOX;
  const b = `${W.s},${W.w},${W.n},${W.e}`;
  const q = `[out:json][timeout:180];
(
  nwr["man_made"~"^(tower|water_tower|mast|chimney|storage_tank|antenna|communications_tower|silo|obelisk)$"](${b});
  nwr["historic"~"^(memorial|monument)$"](${b});
);
out body geom qt;`;
  const reply = await overpass(q, { label: 'structures', rounds: 1, tries: 3, full: true, allowEmpty: true });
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
// a polygon list with a 50 m grid
function polyIndex(polys) {
  const grid = new Map();
  polys.forEach((poly, i) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of poly) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    for (let gx = Math.floor(x0 / 50); gx <= Math.floor(x1 / 50); gx++)
      for (let gy = Math.floor(y0 / 50); gy <= Math.floor(y1 / 50); gy++) {
        const k = gx * 100003 + gy;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(i);
      }
  });
  return (p) => (grid.get(Math.floor(p[0] / 50) * 100003 + Math.floor(p[1] / 50)) || []).some((i) => pointIn(p, polys[i]));
}

function kindOf(t) {
  const mm = t.man_made;
  if (mm === 'mast') return t['tower:type'] === 'lighting' ? 'floodlight' : 'mast';
  if (mm === 'communications_tower') return 'mast';
  if (mm === 'antenna') return 'antenna';
  if (mm === 'chimney') return 'chimney';
  if (mm === 'tower') {
    if (/^(bell_tower|clock)$/.test(t['tower:type'] || '')) return null;
    if (t['tower:type'] === 'communication') return 'mast';
    if (t['tower:type'] === 'lighting') return 'floodlight';
    return 'tower';
  }
  if (mm === 'water_tower') return 'water_tower';
  if (mm === 'storage_tank') return 'storage_tank';
  if (mm === 'silo') return 'silo';
  if (mm === 'obelisk') return 'obelisk';
  if (t.historic === 'memorial' || t.historic === 'monument') {
    if (t.memorial === 'plaque' || t.memorial === 'blue_plaque') return null;
    if (t.memorial === 'cross') return 'cross';
    if (t.memorial === 'obelisk') return 'obelisk';
    return 'memorial';
  }
  return null;
}

const reply = readReply(await pull());
const W = WIDE_BBOX;
const inWide = ([lat, lon]) => lat >= W.s && lat <= W.n && lon >= W.w && lon <= W.e;

// landmark outlines and parts, core building outlines (metres)
const lm = [];
const fpFile = dataPath('footprints.json');
if (existsSync(fpFile)) {
  for (const v of Object.values(JSON.parse(readFileSync(fpFile, 'utf8')))) {
    if (v.outline?.length > 2) lm.push(v.outline.map(toXY));
    for (const p of v.parts || []) if (p.pts?.length > 2) lm.push(p.pts.map(toXY));
  }
}
const inLandmark = polyIndex(lm);
const bFile = dataPath('buildings.json');
const inBuilding = existsSync(bFile) ? polyIndex(JSON.parse(readFileSync(bFile, 'utf8')).buildings.map((b) => b.p.map(toXY))) : () => false;

const q6 = (v) => Math.round(v * 1e6);
const stats = { seen: 0, kept: 0, building: 0, landmark: 0, roof: 0, skipKind: 0, tagH: 0 };
const byKind = Object.fromEntries(KINDS.map((k) => [k, 0]));
const items = [];
const seen = new Set();
for (const el of reply.elements) {
  const t = el.tags || {};
  if (!t.man_made && !t.historic) continue;
  const id = el.type[0] + el.id;
  if (seen.has(id)) continue;
  seen.add(id);
  const k0 = t.man_made || t.historic;
  if (!/^(tower|water_tower|mast|chimney|storage_tank|antenna|communications_tower|silo|obelisk|memorial|monument)$/.test(k0)) continue;
  stats.seen++;
  if (t.building || t['building:part']) {
    stats.building++;
    continue;
  }
  const kind = kindOf(t);
  if (!kind) {
    stats.skipKind++;
    continue;
  }
  let at, d = null;
  if (el.type === 'node') at = [el.lat, el.lon];
  else {
    const g = el.geometry || el.members?.flatMap((m) => m.geometry || []) || [];
    if (!g.length) continue;
    at = [g.reduce((s, p) => s + p.lat, 0) / g.length, g.reduce((s, p) => s + p.lon, 0) / g.length];
    const xy = g.map((p) => toXY([p.lat, p.lon]));
    const xs = xy.map((p) => p[0]);
    const ys = xy.map((p) => p[1]);
    d = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  }
  if (!inWide(at)) continue;
  const xy = toXY(at);
  if (inLandmark(xy)) {
    stats.landmark++;
    continue;
  }
  if (((kind === 'antenna' || kind === 'mast') && inBuilding(xy)) || /^(roof|rooftop|wall|underground|indoor)$/.test(t.location || '') || +t.layer < 0) {
    stats.roof++;
    continue;
  }
  const th = tagHeight(t);
  if (th) stats.tagH++;
  const h = Math.min(120, Math.max(1, th ? th.h : DEF[kind].h));
  // an outline's size counts for the round bodies only (a mast's way may be
  // its whole compound); capped per kind
  const round = { storage_tank: 40, silo: 14, water_tower: 16, chimney: 6 }[kind];
  const dd = round && d > 0.5 ? Math.min(round, d) : DEF[kind].d;
  items.push([KINDS.indexOf(kind), q6(at[0]) - q6(ORIGIN.lat), q6(at[1]) - q6(ORIGIN.lon), Math.round(h * 10), Math.round(dd * 10), id]);
  byKind[kind]++;
}
stats.kept = items.length;
const doc = {
  v: 1,
  source: '© OpenStreetMap contributors, ODbL 1.0 (Overpass API)',
  fetched: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  osm_base: reply.osm_base ?? null,
  origin: ORIGIN,
  bbox: WIDE_BBOX,
  kinds: KINDS,
  count: items.length,
  items,
};
const json = JSON.stringify(doc);
writeFileSync(OUT, json);
console.log(`Wrote ${dataRel('structures.json')}: ${items.length} of ${stats.seen} objects, ${(json.length / 1024).toFixed(0)} KB (gzip ${(gzipSync(json).length / 1024).toFixed(0)} KB)`);
console.log(`by kind: ${Object.entries(byKind).map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log(`skipped: building tag ${stats.building}, in a landmark ${stats.landmark}, on a roof ${stats.roof}, kind (bell/clock tower, plaque) ${stats.skipKind}; height from OSM ${stats.tagH}`);
