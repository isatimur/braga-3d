#!/usr/bin/env node
// Does the drawn map agree with OpenStreetMap? Measure only: it prints a
// summary and writes a JSON report; it never fails on the numbers.
// Node 22, no dependencies.
//
//   node scripts/audit-osm.mjs [--city <id>] [--out <file>] [--list <n>]
//
// Reads the drawn buildings (buildings.json + data/tiles = OSM; buildings-ms.json
// + data/tiles-ms = Microsoft ML and traced) and the cached OSM replies
// (<data dir>/.cache/land-check-raw.json.gz: every building=* of the wide bbox
// with its tags). Four tests, per tile region ("core" or the tile x_y) and in total:
//   a  open ground   a non-OSM outline mostly on OSM open ground (park, garden,
//                    grass, water, pedestrian area or square: scripts/open-space.mjs)
//                    or a footway through its middle. The main false-positive signal;
//                    counts by area class, and whether the build rule drops it.
//   b  coverage      OSM buildings that no drawn outline covers (half of the OSM
//                    outline's area). The cell view is scripts/check-coverage.mjs,
//                    run here and summarised.
//   c  heights       our height of an OSM building against its height or
//                    building:levels tag (the build reads both: scripts/geo-lib.mjs
//                    tagHeight, 3.2 m a level), > 40 % apart.
//   d  carriageways  outlines on a street: scripts/check-roads.mjs, run here.
// Limits of the cache: footways come from data/roads.json (the core only, the
// ring tiles carry none); a playground or a pitch is not in the cached land
// cover, so it is no open ground here.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { cityArg } from './city-lib.mjs';
import { CITY, TILE_GRID, toXY, toLL, tagHeight, dataPath, cachePath, dataRel } from './geo-lib.mjs';
import { classifyGap } from './ms-gates.mjs';
import { loadOpenSpace, samplePoints, inPoly, groundVerdict, HARD_KINDS, KIND_ORDER, FOOT_MIN_M, OPEN_GROUND_SHARE } from './open-space.mjs';

const args = process.argv.slice(2);
cityArg(args);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const LIST = +opt('--list', 15);
const OUT = opt('--out', join('docs', 'evidence', 'osm-audit', 'audit.json'));
const HEIGHT_TOL = 0.4;

// ------------------------------------------------------------ geometry
const boxOf = (xy) => {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of xy) (x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y));
  return { x0, y0, x1, y1 };
};
const areaOf = (xy) => {
  let a = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) a += xy[j][0] * xy[i][1] - xy[i][0] * xy[j][1];
  return Math.abs(a / 2);
};
const centroidOf = (xy) => [xy.reduce((s, p) => s + p[0], 0) / xy.length, xy.reduce((s, p) => s + p[1], 0) / xy.length];
const poly = (ll, extra) => {
  const xy = ll.map(toXY);
  return { ll, xy, box: boxOf(xy), area: areaOf(xy), c: centroidOf(xy), ...extra };
};
const CELL = 50;
function grid() {
  const cells = new Map();
  return {
    add(P, b = P.box) {
      for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.y0 / CELL); j <= Math.floor(b.y1 / CELL); j++) {
        const k = i * 100003 + j;
        const a = cells.get(k);
        if (a) a.push(P);
        else cells.set(k, [P]);
      }
    },
    query(b) {
      const out = new Set();
      for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.y0 / CELL); j <= Math.floor(b.y1 / CELL); j++) for (const P of cells.get(i * 100003 + j) || []) if (P.box.x0 <= b.x1 && P.box.x1 >= b.x0 && P.box.y0 <= b.y1 && P.box.y1 >= b.y0) out.add(P);
      return [...out];
    },
  };
}
const AREA_CLASSES = ['<100', '100-200', '200-400', '>400'];
const areaClass = (a) => (a < 100 ? '<100' : a < 200 ? '100-200' : a < 400 ? '200-400' : '>400');
const bump = (o, k, n = 1) => {
  o[k] = (o[k] || 0) + n;
};
const r1 = (v) => Math.round(v * 10) / 10;
const ll5 = (c) => toLL(c).map((v) => +v.toFixed(5));

// ------------------------------------------------------------ drawn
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
    if (pts.length >= 3) out.push({ p: pts, h: rec[0] / 10 });
  }
  return out;
}
const drawn = []; // { src: 'osm'|'ms'|'traced'|'landmark', region, i, h, ... }
const counts = {};
function addCore(file, srcOf) {
  const p = dataPath(file);
  if (!existsSync(p)) return;
  JSON.parse(readFileSync(p, 'utf8')).buildings.forEach((b, i) => {
    if (!Array.isArray(b.p) || b.p.length < 3) return;
    const src = srcOf(b);
    drawn.push(poly(b.p, { src, region: 'core', i, h: b.h, file }));
    bump(counts, `${src} core`);
  });
}
function addTiles(dir, src) {
  const root = dataPath(dir);
  if (!existsSync(root)) return;
  for (const f of readdirSync(root).sort()) {
    if (!/^\d+_\d+\.json$/.test(f)) continue;
    const key = f.replace('.json', '');
    decodeTile(JSON.parse(readFileSync(join(root, f), 'utf8'))).forEach((b, i) => {
      drawn.push(poly(b.p, { src, region: key, i, h: b.h, file: `${dir}/${f}` }));
      bump(counts, `${src} ring`);
    });
  }
}
addCore('buildings.json', () => 'osm');
addTiles('tiles', 'osm');
addCore('buildings-ms.json', (b) => (b.k === 'dgt' ? 'traced' : 'ms'));
addTiles('tiles-ms', 'ms');
{
  const p = dataPath('footprints.json');
  if (existsSync(p)) {
    for (const [id, v] of Object.entries(JSON.parse(readFileSync(p, 'utf8')))) {
      if (!v || typeof v !== 'object') continue;
      if (Array.isArray(v.outline) && v.outline.length >= 3) drawn.push(poly(v.outline, { src: 'landmark', region: 'core', i: id }));
      for (const part of v.parts || []) if (Array.isArray(part.pts) && part.pts.length >= 3 && part.closed !== false) drawn.push(poly(part.pts, { src: 'landmark', region: 'core', i: id }));
    }
  }
}
console.log(`audit-osm: city ${CITY.id}, ${dataRel()}; drawn`, counts, `landmark outlines ${drawn.filter((d) => d.src === 'landmark').length}`);
const regionOf = (P) => P.region;

// ------------------------------------------------------------ a: open ground
const open = loadOpenSpace();
const A = {
  note: `open ground = >= ${OPEN_GROUND_SHARE * 100} % of the outline on ${HARD_KINDS.join('/')}; footway = >= ${FOOT_MIN_M} m of footway/path/cycleway/steps/track 1.5 m inside the outline`,
  openSpace: open.counts,
  total: {},
  open: { byKind: {}, byAreaClass: {} },
  footway: { byAreaClass: {}, byHw: {}, grassSurface: 0 },
  soft: { byKind: {} },
  stillDrawnAboveBuildCaps: { open: 0, foot: 0 },
  byRegion: {},
  worst: [],
};
const flagged = [];
for (const P of drawn) {
  if (P.src !== 'ms' && P.src !== 'traced') continue;
  bump(A.total, P.src);
  const g = open.test(P.xy, P.box);
  // the hard kind that covers most of the outline
  let top = null;
  for (const k of HARD_KINDS) if ((g.share[k] || 0) > (top ? g.share[top] : 0)) top = k;
  const isOpen = g.open >= OPEN_GROUND_SHARE;
  const isFoot = g.footM >= FOOT_MIN_M;
  let soft = null;
  for (const k of KIND_ORDER) if (!HARD_KINDS.includes(k) && (g.share[k] || 0) >= 0.5) soft = k;
  if (soft && !isOpen) bump(A.soft.byKind, soft);
  if (!isOpen && !isFoot) continue;
  const cls = areaClass(P.area);
  const reg = (A.byRegion[regionOf(P)] ||= { nonOsm: 0, open: 0, footway: 0 });
  if (isOpen) {
    bump(A.open.byKind, top);
    bump(A.open.byAreaClass, cls);
    reg.open++;
  }
  if (isFoot) {
    bump(A.footway.byAreaClass, cls);
    for (const [hw, m] of Object.entries(g.foot)) if (m > 0) bump(A.footway.byHw, hw);
    if (g.grassFootM >= FOOT_MIN_M) A.footway.grassSurface++;
    reg.footway++;
  }
  const verdict = groundVerdict(g, P.area);
  if (!verdict) bump(A.stillDrawnAboveBuildCaps, isOpen ? 'open' : 'foot');
  flagged.push({ src: P.src, region: P.region, i: P.i, c: ll5(P.c), area: Math.round(P.area), h: P.h, open: +g.open.toFixed(2), kind: isOpen ? top : null, footM: r1(g.footM), hw: Object.keys(g.foot).join('+') || null, dropsByBuildRule: !!verdict });
}
for (const P of drawn) if (P.src === 'ms' || P.src === 'traced') (A.byRegion[regionOf(P)] ||= { nonOsm: 0, open: 0, footway: 0 }).nonOsm++;
A.flagged = flagged.length;
A.worst = flagged.sort((p, q) => (q.open + q.footM / 20) - (p.open + p.footM / 20)).slice(0, 200);
A.keptByBuildRule = flagged.filter((f) => !f.dropsByBuildRule).sort((p, q) => q.area - p.area).slice(0, 60);
A.tracedFlagged = flagged.filter((f) => f.src === 'traced');

// ------------------------------------------------------------ b: coverage gaps
const drawnIdx = grid();
for (const P of drawn) drawnIdx.add(P);
const B = { note: 'OSM buildings (land-check-raw.json.gz) that no drawn outline covers by half of its area', osm: 0, gaps: 0, gapM2: 0, byTag: {}, byAreaClass: {}, byRegion: {}, biggest: [], cells: null };
const landFile = cachePath('land-check-raw.json.gz');
const osmEls = [];
if (existsSync(landFile)) {
  for (const e of JSON.parse(gunzipSync(readFileSync(landFile))).elements) {
    if (!e.tags?.building) continue;
    if (e.type === 'way' && e.geometry?.length >= 4) osmEls.push({ id: `w${e.id}`, tags: e.tags, ll: e.geometry.slice(0, -1).map((q) => [q.lat, q.lon]) });
    else if (e.type === 'relation') {
      for (const m of e.members || []) if (m.role !== 'inner' && m.geometry?.length >= 4) osmEls.push({ id: `r${e.id}`, tags: e.tags, ll: m.geometry.slice(0, -1).map((q) => [q.lat, q.lon]) });
    }
  }
} else B.skipped = 'no land-check-raw.json.gz (node scripts/check-land.mjs --fetch)';
const osmPolys = osmEls.map((e) => poly(e.ll, { id: e.id, tags: e.tags }));
// the class of a gap (docs/specs/osm-buildings-v1.md S3): ms-gates.mjs classifyGap
const readJson = (f) => (existsSync(dataPath(f)) ? JSON.parse(readFileSync(dataPath(f), 'utf8')) : {});
const gapCtx = {
  grid: TILE_GRID.bbox,
  wayside: new Set((readJson('churches.json').wayside || []).filter((w) => w.way).map((w) => w.id)),
  roofs: new Set((readJson('schools.json').roofs || []).map((r) => r.id)),
};
B.byClass = { outsideGrid: 0, wayside: 0, schoolRoof: 0, tooSmall: 0, real: 0 };
const seenGap = new Set(); // the cache lists a tile-seam building twice: one gap, key = id + the whole ring
for (const O of osmPolys) {
  B.osm++;
  const pts = samplePoints(O.xy, O.box);
  const cand = drawnIdx.query(O.box);
  let hit = 0;
  for (let i = 0; i < pts.length; i += 2) if (cand.some((D) => pts[i] >= D.box.x0 && pts[i] <= D.box.x1 && pts[i + 1] >= D.box.y0 && pts[i + 1] <= D.box.y1 && inPoly(pts[i], pts[i + 1], D.xy))) hit++;
  if ((hit * 2) / pts.length >= 0.5) continue;
  const gapKey = `${O.id}|${JSON.stringify(O.ll)}`;
  if (seenGap.has(gapKey)) continue;
  seenGap.add(gapKey);
  B.gaps++;
  B.gapM2 += O.area;
  bump(B.byTag, O.tags.building);
  bump(B.byAreaClass, areaClass(O.area));
  // the region of a gap: the core box or the tile of its centre
  const [la, lo] = toLL(O.c);
  const core = CITY.core_bbox;
  bump(B.byRegion, la >= core.s && la < core.n && lo >= core.w && lo < core.e ? 'core' : 'ring');
  const cls = classifyGap({ id: O.id, c: [la, lo], area: O.area }, gapCtx);
  B.byClass[cls]++;
  B.biggest.push({ id: O.id, class: cls, c: [+la.toFixed(5), +lo.toFixed(5)], area: Math.round(O.area), building: O.tags.building, name: O.tags.name || null, levels: O.tags['building:levels'] || null, height: O.tags.height || null });
}
B.gapM2 = Math.round(B.gapM2);
B.biggest = B.biggest.sort((p, q) => q.area - p.area).slice(0, 60);
{
  // the cell view: scripts/check-coverage.mjs (not copied here)
  const tmp = join(tmpdir(), `coverage-${process.pid}.json`);
  const r = spawnSync(process.execPath, [join(import.meta.dirname, 'check-coverage.mjs'), '--city', CITY.id, '--write', tmp, '--top', '0'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status === 0 && existsSync(tmp)) {
    const j = JSON.parse(readFileSync(tmp, 'utf8'));
    B.cells = { cell: j.cell, sources: j.sources, byZone: Object.fromEntries(Object.entries(j.stat).map(([z, s]) => [z, { urban: s.urban, empty: s.empty, thin: s.thin, short: s.short, drawnHa: r1(s.drawnHa), bestHa: r1(s.bestHa) }])) };
    unlinkSync(tmp);
  } else B.cells = { skipped: (r.stderr || r.stdout || '').slice(0, 200) };
}

// ------------------------------------------------------------ c: heights
const C = { note: `drawn height of an OSM outline against its height / building:levels tag (tagHeight), more than ${HEIGHT_TOL * 100} % apart`, tagged: 0, matched: 0, off: 0, over: 0, under: 0, worst: [], bySource: {} };
{
  const osmDrawn = grid();
  for (const P of drawn) if (P.src === 'osm') osmDrawn.add(P, { x0: P.c[0], y0: P.c[1], x1: P.c[0], y1: P.c[1] });
  // A pair is a match when each is the other's best fit (centre distance
  // against size, area ratio): neighbouring houses of one terrace must not
  // swap their tags.
  const fit = (O, D) => Math.hypot(D.c[0] - O.c[0], D.c[1] - O.c[1]) / Math.sqrt(O.area) + Math.abs(Math.log(D.area / O.area));
  const bestDrawn = (O) => {
    let best = null;
    let bs = Infinity;
    for (const D of osmDrawn.query({ x0: O.box.x0 - 3, y0: O.box.y0 - 3, x1: O.box.x1 + 3, y1: O.box.y1 + 3 })) {
      if (!(D.area > 0.6 * O.area && D.area < 1.7 * O.area && Math.hypot(D.c[0] - O.c[0], D.c[1] - O.c[1]) <= 0.6 * Math.sqrt(O.area) + 2)) continue;
      const s = fit(O, D);
      if (s < bs) (bs = s, best = D);
    }
    return best;
  };
  const bestOsm = new Map();
  for (const O of osmPolys) {
    const D = bestDrawn(O);
    if (!D) continue;
    const s = fit(O, D);
    const was = bestOsm.get(D);
    if (!was || s < was.s) bestOsm.set(D, { O, s });
  }
  for (const O of osmPolys) {
    const th = tagHeight(O.tags);
    if (!th) continue;
    C.tagged++;
    const D = bestDrawn(O);
    if (!D || bestOsm.get(D)?.O !== O) continue;
    C.matched++;
    const rel = (D.h - th.h) / th.h;
    if (Math.abs(rel) <= HEIGHT_TOL) continue;
    C.off++;
    if (rel > 0) C.over++;
    else C.under++;
    bump(C.bySource, th.src);
    C.worst.push({ id: O.id, c: ll5(O.c), osmHeight: th.h, tag: O.tags.height || O.tags['building:height'] || `levels ${O.tags['building:levels']}`, drawnHeight: D.h, relDiff: +rel.toFixed(2), area: Math.round(O.area), building: O.tags.building, at: `${D.file}#${D.i}` });
  }
  C.worst.sort((p, q) => Math.abs(q.relDiff) - Math.abs(p.relDiff));
  C.worst = C.worst.slice(0, 100);
}

// ------------------------------------------------------------ d: carriageways
const D = { note: 'scripts/check-roads.mjs: outlines on a carriageway or a pedestrian area; OSM ones are reported, not failures' };
{
  const tmp = join(tmpdir(), `roads-${process.pid}.json`);
  const r = spawnSync(process.execPath, [join(import.meta.dirname, 'check-roads.mjs'), '--city', CITY.id, '--write', tmp, '--report', '--list', '0'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (existsSync(tmp)) {
    const groups = JSON.parse(readFileSync(tmp, 'utf8'));
    D.groups = groups.map((g) => ({ name: g.name, osm: g.osm, drawn: g.n, onStreet: g.bad.length, worst: g.bad.sort((p, q) => q.road + q.ped - (p.road + p.ped)).slice(0, 10) }));
    D.nonOsmOnStreet = groups.filter((g) => !g.osm).reduce((s, g) => s + g.bad.length, 0);
    unlinkSync(tmp);
  } else D.skipped = (r.stderr || r.stdout || '').slice(0, 200);
}

// ------------------------------------------------------------ report
const report = { city: CITY.id, made: new Date().toISOString(), drawn: counts, a_openGround: A, b_coverage: B, c_heights: C, d_carriageways: D };
mkdirSync(join(OUT, '..'), { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 1));
const tab = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
console.log(`\na. non-OSM outlines (${tab(A.total)}) on OSM open ground or a footway: ${A.flagged}`);
console.log(`   open ground by kind: ${tab(A.open.byKind)}`);
console.log(`   open ground by area class (m²): ${AREA_CLASSES.map((c) => `${c} ${A.open.byAreaClass[c] || 0}`).join(', ')}`);
console.log(`   footway through by area class: ${AREA_CLASSES.map((c) => `${c} ${A.footway.byAreaClass[c] || 0}`).join(', ')}; by way ${tab(A.footway.byHw)}; on a grass surface ${A.footway.grassSurface}`);
console.log(`   mostly on a soft ground (wood, scrub, farm, orchard, vineyard), not counted: ${tab(A.soft.byKind)}`);
console.log(`   still drawn, above the build caps: open ${A.stillDrawnAboveBuildCaps.open}, footway ${A.stillDrawnAboveBuildCaps.foot}; traced flagged ${A.tracedFlagged.length}`);
const worstRegions = Object.entries(A.byRegion).map(([k, v]) => [k, v.open + v.footway, v]).sort((p, q) => q[1] - p[1]).slice(0, 8);
console.log(`   regions with most: ${worstRegions.map(([k, n, v]) => `${k} ${n} (of ${v.nonOsm})`).join(', ')}`);
console.log(`b. OSM buildings in the cache ${B.osm}; not drawn ${B.gaps} (${B.gapM2} m²): ${B.skipped || ''}`);
console.log(`   by class: ${tab(B.byClass)}`);
console.log(`   by area class: ${AREA_CLASSES.map((c) => `${c} ${B.byAreaClass[c] || 0}`).join(', ')}; by region ${tab(B.byRegion)}; top tags ${Object.entries(B.byTag).sort((p, q) => q[1] - p[1]).slice(0, 6).map(([k, v]) => `${k} ${v}`).join(', ')}`);
for (const g of B.biggest.slice(0, LIST)) console.log(`   ${g.id} ${g.c.join(',')} ${g.area} m² ${g.building}${g.name ? ' ' + g.name : ''}`);
if (B.cells?.byZone) console.log(`   cells (${B.cells.cell} m): ${Object.entries(B.cells.byZone).map(([z, s]) => `${z} urban ${s.urban} empty ${s.empty} thin ${s.thin} short ${s.short}`).join('; ')}`);
console.log(`c. OSM buildings with a height or levels tag ${C.tagged}, matched to a drawn outline ${C.matched}; more than ${HEIGHT_TOL * 100} % apart ${C.off} (${C.over} drawn too tall, ${C.under} too low)`);
for (const w of C.worst.slice(0, LIST)) console.log(`   ${w.id} ${w.c.join(',')} OSM ${w.osmHeight} m (${w.tag}) drawn ${w.drawnHeight} m (${w.relDiff * 100 | 0} %) ${w.area} m² ${w.building}`);
console.log(`d. non-OSM outlines on a carriageway or pedestrian area: ${D.nonOsmOnStreet ?? D.skipped}; ${(D.groups || []).map((g) => `${g.name} ${g.onStreet}/${g.drawn}`).join(', ')}`);
console.log(`\nreport: ${OUT}`);
