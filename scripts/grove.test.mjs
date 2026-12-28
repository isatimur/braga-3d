import test from 'node:test';
import assert from 'node:assert/strict';
import { CLUMP_FLOATS, createSiteMask, insideRings, plantGrove } from '../src/grove.js';

const square = (x0, z0, x1, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
const site = { x0: -50, z0: -50, x1: 50, z1: 50 };
const oak = { id: 2, share: 3, metres: [10, 18], reach: 0.25 };
const shrub = { id: 3, share: 1, metres: [2, 4], reach: 0.4 };

function plant(overrides = {}) {
  return plantGrove({
    mask: createSiteMask(site, 0.25),
    woods: [[square(-40, -40, 40, 40)]],
    centre: { x: 0, z: 0 },
    radius: 45,
    spacing: 4,
    cap: 1000,
    species: [oak, shrub],
    heightAt: () => 7,
    seed: 5,
    unitsPerMetre: 0.25,
    ...overrides,
  });
}

const rows = (grove) => Array.from({ length: grove.length / CLUMP_FLOATS }, (_, i) => grove.slice(i * CLUMP_FLOATS, (i + 1) * CLUMP_FLOATS));

test('a grove fills the wood and stays inside it', () => {
  const clumps = rows(plant());
  assert.ok(clumps.length > 200, `${clumps.length} clumps`);
  for (const [x, , z] of clumps) assert.ok(insideRings(x, z, [square(-40, -40, 40, 40)]));
});

test('no tree stands on the model, a house or a path', () => {
  const mask = createSiteMask(site, 0.25);
  mask.stampModel([0, 0, 0, 20, 0, 0, 0, 0, 20], null, { x: -10, z: -10 });
  mask.stampPolygon(square(15, 15, 25, 25), 1);
  mask.stampLine([{ x: -40, z: 30 }, { x: 40, z: 30 }], 2);
  for (const [x, , z, height, id] of rows(plant({ mask }))) {
    const reach = height * (id === 2 ? oak.reach : shrub.reach);
    assert.ok(!(x > -10 && z > -10 && x + z < 0), `on the model at ${x}, ${z}`);
    assert.ok(!(x > 15 - reach && x < 25 + reach && z > 15 && z < 25), `in the house at ${x}, ${z}`);
    assert.ok(Math.abs(z - 30) >= 1 + reach - 0.3, `on the path at ${x}, ${z}`);
  }
});

test('an indexed model blocks the same ground as a flat one', () => {
  const flat = createSiteMask(site, 0.25);
  const indexed = createSiteMask(site, 0.25);
  flat.stampModel([0, 0, 0, 8, 0, 0, 0, 0, 8], null, { x: 0, z: 0 });
  indexed.stampModel([0, 0, 8, 0, 0, 0, 8, 0, 0], [1, 2, 0], { x: 0, z: 0 });
  for (let x = -2; x < 10; x += 0.5) for (let z = -2; z < 10; z += 0.5) assert.equal(flat.isFree(x, z), indexed.isFree(x, z));
  assert.equal(flat.isFree(2, 2), false);
  assert.equal(flat.isFree(7, 7), true);
});

test('ground outside the site is never free', () => {
  assert.equal(createSiteMask(site, 0.25).isFree(60, 0), false);
  assert.equal(createSiteMask(site, 0.25).isFree(49.5, 0, 2), false);
});

test('a cap keeps the trees nearest to the centre', () => {
  const all = rows(plant());
  const few = rows(plant({ cap: 50 }));
  assert.equal(few.length, 50);
  const farthest = Math.max(...few.map(([x, , z]) => Math.hypot(x, z)));
  assert.equal(all.filter(([x, , z]) => Math.hypot(x, z) < farthest - 1e-3).length, 49);
});

test('the same seed plants the same grove and the base sinks a little', () => {
  assert.deepEqual(plant(), plant());
  for (const [, y] of rows(plant())) assert.ok(y < 7 && y >= 6.65 - 1e-3);
});
