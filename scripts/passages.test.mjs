// Passages through buildings (src/passages.js), the wall cut (src/facades.js
// via buildings.js) and the open walk corridor (src/walk-collide.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { passagePlan, cutsOf, raisedOf, archY, vaultGeometry } from '../src/passages.js';
import { extrudeBuilding } from '../src/buildings.js';
import { createCollider } from '../src/walk-collide.js';

// lat/lon in "degrees" that the test projection maps 1:1 to world units
const project = (lat, lon) => ({ x: lon, z: lat });
// a 10 x 10 house (world units = 40 m) with a passage south to north through
// the middle, and a raised block on its own
const HOUSE = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }];
const data = {
  passages: [{ id: 'w1', c: 'car', w: 4, h: 4, p: [[5, -2], [5, 12]] }],
  raised: [{ id: 'w2', min: 6.4, p: [[20, 20], [20, 24], [24, 24], [24, 20]] }],
};
const plan = passagePlan(data, project);

test('plan: one passage segment and its two run-on pieces, one raised block', () => {
  assert.equal(plan.segs.length, 3);
  assert.equal(plan.raised.length, 1);
});

test('a passage mapped only inside the house opens the walls at its ends', () => {
  // the way runs x 8.5..1.5 inside the house, 6 m short of each wall (the
  // run-on reaches 8 m)
  const inner = passagePlan({ passages: [{ id: 'w3', c: 'foot', w: 2.6, h: 3.2, p: [[5, 8.5], [5, 1.5]] }] }, project);
  const c = cutsOf(inner, HOUSE);
  assert.equal(c.openings, 2);
  assert.equal(c.vaults.length, 1);
  assert.equal(c.vaults[0].cap0 || c.vaults[0].cap1, false);
  // the house across the street (x 11..21) is not cut by the run-on
  assert.equal(cutsOf(inner, HOUSE.map((q) => ({ x: q.x + 11, z: q.z }))), null);
});

test('cuts: an opening in each wall the passage crosses, a vault between', () => {
  const c = cutsOf(plan, HOUSE);
  assert.ok(c);
  assert.equal(c.openings, 2);
  // the walls at z 0..10 along x = 0 and x = 10 (edges 3 and 1)
  const west = c.edge(0, 3);
  const east = c.edge(0, 1);
  assert.equal(west.length, 1);
  assert.equal(east.length, 1);
  // opening centred on the passage, as wide as the street plus the margins
  const w = (west[0].t1 - west[0].t0) * 10;
  assert.ok(Math.abs(w - 2 * (2 + 0.3) / 4) < 1e-6, `width ${w}`);
  assert.ok(Math.abs((west[0].t0 + west[0].t1) / 2 - 0.5) < 1e-6);
  assert.equal(c.edge(0, 0), null);
  assert.equal(c.vaults.length, 1);
  const p = c.vaults[0].path;
  assert.ok(p[0].x < 0 && p[p.length - 1].x > 10);
});

test('cuts: a house away from every passage has none', () => {
  assert.equal(cutsOf(plan, HOUSE.map((q) => ({ x: q.x + 100, z: q.z }))), null);
});

test('raised: matched by centre, both ways', () => {
  const R = [{ x: 20, z: 20 }, { x: 24, z: 20 }, { x: 24, z: 24 }, { x: 20, z: 24 }];
  assert.equal(raisedOf(plan, R, 22, 22), 6.4);
  assert.equal(raisedOf(plan, HOUSE, 5, 5), 0);
});

test('arch: spring at the sides, crown in the middle', () => {
  assert.equal(archY(0, 3, 1), 3);
  assert.equal(archY(1, 3, 1), 3);
  assert.equal(archY(0.5, 3, 1), 4);
});

test('the walk corridor opens the house along the passage only', () => {
  const c = cutsOf(plan, HOUSE);
  const col = createCollider([HOUSE], 8, null, c.corridors);
  assert.equal(col.inside(5, 5), false);
  assert.equal(col.inside(5, 2), true);
  const r = col.move(-1, 5, 12, 0, 0.1);
  assert.equal(r.hit, false);
  assert.ok(r.x > 10.9);
});

test('the drawn house: wall above the opening, nothing in it, vault inside', () => {
  const flat = () => 0;
  const T = { pos: [], nor: [], col: [], wall: [], idx: [], near: [], farCap: [] };
  const c = cutsOf(plan, HOUSE);
  extrudeBuilding(T, HOUSE, 12, 'residential', 1600, 7, flat, false, { cuts: c });
  // no wall triangle of the west wall (x = 0) covers the opening's middle
  // at half its height
  const hit = (x0, y, z) => {
    for (let k = 0; k < T.idx.length; k += 3) {
      const v = [0, 1, 2].map((j) => T.idx[k + j] * 3);
      if (!v.every((i) => Math.abs(T.pos[i] - x0) < 1e-6)) continue;
      const P = v.map((i) => [T.pos[i + 2], T.pos[i + 1]]);
      const s = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      const d1 = s(P[0], P[1], [z, y]), d2 = s(P[1], P[2], [z, y]), d3 = s(P[2], P[0], [z, y]);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
    }
    return false;
  };
  assert.equal(hit(0, 0.5, 5), false, 'opening is open');
  assert.equal(hit(0, 2.5, 5), true, 'wall above the arch');
  assert.equal(hit(0, 0.5, 2), true, 'wall beside the opening');
  // the vault: faces under the roof inside the house
  const V = { pos: [], nor: [], col: [], wall: [], idx: [] };
  const tris = vaultGeometry(V, c.vaults[0], flat, [0.5, 0.5, 0.5], 1, 3);
  // one piece of path, 8 faces round the section (two walls, six vault strips)
  assert.equal(tris, 2 * 8);
  for (let i = 1; i < V.pos.length; i += 3) assert.ok(V.pos[i] <= 3);
});
