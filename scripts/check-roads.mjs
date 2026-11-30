#!/usr/bin/env node
// No drawn building stands on a street. Every outline the map draws (OSM core
// and tiles, Microsoft core and ring including the remainder pieces, the
// traced outlines) is tested against the carriageways of the road network at
// the width the map draws them, and against OSM pedestrian areas
// (scripts/road-overlap.mjs: the rule, ON_STREET).
//
//   node scripts/check-roads.mjs [--city <id>] [--list <n>] [--write <file>]
//
// Fails (exit 1) when a Microsoft or traced outline is on a street. OSM
// outlines are counted and listed but do not fail: OSM maps arcades, bridge
// houses and passages that really cover a street. Node 22, no dependencies.
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cityArg } from './city-lib.mjs';
import { toXY, dataPath } from './geo-lib.mjs';
import { loadRoadMask, overlapOf, onStreet, ON_STREET } from './road-overlap.mjs';

const args = process.argv.slice(2);
cityArg(args);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};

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
    if (pts.length >= 3) out.push(pts);
  }
  return out;
}

const mask = loadRoadMask();
console.log(`roads: ${mask.counts.core} core ways, ${mask.counts.ring} ring ways, ${mask.counts.areas} pedestrian areas`);
console.log(`rule: a carriageway${'/pedestrian area (not OSM)'} takes >= ${ON_STREET.minM2} m2 and ${ON_STREET.share * 100} %, or >= ${ON_STREET.bigM2} m2`);

const groups = [];
const group = (name, osm) => {
  const g = { name, osm, n: 0, bad: [] };
  groups.push(g);
  return g;
};
const test = (g, ll, i) => {
  g.n++;
  const o = overlapOf(mask, ll.map(toXY));
  if (onStreet(o, { osm: g.osm })) g.bad.push({ i, lat: +ll[0][0].toFixed(5), lon: +ll[0][1].toFixed(5), area: Math.round(o.area), road: Math.round(o.road), ped: Math.round(o.ped), street: o.street });
};

const read = (f) => JSON.parse(readFileSync(dataPath(f), 'utf8'));
{
  const g = group('osm core', true);
  read('buildings.json').buildings.forEach((b, i) => test(g, b.p, i));
}
{
  const ms = read('buildings-ms.json').buildings;
  const g = group('microsoft core', false);
  const d = group('traced (dgt)', false);
  ms.forEach((b, i) => test(b.k === 'dgt' ? d : g, b.p, i));
}
for (const [dir, name, osm] of [['tiles', 'osm tiles', true], ['tiles-ms', 'microsoft ring', false]]) {
  const root = dataPath(dir);
  if (!existsSync(root)) continue;
  const g = group(name, osm);
  for (const f of readdirSync(root).sort()) {
    if (!/^\d+_\d+\.json$/.test(f)) continue;
    decodeTile(JSON.parse(readFileSync(join(root, f), 'utf8'))).forEach((ll, i) => test(g, ll, `${f.replace('.json', '')}#${i}`));
  }
}

let fail = 0;
console.log('\nsource            drawn   on a street');
for (const g of groups) {
  console.log(`${g.name.padEnd(16)} ${String(g.n).padStart(7)}   ${String(g.bad.length).padStart(5)}${g.osm ? '  (reported, not a failure)' : ''}`);
  if (!g.osm) fail += g.bad.length;
}
const LIST = +opt('--list', 8);
for (const g of groups) {
  if (!g.bad.length) continue;
  console.log(`\nworst ${g.name}:`);
  for (const b of g.bad.sort((p, q) => q.road + q.ped - (p.road + p.ped)).slice(0, LIST)) console.log(`  #${b.i} ${b.lat},${b.lon} ${b.area} m2, road ${b.road}, pedestrian ${b.ped} (${b.street})`);
}
if (opt('--write')) writeFileSync(opt('--write'), JSON.stringify(groups));
if (fail && args.includes('--report')) {
  console.log(`\nreport only: ${fail} Microsoft or traced outlines stand on a street`);
} else if (fail) {
  console.log(`\nFAIL: ${fail} Microsoft or traced outlines stand on a street`);
  process.exit(1);
}
console.log('\nOK: no Microsoft or traced outline stands on a street');
