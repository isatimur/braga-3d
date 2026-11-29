#!/usr/bin/env node
// How well roads.json matches OpenStreetMap in the walk districts
// (cities/<id>.json walk_districts). Measure only: it prints a table and
// never fails on the numbers. Node 22, no dependencies.
//
//   node scripts/check-osm.mjs                 (use the cached wide pull if there is one)
//   node scripts/check-osm.mjs --fetch         (ask Overpass again)
//   --once            with --fetch: one request to one mirror, no retry loop
//   --source osmapi   with --fetch: ask the OSM API map call, not Overpass
//                     (OVERPASS_URL=<mirror> picks the first Overpass mirror)
//   --write <file>    also save the table as Markdown (e.g. docs/osm-baseline-2026-11-27.md)
//   --city <id>       the city (default braga)
//
// The wide pull is independent of scripts/fetch-roads.mjs: every way with a
// highway tag inside each district box, whole geometry. It skips the ways
// the program does not count (access=private, indoor=yes,
// highway=construction; concepts_brief-osm-fidelity.md "Every way").
// Raw reply: <data dir>/.cache/osm-check-raw.json.gz (gitignored).
//
// Per highway class, inside the district boxes:
//   OSM m     length of the OSM ways
//   drawn m   length of the roads.json features (they are what src/roads.js draws)
//   drawn/OSM length-weighted coverage, the program's "matches OSM" number
//   by id     share of the OSM length whose way id is in roads.json
//   p95, max  distance (m) from drawn points (every 1 m along the lines) to
//             the OSM geometry of the same way (any OSM way when the id is
//             not in the pull)
// Exit 0 with the table; 1 when roads.json or the pull is missing; 77 when
// the city has no walk districts.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { CITY, overpass, readReply, toXY, dataPath, cachePath, dataRel } from './geo-lib.mjs';
import { lengthIn, clipLine, samples, distToLines, coverageTable } from './osm-measure.mjs';
import { passageTable } from './passage-measure.mjs';

const argv = process.argv.slice(2);
const flag = (k) => argv.includes('--' + k);
const arg = (k) => {
  const i = argv.indexOf('--' + k);
  const v = i >= 0 ? argv[i + 1] : undefined;
  return v === undefined || v.startsWith('--') ? null : v;
};

const districts = CITY.walk_districts || [];
if (!districts.length) {
  console.log(`skip: ${CITY.id} has no walk_districts`);
  process.exit(77);
}
const ROADS = dataPath('roads.json');
if (!existsSync(ROADS)) {
  console.log(`FAIL ${dataRel('roads.json')} is missing`);
  process.exit(1);
}
const RAW = cachePath('osm-check-raw.json.gz');
const SKIP = (t) => t.access === 'private' || t.indoor === 'yes' || t.highway === 'construction';
const STEP_M = 1;

// --source osmapi: the OSM API map call (one request per district box,
// the live database) when every Overpass mirror is down. The reply takes
// the Overpass shape: ways with their geometry; osm_base is the reply date.
async function osmApi() {
  const byId = new Map();
  let date = null;
  for (const d of districts) {
    const url = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${d.w},${d.s},${d.e},${d.n}`;
    console.log(`OSM API: ${url}`);
    const r = await fetch(url, { headers: { 'User-Agent': CITY.userAgent }, signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`OSM API HTTP ${r.status}`);
    date = new Date(r.headers.get('date') || Date.now()).toISOString().replace(/\.\d+Z$/, 'Z');
    const j = await r.json();
    const nodes = new Map(j.elements.filter((e) => e.type === 'node').map((e) => [e.id, e]));
    for (const e of j.elements) {
      if (e.type !== 'way' || !e.tags?.highway) continue;
      const geometry = e.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => ({ lat: n.lat, lon: n.lon }));
      if (geometry.length === e.nodes.length) byId.set(e.id, { type: 'way', id: e.id, tags: e.tags, nodes: e.nodes, geometry });
    }
  }
  return { elements: [...byId.values()], osm_base: date, source: 'osmapi' };
}

async function pull() {
  if (!flag('fetch') && existsSync(RAW)) {
    console.log(`using cached ${RAW}`);
    const raw = JSON.parse(gunzipSync(readFileSync(RAW)).toString('utf8'));
    return { ...readReply(raw), source: raw.source || 'overpass' };
  }
  let reply;
  if (arg('source') === 'osmapi') reply = await osmApi();
  else {
    const q = `[out:json][timeout:120];\n(\n${districts.map((d) => `  way["highway"](${d.s},${d.w},${d.n},${d.e});`).join('\n')}\n);\nout body geom;`;
    const once = flag('once');
    reply = { ...(await overpass(q, { label: 'check-osm', rounds: once ? 1 : 2, tries: once ? 1 : Infinity, full: true })), source: 'overpass' };
  }
  mkdirSync(dirname(RAW), { recursive: true });
  writeFileSync(RAW, gzipSync(JSON.stringify(reply)));
  return reply;
}

const reply = await pull();
const roads = JSON.parse(readFileSync(ROADS, 'utf8'));

const boxes = districts.map((d) => {
  const [x0, y0] = toXY([d.s, d.w]);
  const [x1, y1] = toXY([d.n, d.e]);
  return { id: d.id, x0, y0, x1, y1 };
});

// OSM ways: whole geometry in metres, keyed by 'w<id>'
const osmWays = new Map();
for (const e of reply.elements) {
  if (e.type !== 'way' || !e.tags?.highway || !(e.geometry?.length >= 2) || SKIP(e.tags)) continue;
  osmWays.set(`w${e.id}`, { cls: e.tags.highway, xy: e.geometry.map((g) => toXY([g.lat, g.lon])) });
}
const allOsm = [...osmWays.values()].map((w) => w.xy);

const osmRows = [];
const drawnRows = [];
const dist = [];
let otherWay = 0;
for (const box of boxes) {
  for (const [id, w] of osmWays) {
    const len = lengthIn(w.xy, box);
    if (len > 0) osmRows.push({ cls: w.cls, id, len });
  }
  for (const f of roads.features) {
    const cls = f.t?.hw;
    if (!cls) continue;
    const xy = f.pts.map(toXY);
    const segs = clipLine(xy, box);
    if (!segs.length) continue;
    const len = segs.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
    drawnRows.push({ cls, id: f.osm ?? null, len });
    const own = f.osm && osmWays.get(f.osm);
    if (!own) otherWay++;
    const target = own ? [own.xy] : allOsm;
    for (const p of samples(segs, STEP_M)) dist.push({ cls, d: distToLines(p, target) });
  }
}
if (!osmRows.length) {
  console.log('FAIL the wide pull has no highway inside the walk districts');
  process.exit(1);
}

const table = coverageTable(osmRows, drawnRows, dist);
const pct = (v) => (v == null ? '-' : `${(v * 100).toFixed(1)} %`);
const m = (v) => (v == null ? '-' : v.toFixed(2));
const head = ['class', 'OSM m', 'drawn m', 'drawn/OSM', 'by id', 'p95 m', 'max m', 'points'];
const lines = table.map((r) => [r.cls, r.osmM.toFixed(0), r.drawnM.toFixed(0), pct(r.cover), pct(r.byId), m(r.p95), m(r.max), String(r.n)]);
const md = [
  `| ${head.join(' | ')} |`,
  `| ${head.map((_, i) => (i ? '---:' : '---')).join(' | ')} |`,
  ...lines.map((l, i) => `| ${table[i].cls === 'all' ? l.map((c) => `**${c}**`).join(' | ') : l.join(' | ')} |`),
].join('\n');

const meta = [
  `city ${CITY.id}; districts ${districts.map((d) => d.id).join(', ')}`,
  `OSM pull (${reply.source}): osm_base ${reply.osm_base ?? 'unknown (old cache)'}; ${osmWays.size} highway ways`,
  `roads.json: v ${roads.v}, built ${roads.built ?? '-'}, osm_base ${roads.osm_base ?? '-'}; ${drawnRows.length} feature pieces in the districts` +
    (otherWay ? `, ${otherWay} without their way in the pull (measured to any OSM way)` : ''),
];
console.log(meta.join('\n'));
const w = Math.max(...lines.map((l) => l[0].length), 5);
console.log([head, ...lines].map((l) => [l[0].padEnd(w), ...l.slice(1).map((c, i) => c.padStart(i < 2 ? 8 : 10))].join(' ')).join('\n'));

// Roads that pass over or under things, over the whole of roads.json (the
// core) and inside the districts: OSM-tagged ways, and how the map draws
// them. Bridges: a deck with parapets and piers (src/road-structures.js);
// tunnels: hidden, portals where they meet the open air (src/road-network.js);
// building passages: cut through the drawn building (src/passages.js).
const inDistrict = (f) => boxes.some((box) => clipLine(f.pts.map(toXY), box).length);
const tagRows = { bridge: { all: 0, d: 0 }, tunnel: { all: 0, d: 0 }, passage: { all: 0, d: 0 }, culvert: { all: 0, d: 0 } };
for (const f of roads.features) {
  const t = f.t || {};
  const k = t.tu === 'building_passage' ? 'passage' : t.tu === 'culvert' ? 'culvert' : (t.tu || t.ly < 0) && f.kind !== 'water' ? 'tunnel' : t.br || t.ly > 0 ? 'bridge' : null;
  if (!k) continue;
  tagRows[k].all++;
  if (inDistrict(f)) tagRows[k].d++;
}
const pt = passageTable();
const structLines = [
  `bridges (bridge=* or layer>0): ${tagRows.bridge.all} ways (${tagRows.bridge.d} in the districts), drawn as decks on piers`,
  `tunnels (tunnel=yes or layer<0): ${tagRows.tunnel.all} ways (${tagRows.tunnel.d} in the districts), hidden inside, portals at their open ends`,
  `culverts (tunnel=culvert): ${tagRows.culvert.all} pieces (${tagRows.culvert.d} in the districts), hidden`,
  `building passages: ${tagRows.passage.all} roads.json pieces (${tagRows.passage.d} in the districts)` + (pt ? `; passages.json ${pt.ways} ways, ${pt.cutWays} cut through a drawn building (${pt.openings} wall openings, ${pt.vaults} vaults); ${pt.raisedDrawn} of ${pt.raised} raised buildings on their raised floor` : '; passages.json missing'),
];
console.log('\nRoads over and under things:');
for (const l of structLines) console.log(`  ${l}`);

const out = arg('write');
if (out) {
  const file = resolve(out);
  mkdirSync(dirname(file), { recursive: true });
  const doc = [
    `# OSM coverage baseline, ${new Date().toISOString().slice(0, 10)}`,
    '',
    'Written by `npm run check:osm -- --write <file>` (scripts/check-osm.mjs). Phase 0 "Measure" of the OSM fidelity plan.',
    '',
    ...meta.map((l) => `- ${l}`),
    '',
    md,
    '',
    'Roads over and under things:',
    '',
    ...structLines.map((l) => `- ${l}`),
    '',
    'How to read it:',
    '',
    '- **drawn/OSM**: length of roads.json inside the district boxes divided by the OSM length of the same class. Above 100 % means a drawn line runs where OSM has less length of that class (for example, a feature clipped at a different place).',
    '- **by id**: share of the OSM length whose way id appears in roads.json (`osm` field, v3).',
    '- **p95 / max**: distance from points every 1 m along the drawn lines to the OSM geometry of the same way.',
    '- Skipped OSM ways: `access=private`, `indoor=yes`, `highway=construction`.',
    '',
  ].join('\n');
  writeFileSync(file, doc);
  console.log(`wrote ${out}`);
}
