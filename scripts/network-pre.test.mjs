// Precomputed tunnel cuttings (src/network-pre.js, data/network-pre.json): the
// file is fresh, and a network built with it equals the one planCuts builds,
// on the ground the boot sees (every pad laid).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buildNetwork } from '../src/road-network.js';
import { applyCuts, usableNetPre } from '../src/network-pre.js';
import { networkHash } from './network-hash.mjs';
import { bootWorld } from './precompute-network.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const has = (f) => existsSync(new URL(`../${f}`, import.meta.url));
const load = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const skip = ['data/landmarks.json', 'data/roads.json', 'data/footprints.json', 'data/terrain.json', 'cities/braga.json', 'data/landmark-fits.json', 'data/network-pre.json'].every(has)
  ? false
  : 'no braga data in this checkout';

// the digest of scripts/network-cuts-pin.test.mjs, plus the portal and way fields
function digest(net) {
  const h = createHash('sha1');
  for (const a of [net.Y, net.Y0, net.CW, net.HID]) h.update(Buffer.from(new Float64Array(Array.from(a)).buffer));
  h.update(JSON.stringify(net.cuts));
  h.update(JSON.stringify(net.portals.map((p) => [p.cut, p.over ?? null, p.beside ?? null, p.room ?? null])));
  h.update(JSON.stringify(net.ways.map((w) => !!w.cutting)));
  return h.digest('hex');
}

test('data/network-pre.json is fresh', { skip }, () => {
  assert.equal(load('data/network-pre.json').hash, networkHash(ROOT), 'stale file: run npm run prebuild');
});

test('the network built from the file equals the runtime network', { skip }, () => {
  const file = load('data/network-pre.json');
  const fitsFile = load('data/landmark-fits.json');
  const a = bootWorld(fitsFile);
  const runtime = buildNetwork(a.roads, a.proj.project, a.proj.heightAt);
  const b = bootWorld(fitsFile);
  b.roads.netPre = usableNetPre(file, networkHash(ROOT));
  assert.ok(b.roads.netPre, 'the file matches this checkout');
  const pre = buildNetwork(b.roads, b.proj.project, b.proj.heightAt);
  assert.ok(runtime.cuts.length > 0, 'the city has cuttings');
  assert.equal(digest(pre), digest(runtime));
});

test('a file that does not fit the network is ignored', () => {
  const Y = new Float32Array(4);
  assert.equal(applyCuts({ np: 5, portals: [], idx: [], cutting: [] }, { Y, HID: new Uint8Array(4), portals: [], ways: [] }), null);
  assert.equal(applyCuts(null, { Y, HID: new Uint8Array(4), portals: [], ways: [] }), null);
  assert.equal(usableNetPre({ hash: 'a', pre: {} }, 'b'), null);
});
