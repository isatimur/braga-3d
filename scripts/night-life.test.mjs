import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { festiveGlow, givesFestiveLight, isTree, nearMarket } from '../src/festive-light.js';
import { readFileSync } from 'node:fs';
import { CROWD_CURVES, DEMAND_MAX, WEEKDAY, WEEKEND, easeDemand, pedestrianDemand } from '../src/demand.js';
import { litStalls, setsAt } from '../src/dressing-core.js';
import { nightMaterials, NIGHT_LIFT_MAX } from '../src/walk-night.js';
import { hemQuads, uncoveredQuads } from '../src/carpet-edge.js';

const METRES_PER_UNIT = 4;
const metres = (m) => m / METRES_PER_UNIT;
const at = (kind, m = 0) => ({ kind, x: metres(m), z: 0 });
const glow = (lit, m = 0) => festiveGlow(lit, metres(m) * 0.6, metres(m) * 0.8, METRES_PER_UNIT);

test('the tree lights the square up to 60 m and fades out at 160 m', () => {
  const tree = [at('arvore-natal')];
  assert.equal(glow(tree, 0), 1);
  assert.equal(glow(tree, 60), 1);
  assert.equal(glow(tree, 110), 0.5);
  assert.equal(glow(tree, 160), 0);
  assert.equal(glow(tree, 500), 0);
});

test('a stall is weaker and shorter than the tree, and many stalls do not add up', () => {
  assert.equal(glow([at('banca')]), 0.75);
  assert.equal(glow([at('banca'), at('banca'), at('carrossel')]), 0.75);
  assert.equal(glow([at('banca')], 14), 0.75);
  assert.ok(Math.abs(glow([at('banca')], 29.5) - 0.375) < 1e-9);
  assert.equal(glow([at('banca')], 45), 0);
  assert.equal(glow([at('banca'), at('arvore-natal')]), 1);
});

test('without lit props there is no glow and no market', () => {
  assert.equal(glow([]), 0);
  assert.equal(nearMarket([], 0, 0, METRES_PER_UNIT), false);
});

test('every ride and the rink light their own surroundings, and none reaches as far as the tree', () => {
  for (const kind of ['carrossel', 'roda-gigante', 'pista-gelo', 'tunel-luz']) {
    assert.equal(glow([at(kind)], 8), 0.75, kind);
    assert.ok(glow([at(kind)], 25) > 0, kind);
    assert.equal(glow([at(kind)], 70), 0, kind);
  }
});

test('a prop without a reach of its own gives no light', () => {
  assert.equal(givesFestiveLight('banca'), true);
  assert.equal(givesFestiveLight('palco-arvore'), false);
  assert.equal(givesFestiveLight('toString'), false);
  assert.equal(isTree(at('arvore-natal')), true);
  assert.equal(isTree(at('banca')), false);
});

test('the market draws a crowd from 220 m', () => {
  assert.equal(nearMarket([at('banca')], metres(219), 0, METRES_PER_UNIT), true);
  assert.equal(nearMarket([at('banca')], metres(200), metres(200), METRES_PER_UNIT), false);
  assert.equal(nearMarket([at('banca')], metres(221), 0, METRES_PER_UNIT), false);
});

test('the stalls of the city are lit in the evenings of the market, not after it closes', () => {
  const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
  const doc = read('dressing.json'), calendar = read('calendar.json');
  const at = (ymd, hour) => litStalls(setsAt(doc, calendar.entries ?? calendar, ymd), ymd, hour);
  assert.equal(at(20261224, 21).length, 30);
  assert.ok(at(20261224, 21).every(({ site, prop }) => site.at.length === 2 && prop.kind === 'banca'));
  assert.equal(at(20261224, 13).length, 0);
  assert.equal(at(20270108, 21).length, 0);
  assert.equal(at(20260701, 21).length, 0);
});

test('the crowd grows and leaves person by person, and jumps only at the start or when time stands still', () => {
  assert.equal(easeDemand(null, 1.2, 0.016), 1.2);
  assert.equal(easeDemand(0.5, 1.2, 0), 1.2);
  assert.ok(Math.abs(easeDemand(0.5, 1.2, 1) - 0.58) < 1e-9);
  assert.ok(Math.abs(easeDemand(1.2, 0.5, 1) - 1.12) < 1e-9);
  assert.equal(easeDemand(1.19, 1.2, 1), 1.2);
});

test('the market never empties the street, and fills the evening', () => {
  const market = CROWD_CURVES['market-evening'];
  assert.equal(market.length, 24);
  market.forEach((share, hour) => {
    assert.ok(share >= Math.max(WEEKDAY[hour], WEEKEND[hour]), `hour ${hour}`);
    assert.ok(share <= DEMAND_MAX, `hour ${hour}`);
  });
  for (const hour of [18, 19, 20, 21, 22, 23]) assert.ok(pedestrianDemand(hour, true, 'market-evening') > 1.25 * pedestrianDemand(hour, true), `hour ${hour}`);
  assert.ok(pedestrianDemand(1, true, 'market-evening') < 0.5);
});

test('at night a figure keeps its own colours, by day it adds no light', () => {
  const textured = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  const plain = new THREE.MeshStandardMaterial({ color: 0x804020 });
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), textured), new THREE.Mesh(new THREE.BoxGeometry(), plain));
  const look = nightMaterials(root);
  assert.equal(root.children.length, 2);
  assert.equal(textured.emissiveMap, textured.map);
  look.apply(1);
  const { r, g, b } = textured.emissive;
  assert.ok(Math.abs(b - NIGHT_LIFT_MAX) < 1e-6);
  assert.ok(r > 0.75 * b && g > r && g < b, 'a nearly white, slightly cool light');
  for (const part of ['r', 'g', 'b']) assert.ok(Math.abs(plain.emissive[part] / plain.color[part] - 1.4 * NIGHT_LIFT_MAX) < 1e-6, part);
  look.apply(0);
  assert.equal(textured.emissive.b, 0);
  assert.equal(plain.emissive.r, 0);
});

const quadArea = ([a, b, c, d]) => Math.abs((c.x - a.x) * (d.z - b.z) - (d.x - b.x) * (c.z - a.z)) / 2;
const areaOf = (quads) => quads.reduce((sum, quad) => sum + quadArea(quad), 0);
const square = (u, v) => ({ x: u, z: v });

test('a strip with nothing on it stays one piece, a covered strip gives none', () => {
  assert.equal(uncoveredQuads(square, () => false).length, 1);
  assert.equal(uncoveredQuads(square, () => true).length, 0);
});

test('a strip half covered is paved up to the edge, within an eighth of its length', () => {
  const open = areaOf(uncoveredQuads(square, (p) => p.x > 0.4));
  assert.ok(Math.abs(open - 0.4) <= 1 / 8, `${open}`);
});

test('a strip is never cut into more than 16 pieces', () => {
  const pieces = uncoveredQuads(square, (p) => (p.x * 6.3 + p.z * 4.7) % 1 > 0.5).length;
  assert.ok(pieces > 4 && pieces <= 16, `${pieces}`);
});

const block = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 6 }, { x: 0, z: 6 }];

test('the hem goes round the outside of a square, corners included', () => {
  for (const poly of [block, [...block].reverse()]) {
    const quads = hemQuads(poly, 1, 2);
    for (const { x, z } of quads.flat()) assert.ok(x <= 1e-9 || x >= 10 - 1e-9 || z <= 1e-9 || z >= 6 - 1e-9, `${x} ${z}`);
    const xs = quads.flat().map((p) => p.x);
    assert.ok(Math.abs(Math.min(...xs) + 1) < 1e-9);
    assert.ok(Math.abs(areaOf(quads) - (12 * 8 - 60)) < 1e-6);
  }
});

test('the hem is cut in pieces of the step length, one row deep', () => {
  assert.equal(hemQuads(block, 1, 2).length, 5 + 3 + 5 + 3);
});

test('a sharp corner makes no long spike', () => {
  const needle = [{ x: 0, z: 0 }, { x: 20, z: 0.5 }, { x: 0, z: 1 }];
  assert.ok(Math.max(...hemQuads(needle, 1, 2).flat().map((p) => p.x)) <= 22 + 1e-9);
});

test('a repeated corner in the outline does not break the hem', () => {
  const quads = hemQuads([...block, { x: 0, z: 0 }], 1, 2);
  assert.ok(quads.length > 0);
  for (const { x, z } of quads.flat()) assert.ok(Number.isFinite(x) && Number.isFinite(z));
});
