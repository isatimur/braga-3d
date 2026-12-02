// Road tunnels under the ground, and the open cuttings that lead down to
// them (braga-062). DOM-free and three-free: road-network.js calls planCuts
// once per network; road-structures.js draws the cuttings.
//
// The terrain has no cuttings, and OSM maps the approach to a portal as an
// ordinary way at ground level. The portal used to stand on that ground as a
// box with a hood: on the Praça da República it was a 7 m grey block with an
// earth-and-grass roof on the square. Now:
//   - every road tunnel runs CUT_DEPTH_M under the ground and is hidden;
//   - where the approach runs free (no junction, no other street or path
//     beside it) for long enough, it ramps down into a cutting: the floor
//     falls from the ground to CUT_DEPTH_M at the portal face, at most
//     CUT_MAX_GRADE, with vertical curves at both ends. A street over the
//     mouth moves the face out to that street's edge (the approach under it
//     is part of the tunnel);
//   - where it does not, no portal is drawn and the vehicles go underground
//     at the mouth.
// The vehicles follow Y; surfaceY keeps the cutting's floor across the
// carriageway (CW: half width) and the old ground level beyond it.

export const CUT_DEPTH_M = 5.6; // floor under the ground at the face (4.8 m clear + roof)
export const CUT_BLEND_M = 8; // vertical curve at each end of the ramp
export const CUT_GRADE = 0.1; // the ramp where the approach allows
export const CUT_MAX_GRADE = 0.14; // steeper than this: no cutting
export const CUT_WALL_M = 0.5; // carriageway edge to the retaining wall
export const CUT_PARAPET_M = 0.4; // wall top and parapet, outside the opening
const NEAR_M = 12; // a street crossing this close to the mouth stands over it

// depth of the floor under the ground `u` from the top of a ramp `len` long
// (grade 0 at both ends, constant in the middle; `depth` at u = len)
export function rampDepth(u, len, depth, blend = CUT_BLEND_M) {
  const b = Math.min(blend, len / 3);
  const g = depth / (len - b);
  if (u <= 0) return 0;
  if (u >= len) return depth;
  if (u < b) return (g * u * u) / (2 * b);
  if (u <= len - b) return g * (b / 2 + (u - b));
  const r = len - u;
  return g * (len - b) - (g * r * r) / (2 * b);
}

// shortest ramp for a depth (at CUT_MAX_GRADE) and the one we prefer
export function rampLengths(depth, blend = CUT_BLEND_M) {
  return { min: depth / CUT_MAX_GRADE + blend, long: depth / CUT_GRADE + blend };
}

// net: { S, ways, X, Z, G, Y, HID, nodeWays, endNode, portals }. Mutates Y
// and HID; sets portal.cut. Returns { cuts, Y0 (Y before), CW }.
export function planCuts(net) {
  const { S, ways, X, Z, G, Y, HID, nodeWays, endNode, portals } = net;
  const NP = Y.length;
  const Y0 = Float32Array.from(Y);
  const CW = new Float32Array(NP);
  const D = CUT_DEPTH_M * S;
  const { min: MIN_M, long: LONG_M } = rampLengths(CUT_DEPTH_M);
  // the tunnels: under the ground, hidden
  for (const w of ways) {
    if (!w.tunnel) continue;
    for (let i = w.start; i < w.start + w.n; i++) {
      Y[i] = G[i] - D;
      HID[i] = 1;
      CW[i] = Infinity;
    }
  }
  const cuts = [];
  if (!portals.length) return { cuts, Y0, CW };

  // sample points of every other way near a portal, 2 m apart
  const R = (LONG_M + NEAR_M + 30) * S;
  // the portals by grid cell (cells R wide: a portal's neighbours are in
  // the 3 x 3 cells round it)
  const key = (cx, cz) => cx * 65536 + cz;
  const pcell = new Map();
  for (const p of portals) {
    const k = key(Math.floor(p.x / R), Math.floor(p.z / R));
    if (!pcell.has(k)) pcell.set(k, []);
    pcell.get(k).push(p);
  }
  const PAD = 4; // world units: longer than a network segment (12 m)
  // the cells with a portal in their 3 x 3 neighbourhood: any other cell is
  // far from every portal (a cheap, exact reject for most of the city)
  const hot = new Set();
  for (const k of pcell.keys()) {
    const cx = Math.round(k / 65536);
    const cz = k - cx * 65536;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) hot.add(key(cx + a, cz + b));
  }
  const nearAny = (x, z) => {
    const cx = Math.floor(x / R);
    const cz = Math.floor(z / R);
    if (!hot.has(key(cx, cz))) return false;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const list = pcell.get(key(cx + a, cz + b));
        if (list) for (const p of list) if ((x - p.x) ** 2 + (z - p.z) ** 2 < (R + PAD) ** 2) return true;
      }
    }
    return false;
  };
  // a sample farther than R from every portal is read by no portal below
  const withinR = (x, z, cx, cz) => {
    if (!hot.has(key(cx, cz))) return false;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const list = pcell.get(key(cx + a, cz + b));
        if (list) for (const p of list) if ((x - p.x) ** 2 + (z - p.z) ** 2 <= R * R) return true;
      }
    }
    return false;
  };
  // samples of the other ways near a portal (x, z, way, half width), 2 m
  // apart, by the same cells
  const scell = new Map();
  ways.forEach((w, wi) => {
    if (w.tunnel) return;
    for (let i = w.start; i < w.start + w.n - 1; i++) {
      if (!nearAny((X[i] + X[i + 1]) / 2, (Z[i] + Z[i + 1]) / 2)) continue;
      // a deck high over the ground passes over a cutting
      if (Y[i] - G[i] > 3 * S && Y[i + 1] - G[i + 1] > 3 * S) continue;
      const L = Math.hypot(X[i + 1] - X[i], Z[i + 1] - Z[i]);
      const n = Math.max(1, Math.ceil(L / (0.5 * S)));
      for (let k = 0; k <= n; k++) {
        const x = X[i] + ((X[i + 1] - X[i]) * k) / n;
        const z = Z[i] + ((Z[i + 1] - Z[i]) * k) / n;
        const cx = Math.floor(x / R);
        const cz = Math.floor(z / R);
        if (!withinR(x, z, cx, cz)) continue; // no portal's own pass reads it
        const c = key(cx, cz);
        if (!scell.has(c)) scell.set(c, []);
        scell.get(c).push(x, z, wi, (w.widthM / 2) * S);
      }
    }
  });

  portals.forEach((p, pk) => {
    p.cut = null;
    const tw = ways[p.way];
    // the approach: from the mouth outward while one way carries on
    const pts = [];
    const own = new Set([p.way]);
    let node = endNode(tw, p.end);
    let cur = p.way;
    let len = 0;
    let half = 0;
    for (let guard = 0; guard < 12 && node >= 0 && len < (LONG_M + NEAR_M + 10) * S; guard++) {
      const nw = nodeWays[node];
      const others = new Set();
      for (let j = 0; j < nw.length; j += 2) if (nw[j] !== cur) others.add(nw[j]);
      if (others.size !== 1) break;
      const oi = [...others][0];
      const o = ways[oi];
      if (o.tunnel || o.bridge || !o.car || own.has(oi)) break;
      let idx;
      if (endNode(o, 0) === node) idx = Array.from({ length: o.n }, (_, k) => o.start + k);
      else if (endNode(o, 1) === node) idx = Array.from({ length: o.n }, (_, k) => o.start + o.n - 1 - k);
      else break; // the approach runs on through the node: a junction
      for (const i of idx) {
        if (pts.length) {
          const q = pts[pts.length - 1];
          const d = Math.hypot(X[i] - X[q.i], Z[i] - Z[q.i]);
          if (d < 1e-6) continue;
          len += d;
        }
        pts.push({ i, s: len });
      }
      own.add(oi);
      half = Math.max(half, (o.widthM / 2) * S);
      node = endNode(o, endNode(o, 0) === node ? 1 : 0);
      cur = oi;
    }
    if (pts.length < 2) return;
    const wall = half + CUT_WALL_M * S;
    // what else is in the way: along-distance of every sample that comes
    // within the cutting's half width (plus its own half width)
    let s0 = 0;
    let sEnd = len;
    const NEAR = NEAR_M * S;
    const samples = [];
    // the box of the approach: a sample farther from it than its reach
    // (below) is not near any segment (a cheap, exact reject)
    let bx0 = Infinity;
    let bx1 = -Infinity;
    let bz0 = Infinity;
    let bz1 = -Infinity;
    for (const q of pts) {
      bx0 = Math.min(bx0, X[q.i]);
      bx1 = Math.max(bx1, X[q.i]);
      bz0 = Math.min(bz0, Z[q.i]);
      bz1 = Math.max(bz1, Z[q.i]);
    }
    const pcx = Math.floor(p.x / R);
    const pcz = Math.floor(p.z / R);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) samples.push(...(scell.get(key(pcx + a, pcz + b)) || []));
    for (let k = 0; k < samples.length; k += 4) {
      const wi = samples[k + 2];
      if (own.has(wi)) continue;
      const x = samples[k];
      const z = samples[k + 1];
      if ((x - p.x) ** 2 + (z - p.z) ** 2 > R * R) continue;
      const oh = samples[k + 3];
      // a footway or sidewalk may run along the parapet, not over the opening
      const reach = ways[wi].car ? wall + (CUT_PARAPET_M + 0.4) * S + oh : wall;
      if (x < bx0 - reach || x > bx1 + reach || z < bz0 - reach || z > bz1 + reach) continue;
      // nearest point on the approach (the first segment runs on past the mouth)
      let bestD = Infinity;
      let bestS = 0;
      for (let j = 0; j + 1 < pts.length; j++) {
        const a = pts[j].i;
        const b = pts[j + 1].i;
        const dx = X[b] - X[a];
        const dz = Z[b] - Z[a];
        const L2 = dx * dx + dz * dz;
        let t = ((x - X[a]) * dx + (z - Z[a]) * dz) / L2;
        if (j > 0 || t > 0) t = Math.max(0, t);
        t = Math.min(1, t);
        const d = Math.hypot(X[a] + dx * t - x, Z[a] + dz * t - z);
        if (d < bestD) {
          bestD = d;
          bestS = pts[j].s + t * (pts[j + 1].s - pts[j].s);
        }
      }
      if (bestD > reach) continue;
      if (bestS + oh < 0) continue; // over the tunnel, past the mouth
      if (bestS < NEAR) {
        if (bestS + oh + 0.5 * S > s0) [s0, p.over] = [bestS + oh + 0.5 * S, wi];
      } else if (bestS - oh - 0.5 * S < sEnd) [sEnd, p.beside] = [bestS - oh - 0.5 * S, wi];
    }
    const room = sEnd - s0;
    p.room = room; // free approach for a ramp (world units)
    if (room < MIN_M * S) return;
    const rl = Math.min(room, LONG_M * S);
    const cut = { portal: pk, way: p.way, pts, s0, len: rl, depth: D, half, wall };
    for (const q of pts) {
      const i = q.i;
      if (q.s <= s0) {
        Y[i] = Y0[i] - D;
        HID[i] = 1;
        CW[i] = Infinity;
      } else if (q.s < s0 + rl) {
        Y[i] = Y0[i] - rampDepth(s0 + rl - q.s, rl, D, CUT_BLEND_M * S);
        CW[i] = wall;
      }
    }
    for (const wi of own) if (wi !== p.way) ways[wi].cutting = true;
    p.cut = cuts.length;
    cuts.push(cut);
  });
  return { cuts, Y0, CW };
}

// Stations along a cutting, from the face outward, about `step` apart and at
// every network point: { x, z, nx, nz (unit, left of outward), y (floor:
// the network Y, as the vehicles drive it), s }.
export function cutStations(net, cut, step) {
  const { X, Z, Y } = net;
  const { pts, s0, len } = cut;
  const at = (s) => {
    let j = 0;
    while (j < pts.length - 2 && pts[j + 1].s < s) j++;
    const a = pts[j];
    const b = pts[j + 1];
    const u = Math.max(0, Math.min(1, (s - a.s) / Math.max(1e-9, b.s - a.s)));
    return { x: X[a.i] + (X[b.i] - X[a.i]) * u, z: Z[a.i] + (Z[b.i] - Z[a.i]) * u, y: Y[a.i] + (Y[b.i] - Y[a.i]) * u, s };
  };
  const ss = [s0, s0 + len];
  for (const q of pts) if (q.s > s0 && q.s < s0 + len) ss.push(q.s);
  const n = Math.ceil(len / step);
  for (let k = 1; k < n; k++) ss.push(s0 + (len * k) / n);
  ss.sort((a, b) => a - b);
  const st = [];
  for (const s of ss) if (!st.length || s - st[st.length - 1].s > 1e-4) st.push(at(s));
  for (let k = 0; k < st.length; k++) {
    const a = st[Math.max(0, k - 1)];
    const b = st[Math.min(st.length - 1, k + 1)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const L = Math.hypot(dx, dz) || 1;
    st[k].tx = dx / L;
    st[k].tz = dz / L;
    // left of outward travel (x east, z south)
    st[k].nx = dz / L;
    st[k].nz = -dx / L;
  }
  return st;
}
