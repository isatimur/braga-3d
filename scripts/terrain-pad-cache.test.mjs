// terrain.js addPad: a pad drops only the cached ground nodes it reaches, not
// the whole cache. The heights must equal those of a terrain that had the same
// pads before its first heightAt call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProjection } from '../src/geo.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const roads = load('roads.json');
const terrainData = load('terrain.json');
const make = () => createProjection(roads.origin, roads.bbox, [], terrainData).terrain;

// The smoothed DEM is order dependent at float32 noise (a node read first
// from a neighbour's smoothing differs by about 1e-6 units, with or without
// pads). 1e-4 world units is 0.025 mm.
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-4, `${msg}: ${a} vs ${b}`);

test('addPad keeps the cache outside its reach and gives the same heights', () => {
  const warm = make();
  const cold = make();
  const c = warm.core;
  // a warm cache: every node read once, as the boot ground does
  const { xs, zs } = warm.groundAxes();
  for (let j = 0; j < zs.length; j += 3) for (let i = 0; i < xs.length; i += 3) warm.heightAt(xs[i], zs[j]);
  const cx = (c.x0 + c.x1) / 2;
  const cz = (c.zN + c.zS) / 2;
  const pads = [
    { cx, cz, ux: 1, uz: 0, hu: 20, hv: 12, fall: 10, y: 3 },
    { cx: cx + 150, cz: cz - 90, ux: 0.6, uz: 0.8, hu: 30, hv: 8, fall: 16, y: 6 },
    { cx: cx - 200, cz: cz + 40, ux: 1, uz: 0, hu: 6, hv: 6, fall: 5, yAt: (u) => 2 + u * 0.01 },
  ];
  for (const p of pads) {
    warm.addPad(p);
    cold.addPad(p);
  }
  let s = 99;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let k = 0; k < 4000; k++) {
    const x = c.x0 + rnd() * (c.x1 - c.x0);
    const z = c.zN + rnd() * (c.zS - c.zN);
    near(warm.heightAt(x, z), cold.heightAt(x, z), `at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  for (const p of warm.pads) {
    for (let k = 0; k < 300; k++) {
      const x = p.cx + (rnd() - 0.5) * 2 * (p.r + 20);
      const z = p.cz + (rnd() - 0.5) * 2 * (p.r + 20);
      near(warm.heightAt(x, z), cold.heightAt(x, z), 'near a pad');
    }
  }
});
