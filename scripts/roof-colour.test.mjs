import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UNKNOWN, asTileOrGrey, encodeRoofs, exposureTo, fromHex, hazeOf, luma, makePalette, roofColour, toHex } from './roof-colour-lib.mjs';
import { seenRoofs } from '../src/roofs-seen.js';
import { buildBuildings, buildingColors } from '../src/buildings.js';
import { packBuildings, unpackBuildings } from '../src/buildings-pack.js';

const square = [[2, 2], [22, 2], [22, 22], [2, 22]];
const TILE = [180, 98, 63];
const near = (a, b, by = 0.02) => a.every((v, i) => Math.abs(v - b[i]) < by);

test('a roof takes its own colour, not the street round it', () => {
  const inside = (x, y) => x >= 3 && x < 21 && y >= 3 && y < 21;
  assert.ok(near(roofColour(square, (x, y) => (inside(x, y) ? TILE : [20, 20, 30])), fromHex('#b4623f')));
});

test('a half roof in shade reads as the sunlit half', () => {
  assert.ok(near(roofColour(square, (x) => (x < 10 ? [40, 25, 20] : TILE)), fromHex('#b4623f')));
});

test('a roof under a tree, or off the photo, stays unknown', () => {
  assert.equal(roofColour(square, () => [50, 90, 45]), null);
  assert.equal(roofColour(square, () => null), null);
});

test('haze is the darkest hundredth of the photo, for each colour', () => {
  const histogram = (dark) => { const h = new Float64Array(256); h[dark] = 5; h[200] = 95; return h; };
  assert.deepEqual(hazeOf([histogram(10), histogram(20), histogram(30)]).map((v) => toHex([v, v, v])), ['#0a0a0a', '#141414', '#1e1e1e']);
});

test('tiles gain warmth, grey roofs stay grey, deep shade is unknown', () => {
  const grey = fromHex('#909090');
  assert.ok(near(asTileOrGrey(grey), grey, 1e-9));
  const tile = fromHex('#966754');
  const warm = asTileOrGrey(tile);
  assert.ok(warm[0] / warm[2] > tile[0] / tile[2]);
  assert.ok(Math.abs(luma(warm) - luma(tile)) < 1e-9);
  const strong = asTileOrGrey(fromHex('#b0603a'));
  assert.ok(Math.min(...strong) > 0.2 * luma(strong));
  assert.equal(asTileOrGrey(fromHex('#080808')), null);
});

test('the exposure brings the middle tile to the wanted brightness', () => {
  const tiles = ['#b4623f', '#8d4a30', '#d0784f'].map(fromHex);
  assert.ok(Math.abs(exposureTo([...tiles, null, fromHex('#ffffff')], 0.1) * luma(tiles[0]) - 0.1) < 1e-9);
});

test('a building gets back the colour that was seen, and an unknown roof keeps the invented one', () => {
  const colours = [fromHex('#b4623f'), null, fromHex('#c0c0c0')];
  const roofPalette = makePalette(colours.filter(Boolean), 8);
  const at = seenRoofs({ roofPalette, roofs: encodeRoofs(colours, roofPalette) });
  assert.ok(near(at(0), colours[0]));
  assert.equal(at(1), null);
  assert.ok(near(at(2), colours[2]));
  assert.equal(seenRoofs({})(0), null);
  assert.deepEqual(buildingColors(1, 'residential', 90, 0, 0, 7, { roofSeen: at(2) }).rc, at(2));
  assert.deepEqual(buildingColors(1, 'residential', 90, 0, 0, 7, {}).rc, buildingColors(1, 'residential', 90, 0, 0, 7, null).rc);
});

test('a roof colour tagged in OpenStreetMap wins over the photo', () => {
  const tagged = { rc: '#336699' };
  assert.deepEqual(buildingColors(1, 'residential', 90, 0, 0, 7, { ...tagged, roofSeen: [1, 1, 1] }).rc, buildingColors(1, 'residential', 90, 0, 0, 7, tagged).rc);
});

test('each building wears its own roof, past seed gaps, broken outlines and boot passes', () => {
  const house = (x) => ({ p: [[x, 0], [x + 3, 0], [x + 3, 3], [x, 3]], h: 7, k: 'residential' });
  const colours = ['#ff0000', '#00ff00', '#0000ff', '#ffffff'].map(fromHex);
  const roofPalette = colours.map(toHex);
  const data = { gaps: [0, 2], roofPalette, roofs: Buffer.from([0, 1, 2, 3]).toString('base64'), buildings: [house(0), { p: [[9, 9]], h: 7, k: 'residential' }, house(20), house(40)] };
  const project = (x, z) => ({ x, z });
  const away = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const worn = (c) => roofPalette[colours.map((p) => away(c, p)).reduce((best, d, i, all) => (d < all[best] ? i : best), 0)];
  const roofsBuilt = (opts) => {
    const seen = new Map();
    for (const mesh of buildBuildings(data, project, () => 0, undefined, null, opts).group.children) {
      const { position, color } = mesh.userData.roofs.attributes;
      for (let i = 0; i < position.count; i++) seen.set(Math.floor(position.getX(i) / 20), worn([color.getX(i), color.getY(i), color.getZ(i)]));
    }
    return seen;
  };
  assert.deepEqual(roofsBuilt({}), new Map([[0, '#ff0000'], [1, '#0000ff'], [2, '#ffffff']]));
  assert.deepEqual(roofsBuilt({ region: { x: 0, z: 0, r0: 10, r1: 30 } }), new Map([[1, '#0000ff']]));
});

test('the packed file carries the roofs', () => {
  const data = { origin: {}, bbox: {}, hist: [0, 0], roofPalette: ['#b4623f'], roofs: 'AA==', buildings: [{ p: [[1, 1], [1, 2], [2, 2]], h: 7, k: 'house' }] };
  const back = unpackBuildings(packBuildings(data).buffer);
  assert.deepEqual([back.roofPalette, back.roofs], [data.roofPalette, data.roofs]);
});

test('the shipped roofs match the shipped buildings, one each, and most are known', () => {
  for (const name of ['buildings.json', 'buildings-ms.json']) {
    const doc = JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
    const roofs = Buffer.from(doc.roofs ?? '', 'base64');
    assert.equal(roofs.length, doc.buildings.length, `${name}: run node scripts/fetch-roofs.mjs, then node scripts/pack-buildings.mjs`);
    assert.ok(roofs.every((r) => r === UNKNOWN || r < doc.roofPalette.length));
    assert.ok(roofs.filter((r) => r === UNKNOWN).length < roofs.length * 0.05);
  }
});
