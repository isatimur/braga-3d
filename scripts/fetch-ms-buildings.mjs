// Microsoft Global ML Building Footprints (ODbL) for the gaps in the OSM
// buildings. https://github.com/microsoft/GlobalMLBuildingFootprints
//
// Node 22, no dependencies. Run: node scripts/fetch-ms-buildings.mjs [--city <id>] [--fetch | --build] [--dry-run]
//   (default city: braga, see cities/<id>.json; default: fetch what is missing, then build)
// Paths below are for Braga; another city writes under its own data dir.
//
//   fetch  the dataset-links CSV, the zoom-9 quadkeys over the wide bbox
//          (Braga: lat 41.47..41.63, lon -8.55..-8.30), their Portugal GeoJSONL
//          files (gzipped, ~125 MB) into data/.cache/ms-raw/; then one pass
//          keeps the polygons inside the bbox in data/.cache/ms-raw/bbox.json.
//   build  simplify (1 m), round to 5 decimals, drop slivers < 12 m², drop
//          every polygon that overlaps an OSM building (data/buildings.json,
//          data/tiles/*.json) or a landmark outline/part (data/footprints.json)
//          by >= 15 % of either polygon's area, drop MS duplicates (quadkey
//          seams), drop big centre polygons that cover a block or an open
//          space (see centreBlob), drop small polygons that stand on OSM open
//          ground or that a footway crosses (scripts/open-space.mjs), set
//          heights, and write
//            data/buildings-ms.json          the core bbox, buildings.json format, k "ms"
//            data/tiles-ms/<x>_<y>.json      the ring, the data/tiles grid and format
//            data/tiles-ms/index.json
//          Tree-crown gate (ms-gates.mjs CROWN, spec S2): --crown off|shadow|on,
//          default shadow (counts c.crownShadow, drops nothing); on drops an
//          outline of <= 150 m² that is a round blob (C, R, E, D, V) 20 m or
//          more from any OSM, landmark or traced outline. --crown-report <file>
//          (shadow) writes the flagged outlines for the labelling step.
//          Roof gate "ground-only" (docs/specs/ms-gates-v2.md, scripts/ms-roof-lib.mjs): --roof
//          off|shadow|on, default CITY.ms_roof, else off. An outline of <= 300 m² and <= 50 m that the
//          DGT orthophoto (gitignored cache, scripts/fetch-ms-ortho.mjs; --roof-cache <dir> or
//          MS_ORTHO_CACHE) shows with no roof under it drops, before every duplicate test. shadow
//          counts c.roofShadow and writes --roof-report <file>; off reads nothing. Without the cache
//          a config-chosen mode logs "roof gate skipped" and builds as off; an explicit --roof fails.
//          --roof-cells <file> writes the list of imagery cells to fetch and exits 0 before any write.
//          Re-run --build after buildings.json, the tiles or footprints change.
//          Buildings already in these files keep their index (their facade
//          seed); new ones go last.
//
// Heights: MS `height` when > 0; otherwise the area class (<= 80 m² 4 m,
// <= 200 m² 7 m, <= 600 m² 10 m, larger 12 m). Above 80 m², when at least 3
// OSM buildings stand within 150 m, the height is the mean of the area class
// and their mean height; in the historic centre (600 m around the centre
// point, Braga: the Sé; config "ms_centre", default the city origin) +2 m
// when that OSM mean is above the area class. Rounded to 0.5 m, 3..40 m.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync, renameSync } from 'node:fs';
import { createGunzip, gzipSync } from 'node:zlib';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join, dirname } from 'node:path';
import { cityArg } from './city-lib.mjs';
import { CITY, ORIGIN, CORE_BBOX, WIDE_BBOX, TILE_GRID, USER_AGENT, simplifyRing, toXY, toLL, dataPath, cachePath, dataRel } from './geo-lib.mjs';
import { remainderRings } from './remainder.mjs';
import { loadRoadMask, clipOutOfStreets } from './road-overlap.mjs';
import { stableOrder } from './stable-order.mjs';
import { outlineKey, outlineId, decodeTile, checkExclusions, makeExclusions, placeViolations, CROWN, crownCheck } from './ms-gates.mjs';
import { cellOf, cellKey, inScope, roofVerdict, checkRoofModel, CELL_M, MARGIN_M, RES_M, parseCellKey } from './ms-roof-lib.mjs';
import { orthoCacheDir, readIndex, makeCellLoader } from './ms-ortho-cache.mjs';
import { loadOpenSpace, groundVerdict, OPEN_GROUND_SHARE, OPEN_GROUND_MAX_M2, FOOT_CROSS_MAX_M2, FOOT_MIN_M } from './open-space.mjs';

const RAW = cachePath('ms-raw');
const BBOX_FILE = join(RAW, 'bbox.json');
const OUT_CORE = dataPath('buildings-ms.json');
const OUT_DIR = dataPath('tiles-ms');
const TRACED = dataPath('buildings-traced.json'); // authored input, see data/CREDITS.md
const LINKS = 'https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv';
const COUNTRY = CITY.country || 'Portugal'; // the country column of dataset-links.csv
const WIDE = WIDE_BBOX;
const G = TILE_GRID;
const args = process.argv.slice(2);
cityArg(args); // city-lib already chose the city; this only strips --city <id> from args
const DO_FETCH = !args.includes('--build');
const DO_BUILD = !args.includes('--fetch');
const argVal = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const CROWN_MODE = argVal('--crown') ?? 'shadow';
if (!['off', 'shadow', 'on'].includes(CROWN_MODE)) {
  console.error(`--crown takes off, shadow or on, not "${CROWN_MODE}"`);
  process.exit(1);
}
const CROWN_REPORT = argVal('--crown-report');
// roof gate (docs/specs/ms-gates-v2.md, 6.5): --roof off|shadow|on, default CITY.ms_roof, else off
const ROOF_FLAG = argVal('--roof');
let ROOF_MODE = ROOF_FLAG ?? CITY.ms_roof ?? 'off';
if (!['off', 'shadow', 'on'].includes(ROOF_MODE)) {
  console.error(`--roof takes off, shadow or on, not "${ROOF_MODE}"`);
  process.exit(1);
}
const ROOF_CELLS = argVal('--roof-cells');
const ROOF_REPORT = argVal('--roof-report');
const ROOF_MODEL = argVal('--roof-model') ?? new URL('./ms-roof-model.json', import.meta.url).pathname;
const ROOF_CACHE = orthoCacheDir(argVal('--roof-cache'));

if (args.includes('--dry-run')) {
  console.log(`city ${CITY.id}; data dir ${dataRel()}; country ${COUNTRY}`);
  console.log('core bbox', CORE_BBOX, 'wide bbox', WIDE, 'origin', ORIGIN, `tile grid ${G.nx}x${G.ny} (core ${G.coreNx}x${G.coreNy})`);
  console.log(`raw cache ${dataRel('.cache', 'ms-raw')}; out ${dataRel('buildings-ms.json')} + ${dataRel('tiles-ms')}/`);
  console.log(`reads ${dataRel('buildings.json')}, ${dataRel('tiles')}/, ${dataRel('footprints.json')}, ${dataRel('roads.json')}`);
  process.exit(0);
}

// ML outlines sit 1-3 m off the OSM outline of the same house: at 30 % some
// 280 core houses stood half inside an OSM one; 15 % drops them
const OVERLAP = 0.15;
const MIN_M2 = 12;
const STREET_PIECE_M2 = 40; // a piece left by cutting an outline at a street
const SIMPLIFY_M = 1;
const NEAR_M = 150;
// the historic centre (Braga: the Sé); it changes heights and blob filtering
const CENTRE = toXY(CITY.ms_centre || [ORIGIN.lat, ORIGIN.lon]);
const CENTRE_R = 600;
const SCHOOL = CITY.id === 'braga' ? [41.55751, -8.41708] : null; // Colégio Leonardo da Vinci, for the report (Braga only)

const q5 = (v) => Math.round(v * 1e5);
const r5 = (v) => q5(v) / 1e5;

// ------------------------------------------------------------ quadkeys
function tileXY(lat, lon, z) {
  const n = 2 ** z;
  const s = Math.sin((lat * Math.PI) / 180);
  return [Math.floor(((lon + 180) / 360) * n), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)];
}
function quadkey(x, y, z) {
  let q = '';
  for (let i = z; i > 0; i--) {
    const m = 1 << (i - 1);
    q += ((x & m ? 1 : 0) + (y & m ? 2 : 0)).toString();
  }
  return q;
}
function quadkeysFor(b, z = 9) {
  const [x0, y0] = tileXY(b.n, b.w, z);
  const [x1, y1] = tileXY(b.s, b.e, z);
  const out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(quadkey(x, y, z));
  return out;
}

// ------------------------------------------------------------ fetch
async function download(url, file) {
  const tmp = file + '.part';
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
  renameSync(tmp, file);
}

async function fetchAll() {
  mkdirSync(RAW, { recursive: true });
  const linksFile = join(RAW, 'dataset-links.csv');
  if (!existsSync(linksFile)) {
    console.log('fetch: dataset-links.csv');
    await download(LINKS, linksFile);
  }
  const want = new Set(quadkeysFor(WIDE));
  const rows = readFileSync(linksFile, 'utf8')
    .split('\n')
    .map((l) => l.split(','))
    .filter((c) => c[0] === COUNTRY && want.has(c[1]));
  console.log(`fetch: quadkeys ${[...want].join(', ')}; ${COUNTRY} files ${rows.length}`);
  if (!rows.length) throw new Error(`no ${COUNTRY} files for these quadkeys`);
  const files = [];
  for (const [, qk, url, size] of rows) {
    const file = join(RAW, `${qk}-${url.split('/').pop()}`);
    if (!existsSync(file)) {
      console.log(`fetch: ${qk} (${size})`);
      await download(url, file);
    }
    files.push(file);
  }

  // one pass: the polygons inside the wide bbox ([lon, lat] as in the source)
  let total = 0;
  const kept = [];
  const exact = new Set();
  let exactDup = 0;
  const lonLat = /\[\[\[(-?[\d.]+), (-?[\d.]+)\]/;
  for (const file of files) {
    let n = 0;
    const rl = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line) continue;
      n++;
      const m = lonLat.exec(line);
      if (!m) continue;
      const lon = +m[1];
      const lat = +m[2];
      if (lat < WIDE.s - 0.002 || lat > WIDE.n + 0.002 || lon < WIDE.w - 0.002 || lon > WIDE.e + 0.002) continue;
      const f = JSON.parse(line);
      const g = f.geometry;
      const rings = g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : [];
      for (const ring of rings) {
        const key = ring.map((p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`).join(';');
        if (exact.has(key)) {
          exactDup++;
          continue;
        }
        exact.add(key);
        kept.push({ r: ring.map((p) => [+p[1].toFixed(7), +p[0].toFixed(7)]), h: f.properties?.height ?? -1 });
      }
    }
    total += n;
    console.log(`fetch: ${file.split('/').pop()}: ${n} features`);
  }
  writeFileSync(BBOX_FILE, JSON.stringify({ fetched: new Date().toISOString(), files: files.map((f) => f.split('/').pop()), scanned: total, exactDup, polys: kept }));
  console.log(`fetch: ${total} features scanned, ${kept.length} polygons near the bbox (${exactDup} exact duplicates across files)`);
}

// ------------------------------------------------------------ geometry (metres)
function area(xy) {
  let a = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) a += xy[j][0] * xy[i][1] - xy[i][0] * xy[j][1];
  return a / 2;
}
function centroidXY(xy) {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const f = xy[j][0] * xy[i][1] - xy[i][0] * xy[j][1];
    a += f;
    cx += (xy[j][0] + xy[i][0]) * f;
    cy += (xy[j][1] + xy[i][1]) * f;
  }
  if (Math.abs(a) < 1e-9) return xy.reduce((s, p) => [s[0] + p[0] / xy.length, s[1] + p[1] / xy.length], [0, 0]);
  return [cx / (3 * a), cy / (3 * a)];
}
function inPoly(x, y, xy) {
  let inside = false;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const a = xy[i];
    const b = xy[j];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function bboxOf(xy) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of xy) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}
// up to ~200 points on a grid inside the polygon (at least the centroid)
function samples(P) {
  if (P.samples) return P.samples;
  const b = P.box;
  const step = Math.max(0.5, Math.sqrt(((b.x1 - b.x0) * (b.y1 - b.y0)) / 200));
  const out = [];
  for (let x = b.x0 + step / 2; x < b.x1; x += step) for (let y = b.y0 + step / 2; y < b.y1; y += step) if (inPoly(x, y, P.xy)) out.push(x, y);
  if (!out.length) out.push(...centroidXY(P.xy));
  P.samples = out;
  return out;
}
// share of A's sample points inside any polygon of list
function shareIn(A, list) {
  const s = samples(A);
  let hit = 0;
  for (let i = 0; i < s.length; i += 2) {
    const x = s[i];
    const y = s[i + 1];
    for (const B of list) {
      if (x < B.box.x0 || x > B.box.x1 || y < B.box.y0 || y > B.box.y1) continue;
      if (inPoly(x, y, B.xy)) {
        hit++;
        break;
      }
    }
  }
  return (hit * 2) / s.length;
}
const boxHit = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

// A uniform grid over polygons (by bbox).
function makeIndex(cell) {
  const m = new Map();
  const keyOf = (i, j) => i * 100003 + j;
  return {
    add(P) {
      const b = P.box;
      for (let i = Math.floor(b.x0 / cell); i <= Math.floor(b.x1 / cell); i++) {
        for (let j = Math.floor(b.y0 / cell); j <= Math.floor(b.y1 / cell); j++) {
          const k = keyOf(i, j);
          let a = m.get(k);
          if (!a) m.set(k, (a = []));
          a.push(P);
        }
      }
    },
    query(b) {
      const out = new Set();
      for (let i = Math.floor(b.x0 / cell); i <= Math.floor(b.x1 / cell); i++) {
        for (let j = Math.floor(b.y0 / cell); j <= Math.floor(b.y1 / cell); j++) {
          const a = m.get(keyOf(i, j));
          if (a) for (const P of a) if (boxHit(P.box, b)) out.add(P);
        }
      }
      return [...out];
    },
  };
}
const polyOf = (ll, extra = {}) => {
  const xy = ll.map(toXY);
  return { xy, box: bboxOf(xy), ...extra };
};

// ------------------------------------------------------------ OSM and landmarks
function loadOsm() {
  const osm = [];
  const core = JSON.parse(readFileSync(dataPath('buildings.json'), 'utf8'));
  for (const b of core.buildings) if (Array.isArray(b.p) && b.p.length >= 3) osm.push(polyOf(b.p, { h: b.h, src: 'core' }));
  const nCore = osm.length;
  const dir = dataPath('tiles');
  for (const f of readdirSync(dir)) {
    if (!/^\d+_\d+\.json$/.test(f)) continue;
    for (const b of decodeTile(JSON.parse(readFileSync(join(dir, f), 'utf8')))) osm.push(polyOf(b.p, { h: b.h, src: 'tile' }));
  }
  const marks = [];
  const fp = JSON.parse(readFileSync(dataPath('footprints.json'), 'utf8'));
  for (const [id, v] of Object.entries(fp)) {
    if (!v || typeof v !== 'object') continue;
    if (Array.isArray(v.outline) && v.outline.length >= 3) marks.push(polyOf(v.outline, { id }));
    // a street, a path or a flight of stairs is a line (closed: false), not an area
    for (const p of v.parts || []) if (Array.isArray(p.pts) && p.pts.length >= 3 && p.closed !== false) marks.push(polyOf(p.pts, { id, tag: p.tag }));
  }
  console.log(`build: OSM ${nCore} core + ${osm.length - nCore} tile buildings, ${marks.length} landmark outlines/parts`);
  return { osm, marks };
}

// OSM open spaces for the centre-blob test: parks, gardens, grass, water
// (data/nature.json areas, outer rings) and pedestrian areas and squares
// (data/streetscape.json areas). Missing files give no open spaces.
const OPEN_KINDS = new Set(['park', 'garden', 'grass', 'water', 'forest', 'scrub', 'farmland', 'orchard', 'vineyard']);
function loadOpenSpaces() {
  const out = [];
  const nat = dataPath('nature.json');
  if (existsSync(nat)) {
    for (const a of JSON.parse(readFileSync(nat, 'utf8')).areas || []) {
      if (!OPEN_KINDS.has(a.k)) continue;
      const ring = Array.isArray(a.r?.[0]?.[0]) ? a.r[0] : a.r;
      if (Array.isArray(ring) && ring.length >= 3) out.push(polyOf(ring, { k: a.k }));
    }
  }
  const st = dataPath('streetscape.json');
  if (existsSync(st)) for (const a of JSON.parse(readFileSync(st, 'utf8')).areas || []) if (Array.isArray(a.r) && a.r.length >= 3) out.push(polyOf(a.r, { k: a.k }));
  return out;
}

// ------------------------------------------------------------ build
function heightOf(P, near) {
  if (P.msH > 0) return Math.min(60, Math.max(3, Math.round(P.msH * 2) / 2));
  const a = P.area;
  const cls = a <= 80 ? 4 : a <= 200 ? 7 : a <= 600 ? 10 : 12;
  let h = cls;
  if (a > 80 && near.n >= 3) {
    h = (cls + near.mean) / 2;
    const [cx, cy] = P.c;
    if (Math.hypot(cx - CENTRE[0], cy - CENTRE[1]) < CENTRE_R && near.mean > cls) h += 2;
  }
  return Math.min(40, Math.max(3, Math.round(h * 2) / 2));
}

const tileBox = (x, y) => ({ s: G.bbox.s + y * G.dLat, w: G.bbox.w + x * G.dLon, n: G.bbox.s + (y + 1) * G.dLat, e: G.bbox.w + (x + 1) * G.dLon });
const isCoreTile = (x, y) => x >= G.core.x0 && x < G.core.x1 && y >= G.core.y0 && y < G.core.y1;
const inCore = ([la, lo]) => la >= CORE_BBOX.s && la < CORE_BBOX.n && lo >= CORE_BBOX.w && lo < CORE_BBOX.e;

function enc(pts, o) {
  const out = [];
  let px = null;
  let py = null;
  for (const [la, lo] of pts) {
    const x = q5(lo) - o[1];
    const y = q5(la) - o[0];
    if (px === null) out.push(x, y);
    else if (x !== px || y !== py) out.push(x - px, y - py);
    else continue;
    px = x;
    py = y;
  }
  return out;
}

// Main-road and bridge corridors as xy segments with a half width (metres):
// the core from data/roads.json (real lane counts), the ring from the
// streamed tiles (class defaults). Minor streets are ignored: houses stand
// close to them and the ML outlines there are usually right.
function loadRoadSegs() {
  const segs = [];
  const push = (ll, half, minor = false) => {
    const xy = ll.map(toXY);
    for (let i = 1; i < xy.length; i++) segs.push({ a: xy[i - 1], b: xy[i], half, minor, box: { x0: Math.min(xy[i - 1][0], xy[i][0]), x1: Math.max(xy[i - 1][0], xy[i][0]), y0: Math.min(xy[i - 1][1], xy[i][1]), y1: Math.max(xy[i - 1][1], xy[i][1]) } });
  };
  const DEFAULT_W = { primary: 10, secondary: 7, minor: 5 };
  const core = JSON.parse(readFileSync(dataPath('roads.json'), 'utf8'));
  for (const f of core.features || []) {
    const t = f.t || {};
    const bridge = !!t.br;
    if (f.kind !== 'primary' && f.kind !== 'secondary' && f.kind !== 'minor') continue;
    const lanes = t.ln > 0 ? t.ln : 2;
    const wide = /motorway|trunk/.test(t.hw || '');
    const widthM = Math.max(DEFAULT_W[f.kind] || 5, lanes * 3.5 + (wide ? 3 : 0));
    // minor streets count only for elongated polygons (see inCorridor)
    push(f.pts, widthM / 2 + (bridge ? 3 : 2), f.kind === 'minor' && !bridge);
  }
  const idxFile = dataPath('tiles', 'index.json');
  if (existsSync(idxFile)) {
    const idx = JSON.parse(readFileSync(idxFile, 'utf8'));
    const kinds = idx.kinds?.r || [];
    for (const t of idx.tiles || []) {
      const file = dataPath('tiles', `${t.x}_${t.y}.json`);
      if (!existsSync(file)) continue;
      const tile = JSON.parse(readFileSync(file, 'utf8'));
      for (const rec of tile.r || []) {
        const kind = kinds[rec[0]];
        if (kind !== 'primary' && kind !== 'secondary' && kind !== 'minor') continue;
        const pts = [];
        let x = 0;
        let y = 0;
        for (let i = 1; i + 1 < rec.length; i += 2) {
          x += rec[i];
          y += rec[i + 1];
          pts.push([(tile.o[0] + y) / 1e5, (tile.o[1] + x) / 1e5]);
        }
        if (pts.length >= 2) push(pts, DEFAULT_W[kind] / 2 + 2, kind === 'minor');
      }
    }
  }
  return segs;
}

function build() {
  if (!existsSync(BBOX_FILE)) throw new Error(`no ${dataRel('.cache', 'ms-raw', 'bbox.json')}: run with --fetch first`);
  const raw = JSON.parse(readFileSync(BBOX_FILE, 'utf8'));
  const { osm, marks } = loadOsm();
  const osmIdx = makeIndex(50);
  for (const P of osm) osmIdx.add(P);
  const markIdx = makeIndex(100);
  for (const P of marks) markIdx.add(P);
  // OSM heights by centroid, for the neighbour mean
  const hIdx = new Map();
  const HC = NEAR_M;
  for (const P of osm) {
    if (!(P.h > 0)) continue;
    const [cx, cy] = centroidXY(P.xy);
    const k = `${Math.floor(cx / HC)},${Math.floor(cy / HC)}`;
    let a = hIdx.get(k);
    if (!a) hIdx.set(k, (a = []));
    a.push(cx, cy, P.h);
  }
  const nearOf = ([x, y]) => {
    let n = 0;
    let s = 0;
    const i0 = Math.floor(x / HC);
    const j0 = Math.floor(y / HC);
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        const a = hIdx.get(`${i},${j}`);
        if (!a) continue;
        for (let k = 0; k < a.length; k += 3) {
          if (Math.hypot(a[k] - x, a[k + 1] - y) <= NEAR_M) {
            n++;
            s += a[k + 2];
          }
        }
      }
    }
    return { n, mean: n ? s / n : 0 };
  };

  const c = { scanned: raw.scanned, nearBbox: raw.polys.length, exactDupFiles: raw.exactDup, inBbox: 0, degenerate: 0, sliver: 0, dupOsm: 0, dupLandmark: 0, dupMs: 0, msHeight: 0, core: 0, ring: 0, excluded: 0 };
  // ---- exclusion list (data/overrides/buildings-exclude.json, authored input):
  // an excluded ring acts as if the source never had it. The filter sits in
  // front of every duplicate test, so an excluded ring blocks no neighbour.
  const EXCLUDE = dataPath('overrides', 'buildings-exclude.json');
  const ex = makeExclusions(existsSync(EXCLUDE) ? checkExclusions(JSON.parse(readFileSync(EXCLUDE, 'utf8'))) : []);
  if (ex.duplicate.length) {
    for (const d of ex.duplicate) console.log(`exclusion entry ${d.i} (report #${d.report}) repeats an earlier entry`);
    throw new Error('duplicate exclusion entries');
  }
  const excluded = (P, why) => {
    const e = ex.isExcluded(P.ll);
    if (!e) return false;
    c.excluded++;
    if (args.includes('--why')) console.log(`excluded ${why} ${P.ll[0].join(',')} ${Math.abs(area(P.ll.map(toXY))).toFixed(0)} m2 report #${e.report}`);
    return true;
  };
  const cand = [];
  for (const rec of raw.polys) {
    let ring = rec.r;
    const c0 = ring[0];
    if (ring.length > 1 && c0[0] === ring.at(-1)[0] && c0[1] === ring.at(-1)[1]) ring = ring.slice(0, -1);
    let ll = simplifyRing(ring, SIMPLIFY_M).map(([la, lo]) => [r5(la), r5(lo)]);
    ll = ll.filter((p, i) => {
      const n = ll[(i + 1) % ll.length];
      return p[0] !== n[0] || p[1] !== n[1];
    });
    if (ll.length < 3) {
      c.degenerate++;
      continue;
    }
    const P = polyOf(ll, { ll, msH: rec.h });
    P.c = centroidXY(P.xy);
    const cLL = [ORIGIN.lat + P.c[1] / 111320, ORIGIN.lon + P.c[0] / (111320 * Math.cos((ORIGIN.lat * Math.PI) / 180))];
    if (cLL[0] < WIDE.s || cLL[0] >= WIDE.n || cLL[1] < WIDE.w || cLL[1] >= WIDE.e) continue;
    if (cLL[0] < G.bbox.s || cLL[0] >= G.bbox.n || cLL[1] < G.bbox.w || cLL[1] >= G.bbox.e) continue;
    c.inBbox++;
    P.cLL = cLL;
    P.area = Math.abs(area(P.xy));
    if (P.area < MIN_M2) {
      c.sliver++;
      continue;
    }
    cand.push(P);
  }

  // overlap with OSM / landmarks: >= 30 % of either polygon
  const overlaps = (P, list) => {
    if (!list.length) return false;
    if (shareIn(P, list) >= OVERLAP) return true;
    for (const B of list) if (shareIn(B, [P]) >= OVERLAP) return true;
    return false;
  };
  // ---- road corridors: the ML model often outlines viaducts, wide roads
  // and interchanges as "buildings" (they extrude into long blocks with
  // windows). Drop any polygon whose sample points lie mostly inside the
  // corridor of a main road (real width + 2 m margin) or of any bridge.
  const roadSegs = loadRoadSegs();
  const segIdx = makeIndex(100);
  for (const s of roadSegs) segIdx.add(s);
  const distToSeg = (x, y, s) => {
    const dx = s.b[0] - s.a[0];
    const dy = s.b[1] - s.a[1];
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / l2));
    return Math.hypot(x - (s.a[0] + t * dx), y - (s.a[1] + t * dy));
  };
  // A viaduct outline is long and thin and follows the road on top of it,
  // whatever the road's class; a house beside a minor street is not.
  const elongated = (P) => {
    const diag = Math.hypot(P.box.x1 - P.box.x0, P.box.y1 - P.box.y0);
    const width = P.area / Math.max(diag, 1);
    return diag >= 45 && diag / Math.max(width, 1) >= 4;
  };
  const inCorridor = (P) => {
    const near = segIdx.query({ x0: P.box.x0 - 20, x1: P.box.x1 + 20, y0: P.box.y0 - 20, y1: P.box.y1 + 20 });
    if (!near.length) return false;
    const pts = samples(P);
    const n = pts.length / 2;
    let hitMain = 0;
    let hitAny = 0;
    for (let i = 0; i < pts.length; i += 2) {
      let main = false;
      let any = false;
      for (const s of near) {
        if (distToSeg(pts[i], pts[i + 1], s) <= s.half) {
          any = true;
          if (!s.minor) {
            main = true;
            break;
          }
        }
      }
      if (main) hitMain++;
      if (any) hitAny++;
    }
    if (hitMain / n >= 0.6) return true;
    return elongated(P) && hitAny / n >= 0.5;
  };
  c.roadCorridor = 0;
  // ---- big ML blobs in the historic centre: a large polygon with no OSM
  // building under it may be a square or a garden the model mistook for a
  // roof (Campo da Vinha, 3 000 m²), or one outline over a whole block of
  // houses and yards (Rua do Raio to the Avenida Central, 27 000 m²). It may
  // also be a real hall or wing OSM lacks (the 1 900 m² wing behind Rua do
  // Raio). So a big centre polygon goes only when it is block-sized, or when
  // a quarter of it lies on an OSM open space (park, garden, grass, water,
  // pedestrian area or square: data/nature.json, data/streetscape.json).
  const CENTRE_R = 700; // m around the Sé
  const CENTRE_MAX_M2 = 1200;
  const CENTRE_BLOCK_M2 = 6000;
  const OPEN_SHARE = 0.25;
  const openIdx = makeIndex(100);
  for (const P of loadOpenSpaces()) openIdx.add(P);
  const centreBlob = (P) => {
    if (Math.hypot(P.c[0] - CENTRE[0], P.c[1] - CENTRE[1]) > CENTRE_R || P.area <= CENTRE_MAX_M2) return false;
    if (P.area > CENTRE_BLOCK_M2) return true;
    const open = openIdx.query(P.box);
    return open.length > 0 && shareIn(P, open) >= OPEN_SHARE;
  };
  c.centreBlob = 0;
  c.centreKept = 0; // big centre polygons the open-space test keeps

  // ---- open ground, anywhere in the bbox (scripts/open-space.mjs). A small
  // ML outline that stands mostly on OSM open ground (park, garden, grass,
  // water, pedestrian area or square) or that a footway runs through is
  // usually a tree crown or a shadow, not a house (Braga, issue 3: a 9 m
  // octagon on a grass footway). A real kiosk or pavilion that OSM maps is
  // an OSM building, so it never gets here. Larger outlines stay: a hall in
  // a park is often real and OSM lacks it (scripts/audit-osm.mjs lists them).
  // The limits come from the audit of the 82 600 drawn outlines: see
  // docs/evidence/osm-audit/.
  // (open: >= 50 % of an outline of <= 200 m²; foot: a footway runs >= 3 m
  // through an outline of <= 150 m², 1.5 m from its edge)
  const ground = loadOpenSpace();
  c.openGround = 0;
  c.footCrossed = 0;
  const onGround = (P, tag) => {
    if (P.area > Math.max(OPEN_GROUND_MAX_M2, FOOT_CROSS_MAX_M2)) return false;
    const kind = groundVerdict(ground.test(P.xy, P.box, samples(P)), P.area);
    if (!kind) return false;
    if (kind === 'open') c.openGround++;
    else c.footCrossed++;
    if (args.includes('--why')) console.log(`${kind === 'open' ? 'open ground' : 'footway'} ${tag} ${P.cLL.map((v) => v.toFixed(5)).join(',')} ${P.area.toFixed(0)} m2`);
    return true;
  };

  // ---- stable order: the facade seed of an MS building is its index in its
  // file (src/buildings-ms.js J.seed + i), so a building already written
  // keeps its index and a new one goes last; a re-run does not re-roll the
  // facades of the houses that were there before. Written buildings also go
  // first through the duplicate test, so a new outline never displaces one.
  const prevOrder = (list) => new Map(list.map((rec, i) => [rec, i]));
  const prevCore = existsSync(OUT_CORE) ? prevOrder(JSON.parse(readFileSync(OUT_CORE, 'utf8')).buildings.map((b) => outlineKey(b.p))) : new Map();
  const prevTiles = new Map();
  if (existsSync(OUT_DIR)) {
    for (const f of readdirSync(OUT_DIR)) {
      if (!/^\d+_\d+\.json$/.test(f)) continue;
      const t = JSON.parse(readFileSync(join(OUT_DIR, f), 'utf8'));
      prevTiles.set(f.replace('.json', ''), prevOrder(t.b.map((rec) => outlineKey(decodeTile({ o: t.o, b: [rec] })[0]?.p || []))));
    }
  }
  const prevTile = (x, y) => prevTiles.get(`${x}_${y}`) || new Map();
  const written = new Set([...prevCore.keys(), ...[...prevTiles.values()].flatMap((m) => [...m.keys()])]);
  const stable = (list, prev) => {
    const at = (P) => prev.get(outlineKey(P.ll)) ?? Infinity;
    return list.map((P, i) => ({ P, i, at: at(P) })).sort((a, b) => a.at - b.at || a.i - b.i).map((e) => e.P);
  };
  c.newCore = 0;
  c.newRing = 0;

  // ---- traced outlines (data/buildings-traced.json): buildings neither OSM
  // nor a usable Microsoft outline has, drawn by hand over the open DGT
  // orthophotos. OSM and the landmarks win over them; they win over Microsoft.
  const traced = [];
  const tracedIdx = makeIndex(50);
  c.traced = 0;
  c.tracedDup = 0;
  c.tracedOnGround = 0;
  if (existsSync(TRACED)) {
    for (const b of JSON.parse(readFileSync(TRACED, 'utf8')).buildings || []) {
      let ll = (b.p || []).map(([la, lo]) => [r5(la), r5(lo)]);
      ll = ll.filter((p, i) => {
        const n = ll[(i + 1) % ll.length];
        return p[0] !== n[0] || p[1] !== n[1];
      });
      if (ll.length < 3 || !(b.h > 0)) throw new Error(`${dataRel('buildings-traced.json')}: a building needs p (3+ points) and h > 0: ${JSON.stringify(b).slice(0, 120)}`);
      if (excluded({ ll }, 'traced')) continue; // never reaches tracedIdx, so it blocks no MS outline
      const P = polyOf(ll, { ll, msH: -1, traced: true, row: b.file === 'street-rows.json', h: b.h });
      P.c = centroidXY(P.xy);
      P.cLL = toLL(P.c);
      P.area = Math.abs(area(P.xy));
      if (overlaps(P, markIdx.query(P.box)) || overlaps(P, osmIdx.query(P.box))) {
        c.tracedDup++;
        if (args.includes('--why')) console.log(`traced outline under OSM or a landmark now, dropped: ${P.cLL.map((v) => v.toFixed(5)).join(',')} ${P.area.toFixed(0)} m2`);
        continue;
      }
      // reported, never dropped: a traced outline has a person behind it
      const g = ground.test(P.xy, P.box, samples(P));
      if (g.open >= OPEN_GROUND_SHARE || g.footM >= FOOT_MIN_M) {
        c.tracedOnGround++;
        console.log(`traced outline on OSM open ground or a footway (kept): ${P.cLL.map((v) => v.toFixed(5)).join(',')} ${P.area.toFixed(0)} m2, open ${(g.open * 100).toFixed(0)} %, footway ${g.footM.toFixed(1)} m`);
      }
      tracedIdx.add(P);
      traced.push(P);
      c.traced++;
    }
  }

  // ---- streets: an outline that lies on a carriageway or a pedestrian area
  // (scripts/road-overlap.mjs: ON_STREET) is cut at the street. The ML model
  // outlines a whole row and the street between its houses, and a remainder
  // piece may take in the street as well. The pieces clear of the street (0.5 m
  // of kerb) go on as outlines of their own; a sliver goes. A road tunnel or a
  // bridge is no street here, so a house under a deck stays whole.
  const roadMask = loadRoadMask();
  c.streetCut = 0;
  c.streetPieces = 0;
  c.streetGone = 0;
  const clipStreet = (P) => {
    const rings = clipOutOfStreets(roadMask, P.xy);
    if (!rings) return [P];
    const out = [];
    for (const ring of rings) {
      let ll = ring.map((p) => toLL(p).map(r5));
      ll = ll.filter((p, i) => {
        const n = ll[(i + 1) % ll.length];
        return p[0] !== n[0] || p[1] !== n[1];
      });
      if (ll.length < 3) continue;
      const Q = polyOf(ll, { ll, msH: P.msH, rem: P.rem });
      Q.area = Math.abs(area(Q.xy));
      if (Q.area < STREET_PIECE_M2) continue;
      Q.c = centroidXY(Q.xy);
      Q.cLL = toLL(Q.c);
      out.push(Q);
    }
    c.streetCut++;
    c.streetPieces += out.length;
    if (!out.length) c.streetGone++;
    return out;
  };
  {
    const pieces = [];
    for (const P of cand.flatMap(clipStreet)) if (!excluded(P, 'candidate')) pieces.push(P);
    cand.length = 0;
    cand.push(...pieces);
  }

  // ---- roof gate, pre-pass (docs/specs/ms-gates-v2.md, 6.5). Every cand outline gets P.roof from
  // roofVerdict, cell by cell (one decoded cell in memory), before any duplicate test. The verdict
  // depends on the outline and the model only. --roof-cells runs the grouping only: no model, no
  // cache, writes the cell list and exits 0 before any data write.
  if (ROOF_CELLS) {
    const n = new Map();
    let outlines = 0;
    for (const P of cand) {
      if (!inScope(P.xy)) continue;
      outlines++;
      const { i, j } = cellOf(P.xy);
      n.set(cellKey(i, j), (n.get(cellKey(i, j)) ?? 0) + 1);
    }
    const cells = [...n.entries()]
      .map(([key, k]) => ({ key, n: k }))
      .sort((a, b) => b.n - a.n || parseCellKey(a.key).i - parseCellKey(b.key).i || parseCellKey(a.key).j - parseCellKey(b.key).j);
    mkdirSync(dirname(ROOF_CELLS), { recursive: true });
    writeFileSync(ROOF_CELLS, JSON.stringify({ v: 1, cell: CELL_M, margin: MARGIN_M, res: RES_M, outlines, cells }) + '\n');
    console.log(`roof cells: ${outlines} in-scope outlines in ${cells.length} cells -> ${ROOF_CELLS}`);
    process.exit(0);
  }
  let roofModel = null;
  const roofList = [];
  if (ROOF_MODE !== 'off') {
    const idx = readIndex(ROOF_CACHE);
    if (!idx) {
      const msg = `roof gate skipped: no imagery cache at ${ROOF_CACHE}; this build equals --roof off`;
      if (ROOF_FLAG !== undefined) {
        console.error(msg.replace('roof gate skipped', `--roof ${ROOF_MODE}: no imagery cache`).replace('; this build equals --roof off', '; run --roof-cells and fetch-ms-ortho.mjs'));
        process.exit(1);
      }
      console.log(msg);
      ROOF_MODE = 'off';
    } else {
      roofModel = checkRoofModel(JSON.parse(readFileSync(ROOF_MODEL, 'utf8')));
      c.roofShadow = 0;
      c.roof = 0;
      c.roofOutOfScope = 0;
      c.roofEmpty = 0;
      c.roofNoImage = 0;
      const load = makeCellLoader(ROOF_CACHE, idx);
      const groups = new Map();
      for (const P of cand) {
        if (!inScope(P.xy)) {
          P.roof = { status: 'skip', reason: 'scope' };
          continue;
        }
        const { i, j } = cellOf(P.xy);
        const key = cellKey(i, j);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(P);
      }
      const keys = [...groups.keys()].sort((a, b) => parseCellKey(a).i - parseCellKey(b).i || parseCellKey(a).j - parseCellKey(b).j);
      const missing = [];
      let curKey = null;
      let curCell = null;
      const getCell = (k) => {
        if (k !== curKey) throw new Error(`roof pre-pass asked for cell ${k} while ${curKey} was loaded`);
        return curCell;
      };
      for (const key of keys) {
        curKey = key;
        curCell = load(key);
        if (!curCell) missing.push(key);
        for (const P of groups.get(key)) {
          P.roof = roofVerdict(P, roofModel, getCell);
          if (P.roof.status === 'noimage') c.roofNoImage++;
        }
      }
      curCell = null;
      if (ROOF_MODE === 'on' && missing.length) {
        throw new Error(`--roof on: ${missing.length} imagery cells are missing in ${ROOF_CACHE}, first ${missing.slice(0, 20).join(' ')}. Nothing written. Run: node scripts/fetch-ms-buildings.mjs --build --roof-cells output/ms-roof-cells.json, then node scripts/fetch-ms-ortho.mjs --cells output/ms-roof-cells.json`);
      }
      console.log(`roof gate ${ROOF_MODE}: ${keys.length} cells read, ${missing.length} missing`);
    }
  }
  // main loop call site: counts, --why and the report; true only in `on` for a drop
  const roofDrop = (P) => {
    if (ROOF_MODE === 'off' || !P.roof) return false;
    const v = P.roof;
    if (v.status === 'skip') {
      if (v.reason === 'scope') c.roofOutOfScope++;
      else if (v.reason === 'empty') c.roofEmpty++;
      return false;
    }
    if (v.status !== 'drop') return false;
    const id = outlineId(P.ll);
    if (ROOF_MODE === 'shadow') {
      c.roofShadow++;
      roofList.push({ id, stratum: inCore(P.cLL) ? 'core' : 'ring', lat: P.cLL[0], lon: P.cLL[1], area_m2: Math.round(P.area * 10) / 10, ring: P.ll, score: Math.round(v.score * 1e4) / 1e4 });
    } else c.roof++;
    if (args.includes('--why')) console.log(`roof ${P.cLL.map((x) => x.toFixed(5)).join(',')} ${P.area.toFixed(0)} m2 score ${v.score.toFixed(3)} ${id} ms`);
    return ROOF_MODE === 'on';
  };

  // ---- S2 tree-crown gate: a round, isolated blob of <= 150 m². In shadow
  // mode the outline stays and is listed; in `on` mode it drops.
  c.crownShadow = 0;
  c.crown = 0;
  const crownList = [];
  const crown = (P, tag) => {
    if (CROWN_MODE === 'off' || P.traced || P.area > CROWN.maxAreaM2) return false;
    const b = { x0: P.box.x0 - CROWN.minIsoM, y0: P.box.y0 - CROWN.minIsoM, x1: P.box.x1 + CROWN.minIsoM, y1: P.box.y1 + CROWN.minIsoM };
    const r = crownCheck(P.ll, [...osmIdx.query(b), ...markIdx.query(b), ...tracedIdx.query(b)]);
    if (!r.flagged) return false;
    const id = outlineId(P.ll);
    const rd = (v) => Math.round(v * 100) / 100;
    if (CROWN_MODE === 'shadow') {
      c.crownShadow++;
      crownList.push({ id, stratum: inCore(P.cLL) ? 'core' : 'ring', lat: P.cLL[0], lon: P.cLL[1], area_m2: rd(P.area), ring: P.ll, C: rd(r.m.C), R: rd(r.m.R), E: rd(r.m.E), D: rd(r.m.D), V: r.m.V, ISO: Number.isFinite(r.iso) ? rd(r.iso) : null });
    } else c.crown++;
    if (args.includes('--why')) console.log(`crown ${P.cLL.map((v) => v.toFixed(5)).join(',')} ${P.area.toFixed(0)} m2 C ${r.m.C.toFixed(2)} R ${r.m.R.toFixed(2)} E ${r.m.E.toFixed(2)} D ${r.m.D.toFixed(1)} V ${r.m.V} ISO ${r.iso} ${id} ${tag}`);
    return CROWN_MODE === 'on';
  };

  const kept = [];
  const dups = []; // dropped as a duplicate: the remainder pass looks at them again
  const msIdx = makeIndex(50);
  // written first, then larger first, so a seam duplicate keeps its larger copy
  for (const P of cand) P.was = written.has(outlineKey(P.ll));
  cand.sort((a, b) => b.was - a.was || b.area - a.area);
  c.dupTraced = 0;
  for (const P of cand) {
    if (inCorridor(P)) {
      c.roadCorridor++;
      continue;
    }
    if (centreBlob(P)) {
      c.centreBlob++;
      if (args.includes('--why')) console.log(`centre blob ${P.cLL.map((v) => v.toFixed(5)).join(',')} ${P.area.toFixed(0)} m2${P.area > CENTRE_BLOCK_M2 ? ' (block)' : ' (open space)'}`);
      continue;
    }
    if (onGround(P, 'ms')) continue;
    if (roofDrop(P)) continue; // before every duplicate test, like the exclusion filter: build 2 equals build 1
    if (overlaps(P, markIdx.query(P.box))) {
      c.dupLandmark++;
      dups.push(P);
      continue;
    }
    if (overlaps(P, osmIdx.query(P.box))) {
      c.dupOsm++;
      dups.push(P);
      continue;
    }
    if (overlaps(P, tracedIdx.query(P.box))) {
      c.dupTraced++;
      dups.push(P);
      continue;
    }
    if (overlaps(P, msIdx.query(P.box))) {
      c.dupMs++;
      dups.push(P);
      continue;
    }
    if (crown(P, 'ms')) continue;
    if (Math.hypot(P.c[0] - CENTRE[0], P.c[1] - CENTRE[1]) <= CENTRE_R && P.area > CENTRE_MAX_M2) c.centreKept++;
    msIdx.add(P);
    kept.push(P);
  }

  // ---- remainders: an outline dropped as a duplicate often covers more
  // than the building it doubles: a whole row where OSM maps two houses. The
  // part of it that stands clear of every drawn building comes back as its
  // own outlines (scripts/remainder.mjs). Block-sized outlines stay out: they
  // hold yards and gardens. This pass runs after the main one and in a fixed
  // order (larger first, then by position), so a re-run cuts the same pieces
  // and every written building keeps its index.
  const REMAINDER_MAX_M2 = CENTRE_BLOCK_M2;
  const REMAINDER_MIN_M2 = 80;
  const REMAINDER_SHARE = 0.25;
  const TWIN_AREA = 0.4;
  const ROW_REST = { minArea: 40, open: 2 };
  c.rowRest = 0;
  c.remainderTwin = 0;
  c.remainder = 0;
  c.remainderFrom = 0;
  c.remainderHa = 0;
  if (!args.includes('--no-remainder')) {
    dups.sort((a, b) => b.area - a.area || a.c[0] - b.c[0] || a.c[1] - b.c[1]);
    for (const P of dups) {
      P.underRow = shareIn(P, tracedIdx.query(P.box).filter((T) => T.row)) > 0;
      const least = P.underRow ? ROW_REST.minArea : REMAINDER_MIN_M2;
      if (P.area > REMAINDER_MAX_M2 || P.area < least * 2) continue;
      const box = { x0: P.box.x0 - 4, y0: P.box.y0 - 4, x1: P.box.x1 + 4, y1: P.box.y1 + 4 };
      const blockers = [...markIdx.query(box), ...osmIdx.query(box), ...tracedIdx.query(box), ...msIdx.query(box)];
      // the twin of one drawn building (as large, and mostly under this
      // outline) is that building seen a few metres off: a tall house leans
      // in the aerial image and its outline takes in the wall and the shadow
      if (!P.underRow && blockers.some((B) => Math.abs(area(B.xy)) >= TWIN_AREA * P.area && shareIn(B, [P]) >= 0.5)) {
        c.remainderTwin++;
        continue;
      }
      const cut = remainderRings(P.xy, blockers.map((B) => B.xy), P.underRow ? ROW_REST : { minArea: REMAINDER_MIN_M2, open: 3 });
      // a small leftover of a large outline is the misfit round its buildings
      const rings = cut.reduce((s, r) => s + Math.abs(area(r)), 0) >= REMAINDER_SHARE * P.area || P.underRow ? cut : [];
      let any = false;
      for (const ring of rings) {
        let ll = ring.map((p) => toLL(p).map(r5));
        ll = ll.filter((p, i) => {
          const n = ll[(i + 1) % ll.length];
          return p[0] !== n[0] || p[1] !== n[1];
        });
        if (ll.length < 3) continue;
        const Q0 = polyOf(ll, { ll, msH: P.msH, rem: true });
        Q0.area = Math.abs(area(Q0.xy));
        if (Q0.area < least) continue;
        Q0.c = centroidXY(Q0.xy);
        Q0.cLL = toLL(Q0.c);
        // a piece on a street is cut at it, and what is left must still be a house
        for (const Q of clipStreet(Q0)) {
          if (Q !== Q0 && Q.area < least) continue;
          if (excluded(Q, 'remainder')) continue;
          // the same tests an outline of its own would meet
          if (inCorridor(Q) || centreBlob(Q) || onGround(Q, 'remainder') || overlaps(Q, blockers) || crown(Q, 'remainder')) continue;
          msIdx.add(Q);
          kept.push(Q);
          c.remainder++;
          if (P.underRow) c.rowRest++;
          c.remainderHa += Q.area / 1e4;
          any = true;
        }
      }
      if (any) c.remainderFrom++;
    }
    c.remainderHa = +c.remainderHa.toFixed(1);
  }
  for (const P of traced) kept.push(P);
  // an entry that no candidate, remainder piece or traced outline matched is
  // stale (an MS refresh or a new street cut changed the ring): stop before any write
  const stale = ex.stale();
  if (stale.length) {
    const entries = JSON.parse(readFileSync(EXCLUDE, 'utf8')).entries;
    for (const s of stale) console.log(`stale exclusion entry ${s.i} (report #${s.report}), first vertex ${entries[s.i].ring[0].join(',')}`);
    throw new Error(`${stale.length} stale exclusion entries in ${dataRel('overrides', 'buildings-exclude.json')}: delete or re-add them`);
  }

  // heights, split core / ring
  const coreP = [];
  const ringTiles = new Map();
  const hist = {};
  for (const P of kept) {
    const h = P.traced ? Math.min(60, Math.max(3, Math.round(P.h * 2) / 2)) : heightOf(P, P.msH > 0 ? null : nearOf(P.c));
    if (P.msH > 0) c.msHeight++;
    hist[h] = (hist[h] || 0) + 1;
    P.hOut = h;
    if (inCore(P.cLL)) {
      coreP.push(P);
      c.core++;
      continue;
    }
    const x = Math.floor((P.cLL[1] - G.bbox.w) / G.dLon);
    const y = Math.floor((P.cLL[0] - G.bbox.s) / G.dLat);
    if (x < 0 || y < 0 || x >= G.nx || y >= G.ny || isCoreTile(x, y)) continue;
    const key = `${x}_${y}`;
    let T = ringTiles.get(key);
    if (!T) ringTiles.set(key, (T = { x, y, list: [] }));
    T.list.push(P);
    c.ring++;
  }

  // ---- write the core
  // A building cut at a street or gone leaves a place: a new outline takes the
  // nearest free place within 30 m, the rest go last, and a hole left over is
  // closed from the end (scripts/stable-order.mjs), so the others keep their index.
  const keyXY = (key) => {
    const v = key.split(';').map((s) => toXY(s.split(',').map((n) => +n / 1e5)));
    return [v.reduce((s, p) => s + p[0], 0) / v.length, v.reduce((s, p) => s + p[1], 0) / v.length];
  };
  const prevCoreKeys = [...prevCore.entries()].sort((a, b) => a[1] - b[1]).map(([key]) => ({ key, x: keyXY(key)[0], y: keyXY(key)[1] }));
  const coreNext = coreP.map((P) => ({ key: outlineKey(P.ll), x: P.c[0], y: P.c[1] }));
  const coreSo = stableOrder(prevCoreKeys, coreNext);
  c.coreOrder = { kept: coreSo.kept, redrawnInPlace: coreSo.changed, added: coreSo.added, moved: coreSo.moved, gone: coreSo.gone };
  // a ring building the OSM tiles now draw is dropped: its place goes to a
  // new building, else to the last one, so the rest keep their index.
  // Every order is computed and checked before any file is written.
  const tilePlans = [...ringTiles.values()].sort((a, b) => a.y - b.y || a.x - b.x).map((T) => {
    const prev = prevTile(T.x, T.y);
    const prevKeys = [...prev.entries()].sort((a, b) => a[1] - b[1]).map(([key]) => ({ key, x: keyXY(key)[0], y: keyXY(key)[1] }));
    const nextKeys = T.list.map((P) => ({ key: outlineKey(P.ll), x: P.c[0], y: P.c[1] }));
    return { T, prev, prevKeys, nextKeys, so: stableOrder(prevKeys, nextKeys) };
  });
  c.ringOrder = { tiles: tilePlans.length, moved: tilePlans.reduce((s, p) => s + p.so.moved, 0) };
  const violations = [
    ...placeViolations(prevCoreKeys, coreNext, coreSo.order).map((i) => `core place ${i}`),
    ...tilePlans.flatMap((p) => placeViolations(p.prevKeys, p.nextKeys, p.so.order).map((i) => `tile ${p.T.x}_${p.T.y} place ${i}`)),
  ];
  if (violations.length) throw new Error(`stable order broken, nothing written: ${violations.slice(0, 10).join(', ')}${violations.length > 10 ? ` (+${violations.length - 10})` : ''}`);
  console.log(`stable order: no violations (core ${coreNext.length}, tiles ${tilePlans.length})`);
  const coreList = coreSo.order.map((j) => coreP[j]).map((P) => {
    if (!prevCore.has(outlineKey(P.ll))) c.newCore++;
    return { p: P.ll, h: P.hOut, k: P.traced ? 'dgt' : 'ms' };
  });
  const coreDoc = {
    origin: ORIGIN,
    bbox: CORE_BBOX,
    source: 'Microsoft Global ML Building Footprints, ODbL 1.0 (https://github.com/microsoft/GlobalMLBuildingFootprints)' + (traced.length ? '; k "dgt": outlines traced over the DGT orthophotos of 2021 or cut out of the DGT LiDAR building map of 2024, CC BY 4.0 (data/buildings-traced.json)' : ''),
    fetched: raw.fetched,
    buildings: coreList,
  };
  const coreJson = JSON.stringify(coreDoc);
  writeFileSync(OUT_CORE, coreJson);

  // ---- write the ring tiles
  mkdirSync(OUT_DIR, { recursive: true });
  const index = [];
  const want = new Set();
  let total = 0;
  for (const { T, prev, so } of tilePlans) {
    const box = tileBox(T.x, T.y);
    const o = [q5(box.s), q5(box.w)];
    const out = { v: 1, x: T.x, y: T.y, bbox: [box.s, box.w, box.n, box.e].map((v) => +v.toFixed(6)), o, b: [], r: [], w: [], a: [] };
    const nextList = T.list;
    for (const P of so.order.map((j) => nextList[j])) {
      if (!prev.has(outlineKey(P.ll))) c.newRing++;
      out.b.push([Math.round(P.hOut * 10), 0, ...enc(P.ll, o)]);
    }
    const json = JSON.stringify(out);
    const key = `${T.x}_${T.y}`;
    writeFileSync(join(OUT_DIR, `${key}.json`), json);
    want.add(`${key}.json`);
    const bytes = Buffer.byteLength(json);
    total += bytes;
    index.push({ x: T.x, y: T.y, bbox: out.bbox, n: out.b.length, bytes, gz: gzipSync(json).length });
  }
  for (const f of readdirSync(OUT_DIR)) if (/^\d+_\d+\.json$/.test(f) && !want.has(f)) unlinkSync(join(OUT_DIR, f));
  const doc = {
    v: 1,
    source: coreDoc.source,
    fetched: raw.fetched,
    origin: ORIGIN,
    core: CORE_BBOX,
    grid: { bbox: G.bbox, nx: G.nx, ny: G.ny, dLat: G.dLat, dLon: G.dLon, core: G.core },
    kinds: { b: ['ms'] },
    bytes: total,
    gz: index.reduce((s, t) => s + t.gz, 0),
    count: c.ring,
    tiles: index,
  };
  writeFileSync(join(OUT_DIR, 'index.json'), JSON.stringify(doc));

  // ---- report
  const school = SCHOOL ? toXY(SCHOOL) : null;
  const within = (list) => list.filter((P) => Math.hypot(P.c[0] - school[0], P.c[1] - school[1]) <= 150).length;
  for (const P of osm) P.c = centroidXY(P.xy);
  const osmNear = school ? within(osm) : 0;
  const msNear = school ? within(kept) : 0;
  const coreBytes = Buffer.byteLength(coreJson);
  if (CROWN_REPORT && CROWN_MODE === 'shadow') {
    crownList.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    writeFileSync(CROWN_REPORT, JSON.stringify({ rule: CROWN, flagged: crownList }, null, 1) + '\n');
    console.log(`crown report: ${crownList.length} flagged -> ${CROWN_REPORT}`);
  }
  if (ROOF_REPORT && ROOF_MODE === 'shadow') {
    roofList.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const head = JSON.stringify({ rule: roofModel.rule, threshold: roofModel.threshold });
    mkdirSync(dirname(ROOF_REPORT), { recursive: true });
    writeFileSync(ROOF_REPORT, `{"model":${head},"flagged":[\n${roofList.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`);
    console.log(`roof report: ${roofList.length} flagged -> ${ROOF_REPORT}`);
  }
  console.log('counts', c);
  console.log('heights (m: count)', hist);
  console.log(`core: ${c.core} buildings, ${(coreBytes / 1048576).toFixed(2)} MB (${(gzipSync(coreJson).length / 1048576).toFixed(2)} MB gzip)`);
  console.log(`ring: ${c.ring} buildings in ${index.length} tiles, ${(total / 1048576).toFixed(2)} MB (${(doc.gz / 1048576).toFixed(2)} MB gzip), largest ${Math.max(...index.map((t) => t.bytes)) / 1024 | 0} KB`);
  if (school) console.log(`school (150 m): OSM ${osmNear}, MS added ${msNear}, total ${osmNear + msNear}`);
}

if (DO_FETCH) await fetchAll();
if (DO_BUILD) build();
