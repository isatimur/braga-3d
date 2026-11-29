#!/usr/bin/env node
// The schools of the core: every OSM amenity=school | college | kindergarten
// | university site in the core bbox, with the sports pitches, playgrounds,
// tracks, fences and covered yards (building=roof) inside them, written as
// <data dir>/schools.json for src/schools.js. scripts/fetch-buildings.mjs
// reads the sites too: a building inside one is kind 'school' and, without a
// height tag, takes the school default height (SCHOOL_H below).
//
// Node 22, no dependencies. Run: node scripts/fetch-schools.mjs [--city <id>] [--fetch] [--dry-run]
//   default: build from the cached reply (<data dir>/.cache/schools-raw.json.gz);
//   --fetch: one Overpass request.
// Run it before fetch-buildings.mjs.
//
// Build rules:
//   - a site inside a landmark outline (footprints.json) keeps its record
//     (fetch-buildings needs it) but is flagged lm: 1; the layer draws
//     nothing for it, the landmark model draws its own grounds;
//   - pitches, playgrounds, tracks and roofs belong to the site their centre
//     is in; a fence to the site its middle point is in (or within 3 m of);
//     anything inside a landmark outline or part is dropped;
//   - rings simplified at 0.3 m; points in 1e-6 degrees as in walls.json.
// Output: { v, source, fetched, osm_base, origin, sites: [{ id, a, name, ed,
// lm, r: [[lat, lon], ...] }], pitches: [{ id, s, sport, surf, r }],
// fences: [{ id, h, l }], roofs: [{ id, h, r }] }.
//   a: amenity; ed: 'kg' | 'primary' | 'basic' | 'secondary' | 'higher';
//   s: site index; pitches[].k: 'pitch' | 'playground' | 'track'; a track
//   mapped as an open line has l (its line) and no r.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname } from 'node:path';
import { CITY, BBOX, ORIGIN, overpass, readReply, simplify, toXY, tagHeight, dataPath, cachePath, dataRel } from './geo-lib.mjs';
import { schoolLevel } from './school-heights.mjs';

const OUT = dataPath('schools.json');
const RAW = cachePath('schools-raw.json.gz');
const TOL_M = 0.3;
const FENCE_H = 2; // m, a schoolyard fence without a height tag

if (process.argv.includes('--dry-run')) {
  console.log(`city ${CITY.id}; bbox`, BBOX, `out ${dataRel('schools.json')}; cache ${dataRel('.cache/schools-raw.json.gz')}`);
  process.exit(0);
}

async function pull() {
  if (!process.argv.includes('--fetch') && existsSync(RAW)) return JSON.parse(gunzipSync(readFileSync(RAW)).toString('utf8'));
  const b = `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}`;
  const q = `[out:json][timeout:180];
(
  nwr["amenity"~"^(school|college|kindergarten|university)$"](${b});
)->.s;
.s out tags geom;
(.s; .s >; ) ;
way.s->.sw;
rel.s->.sr;
(.sw; .sr;)->.areas_src;
.areas_src map_to_area ->.a;
(
  way["building"](area.a);
  way["building:part"](area.a);
  nwr["leisure"~"^(pitch|playground|sports_centre|track)$"](area.a);
  way["barrier"~"^(fence|wall)$"](area.a);
  way["amenity"="parking"](area.a);
)->.inner;
.inner out tags geom;
`;
  const reply = await overpass(q, { label: 'schools', rounds: 1, tries: 1, full: true });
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
function distToRing([x, y], ring) {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const ex = c[0] - a[0], ey = c[1] - a[1];
    const L2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / L2));
    d = Math.min(d, Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y));
  }
  return d;
}
const ringArea = (r) => {
  let a = 0;
  for (let i = 0; i < r.length; i++) a += r[i][0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * r[i][1];
  return a / 2;
};
const centre = (r) => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]);

const reply = readReply(await pull());
const els = reply.elements;

// landmark outlines and parts (metres)
const lmOutlines = [];
const lmPolys = [];
const fpFile = dataPath('footprints.json');
if (existsSync(fpFile)) {
  for (const v of Object.values(JSON.parse(readFileSync(fpFile, 'utf8')))) {
    if (v.outline?.length > 2) {
      lmOutlines.push(v.outline.map(toXY));
      lmPolys.push(v.outline.map(toXY));
    }
    for (const p of v.parts || []) if (p.pts?.length > 2 && p.closed !== false) lmPolys.push(p.pts.map(toXY));
  }
}
const inLandmark = (p) => lmPolys.some((poly) => pointIn(p, poly));

// rings of a way or a multipolygon (outer rings only)
function joinRings(ways) {
  const rings = [];
  const open = ways.map((w) => w.slice());
  while (open.length) {
    let cur = open.shift();
    let guard = 0;
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    while (!same(cur[0], cur.at(-1)) && guard++ < 1000) {
      const end = cur.at(-1);
      const k = open.findIndex((o) => same(o[0], end) || same(o.at(-1), end));
      if (k < 0) break;
      const nxt = open.splice(k, 1)[0];
      cur = cur.concat(same(nxt[0], end) ? nxt.slice(1) : nxt.reverse().slice(1));
    }
    if (cur.length >= 4) rings.push(cur);
  }
  return rings;
}
function ringsOf(e) {
  if (e.type === 'way') return e.geometry?.length >= 4 ? [e.geometry.map((g) => [g.lat, g.lon])] : [];
  if (e.type === 'relation') return joinRings((e.members || []).filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry?.length >= 2).map((m) => m.geometry.map((g) => [g.lat, g.lon])));
  return [];
}
const q6 = (v) => Math.round(v * 1e6);
const pack = (ll) => {
  const out = [];
  let prev = null;
  for (const [la, lo] of ll) {
    const p = [q6(la), q6(lo)];
    if (prev && p[0] === prev[0] && p[1] === prev[1]) continue;
    out.push(p);
    prev = p;
  }
  if (out.length > 2 && out[0][0] === out.at(-1)[0] && out[0][1] === out.at(-1)[1]) out.pop();
  return out.map(([a, b]) => [a / 1e6, b / 1e6]);
};
const inBox = ([la, lo]) => la >= BBOX.s && la <= BBOX.n && lo >= BBOX.w && lo <= BBOX.e;

const isSite = (e) => /^(school|college|kindergarten|university)$/.test(e.tags?.amenity || '');
const stats = { sites: 0, lm: 0, pitches: 0, play: 0, tracks: 0, fences: 0, roofs: 0, skipLandmark: 0, noSite: 0 };
const seen = new Set();
const sites = [];
for (const e of els) {
  if (!isSite(e) || e.type === 'node') continue;
  const key = e.type[0] + e.id;
  if (seen.has(key)) continue;
  seen.add(key);
  for (const ring of ringsOf(e)) {
    const xy = ring.map(toXY);
    const c = centre(xy);
    if (!inBox(ring[0])) continue;
    const t = e.tags;
    const lm = lmOutlines.some((poly) => pointIn(c, poly)) ? 1 : 0;
    const ll = pack(simplify(ring, TOL_M));
    if (ll.length < 3) continue;
    sites.push({ id: key, a: t.amenity, name: t.name || '', ed: schoolLevel(t), lm, r: ll, xy, area: Math.abs(ringArea(xy)) });
    stats.sites++;
    stats.lm += lm;
  }
}
// the smallest site that holds a point (a school inside a campus belongs to the school)
const siteOf = (p, reach = 0) => {
  let best = -1;
  for (let i = 0; i < sites.length; i++) {
    const s = sites[i];
    if (!pointIn(p, s.xy) && !(reach > 0 && distToRing(p, s.xy) <= reach)) continue;
    if (best < 0 || s.area < sites[best].area) best = i;
  }
  return best;
};

const pitches = [];
const fences = [];
const roofs = [];
const seenIn = new Set();
for (const e of els) {
  if (isSite(e) || e.type !== 'way' || !e.tags) continue;
  const key = 'w' + e.id;
  if (seenIn.has(key)) continue;
  seenIn.add(key);
  const t = e.tags;
  const geo = (e.geometry || []).map((g) => [g.lat, g.lon]);
  if (geo.length < 2) continue;
  const xy = geo.map(toXY);
  const closed = geo.length >= 4 && geo[0][0] === geo.at(-1)[0] && geo[0][1] === geo.at(-1)[1];
  if (t.leisure === 'track' && !closed) {
    // a running track mapped as its line (a straight sprint lane)
    const c = xy[Math.floor(xy.length / 2)];
    const s = inLandmark(c) ? -1 : siteOf(c, 3);
    if (s < 0) continue;
    pitches.push({ id: key, s, k: 'track', l: pack(simplify(geo, TOL_M)) });
    stats.tracks++;
    continue;
  }
  if (t.leisure === 'pitch' || t.leisure === 'playground' || t.leisure === 'track') {
    if (geo.length < 4) continue;
    const c = centre(xy);
    if (inLandmark(c)) {
      stats.skipLandmark++;
      continue;
    }
    const s = siteOf(c);
    if (s < 0) {
      stats.noSite++;
      continue;
    }
    const k = t.leisure;
    const rec = { id: key, s, k, r: pack(simplify(geo, TOL_M)) };
    if (t.sport) rec.sport = t.sport.split(';')[0].trim();
    if (t.surface) rec.surf = t.surface;
    pitches.push(rec);
    stats[k === 'pitch' ? 'pitches' : k === 'playground' ? 'play' : 'tracks']++;
  } else if (t.barrier === 'fence') {
    const mid = xy[Math.floor(xy.length / 2)];
    const c = xy.length === 2 ? [(xy[0][0] + xy[1][0]) / 2, (xy[0][1] + xy[1][1]) / 2] : mid;
    if (inLandmark(c)) {
      stats.skipLandmark++;
      continue;
    }
    const s = siteOf(c, 3);
    if (s < 0) {
      stats.noSite++;
      continue;
    }
    const th = tagHeight(t);
    fences.push({ id: key, s, h: Math.min(6, Math.max(0.8, th ? th.h : FENCE_H)), l: pack(simplify(geo, TOL_M)) });
    stats.fences++;
  } else if (t.building === 'roof') {
    if (geo.length < 4) continue;
    const c = centre(xy);
    if (inLandmark(c)) {
      stats.skipLandmark++;
      continue;
    }
    const s = siteOf(c);
    if (s < 0) continue;
    const th = tagHeight(t);
    roofs.push({ id: key, s, h: Math.min(8, Math.max(2.4, th ? th.h : 3.2)), r: pack(simplify(geo, TOL_M)) });
    stats.roofs++;
  }
}

const doc = {
  v: 1,
  source: 'OpenStreetMap contributors (ODbL), via Overpass',
  fetched: new Date().toISOString().slice(0, 10),
  osm_base: reply.osm_base ?? null,
  origin: ORIGIN,
  sites: sites.map(({ id, a, name, ed, lm, r }) => ({ id, a, name, ed, lm, r })),
  pitches,
  fences,
  roofs,
};
writeFileSync(OUT, JSON.stringify(doc));
console.log(`Wrote ${OUT}:`, JSON.stringify(stats), `osm_base ${doc.osm_base}`);
