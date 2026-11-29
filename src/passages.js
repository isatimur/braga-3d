// Passages through buildings (data/passages.json, scripts/fetch-passages.mjs):
// a street or a path that OSM tags tunnel=building_passage runs under the
// house; the map cuts an arched opening in each wall it crosses and draws the
// vault inside, so the street shows through and the walker goes under. A
// building that OSM puts on a raised floor (min_level, min_height) stands on
// air from that height: no walls below, a soffit under it, no walk solid.
//
// Pure and three-free: buildings.js asks for a building's cuts at render time
// and pushes the geometry into its tile accumulator. The building data and
// the facade seeds do not change.
//
//   passagePlan(data, project)        -> plan (world units) or null
//   raisedOf(plan, pts, cx, cz)       -> the raised floor of an outline in
//                                        metres, or 0
//   cutsOf(plan, pts, holes)          -> null, or { edge(ri, i), vaults,
//                                        corridors } for one building
//   archY(u, spring, rise)            -> the arch's height over the floor at
//                                        u in 0..1 across the opening
//   vaultGeometry(T, v, ground, col, w) the side walls and the vault of one
//                                        passage inside a building, faces in

const S = 1 / 4; // world units per metre (geo.js)
const ARCH_K = 6; // arch segments
const OUT = 0.06; // world units the vault runs past a wall (no seam)
const CELL = 16; // world units: the plan's grid
const EXT = 8 * S; // how far a passage's ends run on to find their walls

// width and clear height of an opening, in metres: the floor of the street
// plus a margin each side, the arch rise a third of the clear height at most
export function archOf(wM, hM) {
  const hw = (wM / 2 + 0.3) * S;
  const clear = hM * S;
  const rise = Math.min(hw, clear * 0.35);
  return { hw, clear, rise, spring: clear - rise };
}
export function archY(u, spring, rise) {
  const x = 2 * u - 1;
  return spring + rise * Math.sqrt(Math.max(0, 1 - x * x));
}

export function passagePlan(data, project) {
  const list = data?.passages;
  const raisedList = data?.raised;
  if (!Array.isArray(list) && !Array.isArray(raisedList)) return null;
  const segs = [];
  const grid = new Map();
  const add = (key, v) => {
    let c = grid.get(key);
    if (!c) grid.set(key, (c = []));
    c.push(v);
  };
  for (const p of list || []) {
    if (!Array.isArray(p.p) || p.p.length < 2) continue;
    const own = p.p.map((q) => project(q[0], q[1]));
    // OSM often maps only the covered stretch as the passage, its ends inside
    // the house: run each end on straight by EXT, so the walls it meets
    // there open too (cutsOf keeps such a crossing only for a house the end
    // lies in)
    const ext = (a, b) => {
      const L = Math.hypot(a.x - b.x, a.z - b.z) || 1;
      return { x: a.x + ((a.x - b.x) / L) * EXT, z: a.z + ((a.z - b.z) / L) * EXT };
    };
    const pts = [ext(own[0], own[1]), ...own, ext(own[own.length - 1], own[own.length - 2])];
    const { hw, clear, rise, spring } = archOf(p.w || 3, p.h || 3.5);
    const way = { id: p.id, pts, hw, clear, rise, spring, hM: p.h || 3.5 };
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const si = segs.push({ way, i, a, b }) - 1;
      for (let gx = Math.floor((Math.min(a.x, b.x) - hw) / CELL); gx <= Math.floor((Math.max(a.x, b.x) + hw) / CELL); gx++)
        for (let gz = Math.floor((Math.min(a.z, b.z) - hw) / CELL); gz <= Math.floor((Math.max(a.z, b.z) + hw) / CELL); gz++) add(gx * 65536 + gz, si);
    }
  }
  const raised = [];
  for (const r of raisedList || []) {
    if (!Array.isArray(r.p) || r.p.length < 3 || !(r.min > 0)) continue;
    const poly = r.p.map((q) => project(q[0], q[1]));
    let cx = 0;
    let cz = 0;
    for (const q of poly) {
      cx += q.x / poly.length;
      cz += q.z / poly.length;
    }
    raised.push({ id: r.id, poly, cx, cz, minM: r.min });
  }
  return { segs, grid, raised, ways: [...new Set(segs.map((s) => s.way))] };
}

function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

// the raised floor (m) of the building with outline pts and centre (cx, cz):
// a raised outline from the data whose centre lies in this one and the other
// way round (a building redrawn by the other pipeline keeps its match)
export function raisedOf(plan, pts, cx, cz) {
  if (!plan?.raised.length) return 0;
  for (const r of plan.raised) {
    if (Math.abs(r.cx - cx) > 30 * S || Math.abs(r.cz - cz) > 30 * S) continue;
    if (inPoly(r.cx, r.cz, pts) && inPoly(cx, cz, r.poly)) return r.minM;
  }
  return 0;
}

// segment a-b against c-d: [t on a-b, u on c-d] or null
function cross(a, b, c, d) {
  const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / den;
  const u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}

// The cuts of one building: pts its outline (world, either winding), holes
// its courtyards. edge(ri, i): the openings on edge i of ring ri (0 the
// outline, 1.. the holes) as [{ t0, t1, way, at }] sorted by t0; vaults: the
// passage paths inside the building [{ way, path: [{x, z}] }]; corridors:
// rectangles (world) the walk collider keeps open.
export function cutsOf(plan, pts, holes = []) {
  if (!plan?.segs.length) return null;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.x > x1) x1 = p.x;
    if (p.z < z0) z0 = p.z;
    if (p.z > z1) z1 = p.z;
  }
  const near = new Set();
  for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++)
    for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) for (const si of plan.grid.get(gx * 65536 + gz) || []) near.add(si);
  if (!near.size) return null;
  const rings = [pts, ...holes];
  const inside = (x, z) => inPoly(x, z, pts) && !holes.some((h) => inPoly(x, z, h));
  const edges = new Map();
  const vaults = [];
  const corridors = [];
  const ways = new Set([...near].map((si) => plan.segs[si].way));
  for (const way of ways) {
    const P = way.pts;
    // every crossing of the way with a wall, as a distance along the way
    const along = [0];
    for (let i = 1; i < P.length; i++) along.push(along[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
    const hits = [];
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i];
      const b = P[i + 1];
      const L = along[i + 1] - along[i];
      if (L < 1e-6) continue;
      const dx = (b.x - a.x) / L;
      const dz = (b.z - a.z) / L;
      // the run-on pieces (first and last): only for a house the way's own
      // end lies in, and only the wall nearest that end
      const first = i === 0;
      const last = i === P.length - 2;
      const runOn = first || last;
      if (runOn && !inside(first ? b.x : a.x, first ? b.z : a.z)) continue;
      const cand = [];
      rings.forEach((ring, ri) => {
        const n = ring.length;
        for (let k = 0; k < n; k++) {
          const c = ring[k];
          const d = ring[(k + 1) % n];
          const r = cross(a, b, c, d);
          if (!r) continue;
          const el = Math.hypot(d.x - c.x, d.z - c.z);
          if (el < 1e-6) continue;
          const sin = Math.abs((dx * (d.z - c.z) - dz * (d.x - c.x)) / el);
          if (sin < 0.2) continue; // a way along a wall: no opening
          const half = Math.min(way.hw / sin, way.hw * 3) / el;
          let t0 = r[1] - half;
          let t1 = r[1] + half;
          t0 = Math.max(0.01, t0);
          t1 = Math.min(0.99, t1);
          if ((t1 - t0) * el < way.hw) continue;
          cand.push({ key: ri * 100000 + k, t: r[0], o: { t0, t1, way, at: { x: a.x + (b.x - a.x) * r[0], z: a.z + (b.z - a.z) * r[0] } } });
        }
      });
      if (runOn && cand.length > 1) {
        cand.sort((p, q) => p.t - q.t);
        cand.splice(...(first ? [0, cand.length - 1] : [1]));
      }
      for (const c of cand) {
        let list = edges.get(c.key);
        if (!list) edges.set(c.key, (list = []));
        list.push(c.o);
        hits.push(along[i] + L * c.t);
      }
    }
    // the stretches of the way inside the building: between the crossings
    // (and the way's ends when they lie inside)
    const cuts = [0, ...hits.sort((p, q) => p - q), along[along.length - 1]];
    const at = (s) => {
      let i = 1;
      while (i < P.length - 1 && along[i] < s) i++;
      const L = along[i] - along[i - 1] || 1;
      const k = Math.min(1, Math.max(0, (s - along[i - 1]) / L));
      return { x: P[i - 1].x + (P[i].x - P[i - 1].x) * k, z: P[i - 1].z + (P[i].z - P[i - 1].z) * k };
    };
    for (let c = 0; c < cuts.length - 1; c++) {
      const s0 = cuts[c];
      const s1 = cuts[c + 1];
      if (s1 - s0 < 0.05) continue;
      const m = at((s0 + s1) / 2);
      if (!inside(m.x, m.z)) continue;
      const open0 = c > 0; // a wall crossing (else the way ends inside)
      const open1 = c < cuts.length - 2;
      const e0 = open0 ? Math.max(0, s0 - OUT) : s0;
      const e1 = open1 ? Math.min(along[along.length - 1], s1 + OUT) : s1;
      const path = [at(e0)];
      for (let i = 1; i < P.length - 1; i++) if (along[i] > e0 && along[i] < e1) path.push(P[i]);
      path.push(at(e1));
      vaults.push({ way, path, cap0: !open0, cap1: !open1 });
      // the walk corridor: each piece, 1 m longer at an open end
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i];
        const b = path[i + 1];
        const L = Math.hypot(b.x - a.x, b.z - a.z);
        if (L < 1e-6) continue;
        const ux = (b.x - a.x) / L;
        const uz = (b.z - a.z) / L;
        const xa = i === 0 && open0 ? 1 * S : 0;
        const xb = i === path.length - 2 && open1 ? 1 * S : 0;
        const hw = way.hw - 0.05 * S;
        const A = { x: a.x - ux * xa, z: a.z - uz * xa };
        const B = { x: b.x + ux * xb, z: b.z + uz * xb };
        corridors.push([
          { x: A.x - uz * hw, z: A.z + ux * hw },
          { x: B.x - uz * hw, z: B.z + ux * hw },
          { x: B.x + uz * hw, z: B.z - ux * hw },
          { x: A.x + uz * hw, z: A.z - ux * hw },
        ]);
      }
    }
  }
  if (!edges.size && !vaults.length) return null;
  for (const list of edges.values()) {
    list.sort((p, q) => p.t0 - q.t0);
    // overlapping openings on one wall merge
    for (let k = list.length - 1; k > 0; k--) {
      if (list[k].t0 <= list[k - 1].t1) {
        list[k - 1].t1 = Math.max(list[k - 1].t1, list[k].t1);
        list.splice(k, 1);
      }
    }
  }
  return { edge: (ri, i) => edges.get(ri * 100000 + i) || null, vaults, corridors, openings: [...edges.values()].reduce((n, l) => n + l.length, 0) };
}

function push(T, x, y, z, nx, ny, nz, c, w) {
  T.pos.push(x, y, z);
  T.nor.push(nx, ny, nz);
  T.col.push(c[0], c[1], c[2]);
  T.wall.push(0, -1, 0, w);
}
// a quad a-b-c-d that faces along n (front face counter-clockwise)
function quad(T, a, b, c, d, n, col, w) {
  const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
  const fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2];
  const flip = (ey * fz - ez * fy) * n[0] + (ez * fx - ex * fz) * n[1] + (ex * fy - ey * fx) * n[2] < 0;
  const v = T.pos.length / 3;
  for (const p of [a, b, c, d]) push(T, p[0], p[1], p[2], n[0], n[1], n[2], col, w);
  if (flip) T.idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
  else T.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
}

// One passage inside a building: two side walls up to the spring and the
// vault, all facing in; a dark end wall where the way stops inside. ground(x,
// z): the floor (world units); maxTop: the roof's underside, the vault stays
// below it. col: the wall colour (linear), w: the window seed (unused, no
// window grid: aWall.y -1).
export function vaultGeometry(T, v, ground, col, w, maxTop = Infinity) {
  const { path } = v;
  const { hw } = v.way;
  const floors = path.map((p) => ground(p.x, p.z));
  // the clear height fits under the roof: at least 2.2 m
  let clear = v.way.clear;
  for (const f of floors) clear = Math.min(clear, maxTop - f - 0.5 * S);
  if (clear < 2.2 * S) return 0;
  const rise = Math.min(v.way.rise, clear * 0.35);
  const spring = clear - rise;
  const n = path.length;
  // per point: left normal
  const L = [];
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    L.push([-dz / l, dx / l]);
  }
  // the cross-section, from the left foot over the vault to the right foot:
  // [offset across (-1 left .. 1 right) x hw, height]
  const prof = [[-1, -0.35 * S], [-1, spring]];
  for (let k = 1; k < ARCH_K; k++) {
    const u = 0.5 - 0.5 * Math.cos((Math.PI * k) / ARCH_K);
    prof.push([2 * u - 1, archY(u, spring, rise)]);
  }
  prof.push([1, spring], [1, -0.35 * S]);
  const c1 = [col[0] * 0.62, col[1] * 0.62, col[2] * 0.62];
  let tris = 0;
  for (let i = 0; i < n - 1; i++) {
    const A = path[i];
    const B = path[i + 1];
    for (let k = 0; k < prof.length - 1; k++) {
      const [o0, y0] = prof[k];
      const [o1, y1] = prof[k + 1];
      // the point on the section at offset o: left normal points to -o
      const P = (p, nl, f, o, y) => [p.x - nl[0] * o * hw, f + y, p.z - nl[1] * o * hw];
      const a = P(A, L[i], floors[i], o0, y0);
      const b = P(B, L[i + 1], floors[i + 1], o0, y0);
      const c = P(B, L[i + 1], floors[i + 1], o1, y1);
      const d = P(A, L[i], floors[i], o1, y1);
      // inward normal: toward the section's centre line, at spring height / 2
      const mo = (o0 + o1) / 2;
      const my = (y0 + y1) / 2;
      let nx = L[i][0] * mo * hw;
      let ny = spring * 0.5 - my;
      let nz = L[i][1] * mo * hw;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      quad(T, a, b, c, d, [nx, ny, nz], k === 0 || k === prof.length - 2 ? col : c1, w);
      tris += 2;
    }
  }
  // a way that ends inside: a dark wall across it
  const dark = [col[0] * 0.25, col[1] * 0.25, col[2] * 0.25];
  for (const [cap, i, j] of [[v.cap0, 0, 1], [v.cap1, n - 1, n - 2]]) {
    if (!cap) continue;
    const p = path[i];
    const q = path[j];
    const dl = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const nx = (q.x - p.x) / dl;
    const nz = (q.z - p.z) / dl;
    const f = floors[i];
    const l = L[i];
    quad(T, [p.x + l[0] * hw, f - 0.35 * S, p.z + l[1] * hw], [p.x - l[0] * hw, f - 0.35 * S, p.z - l[1] * hw], [p.x - l[0] * hw, f + clear, p.z - l[1] * hw], [p.x + l[0] * hw, f + clear, p.z + l[1] * hw], [nx, 0, nz], dark, w);
    tris += 2;
  }
  return tris;
}
