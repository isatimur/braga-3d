// braga-055: buildings round courtyards (a tiled roof over the wings, walls
// round the courts), the facade seeds that skip left-out buildings, and a
// monument-drawn church front without an eave past it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extrudeBuilding, buildBuildings, lastPlan } from '../src/buildings.js';
import { setFacadeConfig } from '../src/facades.js';
import { packBuildings, unpackBuildings } from '../src/buildings-pack.js';
import { S } from '../src/geo.js';

setFacadeConfig({ centre: { x: 0, z: 0 }, lite: false, off: false });
const flat = () => 0;
const T0 = () => ({ pos: [], nor: [], col: [], wall: [], idx: [], near: [], farCap: [] });
// a square, counter-clockwise seen from above (x east, z south)
const sq = (x0, z0, w) => [
  { x: x0 * S, z: z0 * S },
  { x: x0 * S, z: (z0 + w) * S },
  { x: (x0 + w) * S, z: (z0 + w) * S },
  { x: (x0 + w) * S, z: z0 * S },
];

test('a convent round a courtyard: tiled wings, a ridge mid-wing, walls round the court', () => {
  // 40 x 40 m with a 20 x 20 m court: wings 10 m deep
  // buildBuildings hands the outline with a positive area (x z' - x' z) and
  // the courts with a negative one
  const outer = sq(100, 100, 40).reverse();
  const court = sq(110, 110, 20);
  const T = T0();
  const top = extrudeBuilding(T, outer, 10, 'civic', 1600, 5, flat, false, { holes: [court] });
  assert.equal(lastPlan.plan.shape, 'court');
  assert.ok(T.near.length > 0, 'the wing roof goes with the pitched roofs');
  assert.ok(T.farCap.length > 0, 'and a flat cap for the middle distance');
  assert.ok(T.pos.every(Number.isFinite));
  // the roof heights: none inside the court, the ridge about 5 m in from both walls
  let maxY = -Infinity;
  let inCourt = 0;
  const nearSet = new Set(T.near);
  for (const v of nearSet) {
    const x = T.pos[v * 3] / S;
    const y = T.pos[v * 3 + 1];
    const z = T.pos[v * 3 + 2] / S;
    if (x > 110.01 && x < 129.99 && z > 110.01 && z < 129.99) inCourt++;
    maxY = Math.max(maxY, y);
  }
  assert.equal(inCourt, 0, 'no roof over the court');
  const ridgeM = (maxY - top) / S;
  assert.ok(ridgeM > 2.4 && ridgeM <= 4.5 + 1e-6, `ridge ${ridgeM.toFixed(2)} m over the eaves`);
  // walls: 4 outer + 4 court; court walls face into the court
  let inward = 0;
  for (let i = 0; i < T.nor.length / 3; i++) {
    const x = T.pos[i * 3] / S;
    const z = T.pos[i * 3 + 2] / S;
    const nx = T.nor[i * 3];
    const nz = T.nor[i * 3 + 2];
    if (T.nor[i * 3 + 1] !== 0) continue;
    if (Math.abs(x - 110) < 1e-6 && nx > 0.99) inward++;
    if (Math.abs(z - 110) < 1e-6 && nz > 0.99) inward++;
  }
  assert.ok(inward >= 4, 'the court walls face into the court');
});

test('a block of flats round a courtyard stays flat, the court open', () => {
  setFacadeConfig({ centre: { x: 0, z: 0 } });
  const outer = sq(3000, 3000, 40).reverse();
  const court = sq(3010, 3010, 20);
  const T = T0();
  extrudeBuilding(T, outer, 18, 'residential', 1600, 5, flat, false, { holes: [court] });
  assert.equal(lastPlan.plan.shape, 'flat');
  // the flat cap: no triangle centre inside the court
  for (let i = 0; i < T.idx.length; i += 3) {
    const [a, b, c] = [T.idx[i], T.idx[i + 1], T.idx[i + 2]];
    if (T.nor[a * 3 + 1] !== 1) continue;
    const x = (T.pos[a * 3] + T.pos[b * 3] + T.pos[c * 3]) / 3 / S;
    const z = (T.pos[a * 3 + 2] + T.pos[b * 3 + 2] + T.pos[c * 3 + 2]) / 3 / S;
    assert.ok(!(x > 3010 && x < 3030 && z > 3010 && z < 3030), 'roof over the court');
  }
});

test('a monument-drawn church front: the roof stops at the walls (no eave past the model)', () => {
  const nave = [
    { x: 0, z: 0 },
    { x: 0, z: 12 * S },
    { x: 30 * S, z: 12 * S },
    { x: 30 * S, z: 0 },
  ].map((p) => ({ x: p.x + 2000 * S, z: p.z + 2000 * S }));
  const A = T0();
  extrudeBuilding(A, nave, 12, 'church', 360, 7, flat, false, { tw: 2 });
  assert.equal(lastPlan.plan.poly, null);
  const xs = A.near.map((v) => A.pos[v * 3] / S - 2000);
  assert.ok(Math.min(...xs) >= -1e-6 && Math.max(...xs) <= 30 + 1e-6, 'no roof vertex past the end walls');
});

test('facade seeds skip the gaps; the pack keeps them and the courtyards', () => {
  const ring = (la, lo) => [[la, lo], [la + 0.0001, lo], [la + 0.0001, lo + 0.0001], [la, lo + 0.0001]];
  const data = {
    origin: { lat: 41.55, lon: -8.42 },
    bbox: [41.5, -8.5, 41.6, -8.3],
    hist: [41.55, -8.42],
    gaps: [1, 2],
    buildings: [
      { p: ring(41.55, -8.42), h: 7, k: 'other' },
      { p: ring(41.551, -8.42), h: 7, k: 'other', in: [[[41.55103, -8.41997], [41.55107, -8.41997], [41.55107, -8.41993], [41.55103, -8.41993]]] },
    ],
  };
  const bin = packBuildings(data);
  const back = unpackBuildings(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  assert.deepEqual(back.gaps, [1, 2]);
  assert.deepEqual(back.buildings.at(1).in, data.buildings[1].in);
  // building 1 takes seed 3 (0, then 1 and 2 are gaps)
  const project = (lat, lon) => ({ x: (lon + 8.42) * 83000 * S, z: -(lat - 41.55) * 111000 * S });
  const seen = [];
  const orig = buildBuildings(back, project, flat);
  assert.ok(orig.stats.built === 2);
  // the same buildings without gaps would take seeds 0 and 1: their colours differ
  const noGaps = buildBuildings({ ...back, gaps: undefined }, project, flat);
  const colours = (g) => g.group.children.map((m) => Array.from(m.geometry.attributes.color?.array || []).slice(-60).join(','));
  seen.push(colours(orig), colours(noGaps));
  assert.notDeepEqual(seen[0], seen[1], 'the gaps change the second building\'s seed');
});
