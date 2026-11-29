#!/usr/bin/env node
// The passages of the core: where a street or a path runs through a building
// (OSM tunnel=building_passage), and the buildings that stand on a raised
// floor over a street or an arcade (building with min_level, building:min_level
// or min_height). Written as <data dir>/passages.json for src/passages.js,
// which cuts the arched opening and the vault through the drawn building at
// render time and opens the walk collider there. The building data
// (buildings.json, scripts/fetch-buildings.mjs) does not change.
//
// Node 22, no dependencies. Run: node scripts/fetch-passages.mjs [--city <id>] [--fetch] [--dry-run]
//   default: build from the cached reply (<data dir>/.cache/passages-raw.json.gz);
//   --fetch: one Overpass request.
//
// Build rules:
//   - a passage or a raised building inside a landmark outline or part is
//     skipped (the models draw their own arches: Arco da Porta Nova);
//   - passage width: the width tag, else the class default (W_DEF); clear
//     height: maxheight, else the min height of a raised building over it,
//     else the class default (H_DEF);
//   - raised building: its floor at min_height, else min_level (or
//     building:min_level) x LEVEL_M.
// The gates and arches (building=arch, man_made=arc, historic=city_gate) and
// the arcades (covered=arcade, building:part=arcade) are listed with their
// landmark, for the report (scripts/check-land.mjs).
// Output: { v, source, fetched, osm_base, origin, passages: [{ id, c, w, h,
// name?, p: [[lat, lon], ...] }], raised: [{ id, min, p }], gates: [{ id,
// kind, name, at, landmark }], arcades: [{ id, name, at, landmark }] }.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname } from 'node:path';
import { CITY, BBOX, ORIGIN, overpass, readReply, toXY, dataPath, cachePath, dataRel } from './geo-lib.mjs';

const OUT = dataPath('passages.json');
const RAW = cachePath('passages-raw.json.gz');
const LEVEL_M = 3.2; // as tagHeight (scripts/geo-lib.mjs)
// width (m) of the opening's floor, by class; clear height (m)
const W_DEF = { car: 4.6, service: 3.6, foot: 2.6 };
const H_DEF = { car: 4.2, service: 3.8, foot: 3.2 };
const FOOT = new Set(['footway', 'path', 'pedestrian', 'steps', 'cycleway', 'corridor', 'bridleway']);

if (process.argv.includes('--dry-run')) {
  console.log(`city ${CITY.id}; bbox`, BBOX, `out ${dataRel('passages.json')}; cache ${dataRel('.cache/passages-raw.json.gz')}`);
  process.exit(0);
}

async function pull() {
  if (!process.argv.includes('--fetch') && existsSync(RAW)) return JSON.parse(gunzipSync(readFileSync(RAW)).toString('utf8'));
  const b = `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}`;
  const q = `[out:json][timeout:180];
(
  way["highway"]["tunnel"="building_passage"](${b});
  way["building"]["min_level"](${b});
  way["building"]["building:min_level"](${b});
  way["building"]["min_height"](${b});
  relation["building"]["min_level"](${b});
  relation["building"]["min_height"](${b});
  way["building:part"]["min_level"](${b});
  way["building:part"]["building:min_level"](${b});
  way["building:part"]["min_height"](${b});
  nwr["building"="arch"](${b});
  nwr["man_made"="arc"](${b});
  nwr["historic"="city_gate"](${b});
  nwr["barrier"="city_gate"](${b});
  way["covered"="arcade"](${b});
  way["building:part"="arcade"](${b});
);
out body geom qt;`;
  const reply = await overpass(q, { label: 'passages', rounds: 1, tries: 3, full: true, allowEmpty: true });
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
const num = (v) => {
  if (v == null) return NaN;
  const m = String(v).replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : NaN;
};
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const ll = (g) => [r6(g.lat), r6(g.lon)];

const reply = readReply(await pull());
const els = reply.elements;

// landmark outlines and parts (metres), with their ids
const lm = [];
const fpFile = dataPath('footprints.json');
if (existsSync(fpFile)) {
  for (const [id, v] of Object.entries(JSON.parse(readFileSync(fpFile, 'utf8')))) {
    if (v.outline?.length > 2) lm.push({ id, poly: v.outline.map(toXY) });
    for (const p of v.parts || []) if (p.pts?.length > 2) lm.push({ id, poly: p.pts.map(toXY) });
  }
}
const landmarkAt = (p) => lm.find((o) => pointIn(p, o.poly))?.id ?? null;
const centreOf = (el) => {
  if (el.type === 'node') return [el.lat, el.lon];
  const g = el.geometry || el.members?.flatMap((m) => m.geometry || []) || [];
  if (!g.length) return el.bounds ? [(el.bounds.minlat + el.bounds.maxlat) / 2, (el.bounds.minlon + el.bounds.maxlon) / 2] : null;
  let la = 0, lo = 0;
  for (const q of g) {
    la += q.lat;
    lo += q.lon;
  }
  return [la / g.length, lo / g.length];
};
const midOf = (geom) => {
  const xy = geom.map((g) => toXY([g.lat, g.lon]));
  let len = 0;
  for (let i = 1; i < xy.length; i++) len += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
  let s = len / 2;
  for (let i = 1; i < xy.length; i++) {
    const d = Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
    if (s <= d && d > 0) return [xy[i - 1][0] + ((xy[i][0] - xy[i - 1][0]) * s) / d, xy[i - 1][1] + ((xy[i][1] - xy[i - 1][1]) * s) / d];
    s -= d;
  }
  return xy[0];
};

const stats = { passages: 0, skipLandmark: 0, raised: 0, raisedLandmark: 0, parts: 0, partsLandmark: 0, maxheight: 0, widthTag: 0 };
// raised buildings first: their floor gives a passage under them its height
const raised = [];
const raisedXY = [];
for (const el of els) {
  const t = el.tags || {};
  if (!t.building || t['building:part']) continue;
  const minH = num(t.min_height) > 0 ? num(t.min_height) : num(t.min_level ?? t['building:min_level']) > 0 ? num(t.min_level ?? t['building:min_level']) * LEVEL_M : NaN;
  if (!(minH > 0)) continue;
  const ring = el.type === 'way' ? el.geometry : el.members?.find((m) => m.role === 'outer' && m.geometry)?.geometry;
  if (!ring || ring.length < 4) continue;
  const c = centreOf({ type: 'way', geometry: ring });
  if (landmarkAt(toXY(c))) {
    stats.raisedLandmark++;
    continue;
  }
  const p = ring.map(ll);
  if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop();
  raised.push({ id: el.type[0] + el.id, min: Math.round(Math.min(30, minH) * 10) / 10, ...(t.name ? { name: t.name } : {}), p });
  raisedXY.push({ min: minH, poly: p.map(toXY) });
}
stats.raised = raised.length;
for (const el of els) {
  const t = el.tags || {};
  if (!t['building:part']) continue;
  if (!(num(t.min_height) > 0 || num(t.min_level ?? t['building:min_level']) > 0)) continue;
  const c = centreOf(el);
  if (c && landmarkAt(toXY(c))) stats.partsLandmark++;
  else stats.parts++;
}

const passages = [];
for (const el of els) {
  const t = el.tags || {};
  if (el.type !== 'way' || !t.highway || t.tunnel !== 'building_passage' || !(el.geometry?.length >= 2)) continue;
  const mid = midOf(el.geometry);
  if (landmarkAt(mid)) {
    stats.skipLandmark++;
    continue;
  }
  const c = FOOT.has(t.highway) ? 'foot' : t.highway === 'service' ? 'service' : 'car';
  let w = num(t.width);
  if (w > 0.8 && w < 20) stats.widthTag++;
  else w = W_DEF[c];
  let h = num(t.maxheight);
  if (h > 1.8 && h < 12) stats.maxheight++;
  else {
    const over = raisedXY.find((r) => pointIn(mid, r.poly));
    h = over ? Math.max(2.4, over.min) : H_DEF[c];
  }
  passages.push({ id: 'w' + el.id, c, w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, ...(t.name ? { name: t.name } : {}), p: el.geometry.map(ll) });
}
stats.passages = passages.length;

const gates = [];
const arcades = [];
for (const el of els) {
  const t = el.tags || {};
  const c = centreOf(el);
  if (!c) continue;
  const landmark = landmarkAt(toXY(c));
  const kind = t.building === 'arch' ? 'building=arch' : t.man_made === 'arc' ? 'man_made=arc' : t.historic === 'city_gate' || t.barrier === 'city_gate' ? 'city_gate' : null;
  if (kind) gates.push({ id: el.type[0] + el.id, kind, name: t.name || '', at: c.map(r6), landmark });
  if (t.covered === 'arcade' || t['building:part'] === 'arcade') arcades.push({ id: el.type[0] + el.id, name: t.name || '', at: c.map(r6), landmark });
}

const doc = {
  v: 1,
  source: '© OpenStreetMap contributors, ODbL 1.0 (Overpass API)',
  fetched: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  osm_base: reply.osm_base ?? null,
  origin: ORIGIN,
  bbox: BBOX,
  passages,
  raised,
  gates,
  arcades,
};
const json = JSON.stringify(doc);
writeFileSync(OUT, json);
console.log(`Wrote ${dataRel('passages.json')}: ${passages.length} passages (${stats.skipLandmark} in a landmark), ${raised.length} raised buildings (${stats.raisedLandmark} in a landmark), ${(json.length / 1024).toFixed(0)} KB (gzip ${(gzipSync(json).length / 1024).toFixed(0)} KB)`);
console.log(`passage tags: maxheight ${stats.maxheight}, width ${stats.widthTag}; raised building:parts ${stats.parts} (+${stats.partsLandmark} in landmarks, not drawn here)`);
console.log(`gates and arches: ${gates.map((g) => `${g.kind} ${g.name || g.id}${g.landmark ? ` (landmark ${g.landmark})` : ''}`).join('; ') || 'none'}`);
console.log(`arcades: ${arcades.length} (${arcades.filter((a) => a.landmark).length} in a landmark)`);
