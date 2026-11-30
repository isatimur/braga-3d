// Road tunnel portals (braga-062). The terrain has no cuttings, and the old
// portal stood on the ground: a 7.4 m head wall with an 11 m hood under an
// earth-and-grass roof, on the Praça da República pavement in front of the
// Túnel da Avenida Central. Now a portal is a cutting (the approach ramps
// down between retaining walls to a dark opening) or nothing at all:
//   - above the ground only the parapets, at most PARAPET_H over the rim,
//     on the cutting's edge; everything else lies under the ground's top layer;
//   - the opening (the depth punch) covers the cutting between the walls;
//   - no other street's carriageway crosses the opening; the walk outline
//     holds it;
//   - the traffic drives the floor: down the ramp, under the ground at the
//     face, hidden in the tunnel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createProjection, S } from '../src/geo.js';
import { buildNetwork } from '../src/road-network.js';
import * as RS from '../src/road-structures.js';
// (loaded this way so the test reports the fault on a build without it)
const { rampDepth, rampLengths, CUT_DEPTH_M, CUT_MAX_GRADE } = await import('../src/tunnel-cuts.js').catch(() => ({}));

const DATA = new URL('../data/', import.meta.url);
const load = (f) => JSON.parse(readFileSync(new URL(f, DATA), 'utf8'));
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const ready = ['landmarks.json', 'roads.json', 'terrain.json'].every((f) => existsSync(new URL(f, DATA)));

test('the ramp falls from the street to the face, never steeper than CUT_MAX_GRADE', () => {
  const D = CUT_DEPTH_M;
  const { min, long } = rampLengths(D);
  for (const len of [min, (min + long) / 2, long]) {
    assert.equal(rampDepth(0, len, D), 0);
    assert.ok(Math.abs(rampDepth(len, len, D) - D) < 1e-9);
    let prev = 0;
    for (let u = 0.25; u <= len; u += 0.25) {
      const d = rampDepth(u, len, D);
      assert.ok(d >= prev - 1e-12, `depth falls back at ${u} m`);
      assert.ok((d - prev) / 0.25 <= CUT_MAX_GRADE + 1e-6, `grade ${((d - prev) / 0.25).toFixed(3)} at ${u} of ${len.toFixed(1)} m`);
      prev = d;
    }
  }
});

test('the cut lift is above every ground layer that streetscape and roads drape', () => {
  // squares: heightAt + RIBBON_LIFT - 0.012; ribbons at RIBBON_LIFT
  const lift = +src('roads.js').match(/export const RIBBON_LIFT = ([\d.]+)/)[1];
  const rim = +src('roads.js').match(/export const CUT_RIM = ([\d.]+)/)[1];
  assert.ok(rim > 0.02 && rim < 0.1, `CUT_RIM ${rim}`);
  assert.match(src('roads.js'), /const cutRim = \(x, z\) => heightAt\(x, z\) \+ RIBBON_LIFT \+ CUT_RIM;/);
  assert.ok(lift > 0);
});

test('no portal stands on the street or the square: cuttings only, parapets the only thing above ground', { skip: !ready && 'braga data missing' }, () => {
  assert.equal(typeof RS.tunnelStructures, 'function', 'road-structures.js has no tunnelStructures: portals are drawn as boxes on the ground (portalGeometry)');
  assert.equal(RS.portalGeometry, undefined, 'the ground-level portal box (portalGeometry) is still there');
  const roads = load('roads.json');
  const proj = createProjection(roads.origin, roads.bbox, load('landmarks.json'), load('terrain.json'));
  const { heightAt } = proj;
  const net = buildNetwork(roads, proj.project, heightAt);
  const LIFT = 0.12;
  const RIM = 0.04;
  const rim = (x, z) => heightAt(x, z) + LIFT + RIM;
  const T = () => ({ pos: [], nor: [], col: [], idx: [] });
  const IN = T();
  const P = T();
  const OUT = T();
  const c = [0.5, 0.5, 0.5];
  const polys = RS.tunnelStructures(net, IN, P, OUT, rim, LIFT, { col: c, floor: c, line: c, frame: c, dark: c });
  assert.ok(net.cuts.length >= 10, `${net.cuts.length} cuttings`);
  assert.equal(polys.length, net.cuts.length);
  const verts = (A) => Array.from({ length: A.pos.length / 3 }, (_, i) => [A.pos[i * 3], A.pos[i * 3 + 1], A.pos[i * 3 + 2]]);
  // the inside: under the ground's top layer (a few mm for float error)
  let worst = -Infinity;
  for (const [x, y, z] of verts(IN)) worst = Math.max(worst, y - rim(x, z));
  assert.ok(worst < 0.002, `the inside of a cutting reaches ${(worst / S).toFixed(2)} m over the ground`);
  // above the ground: parapets up to 1 m, on the cutting's outline
  const inPoly = (poly, x, z) => {
    let o = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i];
      const [xj, zj] = poly[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) o = !o;
    }
    return o;
  };
  const nearPoly = (x, z) => polys.some((poly) => inPoly(poly, x, z) || poly.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.5 * S));
  // (1 m over the rim at the wall; the ground may fall a little under a corner)
  let high = 0;
  let off = 0;
  for (const [x, y, z] of verts(OUT)) {
    if (y - rim(x, z) > 1.3 * S) high++;
    if (!nearPoly(x, z)) off++;
  }
  assert.equal(high, 0, `${high} corners over 1.3 m above the ground`);
  assert.equal(off, 0, `${off} corners above the ground outside the cuttings' outlines`);
  // the opening lies on the rim
  for (const [x, y, z] of verts(P)) assert.ok(Math.abs(y - rim(x, z)) < 0.002, 'the opening is not at the rim');
});

test('the Túnel da Avenida Central opens in a cutting, and the traffic drives its floor', { skip: !ready && 'braga data missing' }, () => {
  const roads = load('roads.json');
  const proj = createProjection(roads.origin, roads.bbox, load('landmarks.json'), load('terrain.json'));
  const net = buildNetwork(roads, proj.project, proj.heightAt);
  const { X, Z, Y, G, HID, ways } = net;
  const praca = net.portals.filter((p) => p.name === 'Túnel da Avenida Central');
  assert.ok(praca.length >= 1);
  assert.ok(praca.some((p) => p.cut != null), 'the Avenida Central portal on the Praça da República has no cutting');
  // the tunnel road itself runs under the ground, not on it
  for (const p of praca) assert.ok(Y[ways[p.way].start + 1] < G[ways[p.way].start + 1] - 4 * S, 'the Túnel da Avenida Central road lies on the ground');
  for (const cut of net.cuts) {
    const D = cut.depth;
    // the face: the floor CUT_DEPTH_M under the ground
    const face = cut.pts.filter((q) => q.s <= cut.s0 + 1e-6);
    for (const q of face) assert.ok(Math.abs(G[q.i] - D - Y[q.i]) < 1e-4 && HID[q.i], 'the approach under a street over the mouth is not part of the tunnel');
    for (const q of cut.pts) {
      if (q.s <= cut.s0 || q.s >= cut.s0 + cut.len) continue;
      const i = q.i;
      assert.ok(Y[i] < G[i] + 1e-6, 'a ramp point above the ground');
      assert.ok(!HID[i], 'a ramp point hidden');
      // the vehicles on the carriageway drive the floor; the sidewalk stays up
      assert.equal(net.surfaceY(i, cut.half * 0.9), Y[i]);
      if (net.Y0[i] - Y[i] > 1 * S) assert.ok(net.surfaceY(i, cut.wall + 1 * S) > (Y[i] + net.Y0[i]) / 2, 'the sidewalk beside the cutting sank with the floor');
    }
    // the tunnel behind the face: hidden, under the ground
    const tw = ways[cut.way];
    for (let i = tw.start; i < tw.start + tw.n; i++) assert.ok(HID[i] && Y[i] <= G[i] - D + 1e-4);
    // nothing else on wheels crosses the opening
    const own = new Set(cut.pts.map((q) => q.i));
    for (let wi = 0; wi < ways.length; wi++) {
      const w = ways[wi];
      if (w.tunnel || !w.car || w.cutting) continue;
      for (let i = w.start; i < w.start + w.n; i++) {
        if (own.has(i) || Y[i] - G[i] > 3 * S) continue;
        for (let k = 0; k + 1 < cut.pts.length; k++) {
          const a = cut.pts[k];
          const b = cut.pts[k + 1];
          if (b.s <= cut.s0 || a.s >= cut.s0 + cut.len) continue;
          const dx = X[b.i] - X[a.i];
          const dz = Z[b.i] - Z[a.i];
          // the part of the segment inside the cutting
          const t0 = Math.max(0, (cut.s0 - a.s) / (b.s - a.s));
          const t1 = Math.min(1, (cut.s0 + cut.len - a.s) / (b.s - a.s));
          const t = ((X[i] - X[a.i]) * dx + (Z[i] - Z[a.i]) * dz) / (dx * dx + dz * dz);
          if (t < t0 || t > t1) continue;
          const d = Math.hypot(X[a.i] + dx * t - X[i], Z[a.i] + dz * t - Z[i]);
          assert.ok(d > cut.wall, `${w.t.name || w.hw} runs over the cutting of ${net.portals[cut.portal].name} (${((a.s + t * (b.s - a.s)) / S).toFixed(1)} m from the mouth, ${(d / S).toFixed(1)} m off its axis; cutting ${(cut.s0 / S).toFixed(1)}..${((cut.s0 + cut.len) / S).toFixed(1)} m)`);
        }
      }
    }
  }
});
