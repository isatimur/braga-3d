// Bridge and tunnel geometry for the core streets (roads.js); the streamed
// tiles carry no bridge or tunnel tags. DOM-free and three-free: it pushes flat-shaded
// triangles into an accumulator T = { pos: [], nor: [], col: [], idx: [] }
// (world units; colours linear 0..1), which the caller packs.
//
//   bridgeGeometry(T, pts, opts)   a deck of real width along pts [{x, z, y, g, s}]
//     (y: top of the road surface, g: ground, s: distance along), with the
//     slab edge, parapets, piers down to the ground every ~20 m, abutments
//     at raised ends; style 'arch' draws granite spandrel walls over round
//     arches instead (the medieval bridges on the Cávado);
//   cuttingGeometry, tunnelStructures   a tunnel's approach cutting
//     (tunnel-cuts.js): ramp, retaining walls, parapets, the portal face
//     with a dark opening in a stone frame.

import { cutStations } from './tunnel-cuts.js';

const M = 1 / 4; // world units per metre

function push(T, x, y, z, nx, ny, nz, c) {
  T.pos.push(x, y, z);
  T.nor.push(nx, ny, nz);
  T.col.push(c[0], c[1], c[2]);
  if (T.wall) T.wall.push(0, -1, 0, 0);
}
// a quad a-b-c-d with its face normal (from the corners); flipped so it
// faces `toward` when given
export function quad(T, a, b, c, d, col, toward) {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = d[0] - a[0];
  const vy = d[1] - a[1];
  const vz = d[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const L = Math.hypot(nx, ny, nz);
  if (L < 1e-12) return;
  nx /= L;
  ny /= L;
  nz /= L;
  let flip = false;
  if (toward && nx * toward[0] + ny * toward[1] + nz * toward[2] < 0) {
    flip = true;
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const v = T.pos.length / 3;
  for (const p of [a, b, c, d]) push(T, p[0], p[1], p[2], nx, ny, nz, col);
  if (flip) T.idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
  else T.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
}
// an oriented box: centre (x, z), bottom y0, top y1, u = unit along
// (ux, uz), half sizes hu (along) and hv (across)
export function orientedBox(T, x, z, y0, y1, ux, uz, hu, hv, col, { top = true } = {}) {
  const vx = -uz;
  const vz = ux;
  const c = [
    [x - ux * hu - vx * hv, z - uz * hu - vz * hv],
    [x + ux * hu - vx * hv, z + uz * hu - vz * hv],
    [x + ux * hu + vx * hv, z + uz * hu + vz * hv],
    [x - ux * hu + vx * hv, z - uz * hu + vz * hv],
  ];
  for (let k = 0; k < 4; k++) {
    const a = c[k];
    const b = c[(k + 1) % 4];
    const mx = (a[0] + b[0]) / 2 - x;
    const mz = (a[1] + b[1]) / 2 - z;
    quad(T, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col, [mx, 0, mz]);
  }
  if (top) quad(T, [c[0][0], y1, c[0][1]], [c[1][0], y1, c[1][1]], [c[2][0], y1, c[2][1]], [c[3][0], y1, c[3][1]], col, [0, 1, 0]);
}

// per-point unit normals (left of travel, x east z south: (dz, -dx) is left)
function normals(pts) {
  const n = pts.length;
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    const L = Math.hypot(dx, dz) || 1;
    dx /= L;
    dz /= L;
    out[i * 2] = dz;
    out[i * 2 + 1] = -dx;
  }
  return out;
}

const SLAB_M = 1.3;
const PARAPET_M = 1.05;

// opts: { halfW (world), lift (world, the ribbon lift over y), col, pierCol,
//   style: 'beam' | 'arch', spacingM, keepOut: [[s0, s1], ...] no piers there,
//   rail: bool (open railings), abut: [bool, bool],
//   open(i, side) -> bool: no side wall or parapet on segment i, side 1 left / -1 right }
export function bridgeGeometry(T, pts, opts) {
  const n = pts.length;
  if (n < 2) return 0;
  const { halfW, lift = 0, col, pierCol = col, style = 'beam', keepOut = [], railing = false } = opts;
  const N = normals(pts);
  const slab = SLAB_M * M;
  const par = PARAPET_M * M;
  const parW = (railing ? 0.12 : 0.32) * M;
  const arch = style === 'arch';
  const tris0 = T.idx.length;
  // arch layout: spans between piers of 3 m, about 12 m each
  let spans = null;
  if (arch) {
    const L = pts[n - 1].s - pts[0].s;
    const k = Math.max(1, Math.round(L / (15 * M)));
    const span = L / k;
    spans = { s0: pts[0].s, span, pier: Math.min(3 * M, span * 0.25) };
  }
  const deckAt = (i) => pts[i].y + lift;
  // under-side height at point i (the bottom of the side wall)
  function bottom(i) {
    const p = pts[i];
    if (!arch) return deckAt(i) - slab;
    const u = (p.s - spans.s0) / spans.span;
    const k = Math.floor(u);
    const f = u - k; // 0..1 within the span
    const half = spans.pier / spans.span / 2;
    if (f < half || f > 1 - half) return p.g - 1 * M; // pier: solid to the ground
    // round arch between the piers, springing where it fits under the deck
    const t = (f - half) / (1 - 2 * half); // 0..1 across the opening
    const open = spans.span - spans.pier;
    const rise = Math.min(open / 2, Math.max(0.5 * M, deckAt(i) - p.g - 1.4 * M));
    const spring = deckAt(i) - 1.1 * M - rise;
    return Math.max(p.g - 1 * M, spring + rise * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)));
  }
  for (let i = 0; i + 1 < n; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const ya = deckAt(i);
    const yb = deckAt(i + 1);
    const ba = bottom(i);
    const bb = bottom(i + 1);
    for (const side of [1, -1]) {
      // no parapet where the edge runs onto another deck (two carriageways
      // on one structure, a slip road leaving the deck)
      if (opts.open && opts.open(i, side)) continue;
      const ex = side * halfW;
      const ox = side * (halfW + parW);
      // edge lines
      const aIn = [a.x + N[i * 2] * ex, a.z + N[i * 2 + 1] * ex];
      const bIn = [b.x + N[i * 2 + 2] * ex, b.z + N[i * 2 + 3] * ex];
      const aOut = [a.x + N[i * 2] * ox, a.z + N[i * 2 + 1] * ox];
      const bOut = [b.x + N[i * 2 + 2] * ox, b.z + N[i * 2 + 3] * ox];
      const outN = [N[i * 2] * side, 0, N[i * 2 + 1] * side];
      const inN = [-outN[0], 0, -outN[2]];
      // outer face: parapet top down to the slab bottom (or the arches)
      quad(T, [aOut[0], ya + par, aOut[1]], [bOut[0], yb + par, bOut[1]], [bOut[0], bb, bOut[1]], [aOut[0], ba, aOut[1]], col, outN);
      if (!railing) {
        // parapet: inner face and cap
        quad(T, [aIn[0], ya, aIn[1]], [bIn[0], yb, bIn[1]], [bIn[0], yb + par, bIn[1]], [aIn[0], ya + par, aIn[1]], col, inN);
        quad(T, [aIn[0], ya + par, aIn[1]], [bIn[0], yb + par, bIn[1]], [bOut[0], yb + par, bOut[1]], [aOut[0], ya + par, aOut[1]], col, [0, 1, 0]);
      } else {
        // a steel railing: a thin top rail and the posts' shadow line
        quad(T, [aIn[0], ya + par, aIn[1]], [bIn[0], yb + par, bIn[1]], [bIn[0], yb + par - 0.08 * M, bIn[1]], [aIn[0], ya + par - 0.08 * M, aIn[1]], col, inN);
      }
    }
    // soffit: the underside across the full width
    const L0 = [a.x + N[i * 2] * (halfW + parW), a.z + N[i * 2 + 1] * (halfW + parW)];
    const R0 = [a.x - N[i * 2] * (halfW + parW), a.z - N[i * 2 + 1] * (halfW + parW)];
    const L1 = [b.x + N[i * 2 + 2] * (halfW + parW), b.z + N[i * 2 + 3] * (halfW + parW)];
    const R1 = [b.x - N[i * 2 + 2] * (halfW + parW), b.z - N[i * 2 + 3] * (halfW + parW)];
    if (ba > a.g - 0.5 * M || bb > b.g - 0.5 * M) quad(T, [L0[0], ba, L0[1]], [L1[0], bb, L1[1]], [R1[0], bb, R1[1]], [R0[0], ba, R0[1]], pierCol, [0, -1, 0]);
  }
  if (!arch) {
    // piers every ~20 m (motorway decks 30 m) where the deck is high enough
    const spacing = (opts.spacingM || 20) * M;
    const len = pts[n - 1].s - pts[0].s;
    const count = Math.floor(len / spacing);
    const off = (len - count * spacing) / 2;
    const wide = halfW > 6.5 * M;
    let seg = 0;
    for (let k = 0; k <= count; k++) {
      const s = pts[0].s + off + k * spacing;
      if (s - pts[0].s < 4 * M || pts[n - 1].s - s < 4 * M) continue;
      if (keepOut.some(([s0, s1]) => s > s0 && s < s1)) continue;
      while (seg < n - 2 && pts[seg + 1].s < s) seg++;
      const a = pts[seg];
      const b = pts[seg + 1];
      const u = (s - a.s) / Math.max(1e-6, b.s - a.s);
      const x = a.x + (b.x - a.x) * u;
      const z = a.z + (b.z - a.z) * u;
      const y = a.y + (b.y - a.y) * u + lift;
      const gr = a.g + (b.g - a.g) * u;
      if (y - slab - gr < 2.2 * M) continue;
      let ux = b.x - a.x;
      let uz = b.z - a.z;
      const L = Math.hypot(ux, uz) || 1;
      ux /= L;
      uz /= L;
      if (wide) {
        // two round-ish columns under a wide deck, and a cap beam
        for (const sgn of [1, -1]) {
          const cx = x - uz * halfW * 0.5 * sgn;
          const cz = z + ux * halfW * 0.5 * sgn;
          orientedBox(T, cx, cz, gr - 1 * M, y - slab - 0.9 * M, ux, uz, 0.9 * M, 0.9 * M, pierCol, { top: false });
        }
        orientedBox(T, x, z, y - slab - 0.9 * M, y - slab, ux, uz, 0.8 * M, halfW * 0.85, pierCol);
      } else {
        orientedBox(T, x, z, gr - 1 * M, y - slab, ux, uz, 0.7 * M, Math.min(halfW * 0.8, 2.8 * M), pierCol, { top: false });
      }
    }
    // abutments where a raised end meets the ground
    for (const end of [0, n - 1]) {
      const p = pts[end];
      const q = pts[end === 0 ? 1 : n - 2];
      const y = p.y + lift;
      if (y - slab - p.g < 0.8 * M) continue;
      let ux = q.x - p.x;
      let uz = q.z - p.z;
      const L = Math.hypot(ux, uz) || 1;
      ux /= L;
      uz /= L;
      orientedBox(T, p.x + ux * 0.8 * M, p.z + uz * 0.8 * M, p.g - 1 * M, y - slab, ux, uz, 0.8 * M, halfW + parW, pierCol, { top: false });
    }
  }
  return (T.idx.length - tris0) / 3;
}

// A tunnel's cutting (tunnel-cuts.js): the approach ramps down between
// retaining walls to the portal face, a dark opening in a stone frame. The
// terrain has no hole, so the inside is drawn in three parts:
//   IN   floor, walls, face, frame, the dark mouth: all under the ground,
//        drawn before it (roads.js: renderOrder CUT_ORDER.inside);
//   P    the opening at the walls' top, depth only, drawn next (CUT_ORDER.
//        punch): the ground, the streets and the squares drawn after it fail
//        the depth test there, so the inside shows through;
//   OUT  the parapets and the coping round the opening, drawn as usual.
// st: cutStations (from the face outward); rim(x, z): the height of the top
// ground layer. Returns the walk outline (parapets included), [[x, z], ...].
export const CUT_ORDER = { inside: -4, vehicles: -3, punch: -2 };
const PARAPET_H = 1.0;
const PARAPET_W = 0.4;
export function cuttingGeometry(IN, P, OUT, st, rim, { half, wall, col, floor, line, frame, dark }) {
  const n = st.length;
  if (n < 2) return null;
  const pw = PARAPET_W * M;
  const at = (q, off) => [q.x + q.nx * off, q.z + q.nz * off];
  const rims = st.map((q) => [rim(...at(q, wall)), rim(...at(q, -wall))]);
  // at the shallow end on a cross slope the floor stays under the lower rim
  st.forEach((q, k) => {
    q.y = Math.min(q.y, Math.min(rims[k][0], rims[k][1]) - 0.02 * M);
  });
  for (let k = 0; k + 1 < n; k++) {
    const a = st[k];
    const b = st[k + 1];
    const ra = rims[k];
    const rb = rims[k + 1];
    const aL = at(a, wall);
    const aR = at(a, -wall);
    const bL = at(b, wall);
    const bR = at(b, -wall);
    // floor and its edge lines
    quad(IN, [aL[0], a.y, aL[1]], [bL[0], b.y, bL[1]], [bR[0], b.y, bR[1]], [aR[0], a.y, aR[1]], floor, [0, 1, 0]);
    for (const sgn of [1, -1]) {
      const o0 = sgn * (half - 0.35 * M);
      const o1 = sgn * (half - 0.2 * M);
      const p0 = at(a, o0);
      const p1 = at(a, o1);
      const q1 = at(b, o1);
      const q0 = at(b, o0);
      const e = 0.01 * M;
      quad(IN, [p0[0], a.y + e, p0[1]], [p1[0], a.y + e, p1[1]], [q1[0], b.y + e, q1[1]], [q0[0], b.y + e, q0[1]], line, [0, 1, 0]);
    }
    // the walls, faces in, from the floor to the rim; the punch over the gap
    quad(IN, [aL[0], a.y, aL[1]], [bL[0], b.y, bL[1]], [bL[0], rb[0], bL[1]], [aL[0], ra[0], aL[1]], col, [-a.nx, 0, -a.nz]);
    quad(IN, [aR[0], a.y, aR[1]], [bR[0], b.y, bR[1]], [bR[0], rb[1], bR[1]], [aR[0], ra[1], aR[1]], col, [a.nx, 0, a.nz]);
    quad(P, [aL[0], ra[0], aL[1]], [bL[0], rb[0], bL[1]], [bR[0], rb[1], bR[1]], [aR[0], ra[1], aR[1]], col, [0, 1, 0]);
    // parapets: as high as the drop (up to 1 m), on the ground outside the gap
    for (const [sgn, side] of [[1, 0], [-1, 1]]) {
      const ha = Math.min(PARAPET_H * M, Math.max(0.15 * M, ra[side] - a.y - 0.2 * M));
      const hb = Math.min(PARAPET_H * M, Math.max(0.15 * M, rb[side] - b.y - 0.2 * M));
      const ai = at(a, sgn * wall);
      const bi = at(b, sgn * wall);
      const ao = at(a, sgn * (wall + pw));
      const bo = at(b, sgn * (wall + pw));
      const outN = [a.nx * sgn, 0, a.nz * sgn];
      quad(OUT, [ai[0], ra[side], ai[1]], [bi[0], rb[side], bi[1]], [bi[0], rb[side] + hb, bi[1]], [ai[0], ra[side] + ha, ai[1]], col, [-outN[0], 0, -outN[2]]);
      quad(OUT, [ao[0], ra[side] - 0.4 * M, ao[1]], [bo[0], rb[side] - 0.4 * M, bo[1]], [bo[0], rb[side] + hb, bo[1]], [ao[0], ra[side] + ha, ao[1]], col, outN);
      quad(OUT, [ai[0], ra[side] + ha, ai[1]], [bi[0], rb[side] + hb, bi[1]], [bo[0], rb[side] + hb, bo[1]], [ao[0], ra[side] + ha, ao[1]], frame, [0, 1, 0]);
    }
  }
  // the portal face across the cutting at station 0, facing outward
  const f = st[0];
  const tx = f.tx;
  const tz = f.tz;
  const out = [tx, 0, tz];
  const top = Math.min(rims[0][0], rims[0][1]);
  const ho = half + 0.3 * M; // half width of the opening
  const H = Math.min(4.8 * M, top - f.y - 0.9 * M); // clear height
  const fL = at(f, wall);
  const fR = at(f, -wall);
  const oL = at(f, ho);
  const oR = at(f, -ho);
  // beside the opening, and the head wall over it up to the rim on each side
  quad(IN, [fL[0], f.y, fL[1]], [oL[0], f.y, oL[1]], [oL[0], f.y + H, oL[1]], [fL[0], f.y + H, fL[1]], col, out);
  quad(IN, [oR[0], f.y, oR[1]], [fR[0], f.y, fR[1]], [fR[0], f.y + H, fR[1]], [oR[0], f.y + H, oR[1]], col, out);
  quad(IN, [fL[0], f.y + H, fL[1]], [fR[0], f.y + H, fR[1]], [fR[0], rims[0][1], fR[1]], [fL[0], rims[0][0], fL[1]], col, out);
  // the stone frame round the opening, standing 0.2 m proud of the face
  const fw = 0.45 * M;
  const fd = 0.1 * M;
  const cx = f.x + tx * fd;
  const cz = f.z + tz * fd;
  for (const sgn of [1, -1]) orientedBox(IN, cx + f.nx * (ho + fw / 2) * sgn, cz + f.nz * (ho + fw / 2) * sgn, f.y, f.y + H + fw, tx, tz, fd, fw / 2, frame);
  orientedBox(IN, cx, cz, f.y + H, f.y + H + fw, tx, tz, fd, ho + fw, frame);
  // the dark mouth: 10 m of tunnel behind the face, its roof under the
  // ground there (the ground may fall behind the face)
  const D = 10 * M;
  const bx = f.x - tx * D;
  const bz = f.z - tz * D;
  const mL = [bx + f.nx * ho, bz + f.nz * ho];
  const mR = [bx - f.nx * ho, bz - f.nz * ho];
  const y0 = f.y;
  const y1 = f.y + H;
  const yb = Math.max(y0 + 0.5 * M, Math.min(y1, rim(...mL) - 0.5 * M, rim(...mR) - 0.5 * M, rim(bx, bz) - 0.5 * M));
  quad(IN, [oL[0], y0, oL[1]], [mL[0], y0, mL[1]], [mL[0], yb, mL[1]], [oL[0], y1, oL[1]], dark, [-f.nx, 0, -f.nz]);
  quad(IN, [oR[0], y0, oR[1]], [mR[0], y0, mR[1]], [mR[0], yb, mR[1]], [oR[0], y1, oR[1]], dark, [f.nx, 0, f.nz]);
  quad(IN, [oL[0], y1, oL[1]], [mL[0], yb, mL[1]], [mR[0], yb, mR[1]], [oR[0], y1, oR[1]], dark, [0, -1, 0]);
  quad(IN, [oL[0], y0, oL[1]], [mL[0], y0, mL[1]], [mR[0], y0, mR[1]], [oR[0], y0, oR[1]], dark, [0, 1, 0]);
  quad(IN, [mL[0], y0, mL[1]], [mR[0], y0, mR[1]], [mR[0], yb, mR[1]], [mL[0], yb, mL[1]], dark, out);
  // a parapet along the top of the face, on the ground over the tunnel
  // (its top follows the ground across: 1 m over the rim at each corner)
  {
    const c = [wall + pw, -(wall + pw)].flatMap((o) => [0, pw].map((b) => {
      const [x, z] = at(f, o);
      return [x - tx * b, z - tz * b];
    })); // L front, L back, R front, R back
    const up = c.map(([x, z]) => rim(x, z) + PARAPET_H * M);
    const lo = c.map(([x, z]) => rim(x, z) - 0.4 * M);
    const V = (k, y) => [c[k][0], y[k], c[k][1]];
    quad(OUT, V(0, lo), V(2, lo), V(2, up), V(0, up), col, out); // the face side
    quad(OUT, V(1, lo), V(3, lo), V(3, up), V(1, up), col, [-tx, 0, -tz]);
    quad(OUT, V(0, up), V(2, up), V(3, up), V(1, up), frame, [0, 1, 0]);
    quad(OUT, V(0, lo), V(1, lo), V(1, up), V(0, up), col, [f.nx, 0, f.nz]);
    quad(OUT, V(2, lo), V(3, lo), V(3, up), V(2, up), col, [-f.nx, 0, -f.nz]);
  }
  // the walk outline: parapets and the face's parapet
  const outline = [];
  for (let k = 0; k < n; k++) outline.push(at(st[k], wall + pw));
  for (let k = n - 1; k >= 0; k--) outline.push(at(st[k], -(wall + pw)));
  const backL = at(f, -(wall + pw));
  const backR = at(f, wall + pw);
  outline.push([backL[0] - tx * pw, backL[1] - tz * pw], [backR[0] - tx * pw, backR[1] - tz * pw]);
  return outline;
}

// Every cutting of a network: stations every 2 m, the geometry into IN, P
// and OUT (see cuttingGeometry). rim(x, z): top ground layer; lift: the road
// ribbon's lift over Y. Returns the walk outlines.
export function tunnelStructures(net, IN, P, OUT, rim, lift, colours) {
  const polys = [];
  for (const cut of net.cuts || []) {
    const st = cutStations(net, cut, 0.5);
    for (const q of st) q.y += lift;
    const poly = cuttingGeometry(IN, P, OUT, st, rim, { half: cut.half, wall: cut.wall, ...colours });
    if (poly) polys.push(poly);
  }
  return polys;
}
