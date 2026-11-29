// Churches, bell towers, civic buildings and canopies of the city fabric
// (src/buildings.js, src/facades.js): roof shapes, the front edge, the
// wall coding the church shader reads, the extras over the roof.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extrudeBuilding, frontEdge, buildingColors, lastPlan } from '../src/buildings.js';
import { setFacadeConfig, facadeStyle, STYLE, CHURCH_W } from '../src/facades.js';
import { S } from '../src/geo.js';

setFacadeConfig({ centre: { x: 0, z: 0 }, lite: false, off: false });
// a nave 30 x 12 m, counter-clockwise seen from above (x east, z south)
const rect = (L, W, x0 = 2000, z0 = 2000) => [
  { x: x0 * S, z: z0 * S },
  { x: x0 * S, z: (z0 + W) * S },
  { x: (x0 + L) * S, z: (z0 + W) * S },
  { x: (x0 + L) * S, z: z0 * S },
];
const T0 = () => ({ pos: [], nor: [], col: [], wall: [], idx: [], near: [], farCap: [] });
const flat = () => 0;

test('a church gets the church style, a gable along the nave and its wall coding', () => {
  const pts = rect(30, 12);
  const T = T0();
  extrudeBuilding(T, pts, 12, 'church', 360, 7, flat, false, null);
  assert.equal(lastPlan.style, STYLE.CHURCH);
  assert.equal(lastPlan.plan.shape, 'gabled');
  const w = T.wall.filter((_, i) => i % 4 === 3 && T.wall[i - 2] >= 0);
  assert.ok(w.every((v) => v >= CHURCH_W && v < CHURCH_W + 1), 'church walls carry CHURCH_W + seed');
  // z: 2000 * round(length * 4) + 1000 * front + eave height
  const zs = new Set(T.wall.filter((_, i) => i % 4 === 2 && T.wall[i - 1] >= 0));
  const fronts = [...zs].filter((z) => z % 2000 >= 999);
  assert.equal(fronts.length, 1, 'one entrance front');
  assert.ok(T.near.length > 0, 'roof facets and the bell-cote and cross go with the pitched roof');
  assert.ok(T.pos.every(Number.isFinite));
});

test('frontEdge: the data front, else the longest short end', () => {
  const pts = rect(30, 12);
  assert.equal(frontEdge(pts, { fi: 2 }), 2);
  const f = frontEdge(pts, null);
  const a = pts[f];
  const b = pts[(f + 1) % 4];
  assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) / S - 12) < 1e-6);
});

test('a bell tower: a pyramid roof; a monument-drawn front: no front, no extras', () => {
  const T = T0();
  extrudeBuilding(T, rect(5, 5), 20, 'tower', 25, 3, flat, false, null);
  assert.equal(lastPlan.plan.shape, 'pyramidal');
  const A = T0();
  extrudeBuilding(A, rect(30, 12), 12, 'church', 360, 7, flat, false, { tw: 2 });
  const B = T0();
  extrudeBuilding(B, rect(30, 12), 12, 'church', 360, 7, flat, false, null);
  assert.ok(A.pos.length < B.pos.length, 'no bell-cote or cross');
  const zs = A.wall.filter((_, i) => i % 4 === 2 && A.wall[i - 1] >= 0);
  assert.ok(zs.every((z) => z % 2000 < 999), 'no entrance front');
});

test('civic buildings take the civic style and a tiled roof; ?facades=0 keeps churches plain', () => {
  assert.equal(facadeStyle(100, 100, 'civic', 800, 10, null, 0.5), STYLE.CIVIC);
  assert.equal(facadeStyle(100, 100, 'civic', 800, 10, { m: 'glass' }, 0.5) === STYLE.CIVIC, false);
  const c = buildingColors(1, 'civic', 800, 100, 100, 10, null);
  assert.equal(c.style, STYLE.CIVIC);
  assert.ok(c.win >= STYLE.CIVIC * 2 && c.win < STYLE.CIVIC * 2 + 1);
  setFacadeConfig({ off: true });
  assert.equal(buildingColors(1, 'church', 300, 100, 100, 10, null).win, -1);
  setFacadeConfig({ off: false });
});

test('a canopy (building=roof): a thin roof on posts, not a box', () => {
  const T = T0();
  const top = extrudeBuilding(T, rect(20, 10), 4, 'roof', 200, 5, flat, false, null);
  const ys = [];
  for (let i = 1; i < T.pos.length; i += 3) ys.push(T.pos[i]);
  // the soffit stands 0.4 m under the top: no wall reaches the ground except the posts
  const low = ys.filter((y) => y < top - 0.5 * S).length;
  assert.ok(low > 0 && low <= 4 * 4 * 2, 'only the posts reach down');
  assert.ok(T.pos.every(Number.isFinite));
});
