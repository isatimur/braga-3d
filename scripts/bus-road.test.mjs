// Live buses follow the road network's tunnels (braga-062): on a ramp the bus
// drops with the cutting's floor, inside a tunnel it is hidden (as the
// traffic cars are), and on the street over a tunnel it stays on the ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRoadFollow, profileAt, STEP } from '../src/bus-road.js';

// a surface street along z = 0 from x = 0 to 100, and a tunnel way beside it
// at z = 2: a ramp down from x = 20 to 40, hidden from 40 to 60, a ramp up
// to 80 (world units; depth 1.4 = 5.6 m)
function fakeNet() {
  const X = [];
  const Z = [];
  const Y = [];
  const G = [];
  const HID = [];
  const ways = [];
  const add = (z, yOf, hidOf, car = true) => {
    const start = X.length;
    for (let x = 0; x <= 100; x += 2) {
      X.push(x);
      Z.push(z);
      G.push(0);
      Y.push(yOf(x));
      HID.push(hidOf(x));
    }
    ways.push({ car, start, n: X.length - start });
  };
  const D = 1.4;
  add(0, () => 0, () => 0);
  add(
    2,
    (x) => (x <= 20 || x >= 80 ? 0 : x < 40 ? (-D * (x - 20)) / 20 : x <= 60 ? -D : (-D * (80 - x)) / 20),
    (x) => (x > 40 && x < 60 ? 1 : 0),
  );
  return { ways, X: Float32Array.from(X), Z: Float32Array.from(Z), Y: Float32Array.from(Y), G: Float32Array.from(G), HID: Uint8Array.from(HID) };
}
function line(z, x0 = 0, x1 = 100) {
  const X = Float32Array.from([x0, x1]);
  const Z = Float32Array.from([z, z]);
  const C = Float32Array.from([0, x1 - x0]);
  return [X, Z, C, 2];
}

test('a bus on the tunnel way goes down the ramp, hides inside, and comes back up', () => {
  const rf = createRoadFollow(fakeNet());
  const p = rf.matchShape(...line(2.2));
  assert.ok(p, 'the shape through the tunnel has no profile: the bus stays on the ground');
  const out = { y: 0, dy: 0, hidden: 0 };
  const at = (c) => ({ ...profileAt(p, c, 0, out) });
  assert.equal(at(10).y, 0);
  assert.equal(at(10).hidden, 0);
  // on the ramp: under the ground, visible, nose down
  const ramp = at(30);
  assert.ok(ramp.y < -0.5 && ramp.y > -1.0, `ramp y ${ramp.y}`);
  assert.equal(ramp.hidden, 0);
  assert.ok(ramp.dy < 0, `ramp dy ${ramp.dy}`);
  // inside: hidden, at the tunnel floor
  const inside = at(50);
  assert.equal(inside.hidden, 1);
  assert.ok(Math.abs(inside.y + 1.4) < 1e-6, `tunnel y ${inside.y}`);
  // the far ramp climbs; past it the ground again
  assert.ok(at(70).dy > 0 && at(70).hidden === 0);
  assert.equal(at(90).y, 0);
});

test('a bus on the street over the tunnel stays on the ground', () => {
  const rf = createRoadFollow(fakeNet());
  assert.equal(rf.matchShape(...line(-0.2)), null);
  // across the tunnel (no street that way): no match, the ground
  const X = Float32Array.from([50, 50]);
  const Z = Float32Array.from([-20, 20]);
  assert.equal(rf.matchShape(X, Z, Float32Array.from([0, 40]), 2), null);
});

test('a stop where the match says tunnel keeps the bus on the street', () => {
  const rf = createRoadFollow(fakeNet());
  assert.equal(rf.matchShape(...line(2.2), [12, 50]), null);
  assert.ok(rf.matchShape(...line(2.2), [12, 95]));
});

test('profileAt without a profile is the ground', () => {
  const out = profileAt(null, 5, 3.5, { y: 0, dy: 0, hidden: 0 });
  assert.deepEqual(out, { y: 3.5, dy: 0, hidden: 0 });
  assert.equal(STEP, 2);
});

test('livebus.js draws the bus on the profile and hides it in a tunnel', () => {
  const src = readFileSync(new URL('../src/livebus.js', import.meta.url), 'utf8');
  assert.match(src, /profileAt\(profileOf\(/);
  assert.match(src, /renderOrder = CUT_ORDER\.vehicles/);
  assert.match(src, /if \(sHid\[i\]\) return false;/);
  const life = readFileSync(new URL('../src/life.js', import.meta.url), 'utf8');
  assert.match(life, /const ctxLive = \{[^}]*\broads\b/);
});

const DATA = new URL('../data/', import.meta.url);
const ready = ['landmarks.json', 'roads.json', 'terrain.json', 'gtfs/schedule.json'].every((f) => existsSync(new URL(f, DATA)));
test('Braga: TUB shapes through the Avenida da Liberdade tunnel hide there; none hides at a stop', { skip: !ready && 'braga data missing' }, async () => {
  const { createProjection, S } = await import('../src/geo.js');
  const { buildNetwork } = await import('../src/road-network.js');
  const load = (f) => JSON.parse(readFileSync(new URL(f, DATA), 'utf8'));
  const roads = load('roads.json');
  const proj = createProjection(roads.origin, roads.bbox, load('landmarks.json'), load('terrain.json'));
  const net = buildNetwork(roads, proj.project, proj.heightAt);
  const rf = createRoadFollow(net);
  const j = load('gtfs/schedule.json');
  const stops = j.shapes.map(() => []);
  for (const P of j.patterns) for (const m of P.d) stops[P.sh].push(m * S);
  let hiddenM = 0;
  let longest = 0;
  for (let si = 0; si < j.shapes.length; si++) {
    const f = j.shapes[si];
    const n = f.length / 2;
    const X = new Float32Array(n);
    const Z = new Float32Array(n);
    const C = new Float32Array(n);
    let la = 0;
    let lo = 0;
    for (let i = 0; i < n; i++) {
      la += f[i * 2];
      lo += f[i * 2 + 1];
      const p = proj.project(la / 1e5, lo / 1e5);
      X[i] = p.x;
      Z[i] = p.z;
      if (i) C[i] = C[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
    }
    const prof = rf.matchShape(X, Z, C, n, stops[si]);
    for (const r of prof || []) {
      let run = 0;
      for (let k = 0; k < r.h.length; k++) {
        if (r.h[k]) {
          run++;
          hiddenM += STEP / S;
          // hidden means under the ground
          assert.ok(r.y[k] < -1 * S, `shape ${si}: hidden at ${(r.y[k] / S).toFixed(1)} m`);
        } else run = 0;
        longest = Math.max(longest, run);
      }
      for (const c of stops[si]) if (c >= r.c0 && c <= r.c1) assert.equal(r.h[Math.round((c - r.c0) / STEP)], 0, `shape ${si}: a stop in a tunnel`);
    }
  }
  // the Avenida da Liberdade tunnels run about 0.7 km under the centre
  assert.ok((longest * STEP) / S > 500, `longest hidden run ${((longest * STEP) / S).toFixed(0)} m`);
  assert.ok(hiddenM > 10000, `${hiddenM.toFixed(0)} m hidden over all shapes`);
});
