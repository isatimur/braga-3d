// Print the exclusion entry for the MS or traced outline that holds a point.
// It never writes a file: paste the printed line into
// data/overrides/buildings-exclude.json (entries). See docs/specs/osm-buildings-v1.md.
//
//   node scripts/ms-exclude-add.mjs <lat>,<lon> --report <N> --reason "<text>" [--city <id>]
//
// Exit 0: one line per MS or traced outline that holds the point.
// Exit 1: the point lies in an OSM building ("cannot exclude") or in no outline.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { toXY, dataPath } from './geo-lib.mjs';
import { inPoly } from './open-space.mjs';
import { decodeTile, checkExclusions } from './ms-gates.mjs';

const args = process.argv.slice(2);
const val = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const point = args.find((a) => /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(a));
const report = Number(val('--report'));
const reason = val('--reason');
if (!point || !Number.isInteger(report) || report < 1 || !reason) {
  console.error('usage: node scripts/ms-exclude-add.mjs <lat>,<lon> --report <N> --reason "<text>" [--city <id>]');
  process.exit(1);
}
const [lat, lon] = point.split(',').map(Number);
const [px, py] = toXY([lat, lon]);
const holds = (ll) => {
  const xy = ll.map(toXY);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of xy) (x0 = Math.min(x0, x), y0 = Math.min(y0, y), x1 = Math.max(x1, x), y1 = Math.max(y1, y));
  return px >= x0 && px <= x1 && py >= y0 && py <= y1 && inPoly(px, py, xy);
};
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const inBox = ([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e;

function tilesOf(dir) {
  const idx = join(dir, 'index.json');
  if (!existsSync(idx)) return [];
  return readJson(idx).tiles.filter((t) => inBox(t.bbox)).map((t) => readJson(join(dir, `${t.x}_${t.y}.json`)));
}

const hits = [];
const core = dataPath('buildings-ms.json');
if (existsSync(core)) for (const b of readJson(core).buildings) if (holds(b.p)) hits.push(b.p);
for (const t of tilesOf(dataPath('tiles-ms'))) for (const b of decodeTile(t)) if (holds(b.p)) hits.push(b.p);

if (hits.length) {
  const today = new Date().toISOString().slice(0, 10);
  for (const ring of hits) {
    const entry = { report, reason, added: today, ring };
    checkExclusions({ v: 1, entries: [entry] }); // same rules as the build
    console.log(JSON.stringify(entry));
  }
  if (hits.length > 1) console.error(`note: ${hits.length} outlines hold this point; paste the one you mean`);
  process.exit(0);
}

// no MS or traced outline: is it an OSM building?
let osm = false;
const core2 = dataPath('buildings.json');
if (existsSync(core2)) for (const b of readJson(core2).buildings) if (!osm && holds(b.p)) osm = true;
for (const t of tilesOf(dataPath('tiles'))) for (const b of decodeTile(t)) if (!osm && holds(b.p)) osm = true;
const fp = dataPath('footprints.json');
if (!osm && existsSync(fp)) {
  for (const v of Object.values(readJson(fp))) {
    if (!v || typeof v !== 'object') continue;
    if (Array.isArray(v.outline) && v.outline.length >= 3 && holds(v.outline)) osm = true;
    for (const part of v.parts || []) if (Array.isArray(part.pts) && part.pts.length >= 3 && part.closed !== false && holds(part.pts)) osm = true;
  }
}
console.log(osm ? 'OSM building: cannot exclude' : 'no outline here');
process.exit(1);
