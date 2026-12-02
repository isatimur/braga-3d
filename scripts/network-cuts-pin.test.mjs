// planCuts rejects far samples early (tunnel-cuts.js): the road network must
// stay bit-for-bit what it was. The digest comes from the network of main
// ad3030f (surface heights, hidden flags, cutting widths, the cuts, the
// portals' cuts). Re-pin it only when the road data or the network change on purpose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createProjection } from '../src/geo.js';
import { buildNetwork } from '../src/road-network.js';

const DATA = new URL('../data/', import.meta.url);
const load = (f) => JSON.parse(readFileSync(new URL(f, DATA), 'utf8'));
const ready = ['landmarks.json', 'roads.json', 'terrain.json'].every((f) => existsSync(new URL(f, DATA)));

test('the road network digest is the one from before the planCuts early reject', { skip: !ready && 'braga data missing' }, () => {
  const roads = load('roads.json');
  const proj = createProjection(roads.origin, roads.bbox, load('landmarks.json'), load('terrain.json'));
  const net = buildNetwork(roads, proj.project, proj.heightAt);
  const h = createHash('sha1');
  for (const a of [net.Y, net.Y0, net.CW, net.HID]) h.update(Buffer.from(new Float64Array(Array.from(a)).buffer));
  h.update(JSON.stringify(net.cuts));
  h.update(JSON.stringify(net.portals.map((p) => p.cut)));
  assert.equal(h.digest('hex'), '8010c5df8da7f95d5aeb4c3acbafc95a9c1933e7');
});
