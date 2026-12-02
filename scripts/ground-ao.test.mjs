// scene.js createGround: with aoNear the ground AO is done near the start only;
// refineAo() then does the rest, and the colours end up the ones of the full build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProjection } from '../src/geo.js';
import { createGround } from '../src/scene.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const roads = load('roads.json');
const terrainData = load('terrain.json');
const make = () => createProjection(roads.origin, roads.bbox, [], terrainData).terrain;

test('near-first ground AO equals the full ground AO after refineAo', () => {
  const full = createGround(make());
  const t = make();
  const c = t.core;
  const x = (c.x0 + c.x1) / 2;
  const z = (c.zN + c.zS) / 2;
  const part = createGround(t, { aoNear: { x, z, r: 400 } });
  const a = full.geometry.attributes.color.array;
  const b = part.geometry.attributes.color.array;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-3) diff++;
  assert.ok(diff > 0, 'the far ground is still neutral before refineAo');
  let slices = 0;
  while (part.userData.refineAo(5)) slices++;
  assert.ok(slices > 0, 'refineAo works in slices');
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-3, `colour ${i}: ${a[i]} vs ${b[i]}`);
});

test('a coarse far ground equals the full ground (heights, normals, colours) after refineAo', () => {
  const full = createGround(make());
  const t = make();
  const c = t.core;
  const x = (c.x0 + c.x1) / 2;
  const z = (c.zN + c.zS) / 2;
  const part = createGround(t, { aoNear: { x, z, r: 400 }, coarse: { x, z, r: 800 } });
  const P = (g) => g.geometry.attributes.position.array;
  let off = 0;
  for (let i = 1; i < P(full).length; i += 3) if (P(full)[i] !== P(part)[i]) off++;
  assert.ok(off > 0, 'the far heights are a stand-in before refineAo');
  while (part.userData.refineAo(5));
  for (const name of ['position', 'normal', 'color']) {
    const a = full.geometry.attributes[name].array;
    const b = part.geometry.attributes[name].array;
    for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-3, `${name} ${i}: ${a[i]} vs ${b[i]}`);
  }
});
