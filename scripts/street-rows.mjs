#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cityArg } from './city-lib.mjs';
import { CITY, CORE_BBOX, M_LAT, M_LON, ORIGIN, cachePath, dataPath, dataRel, r6, toLL, toXY } from './geo-lib.mjs';
import { decodePng } from './png-lib.mjs';
import { FOOT_MIN_M, OPEN_GROUND_SHARE, loadOpenSpace } from './open-space.mjs';
import { carriagewayWidth, loadRoadMask } from './road-overlap.mjs';
import { areaOf, backBuildings, backPlots, boxOf, centreOf, frontLots, inRows, inside, isShade, overlapShare, seeded, shapeIndex } from './street-rows-core.mjs';

const args = process.argv.slice(2);
cityArg(args);
const valueOf = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const lidarFile = valueOf('--lidar');
const gapsFile = valueOf('--gaps');
if (!lidarFile || !gapsFile) {
  console.error('usage: street-rows.mjs --lidar <outlines.json> --gaps <gaps.json> [--city <id>]');
  process.exit(1);
}

const GAP_HALF_M = 65;
const OLD_TOWN_M = 800;
const TILE_M = 60;
const BEHIND_M = 28;
const KERB_M = 0.5;
const DEFAULT_HEIGHT_M = 7;
const HEIGHT_NEAR_M = 90;
const ON_DRAWN = 0.1;
const MOSTLY_SHADE = 0.5;
const NO_BUILDING_ON_PHOTO = [
  [41.56722, -8.4003],
  [41.55723, -8.43428],
  [41.5592, -8.4599],
  [41.53943, -8.48788],
].map(toXY);
const PHOTO = { metres: 0.75, step: 2200 };
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

const inCore = ([lat, lon]) => lat >= CORE_BBOX.s && lat < CORE_BBOX.n && lon >= CORE_BBOX.w && lon < CORE_BBOX.e;
const gaps = readJson(gapsFile).cells.filter((cell) => inCore([cell.lat, cell.lon])).map((cell) => toXY([cell.lat, cell.lon]));
const [townX, townY] = toXY(CITY.ms_centre || [ORIGIN.lat, ORIGIN.lon]);
const nearGap = ([x, y], more = 0) => gaps.some(([gx, gy]) => Math.abs(gx - x) <= GAP_HALF_M + more && Math.abs(gy - y) <= GAP_HALF_M + more);
const inScope = ([x, y], more = 0) => Math.hypot(x - townX, y - townY) <= OLD_TOWN_M + more || nearGap([x, y], more);
const scopeBoxes = [...gaps.map(([x, y]) => ({ x, y, half: GAP_HALF_M })), { x: townX, y: townY, half: OLD_TOWN_M }];

const drawn = shapeIndex();
const known = [];
for (const building of readJson(dataPath('buildings.json')).buildings) {
  const xy = building.p.map(toXY);
  drawn.add(xy);
  if (building.h > 0 && building.h !== DEFAULT_HEIGHT_M && Math.abs(areaOf(xy)) > 40) known.push({ at: centreOf(xy), h: building.h });
}
for (const mark of Object.values(readJson(dataPath('footprints.json')))) {
  if (!mark || typeof mark !== 'object') continue;
  if (mark.outline?.length >= 3) drawn.add(mark.outline.map(toXY));
  for (const part of mark.parts || []) if (part.pts?.length >= 3 && part.closed !== false) drawn.add(part.pts.map(toXY));
}
const ownFile = dataRel('traced', 'street-rows.json').split('/').pop();
for (const building of readJson(dataPath('buildings-traced.json')).buildings) if (building.file !== ownFile) drawn.add(building.p.map(toXY));

const built = shapeIndex();
const yards = shapeIndex();
const blocks = [];
for (const { r: rings } of readJson(lidarFile)) {
  const [outline, ...holes] = rings.map((ring) => ring.slice(0, -1).map(toXY));
  const box = boxOf(outline);
  if (!scopeBoxes.some(({ x, y, half }) => x + half > box.x0 && x - half < box.x1 && y + half > box.y0 && y - half < box.y1)) continue;
  built.add(outline);
  for (const hole of holes) yards.add(hole);
  blocks.push({ outline, holes, box });
}

const mask = loadRoadMask();
const lots = shapeIndex();
const free = (x, y) => built.covers(x, y) && !yards.covers(x, y) && !drawn.covers(x, y) && !lots.covers(x, y) && !mask.carriage(x, y) && !mask.area(x, y);

const streets = readJson(dataPath('roads.json'))
  .features.filter(({ kind, t = {} }) => ['primary', 'secondary', 'minor'].includes(kind) && !t.br && !t.tu && !(t.ly > 0))
  .map((road) => ({ xy: road.pts.map(toXY), half: carriagewayWidth(road) / 2 + KERB_M }))
  .filter(({ xy }) => xy.some((p) => inScope(p, 60)))
  .map((street) => ({ ...street, length: street.xy.reduce((sum, p, i, all) => (i ? sum + Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) : 0), 0) }))
  .sort((a, b) => b.length - a.length);

function localHeight([x, y]) {
  const near = known.filter(({ at }) => Math.hypot(at[0] - x, at[1] - y) <= HEIGHT_NEAR_M).map(({ h }) => h).sort((a, b) => a - b);
  const middle = near.length >= 3 ? near[Math.floor(near.length / 2)] : 8;
  return Math.min(12.5, Math.max(6, middle));
}

const photos = new Map();
function photoSheet(col, row) {
  const key = `${col}_${row}`;
  if (!photos.has(key)) {
    const file = join(cachePath('ortos2025'), `${key}.png`);
    if (!existsSync(file)) throw new Error(`no photo sheet ${file}: run scripts/fetch-roofs.mjs first`);
    photos.set(key, decodePng(readFileSync(file)));
  }
  return photos.get(key);
}
function inShade(x, y) {
  const [lat, lon] = toLL([x, y]);
  if (!inCore([lat, lon])) return true;
  const px = Math.floor(((lon - CORE_BBOX.w) * M_LON) / PHOTO.metres);
  const py = Math.floor(((CORE_BBOX.n - lat) * M_LAT) / PHOTO.metres);
  const [col, row] = [Math.floor(px / PHOTO.step), Math.floor(py / PHOTO.step)];
  const { w, rgb } = photoSheet(col, row);
  const at = ((py - row * PHOTO.step) * w + px - col * PHOTO.step) * 3;
  return isShade([rgb[at], rgb[at + 1], rgb[at + 2]]);
}
const ground = loadOpenSpace();
const onOpenGround = (ring) => {
  const { open, footM } = ground.test(ring, boxOf(ring));
  return open >= OPEN_GROUND_SHARE || footM >= FOOT_MIN_M;
};
const fits = (ring) => inScope(centreOf(ring)) && !NO_BUILDING_ON_PHOTO.some(([x, y]) => inside(x, y, ring)) && !onOpenGround(ring) && overlapShare(ring, (x, y) => !free(x, y)) <= ON_DRAWN && overlapShare(ring, inShade) <= MOSTLY_SHADE;

const houses = [];
const keep = (xy, h, note) => houses.push({ ll: xy.map((p) => toLL(p).map(r6)), h, note });
const candidates = [];
for (const street of streets) {
  for (const lot of frontLots(street, free)) {
    if (!fits(lot)) continue;
    lots.add(lot);
    candidates.push(lot);
  }
}
const rows = inRows(candidates);
lots.clear();
const rowCentres = rows.map(centreOf);
for (const lot of rows) {
  const centre = centreOf(lot);
  lots.add(lot);
  const change = (Math.floor(seeded(...centre)() * 7) - 3) / 2;
  keep(lot, Math.max(5, Math.round((localHeight(centre) + change) * 2) / 2), 'street house');
}
const behindRow = ([x, y]) => rowCentres.filter((c) => Math.hypot(c[0] - x, c[1] - y) <= BEHIND_M).length >= 2;
const fronts = houses.length;

function bearingAt([x, y]) {
  let best = { d: Infinity, angle: 0 };
  for (const { xy } of streets) {
    for (let i = 1; i < xy.length; i++) {
      const [a, b] = [xy[i - 1], xy[i]];
      const length2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / length2));
      const d = Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1]));
      if (d < best.d) best = { d, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
  }
  return best.angle;
}

const fill = (rings, heightOf, wanted) => {
  for (const ring of rings) {
    const centre = centreOf(ring);
    if (!fits(ring) || !wanted(centre)) continue;
    lots.add(ring);
    keep(ring, heightOf(Math.abs(areaOf(ring)), centre), 'back building');
  }
};
const hallHeight = (area) => (area > 600 ? 8 : area > 200 ? 6.5 : 4.5);
const yardHeight = (area, centre) => 3.5 + Math.floor(seeded(...centre)() * 6) / 2;
const blockersIn = (holes, box) => [...holes, ...drawn.within(box), ...lots.within(box), ...mask.blockers(box.x0, box.y0, box.x1, box.y1)];

for (const { outline, holes, box } of blocks) {
  if (!lots.within(box).some((lot) => inside(...centreOf(lot), outline))) {
    fill(backBuildings(outline, blockersIn(holes, box), bearingAt(centreOf(outline))), hallHeight, nearGap);
    continue;
  }
  for (let x = box.x0 + TILE_M / 2; x < box.x1 + TILE_M / 2; x += TILE_M) {
    for (let y = box.y0 + TILE_M / 2; y < box.y1 + TILE_M / 2; y += TILE_M) {
      if (!inScope([x, y], TILE_M)) continue;
      const near = { x0: x - TILE_M, y0: y - TILE_M, x1: x + TILE_M, y1: y + TILE_M };
      fill(backPlots(outline, blockersIn(holes, near), bearingAt([x, y]), [x, y], TILE_M / 2 + 6), yardHeight, behindRow);
    }
  }
}

writeFileSync(
  dataPath('traced', ownFile),
  JSON.stringify({
    area: 'Rows of houses that no open footprint source has, cut out of the LiDAR outlines along their streets',
    source: 'Mapa de Construções LiDAR 2024, Direção-Geral do Território, CC BY 4.0; cut by scripts/street-rows.mjs. Do not edit.',
    items: houses,
  }).replaceAll('{"ll"', '\n{"ll"') + '\n',
);
const hectares = (list) => (list.reduce((sum, { ll }) => sum + Math.abs(areaOf(ll.map(toXY))), 0) / 1e4).toFixed(1);
console.log(`${fronts} street houses (${hectares(houses.slice(0, fronts))} ha), ${houses.length - fronts} back buildings (${hectares(houses.slice(fronts))} ha), ${gaps.length} gap cells`);
