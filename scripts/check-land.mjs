#!/usr/bin/env node
// How well the map's buildings, structures and ground match OpenStreetMap and
// the real heights, over the whole streamed map (the wide bbox). Measure
// only: it prints tables and never fails on the numbers. Node 22, no
// dependencies. The roads twin is scripts/check-osm.mjs (walk districts).
//
//   node scripts/check-land.mjs                (use the cached pull)
//   node scripts/check-land.mjs --fetch        (one Overpass request)
//   --source osmapi   with --fetch: spot heights only, from the OSM API
//                     (small boxes round the probes) when Overpass is down
//   --dem             also ask OpenTopoData for the full-resolution EU-DEM
//                     at each spot height (one request, cached)
//   --app <url>       also read heightAt in the running app (playwright-core
//                     from PLAYWRIGHT_CORE), e.g. http://localhost:5499/
//   --write <file>    also save the tables as Markdown
//   --city <id>       the city (default braga)
//
// Raw reply: <data dir>/.cache/land-check-raw.json.gz (gitignored).
//
// Zones, by distance from the projection origin: centre <= 1 km, ring
// 1-3 km, outskirts > 3 km (inside the wide bbox, the streamed tiles).
//
// Buildings, per zone:
//   OSM n, OSM ha     the OSM building=* outlines (ways and multipolygons)
//   drawn n           what the map draws: buildings.json + data/tiles (OSM),
//                     buildings-ms.json + data/tiles-ms (Microsoft), and
//                     the landmark outlines and parts (footprints.json)
//   covered           share of the OSM outlines (by area) the map draws:
//                     the OSM centroid lies in a drawn outline, or a drawn
//                     outline's centroid lies in the OSM outline
//   real h            share of the drawn OSM buildings whose height comes
//                     from an OSM height or building:levels tag
//   height sources    every drawn outline (OSM, MS, landmark) by floor area:
//                     real (OSM tag), OSM default, MS area class, landmark
//   new tag           drawn buildings whose OSM outline now has a height
//                     tag the map does not use (an edit after the fetch)
// Structures: OSM man_made, walls, towers and bridges the map has no
// layer for, by kind and zone.
// Terrain: the DEM grid, and spot heights (OSM ele tags) against the DEM
// grid the map reads (bilinear, as heightAt reads it before pads) and the
// drawn ground (--app).
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { CITY, WIDE_BBOX, ORIGIN, overpass, toXY, ringArea, tagHeight, dataPath, cachePath, dataRel } from './geo-lib.mjs';
import { createTerrain } from '../src/terrain.js';
import { passageTable } from './passage-measure.mjs';

const argv = process.argv.slice(2);
const flag = (k) => argv.includes('--' + k);
const arg = (k) => {
  const i = argv.indexOf('--' + k);
  const v = i >= 0 ? argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? null : v;
};

const RAW = cachePath('land-check-raw.json.gz');
const DEM_RAW = cachePath('land-check-dem.json');
const ZONES = [
  { id: 'centre', max: 1000 },
  { id: 'ring', max: 3000 },
  { id: 'outskirts', max: Infinity },
];
const zoneOf = ([x, y]) => ZONES.find((z) => Math.hypot(x, y) <= z.max).id;
const W = WIDE_BBOX;
const inWide = ([lat, lon]) => lat >= W.s && lat <= W.n && lon >= W.w && lon <= W.e;

// ---- the pull -----------------------------------------------------------
// One request: every building outline with geometry; the structures the map
// may lack; every node with an ele tag (spot heights).
const B = `${W.s},${W.w},${W.n},${W.e}`;
const QUERY = `[out:json][timeout:300];
(way["building"](${B});relation["building"]["type"="multipolygon"](${B}););
out body geom qt;
(
  nwr["man_made"~"^(tower|water_tower|mast|chimney|bridge|pier|silo|storage_tank|cross|obelisk|lighthouse|windmill|watermill|reservoir_covered|wastewater_plant|works|antenna|communications_tower)$"](${B});
  way["barrier"~"^(wall|city_wall|retaining_wall)$"](${B});
  nwr["historic"~"^(city_walls|castle|tower|fort|aqueduct|monument|memorial|wayside_cross|archaeological_site)$"](${B});
  nwr["tourism"="viewpoint"](${B});
  node["ele"](${B});
  way["waterway"="river"](${B});
);
out body geom qt;`;

async function osmApiSpots() {
  // spot heights only: the OSM API map call over a 600 m box round each probe
  const out = new Map();
  let date = null;
  for (const [name, [lat, lon]] of Object.entries(CITY.terrain?.probes || {})) {
    const d = 0.003;
    const url = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${lon - d * 1.3},${lat - d},${lon + d * 1.3},${lat + d}`;
    console.log(`OSM API (${name}): ${url}`);
    const r = await fetch(url, { headers: { 'User-Agent': CITY.userAgent }, signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`OSM API HTTP ${r.status}`);
    date = new Date(r.headers.get('date') || Date.now()).toISOString().replace(/\.\d+Z$/, 'Z');
    for (const e of (await r.json()).elements) if (e.type === 'node' && e.tags?.ele) out.set(e.id, e);
  }
  return { elements: [...out.values()], osm_base: date, source: 'osmapi' };
}

async function pull() {
  if (!flag('fetch') && existsSync(RAW)) {
    console.log(`using cached ${dataRel('.cache/land-check-raw.json.gz')}`);
    return JSON.parse(gunzipSync(readFileSync(RAW)).toString('utf8'));
  }
  let reply;
  if (arg('source') === 'osmapi') reply = await osmApiSpots();
  else reply = { ...(await overpass(QUERY, { label: 'check-land', rounds: 1, tries: 3, full: true })), source: 'overpass' };
  mkdirSync(dirname(RAW), { recursive: true });
  writeFileSync(RAW, gzipSync(JSON.stringify(reply)));
  return reply;
}

// ---- geometry -----------------------------------------------------------
function pointIn([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const centreOf = (xy) => {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, n = xy.length; i < n; i++) {
    const [x0, y0] = xy[i];
    const [x1, y1] = xy[(i + 1) % n];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-9) return xy[0];
  return [cx / (3 * a), cy / (3 * a)];
};
// A point inside the outline (the centroid of a U or a ring lies outside):
// the middle of the widest inside run of the scanline through the centroid.
function insidePoint(xy) {
  const c = centreOf(xy);
  if (pointIn(c, xy)) return c;
  const y = c[1];
  const xs = [];
  for (let i = 0, n = xy.length; i < n; i++) {
    const [x0, y0] = xy[i];
    const [x1, y1] = xy[(i + 1) % n];
    if (y0 > y !== y1 > y) xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
  }
  xs.sort((a, b) => a - b);
  let best = null;
  for (let i = 0; i + 1 < xs.length; i += 2) if (!best || xs[i + 1] - xs[i] > best[1] - best[0]) best = [xs[i], xs[i + 1]];
  return best ? [(best[0] + best[1]) / 2, y] : c;
}
const areaXY = (xy) => {
  let a = 0;
  for (let i = 0, n = xy.length; i < n; i++) a += xy[i][0] * xy[(i + 1) % n][1] - xy[(i + 1) % n][0] * xy[i][1];
  return Math.abs(a) / 2;
};

function joinRings(ways) {
  const rings = [];
  const open = ways.map((w) => w.slice());
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (open.length) {
    let cur = open.shift();
    let guard = 0;
    while (!eq(cur[0], cur.at(-1)) && guard++ < 1000) {
      const end = cur.at(-1);
      const k = open.findIndex((o) => eq(o[0], end) || eq(o.at(-1), end));
      if (k < 0) break;
      const nxt = open.splice(k, 1)[0];
      cur = cur.concat(eq(nxt[0], end) ? nxt.slice(1) : nxt.reverse().slice(1));
    }
    if (cur.length >= 4) rings.push(cur);
  }
  return rings;
}
function ringsOf(el) {
  if (el.type === 'way') return el.geometry?.length >= 4 ? [el.geometry.map((g) => [g.lat, g.lon])] : [];
  if (el.type !== 'relation') return [];
  return joinRings((el.members || []).filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry?.length >= 2).map((m) => m.geometry.map((g) => [g.lat, g.lon])));
}
const lineLen = (geom) => {
  let s = 0;
  for (let i = 1; i < geom.length; i++) {
    const a = toXY([geom[i - 1].lat, geom[i - 1].lon]);
    const b = toXY([geom[i].lat, geom[i].lon]);
    s += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return s;
};

// Spatial grid of polygons (metres)
const CELL = 40;
function polyGrid(polys) {
  const g = new Map();
  polys.forEach((p, idx) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of p.xy) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++)
      for (let gy = Math.floor(y0 / CELL); gy <= Math.floor(y1 / CELL); gy++) {
        const k = gx * 1000003 + gy;
        if (!g.has(k)) g.set(k, []);
        g.get(k).push(idx);
      }
  });
  return (x, y) => g.get(Math.floor(x / CELL) * 1000003 + Math.floor(y / CELL)) || [];
}

// ---- what the map draws -------------------------------------------------
function decodeTile(t) {
  // [h * 10, kind, x0, y0, dx, dy, ...] in 1e-5 degrees from t.o = [lat, lon]
  return t.b.map((b) => {
    const pts = [];
    let x = 0, y = 0;
    for (let i = 2; i + 1 < b.length; i += 2) {
      x += b[i];
      y += b[i + 1];
      pts.push([(t.o[0] + y) / 1e5, (t.o[1] + x) / 1e5]);
    }
    return { p: pts, h: b[0] / 10 };
  });
}
function drawn() {
  const out = [];
  const add = (src, list) => {
    for (const b of list) {
      if (!b.p || b.p.length < 3) continue;
      const xy = b.p.map(toXY);
      out.push({ src, h: b.h, xy, c: insidePoint(xy), area: areaXY(xy) });
    }
  };
  add('osm', JSON.parse(readFileSync(dataPath('buildings.json'), 'utf8')).buildings);
  if (existsSync(dataPath('buildings-ms.json'))) add('ms', JSON.parse(readFileSync(dataPath('buildings-ms.json'), 'utf8')).buildings);
  for (const [dir, src] of [['tiles', 'osm'], ['tiles-ms', 'ms']]) {
    if (!existsSync(dataPath(dir))) continue;
    for (const f of readdirSync(dataPath(dir))) if (/^\d+_\d+\.json$/.test(f)) add(src, decodeTile(JSON.parse(readFileSync(dataPath(dir, f), 'utf8'))));
  }
  const fp = JSON.parse(readFileSync(dataPath('footprints.json'), 'utf8'));
  for (const v of Object.values(fp)) {
    const list = [];
    if (v.outline) list.push({ p: v.outline, h: v.height_m ?? null });
    for (const part of v.parts || []) if (part.pts) list.push({ p: part.pts, h: part.h ?? null });
    add('landmark', list);
  }
  return out;
}

// ---- buildings table ----------------------------------------------------
function buildingTable(elements, map) {
  const look = polyGrid(map);
  const z = Object.fromEntries(ZONES.map((q) => [q.id, { osmN: 0, osmA: 0, covA: 0, covN: 0, missN: 0, missA: 0, real: 0, newTag: 0, def: 0, matched: 0, drawn: { osm: 0, ms: 0, landmark: 0 }, drawnA: { osm: 0, ms: 0, landmark: 0 }, missBig: [] }]));
  z.all = null;
  const matchedDrawn = new Set();
  for (const el of elements) {
    if (!el.tags?.building || (el.type !== 'way' && el.type !== 'relation')) continue;
    const th = tagHeight(el.tags);
    for (const ring of ringsOf(el)) {
      const xy = ring.map(toXY);
      const c = insidePoint(xy);
      if (!inWide(ring[0])) continue;
      const area = Math.abs(ringArea(ring));
      const row = z[zoneOf(c)];
      row.osmN++;
      row.osmA += area;
      let hit = null;
      for (const i of look(c[0], c[1])) if (pointIn(c, map[i].xy)) { hit = i; break; }
      if (hit == null) {
        // a drawn outline whose centroid lies in this OSM outline
        for (const i of look(c[0], c[1])) if (pointIn(map[i].c, xy)) { hit = i; break; }
      }
      if (hit == null) {
        row.missN++;
        row.missA += area;
        if (area >= 200) row.missBig.push({ id: `${el.type[0]}${el.id}`, area: Math.round(area), at: ring[0] });
        continue;
      }
      row.covN++;
      row.covA += area;
      const d = map[hit];
      if (d.src !== 'osm' || matchedDrawn.has(hit)) continue;
      matchedDrawn.add(hit);
      row.matched++;
      if (th && Math.abs(th.h - d.h) <= 0.6) {
        row.real++;
        d.realH = true;
      }
      else if (th) row.newTag++;
      else row.def++;
    }
  }
  for (const d of map) {
    const row = z[zoneOf(d.c)];
    if (!row) continue;
    row.drawn[d.src]++;
    row.drawnA[d.src] += d.area;
  }
  const all = { osmN: 0, osmA: 0, covA: 0, covN: 0, missN: 0, missA: 0, real: 0, newTag: 0, def: 0, matched: 0, drawn: { osm: 0, ms: 0, landmark: 0 }, drawnA: { osm: 0, ms: 0, landmark: 0 }, missBig: [] };
  for (const q of ZONES) {
    const r = z[q.id];
    for (const k of ['osmN', 'osmA', 'covA', 'covN', 'missN', 'missA', 'real', 'newTag', 'def', 'matched']) all[k] += r[k];
    for (const k of ['osm', 'ms', 'landmark']) {
      all.drawn[k] += r.drawn[k];
      all.drawnA[k] += r.drawnA[k];
    }
    all.missBig.push(...r.missBig);
  }
  z.all = all;
  // where each drawn outline's height comes from, by floor area: an OSM
  // height or levels tag (real), an OSM outline without one (the kind
  // default), a Microsoft outline (area class and OSM neighbours, never
  // measured), a landmark outline or part (modelled from sourced dimensions)
  for (const k of [...ZONES.map((q) => q.id), 'all']) z[k].hsrc = { tag: 0, osmDefault: 0, ms: 0, landmark: 0 };
  for (const d of map) {
    const cls = d.src === 'osm' ? (d.realH ? 'tag' : 'osmDefault') : d.src;
    for (const k of [zoneOf(d.c), 'all']) z[k].hsrc[cls] += d.area;
  }
  return z;
}

// ---- structures ---------------------------------------------------------
function structureKind(t) {
  if (t.barrier === 'city_wall' || t.historic === 'city_walls') return 'city wall';
  if (t.barrier === 'wall') return 'wall';
  if (t.barrier === 'retaining_wall') return 'retaining wall';
  if (t.man_made) return `man_made=${t.man_made}`;
  if (t.historic) return `historic=${t.historic}`;
  if (t.tourism === 'viewpoint') return 'viewpoint';
  return null;
}
// the OSM ids the map's structure layers draw: structures.json (masts,
// chimneys, towers, tanks, memorials), churches.json (wayside crosses), and
// the walls of walls.json (its scope: the core bbox; a wall way with its first
// point there counts as drawn: fetch-walls keeps every one outside a landmark)
function drawnStructures() {
  const ids = new Set();
  const read = (f) => (existsSync(dataPath(f)) ? JSON.parse(readFileSync(dataPath(f), 'utf8')) : null);
  const st = read('structures.json');
  for (const it of st?.items || []) ids.add(it[5]);
  const ch = read('churches.json');
  for (const w of ch?.wayside || []) ids.add(w.id);
  const walls = read('walls.json');
  const core = walls?.bbox ?? null;
  return { ids, core };
}
function structureTable(elements, map) {
  const look = polyGrid(map);
  const rows = new Map();
  const { ids, core } = drawnStructures();
  const inCore = ([lat, lon]) => !!core && lat >= core.s && lat <= core.n && lon >= core.w && lon <= core.e;
  for (const el of elements) {
    if (el.tags?.building) continue;
    const k = structureKind(el.tags || {});
    if (!k) continue;
    let at, len = 0;
    if (el.type === 'node') at = [el.lat, el.lon];
    else if (el.geometry?.length) {
      at = [el.geometry[0].lat, el.geometry[0].lon];
      len = lineLen(el.geometry);
    } else if (el.bounds) at = [(el.bounds.minlat + el.bounds.maxlat) / 2, (el.bounds.minlon + el.bounds.maxlon) / 2];
    else continue;
    if (!inWide(at)) continue;
    const xy = toXY(at);
    const r = rows.get(k) || { kind: k, n: 0, m: 0, inDrawn: 0, layer: 0, zones: { centre: 0, ring: 0, outskirts: 0 } };
    r.n++;
    r.m += len;
    r.zones[zoneOf(xy)]++;
    if (look(xy[0], xy[1]).some((i) => pointIn(xy, map[i].xy))) r.inDrawn++;
    if (ids.has(el.type[0] + el.id) || (/wall/.test(k) && el.type === 'way' && inCore(at))) r.layer++;
    rows.set(k, r);
  }
  return [...rows.values()].sort((a, b) => b.n - a.n);
}

// ---- terrain ------------------------------------------------------------
function terrainInfo() {
  const t = JSON.parse(readFileSync(dataPath('terrain.json'), 'utf8'));
  const lat0 = ORIGIN.lat;
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111320;
  const toMetres = (lat, lon) => ({ x: (lon - ORIGIN.lon) * kx, z: -(lat - lat0) * 110574 });
  const terr = createTerrain(t, toMetres, 1, {});
  const dem = (lat, lon) => {
    const m = toMetres(lat, lon);
    return terr.rawMetres(m.x, m.z);
  };
  const dLat = t.spacing_deg.lat * 110574;
  const dLon = t.spacing_deg.lon * kx;
  return { t, dem, dLat, dLon };
}

const NAMED = [
  // label, name regex, near [lat, lon] within m
  ['Bom Jesus (church square)', /bom jesus/i, [41.5547, -8.3773], 400],
  ['Sameiro', /sameiro/i, [41.5419, -8.3695], 500],
  ['Sé de Braga', /^s[ée]\b|catedral|sé de braga/i, [41.5499, -8.4273], 300],
  ['Praça da República', /república|republica/i, [41.5514, -8.4227], 300],
];
function spotTable(elements, info) {
  const spots = [];
  for (const el of elements) {
    if (el.type !== 'node' || el.tags?.ele == null) continue;
    const ele = parseFloat(String(el.tags.ele).replace(',', '.'));
    if (!Number.isFinite(ele) || ele < -50 || ele > 3000) continue;
    if (!inWide([el.lat, el.lon])) continue;
    const name = el.tags.name || el.tags.ref || '';
    const kind = el.tags.natural || el.tags.man_made || el.tags.amenity || el.tags.place || el.tags.tourism || el.tags.historic || Object.keys(el.tags).filter((k) => k !== 'ele' && k !== 'name')[0] || '';
    const map = info.dem(el.lat, el.lon);
    spots.push({ id: `n${el.id}`, name, kind, lat: el.lat, lon: el.lon, ele, map, d: map - ele, zone: zoneOf(toXY([el.lat, el.lon])) });
  }
  return spots;
}

// ---- run ----------------------------------------------------------------
const reply = await pull();
const elements = reply.elements || [];
const info = terrainInfo();
const spots = spotTable(elements, info);
const fmt = (v, d = 0) => (v == null || !Number.isFinite(v) ? '-' : v.toFixed(d));
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)} %` : '-');

let bTable = null, sTable = [];
const hasBuildings = elements.some((e) => e.tags?.building);
if (hasBuildings) {
  const map = drawn();
  bTable = buildingTable(elements, map);
  sTable = structureTable(elements, map);
}

// optional: full-resolution EU-DEM at the spots (one request, <= 100 points)
let demFull = null;
if (flag('dem') && spots.length) {
  if (existsSync(DEM_RAW) && !flag('fetch')) demFull = JSON.parse(readFileSync(DEM_RAW, 'utf8'));
  else {
    const pick = spots.slice(0, 100);
    const url = `https://api.opentopodata.org/v1/eudem25m?locations=${pick.map((s) => `${s.lat.toFixed(6)},${s.lon.toFixed(6)}`).join('|')}`;
    console.log('OpenTopoData eudem25m: 1 request');
    const r = await fetch(url, { headers: { 'User-Agent': CITY.userAgent }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) console.warn(`OpenTopoData HTTP ${r.status}`);
    else {
      const j = await r.json();
      demFull = Object.fromEntries(pick.map((s, i) => [s.id, j.results[i]?.elevation ?? null]));
      writeFileSync(DEM_RAW, JSON.stringify(demFull));
    }
  }
  if (demFull) for (const s of spots) s.full = demFull[s.id] ?? null;
}

// optional: the drawn ground in the running app
if (arg('app') && spots.length) {
  const pw = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
  const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(arg('app') + '?intro=0#time=day&weather=clear&live=0', { waitUntil: 'load' });
  // ready: the landmark pads are in the ground heightAt reads
  await page.waitForFunction(() => window.__braga?.ready === true, null, { timeout: 240000 });
  const got = await page.evaluate((pts) => {
    const b = window.__braga;
    const datum = b.projection?.datum ?? null;
    return { datum, h: pts.map(([lat, lon]) => {
      const p = b.project(lat, lon);
      return b.heightAt(p.x, p.z);
    }) };
  }, spots.map((s) => [s.lat, s.lon]));
  await browser.close();
  const datum = got.datum ?? info.dem(ORIGIN.lat, ORIGIN.lon);
  spots.forEach((s, i) => (s.app = got.h[i] * 4 + datum));
}

const lines = [];
const say = (s = '') => lines.push(s);
say(`city ${CITY.id}; wide bbox ${B}; pull ${reply.source} osm_base ${reply.osm_base ?? '-'}; ${elements.length} elements`);
say();
if (bTable) {
  say('## Buildings');
  say();
  say('| zone | OSM n | OSM ha | drawn OSM n | drawn MS n | drawn landmark parts | drawn ha (OSM / MS) | covered (area) | OSM not drawn n (ha) | real h | default h | new tag |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const k of [...ZONES.map((q) => q.id), 'all']) {
    const r = bTable[k];
    const cells = [k, r.osmN, fmt(r.osmA / 1e4, 1), r.drawn.osm, r.drawn.ms, r.drawn.landmark, `${fmt(r.drawnA.osm / 1e4, 1)} / ${fmt(r.drawnA.ms / 1e4, 1)}`, pct(r.covA, r.osmA), `${r.missN} (${fmt(r.missA / 1e4, 1)})`, pct(r.real, r.matched), pct(r.def, r.matched), r.newTag];
    say(`| ${(k === 'all' ? cells.map((c) => `**${c}**`) : cells).join(' | ')} |`);
  }
  say();
  say('Height sources of every drawn outline, share of drawn floor area (real = an OSM height or building:levels tag):');
  say();
  say('| zone | drawn ha | real (OSM tag) | OSM default | Microsoft (area class) | landmark (modelled) |');
  say('| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const k of [...ZONES.map((q) => q.id), 'all']) {
    const h = bTable[k].hsrc;
    const tot = h.tag + h.osmDefault + h.ms + h.landmark;
    const cells = [k, fmt(tot / 1e4, 1), pct(h.tag, tot), pct(h.osmDefault, tot), pct(h.ms, tot), pct(h.landmark, tot)];
    say(`| ${(k === 'all' ? cells.map((c) => `**${c}**`) : cells).join(' | ')} |`);
  }
  say();
  const big = bTable.all.missBig.sort((a, b) => b.area - a.area).slice(0, 15);
  if (big.length) {
    say('Largest OSM buildings the map does not draw:');
    say();
    for (const m of big) say(`- ${m.id}: ${m.area} m² at ${m.at[0].toFixed(5)}, ${m.at[1].toFixed(5)}`);
    say();
  }
  say('## Structures (OSM objects outside the building layers)');
  say();
  say('drawn by a layer: structures.json (masts, chimneys, towers, tanks, memorials), churches.json (wayside), walls.json (walls in the core bbox); the rest has no layer.');
  say();
  say('| kind | n | length m | centre | ring | outskirts | inside a drawn outline | drawn by a layer |');
  say('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of sTable) say(`| ${r.kind} | ${r.n} | ${fmt(r.m)} | ${r.zones.centre} | ${r.zones.ring} | ${r.zones.outskirts} | ${r.inDrawn} | ${r.layer} |`);
  say();
  const pTable = passageTable();
  if (pTable) {
    say('## Passages (passages.json, cut at render time by src/passages.js)');
    say();
    say(`- OSM tunnel=building_passage ways (outside landmarks): ${pTable.ways}; cut through a drawn building: ${pTable.cutWays} (${pTable.openings} wall openings, ${pTable.vaults} vaults, ${pTable.buildings} buildings); no drawn building on them: ${pTable.ways - pTable.cutWays}`);
    say(`- raised buildings (min_level, min_height): ${pTable.raised}; drawn from their raised floor: ${pTable.raisedDrawn}`);
    say(`- gates and arches: ${pTable.gates || 'none'}`);
    say();
  }
  if (existsSync(dataPath('walls.json'))) {
    // the walls the map draws (scripts/fetch-walls.mjs, core bbox only)
    const wj = JSON.parse(readFileSync(dataPath('walls.json'), 'utf8'));
    const o6 = [Math.round(wj.origin.lat * 1e6), Math.round(wj.origin.lon * 1e6)];
    let m = 0;
    for (const rec of wj.walls) {
      let x = 0, y = 0, prev = null;
      for (let i = 3; i + 1 < rec.length; i += 2) {
        x += rec[i];
        y += rec[i + 1];
        const p = toXY([(o6[0] + y) / 1e6, (o6[1] + x) / 1e6]);
        if (prev) m += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
        prev = p;
      }
    }
    say(`Drawn walls (walls.json, core bbox): ${wj.walls.length} runs, ${fmt(m / 1000, 1)} km (OSM osm_base ${wj.osm_base ?? '-'})`);
    say();
  }
}
say('## Terrain');
say();
say(`- DEM: ${info.t.source}; grid ${info.t.cols} x ${info.t.rows}, spacing ${fmt(info.dLat)} m (lat) x ${fmt(info.dLon)} m (lon); range ${info.t.min_m}..${info.t.max_m} m`);
say(`- the map reads it bilinearly (heightAt before pads); the drawn mesh adds 4 lines per DEM cell in the core`);
say();
if (spots.length) {
  const named = NAMED.map(([label, re, at, r]) => {
    const near = spots.filter((s) => Math.hypot(...toXY([s.lat, s.lon]).map((v, i) => v - toXY(at)[i])) <= r);
    const s = near.find((q) => re.test(q.name)) || near.sort((a, b) => Math.abs(b.ele) - Math.abs(a.ele))[0];
    return s ? { label, s } : { label, s: null };
  });
  const hasFull = spots.some((s) => s.full != null);
  const hasApp = spots.some((s) => s.app != null);
  const head = ['spot', 'OSM node', 'kind', 'zone', 'OSM ele m', 'map DEM m', 'map - OSM m'];
  if (hasFull) head.push('EU-DEM 25 m', '25 m - OSM');
  if (hasApp) head.push('app heightAt m', 'app - OSM');
  const row = (label, s) => {
    const c = [label, s.id, s.kind, s.zone, fmt(s.ele, 1), fmt(s.map, 1), fmt(s.d, 1)];
    if (hasFull) c.push(fmt(s.full, 1), s.full == null ? '-' : fmt(s.full - s.ele, 1));
    if (hasApp) c.push(fmt(s.app, 1), s.app == null ? '-' : fmt(s.app - s.ele, 1));
    return `| ${c.join(' | ')} |`;
  };
  say(`| ${head.join(' | ')} |`);
  say(`| ${head.map((_, i) => (i < 4 ? '---' : '---:')).join(' | ')} |`);
  for (const { label, s } of named) if (s) say(row(label, s));
  say();
  say(`All ${spots.length} OSM spot heights in the wide bbox:`);
  say();
  say(`| ${head.join(' | ')} |`);
  say(`| ${head.map((_, i) => (i < 4 ? '---' : '---:')).join(' | ')} |`);
  for (const s of spots.slice().sort((a, b) => Math.abs(b.d) - Math.abs(a.d))) say(row(s.name || '-', s));
  say();
  const stat = (key) => {
    const v = spots.filter((s) => s[key] != null).map((s) => s[key] - s.ele);
    if (!v.length) return null;
    const abs = v.map(Math.abs).sort((a, b) => a - b);
    return { n: v.length, mean: v.reduce((a, b) => a + b, 0) / v.length, mae: abs.reduce((a, b) => a + b, 0) / v.length, p90: abs[Math.floor(0.9 * (abs.length - 1))], max: abs.at(-1), over5: abs.filter((x) => x > 5).length };
  };
  for (const [key, label] of [['map', 'map DEM'], ['full', 'EU-DEM 25 m'], ['app', 'app heightAt']]) {
    const s = stat(key);
    if (s) say(`- ${label} - OSM ele: n ${s.n}, mean ${fmt(s.mean, 1)} m, mean abs ${fmt(s.mae, 1)} m, p90 abs ${fmt(s.p90, 1)} m, max abs ${fmt(s.max, 1)} m, ${s.over5} over 5 m`);
  }
  say();
}
console.log(lines.join('\n'));

const out = arg('write');
if (out) {
  const file = resolve(out);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, [`# Land baseline, ${new Date().toISOString().slice(0, 10)}`, '', 'Written by `node scripts/check-land.mjs --write <file>`.', '', ...lines].join('\n'));
  console.log(`wrote ${out}`);
}
