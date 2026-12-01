// Fetch every OSM building footprint in the city's core bbox and write <data dir>/buildings.json.
// Node 22, no dependencies. Run after fetch-footprints.mjs (it reads <data dir>/footprints.json
// to exclude the landmark objects). Run: node scripts/fetch-buildings.mjs [--city <id>] [--dry-run]
// (default city: braga; see cities/<id>.json)
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { CITY, BBOX, ORIGIN, overpass, wait, simplifyRing, ringArea, centroid, toXY, r5, tagHeight, dataPath, cachePath, dataRel, readReply } from './geo-lib.mjs';
import { stableSeeds } from './stable-order.mjs';
import { idShapes } from './ms-gates.mjs';
import { osmExtras, HIST_M } from '../src/facades.js';
import { schoolHeight, schoolLevel, SCHOOL_OVERRIDES } from './school-heights.mjs';

const OUT = dataPath('buildings.json');
const FOOT = dataPath('footprints.json');
const CACHE_DIR = cachePath();
const GRID = 3;
const TOL_M = 1;
const MAX_BYTES = 8 * 1024 * 1024;
const CENTRAL_R_M = 2000;
const SMALL_M2 = 25;

if (process.argv.includes('--dry-run')) {
  console.log(`city ${CITY.id}; data dir ${dataRel()}`);
  console.log('bbox', BBOX, 'origin', ORIGIN, `grid ${GRID}x${GRID}`);
  console.log(`out ${dataRel('buildings.json')}; footprints ${dataRel('footprints.json')}; cache ${dataRel('.cache')}/buildings-r<i>c<j>.json`);
  process.exit(0);
}

// ---- 1. Download a 3x3 grid of tiles (cached, so a re-run does not hit Overpass) ----
// --from-land: take the buildings from the audit cache (land-check-raw.json.gz)
// instead of the nine tile files. The elements keep the order of that file; the
// cache is read and never written (docs/specs/osm-buildings-v1.md, S3).
const FROM_LAND = process.argv.includes('--from-land');
const inBbox = (g) => g.lat >= BBOX.s && g.lat <= BBOX.n && g.lon >= BBOX.w && g.lon <= BBOX.e;
if (!FROM_LAND) mkdirSync(CACHE_DIR, { recursive: true });
const tiles = [];
for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
  const s = BBOX.s + ((BBOX.n - BBOX.s) * i) / GRID, n = BBOX.s + ((BBOX.n - BBOX.s) * (i + 1)) / GRID;
  const w = BBOX.w + ((BBOX.e - BBOX.w) * j) / GRID, e = BBOX.w + ((BBOX.e - BBOX.w) * (j + 1)) / GRID;
  tiles.push({ name: `r${i}c${j}`, b: [s, w, n, e].map(v => v.toFixed(5)).join(',') });
}

const byKey = new Map(); // "w123" / "r456" -> element (dedup across tile borders)
if (FROM_LAND) {
  const landFile = cachePath('land-check-raw.json.gz');
  if (!existsSync(landFile)) throw new Error(`--from-land: no ${dataRel('.cache', 'land-check-raw.json.gz')} (node scripts/check-land.mjs --fetch)`);
  const { elements } = readReply(JSON.parse(gunzipSync(readFileSync(landFile))));
  for (const el of elements) {
    if (!el.tags?.building || (el.type !== 'way' && el.type !== 'relation')) continue;
    if (el.type === 'relation' && el.tags.type !== 'multipolygon') continue;
    const pts = el.type === 'way' ? el.geometry || [] : (el.members || []).flatMap((m) => m.geometry || []);
    if (pts.some(inBbox)) byKey.set(el.type[0] + el.id, el);
  }
  console.log(`--from-land: ${byKey.size} buildings from ${dataRel('.cache', 'land-check-raw.json.gz')}`);
}
for (const t of FROM_LAND ? [] : tiles) {
  const file = join(CACHE_DIR, `buildings-${t.name}.json`);
  let els;
  if (existsSync(file)) {
    els = JSON.parse(readFileSync(file, 'utf8'));
  } else {
    const q = `[out:json][timeout:180];(way["building"](${t.b});relation["building"]["type"="multipolygon"](${t.b}););out geom;`;
    els = await overpass(q, { label: t.name, allowEmpty: true });
    writeFileSync(file, JSON.stringify(els));
    await wait(2000);
  }
  for (const el of els) byKey.set(el.type[0] + el.id, el);
  console.log(`tile ${t.name}: ${els.length} elements (total unique ${byKey.size})`);
}

// ---- 2. Landmark exclusion list ----
// An id in a landmark `osm_ids` is dropped per ring: a ring whose centroid lies in
// a landmark shape (outline or closed part) is the landmark's; another ring of
// the same OSM element is drawn. An id of a landmark with no shape is dropped
// whole (docs/specs/osm-buildings-v1.md, S3).
let landmarkIds = new Map(); // id -> xy[][] | null
const excludeOutlines = [];
if (existsSync(FOOT)) {
  const fp = JSON.parse(readFileSync(FOOT, 'utf8'));
  landmarkIds = idShapes(fp, toXY);
  for (const v of Object.values(fp)) {
    if (v.exclude_outline) excludeOutlines.push(v.outline.map(toXY));
  }
} else {
  console.warn(`WARNING: ${dataRel('footprints.json')} missing; landmarks are NOT excluded. Run fetch-footprints.mjs first.`);
}

function pointInPoly([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---- 3. Geometry: ways are rings; multipolygons keep outer rings, and their
// inner rings (courtyards) as b.in (innersOf) ----
function joinRings(ways) {
  const rings = [];
  const open = ways.map(w => w.slice());
  while (open.length) {
    let cur = open.shift();
    let guard = 0;
    while ((cur[0][0] !== cur.at(-1)[0] || cur[0][1] !== cur.at(-1)[1]) && guard++ < 1000) {
      const end = cur.at(-1);
      const k = open.findIndex(o => (o[0][0] === end[0] && o[0][1] === end[1]) || (o.at(-1)[0] === end[0] && o.at(-1)[1] === end[1]));
      if (k < 0) break;
      const nxt = open.splice(k, 1)[0];
      cur = cur.concat(nxt[0][0] === end[0] && nxt[0][1] === end[1] ? nxt.slice(1) : nxt.reverse().slice(1));
    }
    if (cur.length >= 4) rings.push(cur);
  }
  return rings;
}

function ringsOf(el) {
  if (el.type === 'way') return el.geometry && el.geometry.length >= 4 ? [el.geometry.map(g => [g.lat, g.lon])] : [];
  const outers = (el.members || []).filter(m => m.type === 'way' && m.role !== 'inner' && m.geometry?.length >= 2)
    .map(m => m.geometry.map(g => [g.lat, g.lon]));
  return joinRings(outers);
}
// the courtyards of one outer ring: the inner rings whose first point lies
// in it, simplified like the outer ring; rings under 20 m2 are left out (a
// light well the roof covers)
const COURT_MIN_M2 = 20;
function innersOf(el, ring) {
  if (el.type !== 'relation') return [];
  const ins = joinRings((el.members || []).filter(m => m.type === 'way' && m.role === 'inner' && m.geometry?.length >= 2).map(m => m.geometry.map(g => [g.lat, g.lon])));
  const outer = ring.map(toXY);
  const out = [];
  for (const r of ins) {
    if (Math.abs(ringArea(r)) < COURT_MIN_M2 || !pointInPoly(toXY(r[0]), outer)) continue;
    const simp = simplifyRing(r, TOL_M).map(([a, b]) => [r5(a), r5(b)]);
    const pts = simp.filter((p, i) => i === 0 || p[0] !== simp[i - 1][0] || p[1] !== simp[i - 1][1]);
    if (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
    if (pts.length >= 3) out.push(pts);
  }
  return out;
}

const HOUSE = new Set(['house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'residential', 'farm', 'yes', 'cabin', 'static_caravan']);
const SMALL = new Set(['garage', 'garages', 'shed', 'hut', 'carport', 'roof', 'kiosk', 'toilets', 'greenhouse']);
// civic: museums, theatres, libraries, town halls, convents (src/facades.js
// STYLE.CIVIC: stone base, tall ground floor, large windows); tower: bell
// and clock towers (belfry, pyramid roof, cross); roof: a canopy on posts
// (petrol stations, markets); church: STYLE.CHURCH (gable, door, rose window,
// arched windows, bell-cote or tower)
const KIND = {
  residential: ['house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'residential', 'apartments', 'dormitory', 'farm', 'cabin', 'static_caravan'],
  commercial: ['commercial', 'retail', 'office', 'supermarket', 'hotel', 'kiosk', 'mall'],
  industrial: ['industrial', 'warehouse', 'factory', 'manufacture', 'hangar', 'storage_tank', 'service', 'barn', 'farm_auxiliary'],
  church: ['church', 'chapel', 'cathedral', 'basilica', 'religious', 'mosque', 'temple', 'shrine', 'synagogue'],
  civic: ['museum', 'townhall', 'library', 'theatre', 'monastery', 'convent', 'palace'],
  tower: ['bell_tower', 'campanile'],
  roof: ['roof'],
  public: ['public', 'civic', 'government', 'school', 'university', 'college', 'hospital', 'kindergarten', 'train_station', 'transportation', 'stadium', 'sports_hall', 'sports_centre', 'fire_station'],
};
const kindMap = new Map();
for (const [k, list] of Object.entries(KIND)) for (const v of list) kindMap.set(v, k);
const CIVIC_TOURISM = new Set(['museum', 'gallery']);
const CIVIC_AMENITY = new Set(['theatre', 'arts_centre', 'cinema', 'library', 'townhall']);
// building values a museum or theatre point inside does not make civic
const TRADE = new Set(['commercial', 'retail', 'supermarket', 'mall', 'warehouse', 'industrial']);
// the kind from the building value, then from what the building is used for
function kindOf(tags, bval) {
  const tt = tags['tower:type'];
  if ((tags.man_made === 'tower' && (tt === 'bell_tower' || tt === 'clock')) || tags.man_made === 'campanile') return 'tower';
  const k = kindMap.get(bval);
  // a mosque or a temple: no cross, no bell-cote; a civic front
  if ((k === 'church' || tags.amenity === 'place_of_worship') && tags.religion && tags.religion !== 'christian') return 'civic';
  if (k === 'church' || k === 'tower') return k;
  if (tags.amenity === 'place_of_worship' && (!k || k === 'public')) return 'church';
  if (CIVIC_TOURISM.has(tags.tourism) || CIVIC_AMENITY.has(tags.amenity)) return 'civic';
  return k || 'other';
}
// a church or chapel without a height tag: by its floor area (a wayside
// chapel of 20 m2 is not 12 m high; a parish church about 12-14 m)
const churchHeight = (m2) => (m2 < 60 ? 5.5 : m2 < 150 ? 7 : m2 < 350 ? 9.5 : m2 < 900 ? 12 : 14);
const CHURCH_MAX_M2 = 2500; // a bigger "church" outline is a convent block: civic
const CIVIC_H = 10; // m, a civic building without a height tag (src/facades.js: 4.8 m ground floor)

// ---- 2c. Churches, museums, towers, wayside props (scripts/fetch-churches.mjs)
const CHURCHES = dataPath('churches.json');
let churchDoc = { towers: [], civic: [], wayside: [] };
if (existsSync(CHURCHES)) churchDoc = JSON.parse(readFileSync(CHURCHES, 'utf8'));
else console.warn(`${dataRel('churches.json')} missing: no tower parts, civic points or wayside props (run fetch-churches.mjs first)`);
// churches whose front and tower a monument model draws (cities/<id>.json
// monuments[].front_of): b.tw = 2, no generic front, bell-cote or cross
const frontModelled = new Set((CITY.monuments || []).map((m) => m.front_of).filter(Boolean));
const waysideWays = new Set(churchDoc.wayside.filter((w) => w.way).map((w) => w.id));
const civicPts = churchDoc.civic.map((c) => ({ ...c, xy: toXY(c.ll) }));

// ---- 2b. School sites (scripts/fetch-schools.mjs): a building inside one is
// kind 'school' and, without a height tag, takes the school default height
// (scripts/school-heights.mjs); a building=roof there is the covered yard
// src/schools.js draws on posts, so it is left out here.
const SCHOOLS = dataPath('schools.json');
const schoolSites = [];
if (existsSync(SCHOOLS)) {
  for (const s of JSON.parse(readFileSync(SCHOOLS, 'utf8')).sites || []) {
    const xy = s.r.map(toXY);
    let a = 0;
    for (let i = 0; i < xy.length; i++) a += xy[i][0] * xy[(i + 1) % xy.length][1] - xy[(i + 1) % xy.length][0] * xy[i][1];
    schoolSites.push({ xy, ed: s.ed, area: Math.abs(a / 2) });
  }
  schoolSites.sort((p, q) => p.area - q.area); // the smallest site that holds a building
} else {
  console.warn(`${dataRel('schools.json')} missing: no school kind (run fetch-schools.mjs first)`);
}
// a school building value outside a site: its school level for the default
// height ('name': from the name, scripts/school-heights.mjs schoolLevel)
const SCHOOL_BVAL = { school: 'name', kindergarten: 'kg', college: 'higher', university: 'higher' };
const siteOf = (cxy) => schoolSites.find((s) => pointInPoly(cxy, s.xy)) || null;

const R_CENTRE = CENTRAL_R_M;
let all = [];
let reincluded = 0, excludedById = 0, excludedByOutline = 0, badGeom = 0, schoolBuildings = 0, schoolLone = 0, schoolRoofs = 0, waysideSkipped = 0, civicByPoint = 0;
// seq: each building's facade seed (src/buildings.js: colour, azulejo or
// plaster, windows). It counts the outlines a left-out wayside outline would
// have taken too, so leaving one out (or a new tower part, added last) does
// not re-roll the facade of every building after it; the seeds the file
// skips go into `gaps`.
let seq = 0;
let courtyards = 0;
// tower parts outside the building query (fetch-churches.mjs), as buildings
for (const t of churchDoc.towers) {
  if (!byKey.has(t.id)) byKey.set(t.id, { type: 'way', id: t.id.slice(1), tags: { 'building:part': 'tower', man_made: 'tower', 'tower:type': 'bell_tower', height: String(t.h) }, geometry: [...t.r, t.r[0]].map(([lat, lon]) => ({ lat, lon })) });
}
for (const [key, el] of byKey) {
  const lmShapes = landmarkIds.get(key); // undefined: no landmark; null: drop whole; array: per ring
  if (lmShapes === null) { excludedById++; continue; }
  const wayside = waysideWays.has(key); // src/wayside.js draws it
  const tags = el.tags || {};
  const bval = tags.building || 'yes';
  const th = tagHeight(tags);
  const k0 = kindOf(tags, bval);
  const h0 = th ? th.h : k0 === 'tower' ? 18 : SMALL.has(bval) ? 3.5 : HOUSE.has(bval) ? 7 : 12;
  for (const ring of ringsOf(el)) {
    const c = centroid(ring);
    const cxy = toXY(c);
    if (lmShapes && lmShapes.some((s) => pointInPoly(cxy, s))) { excludedById++; continue; }
    if (excludeOutlines.some(p => pointInPoly(cxy, p))) { excludedByOutline++; continue; }
    if (wayside) {
      if (simplifyRing(ring, TOL_M).length >= 3) seq++;
      waysideSkipped++;
      continue;
    }
    let h = h0;
    let k = k0;
    const m2 = Math.abs(ringArea(ring));
    if (k0 === 'church') {
      if (m2 > CHURCH_MAX_M2) k = 'civic';
      else if (!th) h = churchHeight(m2);
    }
    const site = k0 === 'church' || k0 === 'tower' ? null : siteOf(cxy);
    if (site) {
      if (bval === 'roof') { schoolRoofs++; continue; }
      const sh = th ? null : schoolHeight(tags, site.ed, m2);
      if (sh) h = sh;
      if (k0 !== 'residential' && k0 !== 'industrial') k = 'school';
      schoolBuildings++;
    } else if (k0 === 'public' && SCHOOL_BVAL[bval]) {
      // a school, kindergarten or university building with no OSM school
      // site round it: the school front too, not the public one (braga-059)
      const sh = th ? null : schoolHeight(tags, SCHOOL_BVAL[bval] === 'name' ? schoolLevel(tags) : SCHOOL_BVAL[bval], m2);
      if (sh) h = sh;
      k = 'school';
      schoolLone++;
    }
    // what a civic building in a street row of the centre goes back to (3a)
    // (none for a church: a convent block keeps the civic front)
    const kPre = k0 === 'church' ? null : k === 'civic' ? 'other' : k;
    const hPre = h;
    // a museum, theatre or library point inside: the building is civic
    // (not a tall block of flats with a gallery on its ground floor)
    // (nor a small house: an arts space in a 60 m2 house keeps the house front)
    // (nor a shop, a mall or a warehouse: a dance school in a retail hall)
    let byPoint = false;
    if (!site && (k === 'other' || k === 'public' || k === 'residential' || (k === 'commercial' && !TRADE.has(bval))) && m2 >= 150 && m2 < 8000 && !(h >= 15 && k !== 'other' && k !== 'public') && civicPts.length) {
      const xyRing = ring.map(toXY);
      if (civicPts.some((q) => pointInPoly(q.xy, xyRing))) {
        k = 'civic';
        byPoint = true;
        civicByPoint++;
      }
    }
    // a civic building without a height tag: two tall storeys, not a house's 7 m
    if (k === 'civic' && !th && !site && h < CIVIC_H) h = CIVIC_H;
    const ov = SCHOOL_OVERRIDES[key];
    if (ov) {
      if (!th && ov.h) h = ov.h;
      if (ov.k) k = ov.k;
    }
    const simp = simplifyRing(ring, TOL_M).map(([a, b]) => [r5(a), r5(b)]);
    const pts = simp.filter((p, i) => i === 0 || p[0] !== simp[i - 1][0] || p[1] !== simp[i - 1][1]);
    if (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
    if (pts.length < 3) { badGeom++; continue; }
    const area = Math.abs(ringArea(ring));
    // roof:shape, roof:colour, building:colour, building:material,
    // roof:orientation, normalised (src/facades.js osmExtras)
    const ex = osmExtras(ov?.wc && !tags['building:colour'] ? { ...tags, 'building:colour': ov.wc } : tags);
    const rec = { b: ex ? { p: pts, h, k, ...ex } : { p: pts, h, k }, area, dist: Math.hypot(cxy[0], cxy[1]), school: !!site || k === 'school', sd: seq++, key, kPre, hPre, th: !!th, byPoint };
    if (k === 'church' && frontModelled.has(key)) rec.b.tw = 2;
    if (k === 'school' && !site) rec.b.sc = 1;
    const courts = innersOf(el, ring);
    if (courts.length) {
      rec.b.in = courts;
      courtyards += courts.length;
    }
    if (lmShapes) {
      // a ring of a landmark's OSM element that no landmark shape covers
      reincluded++;
      console.log(`reincluded ${key} ${c[0].toFixed(5)},${c[1].toFixed(5)} ${Math.round(area)} m2`);
    }
    all.push(rec);
  }
}

// The historic centre is cities/<id>.json ms_centre, else the origin.
const HIST = CITY.ms_centre || [ORIGIN.lat, ORIGIN.lon];
const histXY = toXY(HIST);

// ---- 3a. In the historic centre the civic front (src/facades.js
// STYLE.CIVIC) is for a free-standing building whose own outline is the
// museum, library or town hall. These keep the centre's facade (azulejo or
// plaster, shop fronts) and height:
//   - one in a street row (a junta in a terrace, its walls shared with the
//     houses either side): more than ROW_SHARE of the outline runs along
//     another building's wall (within ROW_GAP_M), and it is no tower;
//   - one made civic only by a museum or library point inside (a gallery on
//     the floor of a seminary, a museum in an old house of Rua do Raio).
const ROW_SHARE = 0.2;
const ROW_GAP_M = 0.8;
let civicInRow = 0;
{
  const ECELL = 20;
  const egrid = new Map();
  const xyOf = new Map();
  all.forEach((r, ri) => {
    const xy = r.b.p.map(toXY);
    xyOf.set(r, xy);
    for (let i = 0; i < xy.length; i++) {
      const a = xy[i], c = xy[(i + 1) % xy.length];
      const x0 = Math.floor((Math.min(a[0], c[0]) - 1) / ECELL), x1 = Math.floor((Math.max(a[0], c[0]) + 1) / ECELL);
      const y0 = Math.floor((Math.min(a[1], c[1]) - 1) / ECELL), y1 = Math.floor((Math.max(a[1], c[1]) + 1) / ECELL);
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
        const gk = gx * 100003 + gy;
        if (!egrid.has(gk)) egrid.set(gk, []);
        egrid.get(gk).push({ a, c, ri });
      }
    }
  });
  const segD = (p, a, c) => {
    const ex = c[0] - a[0], ey = c[1] - a[1];
    const L2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / L2));
    return Math.hypot(a[0] + ex * t - p[0], a[1] + ey * t - p[1]);
  };
  all.forEach((r, ri) => {
    if (r.b.k !== 'civic' || r.school || !r.kPre) return;
    const xy = xyOf.get(r);
    let cx = 0, cy = 0;
    for (const p of xy) { cx += p[0]; cy += p[1]; }
    if (Math.hypot(cx / xy.length - histXY[0], cy / xy.length - histXY[1]) > HIST_M) return;
    let tot = 0, shared = 0;
    for (let i = 0; i < xy.length; i++) {
      const a = xy[i], c = xy[(i + 1) % xy.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const n = Math.max(1, Math.round(L));
      for (let s = 0; s < n; s++) {
        const t = (s + 0.5) / n;
        const p = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
        const cell = egrid.get(Math.floor(p[0] / ECELL) * 100003 + Math.floor(p[1] / ECELL)) || [];
        tot += L / n;
        if (cell.some((e) => e.ri !== ri && segD(p, e.a, e.c) <= ROW_GAP_M)) shared += L / n;
      }
    }
    const share = tot ? shared / tot : 0;
    if (process.env.ROW_DEBUG) console.log('civic in the centre', r.key, r.b.h, Math.round(r.area), share.toFixed(2), r.byPoint ? 'by a point' : '');
    // (not a tower in the row: the centre's facade over 16 m is a modern block)
    if ((share > ROW_SHARE && r.hPre <= 16) || r.byPoint) {
      r.b.k = r.kPre;
      if (!r.th) r.b.h = r.hPre;
      civicInRow++;
    }
  });
}

// ---- 3b. Shop fronts: the walls that face a main street (and any street in
// the historic centre) get ground-floor shop openings (src/facades.js).
// b.s lists them as edge indices into b.p (edge i: p[i] -> p[i + 1]).
const ROADS = dataPath('roads.json');
const SHOP_MAIN = new Set(['primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'pedestrian', 'living_street']);
const SHOP_CENTRE = new Set(['residential', 'unclassified', 'service']);
let shopWalls = 0;
if (existsSync(ROADS)) {
  const roads = JSON.parse(readFileSync(ROADS, 'utf8'));
  const CELL = 50;
  const grid = new Map();
  for (const f of roads.features || []) {
    const hw = f.t?.hw;
    const main = SHOP_MAIN.has(hw);
    if (!main && !SHOP_CENTRE.has(hw)) continue;
    const xy = (f.pts || []).map(toXY);
    for (let i = 0; i + 1 < xy.length; i++) {
      const a = xy[i], c = xy[i + 1];
      const centre = Math.hypot((a[0] + c[0]) / 2 - histXY[0], (a[1] + c[1]) / 2 - histXY[1]) <= HIST_M;
      if (!main && !centre) continue;
      const seg = { a, c, reach: main ? 14 : 9 };
      const x0 = Math.floor(Math.min(a[0], c[0]) / CELL), x1 = Math.floor(Math.max(a[0], c[0]) / CELL);
      const y0 = Math.floor(Math.min(a[1], c[1]) / CELL), y1 = Math.floor(Math.max(a[1], c[1]) / CELL);
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
        const key = gx * 100003 + gy;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(seg);
      }
    }
  }
  const near = (x, y) => grid.get(Math.floor(x / CELL) * 100003 + Math.floor(y / CELL)) || [];
  for (const { b, school } of all) {
    if (b.k === 'industrial' || b.k === 'church' || b.k === 'tower' || b.k === 'roof' || b.k === 'civic' || school) continue; // a school has no shop front
    const xy = b.p.map(toXY);
    const n = xy.length;
    let a2 = 0;
    for (let i = 0; i < n; i++) a2 += xy[i][0] * xy[(i + 1) % n][1] - xy[(i + 1) % n][0] * xy[i][1];
    const sgn = a2 >= 0 ? 1 : -1; // counter-clockwise (x east, y north): outward = (dy, -dx)
    const s = [];
    for (let i = 0; i < n; i++) {
      const p = xy[i], q = xy[(i + 1) % n];
      const dx = q[0] - p[0], dy = q[1] - p[1];
      const L = Math.hypot(dx, dy);
      if (L < 2.5) continue;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      const ox = (sgn * dy) / L, oy = (-sgn * dx) / L;
      let hit = false;
      for (const g of near(mx, my)) {
        const ex = g.c[0] - g.a[0], ey = g.c[1] - g.a[1];
        const EL = Math.hypot(ex, ey);
        if (EL < 1e-6) continue;
        if (Math.abs((dx * ex + dy * ey) / (L * EL)) < 0.8) continue; // not along the street
        const t = Math.max(0, Math.min(1, ((mx - g.a[0]) * ex + (my - g.a[1]) * ey) / (EL * EL)));
        const cx = g.a[0] + ex * t - mx, cy = g.a[1] + ey * t - my;
        const d = Math.hypot(cx, cy);
        if (d > g.reach || cx * ox + cy * oy <= 0) continue; // too far, or behind the wall
        hit = true;
        break;
      }
      if (hit) s.push(i);
    }
    if (s.length) {
      b.s = s;
      shopWalls += s.length;
    }
  }
} else {
  console.warn(`${dataRel('roads.json')} missing: no shop fronts (run fetch-roads.mjs first)`);
}

// ---- 3c. Church fronts and towers. b.f: the edge (index into b.p) of the
// church's entrance front: of the short ends (across the long axis of its
// minimum rectangle), the one nearest a street, path or square in front of
// it. b.tw: 1 when a bell tower stands against the church (no bell-cote);
// 2 when a monument model draws its front and tower (no front, no extras).
let fronts = 0, withTower = 0;
{
  const segs = [];
  const CELL = 40;
  const grid = new Map();
  if (existsSync(ROADS)) {
    for (const f of JSON.parse(readFileSync(ROADS, 'utf8')).features || []) {
      const xy = (f.pts || []).map(toXY);
      for (let i = 0; i + 1 < xy.length; i++) {
        const s = { a: xy[i], c: xy[i + 1] };
        const x0 = Math.floor((Math.min(s.a[0], s.c[0]) - 40) / CELL), x1 = Math.floor((Math.max(s.a[0], s.c[0]) + 40) / CELL);
        const y0 = Math.floor((Math.min(s.a[1], s.c[1]) - 40) / CELL), y1 = Math.floor((Math.max(s.a[1], s.c[1]) + 40) / CELL);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) continue;
        for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
          const key = gx * 100003 + gy;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(s);
        }
        segs.push(s);
      }
    }
  }
  const segDist = (p, s) => {
    const ex = s.c[0] - s.a[0], ey = s.c[1] - s.a[1];
    const L2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((p[0] - s.a[0]) * ex + (p[1] - s.a[1]) * ey) / L2));
    return [s.a[0] + ex * t - p[0], s.a[1] + ey * t - p[1]];
  };
  const towerXY = all.filter((x) => x.b.k === 'tower').map((x) => {
    const xy = x.b.p.map(toXY);
    return [xy.reduce((s, p) => s + p[0], 0) / xy.length, xy.reduce((s, p) => s + p[1], 0) / xy.length];
  });
  for (const { b } of all) {
    if (b.k !== 'church' || b.tw === 2) continue;
    const xy = b.p.map(toXY);
    const n = xy.length;
    let a2 = 0;
    for (let i = 0; i < n; i++) a2 += xy[i][0] * xy[(i + 1) % n][1] - xy[(i + 1) % n][0] * xy[i][1];
    const sgn = a2 >= 0 ? 1 : -1;
    // the long axis: the edge direction of the minimum-area rectangle
    let best = null;
    for (let i = 0; i < n; i++) {
      const p = xy[i], q = xy[(i + 1) % n];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 1e-6) continue;
      const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const r of xy) {
        const u = r[0] * ux + r[1] * uy, v = -r[0] * uy + r[1] * ux;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      }
      const area = (u1 - u0) * (v1 - v0);
      if (!best || area < best.area) best = { area, ux: u1 - u0 >= v1 - v0 ? ux : -uy, uy: u1 - u0 >= v1 - v0 ? uy : ux };
    }
    if (!best) continue;
    let pick = -1, pickD = Infinity, pickL = 0;
    for (let i = 0; i < n; i++) {
      const p = xy[i], q = xy[(i + 1) % n];
      const dx = q[0] - p[0], dy = q[1] - p[1];
      const L = Math.hypot(dx, dy);
      if (L < 2 || Math.abs((dx * best.ux + dy * best.uy) / L) > 0.45) continue;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      const ox = (sgn * dy) / L, oy = (-sgn * dx) / L;
      let d = Infinity;
      for (const s of grid.get(Math.floor(mx / CELL) * 100003 + Math.floor(my / CELL)) || []) {
        const [cx, cy] = segDist([mx, my], s);
        if (cx * ox + cy * oy <= 0) continue; // behind the wall
        d = Math.min(d, Math.hypot(cx, cy));
      }
      // nothing in front within reach: the longer short end
      if (d < pickD - 0.5 || (d === Infinity && pickD === Infinity && L > pickL)) {
        pick = i;
        pickD = d;
        pickL = L;
      }
    }
    if (pick >= 0) {
      b.f = pick;
      fronts++;
    }
    // a tower whose centre is inside the church or within 6 m of its walls
    const near = towerXY.some((t) => {
      if (pointInPoly(t, xy)) return true;
      for (let i = 0; i < n; i++) {
        const [cx, cy] = segDist(t, { a: xy[i], c: xy[(i + 1) % n] });
        if (Math.hypot(cx, cy) < 6) return true;
      }
      return false;
    });
    if (near) {
      b.tw = 1;
      withTower++;
    }
  }
}

// ---- 4. Size budget: drop < 25 m² outside the central 2 km only if needed ----
// hist: the historic centre the facade zones count from (src/facades.js);
// gaps: the facade seeds no building in the file takes, ascending (building
// i's seed is i plus the gaps at or below it; src/buildings.js seedOf)
// Facade seeds: a building the written file has keeps its seed (stableSeeds),
// a new one goes after the largest; the list is then in seed order.
let prevDoc = null;
if (existsSync(OUT)) {
  try { prevDoc = JSON.parse(readFileSync(OUT, 'utf8')); } catch { prevDoc = null; }
}
if (prevDoc) {
  const before = all.length;
  all = stableSeeds(prevDoc, all);
  console.log(`facade seeds kept from ${dataRel('buildings.json')}: ${all.filter((x) => x.sd < (prevDoc.buildings.length + prevDoc.gaps.length)).length} of ${before}`);
}
const gapsOf = (list) => {
  const g = [];
  let s = 0;
  for (const x of list) {
    if (x.sd < s) throw new Error('facade seeds out of order');
    while (s < x.sd) g.push(s++);
    s++;
  }
  return g;
};
const build = list => JSON.stringify({ origin: ORIGIN, bbox: BBOX, hist: HIST, gaps: gapsOf(list), buildings: list.map(x => x.b) });
let kept = all, json = build(kept), dropped = 0;
if (json.length > MAX_BYTES) {
  kept = all.filter(x => !(x.area < SMALL_M2 && x.dist > R_CENTRE));
  dropped = all.length - kept.length;
  json = build(kept);
  console.log(`Size over 8 MB: dropped ${dropped} buildings < ${SMALL_M2} m² outside ${R_CENTRE} m`);
}
writeFileSync(OUT, json);
const kinds = {};
for (const x of kept) kinds[x.b.k] = (kinds[x.b.k] || 0) + 1;
console.log(`Wrote ${OUT}: ${kept.length} buildings, ${(json.length / 1024 / 1024).toFixed(2)} MB`);
console.log(`re-included rings of landmark ids ${reincluded}; excluded landmark rings ${excludedById}, excluded inside landmark outlines ${excludedByOutline}, bad geometry ${badGeom}, dropped small ${dropped}`);
console.log(`school sites ${schoolSites.length}: ${schoolBuildings} buildings, ${schoolRoofs} covered yards left to src/schools.js; ${schoolLone} school buildings outside a site`);
console.log(`civic in a street row of the centre, back to the centre facade: ${civicInRow}; facade seed gaps ${JSON.parse(json).gaps.length}; courtyards ${courtyards} on ${kept.filter((x) => x.b.in).length} buildings`);
console.log(`churches: ${fronts} fronts, ${withTower} with a tower; ${civicByPoint} civic by a museum/theatre point; ${waysideSkipped} wayside outlines left to src/wayside.js`);
console.log('kinds', kinds);
const tagged = { r: 0, rc: 0, wc: 0, m: 0, ro: 0 };
for (const x of kept) for (const key of Object.keys(tagged)) if (x.b[key]) tagged[key]++;
console.log('OSM extras', tagged, `shop-front walls ${shopWalls} on ${kept.filter(x => x.b.s).length} buildings; hist centre ${HIST}`);
if (json.length > MAX_BYTES) console.warn('WARNING: file still larger than 8 MB');
