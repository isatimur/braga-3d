#!/usr/bin/env node
// Churches, museums, theatres and the small religious props of the core:
// one Overpass request for places of worship, bell towers, museums,
// galleries, theatres, arts centres, cinemas, libraries, town halls and every
// historic=* object in the core bbox, written as <data dir>/churches.json.
//
// Node 22, no dependencies. Run: node scripts/fetch-churches.mjs [--city <id>] [--fetch] [--dry-run]
//   default: build from the cached reply (<data dir>/.cache/churches-raw.json.gz);
//   --fetch: one Overpass request.
// Run it before fetch-buildings.mjs, which reads it:
//   - towers: bell and clock towers mapped as building:part or as a bare
//     man_made=tower outline (not in the building query) become buildings of
//     kind 'tower'; the ones mapped as buildings are classified there;
//   - civic: museum, gallery, theatre, arts centre, cinema and library
//     points; the building that holds one is kind 'civic';
//   - wayside: wayside crosses (cruzeiros) and shrines (alminhas), points and
//     small outlines, drawn as props by src/wayside.js; a small building
//     mapped for one is left out of the buildings.
// Anything inside a landmark outline (footprints.json) is dropped: the model
// draws it.
// Output: { v, source, fetched, osm_base, origin, towers: [{ id, h, r }],
// civic: [{ id, t, n, ll }], wayside: [{ id, t: 'cross' | 'shrine', n, ll,
// way }] }; points in 1e-6 degrees.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname } from 'node:path';
import { CITY, BBOX, ORIGIN, overpass, readReply, toXY, tagHeight, dataPath, cachePath, dataRel } from './geo-lib.mjs';

const OUT = dataPath('churches.json');
const RAW = cachePath('churches-raw.json.gz');
const FOOT = dataPath('footprints.json');
const TOWER_H = 18; // m, a bell tower without a height tag
const WAYSIDE_MAX_M2 = 30; // a bigger outline is a chapel, not a shrine

if (process.argv.includes('--dry-run')) {
  console.log(`city ${CITY.id}; bbox`, BBOX, `out ${dataRel('churches.json')}; cache ${dataRel('.cache/churches-raw.json.gz')}`);
  process.exit(0);
}

async function pull() {
  if (!process.argv.includes('--fetch') && existsSync(RAW)) return JSON.parse(gunzipSync(readFileSync(RAW)).toString('utf8'));
  const b = `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}`;
  const q = `[out:json][timeout:180];
(
  nwr["amenity"="place_of_worship"](${b});
  nwr["building"~"^(church|chapel|cathedral|basilica|bell_tower|shrine)$"](${b});
  nwr["building:part"~"^(tower|bell_tower|church|chapel)$"](${b});
  nwr["man_made"~"^(campanile|tower)$"]["tower:type"!="communication"](${b});
  nwr["tourism"~"^(museum|gallery|attraction|viewpoint)$"](${b});
  nwr["amenity"~"^(theatre|arts_centre|cinema|library|townhall)$"](${b});
  nwr["historic"](${b});
);
out tags geom;
`;
  const r = await overpass(q, { tries: 1, full: true, label: 'churches' });
  mkdirSync(dirname(RAW), { recursive: true });
  writeFileSync(RAW, gzipSync(JSON.stringify(r)));
  return r;
}

const r6 = (v) => Math.round(v * 1e6) / 1e6;
function pointInPoly([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const areaXY = (p) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) a += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
  return Math.abs(a / 2);
};
// the outer ring of a way (closed) or of a multipolygon's first outer member
function ringOf(el) {
  if (el.type === 'way') return el.geometry?.length >= 4 ? el.geometry.map((g) => [g.lat, g.lon]) : null;
  const m = (el.members || []).find((q) => q.role === 'outer' && q.geometry?.length >= 4);
  return m ? m.geometry.map((g) => [g.lat, g.lon]) : null;
}
function centre(el) {
  if (el.type === 'node') return [el.lat, el.lon];
  const r = ringOf(el);
  if (r) {
    let a = 0;
    let o = 0;
    const n = r.length - (r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1] ? 1 : 0);
    for (let i = 0; i < n; i++) {
      a += r[i][0];
      o += r[i][1];
    }
    return [a / n, o / n];
  }
  return el.bounds ? [(el.bounds.minlat + el.bounds.maxlat) / 2, (el.bounds.minlon + el.bounds.maxlon) / 2] : null;
}

const raw = readReply(await pull());
const outlines = [];
if (existsSync(FOOT)) {
  for (const v of Object.values(JSON.parse(readFileSync(FOOT, 'utf8')))) if (v.outline?.length > 2) outlines.push(v.outline.map(toXY));
} else console.warn(`${dataRel('footprints.json')} missing: landmark objects are not dropped`);
const inLandmark = (ll) => outlines.some((p) => pointInPoly(toXY(ll), p));

const towers = [];
const civic = [];
const wayside = [];
const CIVIC_T = { museum: 'museum', gallery: 'gallery', theatre: 'theatre', arts_centre: 'arts_centre', cinema: 'cinema', library: 'library' };
for (const el of raw.elements) {
  const t = el.tags || {};
  const id = el.type[0] + el.id;
  const c = centre(el);
  if (!c || inLandmark(c)) continue;
  const ll = [r6(c[0]), r6(c[1])];
  // bell and clock towers outside the building query
  const towerType = t['tower:type'] === 'bell_tower' || t['tower:type'] === 'clock' || t.man_made === 'campanile' || t['building:part'] === 'bell_tower' || t['building:part'] === 'tower';
  if (el.type !== 'node' && !t.building && towerType) {
    const r = ringOf(el);
    if (r) {
      const th = tagHeight(t);
      towers.push({ id, h: th ? th.h : TOWER_H, r: r.slice(0, -1).map(([a, o]) => [r6(a), r6(o)]) });
    }
    continue;
  }
  // wayside crosses and shrines
  if (t.historic === 'wayside_cross' || t.historic === 'wayside_shrine') {
    const r = ringOf(el);
    const m2 = r ? areaXY(r.map(toXY)) : 0;
    if (r && m2 > WAYSIDE_MAX_M2) continue; // a chapel-sized building: the buildings draw it
    wayside.push({ id, t: t.historic === 'wayside_cross' ? 'cross' : 'shrine', n: t.name || '', ll, ...(el.type !== 'node' ? { way: 1 } : {}) });
    continue;
  }
  // museum, theatre ... points (the building that holds one turns civic)
  if (el.type === 'node') {
    const k = CIVIC_T[t.tourism] || CIVIC_T[t.amenity];
    if (k) civic.push({ id, t: k, n: t.name || '', ll });
  }
}
const doc = { v: 1, source: 'OpenStreetMap contributors (ODbL), Overpass API', fetched: new Date().toISOString().slice(0, 10), osm_base: raw.osm_base, origin: ORIGIN, towers, civic, wayside };
writeFileSync(OUT, JSON.stringify(doc));
const kinds = {};
for (const w of wayside) kinds[w.t] = (kinds[w.t] || 0) + 1;
console.log(`Wrote ${dataRel('churches.json')}: ${towers.length} tower parts, ${civic.length} civic points, ${wayside.length} wayside props`, kinds, `osm_base ${raw.osm_base}`);
