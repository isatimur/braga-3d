// The live buses (livebus.js) on the road network's structures: bridge decks,
// the ramps down into a tunnel's cutting, and the tunnels (braga-062).
// DOM-free and three-free, so node tests can import it.
//
// A bus runs on its GTFS shape, not on the traffic graph. Where a shape
// passes a structure, matchShape samples it every STEP world units and finds
// the street under it: a car way within R, running the same way (ALIGN). It
// keeps the way it matched before unless another lies MARGIN nearer, so a
// bus on Avenida da Liberdade stays on the avenue over the tunnel and a bus
// that turned down the ramp stays in the cutting. The shape keeps a profile
// only where the matched street leaves the ground: the height there, and
// whether the bus is out of sight. Inside a tunnel the bus is hidden, as the
// traffic cars are (life.js): the map has no tunnel interiors to show it in.
//
//   createRoadFollow(net) -> { matchShape(X, Z, C, n, stops) -> profile | null }
//   profileAt(profile, c, ground, out) -> out { y, dy, hidden }

export const STEP = 2; // world units (8 m) between samples
const R = 3; // 12 m: how far the shape may lie from the street's centre line
const MARGIN = 1; // 4 m: how much nearer another street must be to switch
const ALIGN = 0.8; // cos of the largest angle between shape and street
const CELL = 4; // grid cell, world units
const EPS = 0.01; // the street is off the ground by more than this

export function createRoadFollow(net) {
  const { ways, X, Z, Y, G, HID } = net;
  const off = (i) => HID[i] || Math.abs(Y[i] - G[i]) > EPS;
  const key = (cx, cz) => cx * 65536 + cz;
  const cell = (v) => Math.floor(v / CELL);
  // the cells near a structure, then the car-way segments in those cells
  const hot = new Set();
  const D = Math.ceil(R / CELL) + 1;
  const car = ways.map((w, wi) => wi).filter((wi) => ways[wi].car);
  for (const wi of car) {
    const w = ways[wi];
    for (let a = w.start; a < w.start + w.n; a++) {
      if (!off(a)) continue;
      const cx = cell(X[a]);
      const cz = cell(Z[a]);
      for (let dx = -D; dx <= D; dx++) for (let dz = -D; dz <= D; dz++) hot.add(key(cx + dx, cz + dz));
    }
  }
  const grid = new Map();
  for (const wi of car) {
    const w = ways[wi];
    for (let a = w.start; a < w.start + w.n - 1; a++) {
      const b = a + 1;
      const x0 = cell(Math.min(X[a], X[b]) - R);
      const x1 = cell(Math.max(X[a], X[b]) + R);
      const z0 = cell(Math.min(Z[a], Z[b]) - R);
      const z1 = cell(Math.max(Z[a], Z[b]) + R);
      for (let cx = x0; cx <= x1; cx++)
        for (let cz = z0; cz <= z1; cz++) {
          const k = key(cx, cz);
          if (!hot.has(k)) continue;
          let l = grid.get(k);
          if (!l) grid.set(k, (l = []));
          l.push(a, wi);
        }
    }
  }

  // the nearest street under (x, z) running along (hx, hz); `prev` the way
  // matched before
  const hit = { way: -1, y: 0, g: 0, hid: 0 };
  function nearest(x, z, hx, hz, prev) {
    const l = grid.get(key(cell(x), cell(z)));
    if (!l) return null;
    let best = Infinity;
    let bestPrev = Infinity;
    let a0 = -1;
    let w0 = -1;
    let u0 = 0;
    let p0 = -1;
    let pu = 0;
    for (let k = 0; k < l.length; k += 2) {
      const a = l[k];
      const tx = X[a + 1] - X[a];
      const tz = Z[a + 1] - Z[a];
      const L2 = tx * tx + tz * tz;
      if (L2 < 1e-9) continue;
      const L = Math.sqrt(L2);
      if (Math.abs((tx * hx + tz * hz) / L) < ALIGN) continue;
      const u = Math.max(0, Math.min(1, ((x - X[a]) * tx + (z - Z[a]) * tz) / L2));
      const d = Math.hypot(X[a] + tx * u - x, Z[a] + tz * u - z);
      if (d > R) continue;
      if (d < best) {
        best = d;
        a0 = a;
        w0 = l[k + 1];
        u0 = u;
      }
      if (l[k + 1] === prev && d < bestPrev) {
        bestPrev = d;
        p0 = a;
        pu = u;
      }
    }
    if (a0 < 0) return null;
    if (p0 >= 0 && bestPrev <= best + MARGIN) {
      a0 = p0;
      w0 = prev;
      u0 = pu;
    }
    hit.way = w0;
    hit.y = Y[a0] + (Y[a0 + 1] - Y[a0]) * u0;
    hit.g = G[a0] + (G[a0 + 1] - G[a0]) * u0;
    hit.hid = u0 < 0.5 ? HID[a0] : HID[a0 + 1];
    return hit;
  }

  // the profile of a shape (X, Z, C: its polyline and running length, world
  // units): runs of samples { c0, y: Float32Array, h: Uint8Array }, NaN in y
  // where the bus is back on the ground (one sample each side of a run).
  // null where the shape passes no structure. stops: the running lengths of
  // the stops served on this shape.
  function matchShape(SX, SZ, SC, n, stops = []) {
    const runs = [];
    let run = null;
    let prev = -1;
    let ground = true; // the sample before was on the ground
    const total = SC[n - 1];
    let g = 1;
    for (let s = 0, c = 0; c <= total; s++, c = s * STEP) {
      while (g < n - 1 && SC[g] < c) g++;
      const seg = Math.max(1e-6, SC[g] - SC[g - 1]);
      const w = Math.min(1, Math.max(0, (c - SC[g - 1]) / seg));
      const x = SX[g - 1] + (SX[g] - SX[g - 1]) * w;
      const z = SZ[g - 1] + (SZ[g] - SZ[g - 1]) * w;
      let m = null;
      if (hot.has(key(cell(x), cell(z)))) m = nearest(x, z, (SX[g] - SX[g - 1]) / seg, (SZ[g] - SZ[g - 1]) / seg, prev);
      prev = m ? m.way : -1;
      const up = m && (m.hid || Math.abs(m.y - m.g) > EPS);
      if (up) {
        if (!run) {
          // one ground sample before the run
          run = { s0: s - 1, y: [NaN], h: [0] };
          runs.push(run);
        }
        // the street's height over its own ground, on the ground under the bus
        run.y.push(m.y - m.g);
        run.h.push(m.hid);
      } else if (run) {
        run.y.push(NaN);
        run.h.push(0);
        run = null;
      }
      ground = !up;
    }
    if (run && !ground) {
      run.y.push(NaN);
      run.h.push(0);
    }
    const out = runs
      .map((r) => ({ c0: r.s0 * STEP, c1: (r.s0 + r.y.length - 1) * STEP, y: Float32Array.from(r.y), h: Uint8Array.from(r.h) }))
      // a bus stop where the match says tunnel: the bus is on the street
      // over it (the stop at the São Martinho viaduct), not under the ground
      .filter((r) => !stops.some((c) => c >= r.c0 && c <= r.c1 && r.h[Math.round((c - r.c0) / STEP)]));
    return out.length ? out : null;
  }

  return { matchShape };
}

// the bus at running length `c` on a shape with `profile`; `ground` is the
// terrain under it. y: the road under the wheels; dy: its rise per world
// unit along the shape; hidden: inside a tunnel.
export function profileAt(profile, c, ground, out) {
  out.y = ground;
  out.dy = 0;
  out.hidden = 0;
  if (!profile) return out;
  for (let k = 0; k < profile.length; k++) {
    const r = profile[k];
    if (c < r.c0 || c > r.c1) continue;
    const f = (c - r.c0) / STEP;
    const i = Math.min(r.y.length - 2, Math.floor(f));
    const u = f - i;
    const a = Number.isNaN(r.y[i]) ? 0 : r.y[i];
    const b = Number.isNaN(r.y[i + 1]) ? 0 : r.y[i + 1];
    out.y = ground + a + (b - a) * u;
    out.dy = (b - a) / STEP;
    out.hidden = u < 0.5 ? r.h[i] : r.h[i + 1];
    return out;
  }
  return out;
}
