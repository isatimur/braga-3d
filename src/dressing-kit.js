// The props of the seasonal dressing (docs/specs/play-mobile-v3.md, Part
// `dress`, "Phase 1 kit builders"): one builder per kind of
// dressing-kit-kinds.js, in metres with Kit (models/kit.js), as wayside.js
// builds its crosses. BUILD[kind](body, bulbs, prop, { lite }): the caller has
// pushed the prop's frame (origin on the ground, +z the prop's front, scale 1
// in metres); the builder writes the solid parts into the `body` kit and the
// light bulbs into the `bulbs` kit, which dressing.js draws only while the
// set's lights are on. S scaling, ry_kit and the position are the job of
// dressing.js. Sizes are model choices, not claims.
//
// Rules: colours are PALETTE ids; round tiers and cylinders are Kit.cyl
// (top radius first), never Kit.frustum; every ground-standing builder
// reaches 0.6 m below y = 0 (grinalda hangs and has no skirt); the body mesh
// is not hour-gated, so a body part in `gold` or `glass` takes { emit: 0 }
// and only the bulbs glow; `lite` draws the half-count of the table.
import * as THREE from 'three';
import { PALETTE, MAT } from './models/kit.js';

const TAU = Math.PI * 2;
const SKIRT = 0.6; // metres a base goes below its ground line
const NO = { emit: 0 }; // gold and glass body parts: no daytime glow

// The bulb: an octahedron (8 triangles), colour `window`, emit 1. The
// landmarks' material adds min(colour * emit * 0.5, 0.8) as light, so the
// palette `window` (about 0.45 after the 0.5) reads dim; the colour is scaled
// 1.9 times so that the glow reaches the 0.8 clamp. Radius: a 0.06 m bulb is a
// pixel at 60 m, so the bulb is 0.2 m (0.22 m on `lite`, which draws half of
// them) and the strings read as lights from the street. Bigger than that, a
// bulb on a phone is a chunk (the 0.28 m of rev. 5.1 was).
const HOT = new THREE.Color(PALETTE.window).multiplyScalar(1.9);
// the night skin of the tree: warm white with a touch of gold, dimmer than the
// bulbs (emit 0.55 against 1), so the bulbs read as points on a lit net
const SKIN = new THREE.Color(PALETTE.window).lerp(new THREE.Color(PALETTE.gold), 0.25).multiplyScalar(1.5);
// the rink: pale blue ice (the palette water, lightened), and a lit film by night
const ICE = new THREE.Color(PALETTE.water).lerp(new THREE.Color(PALETTE.white), 0.55);
const ICE_LIT = new THREE.Color(PALETTE.water).lerp(new THREE.Color(PALETTE.white), 0.35).multiplyScalar(0.9);
const bulbR = (lite) => (lite ? 0.22 : 0.2);
// a lit surface of the stalls, in the hour-gated lights mesh: a warm panel
// behind the bulbs, so a stall reads as lit from 60 m
function glow(k, w, h, d, x, y, z) {
  k.box(w, h, d, HOT, x, y, z, { emit: 0.7, mat: MAT.flat, jit: 0 });
}
// An octahedron seen along a face normal is a regular hexagon, seen along a
// vertex a diamond. So each bulb is turned to face the viewer with a face
// normal: `dir` is where the bulb's front points (the prop's +z by default,
// the outward radius on the round props). Same 8 triangles, a round light.
const FACE = new THREE.Vector3(1, 1, 1).normalize();
const _q = new THREE.Quaternion();
const _d = new THREE.Vector3();
function bulb(k, x, y, z, r, dx = 0, dz = 1) {
  const g = new THREE.OctahedronGeometry(r, 0);
  g.applyQuaternion(_q.setFromUnitVectors(FACE, _d.set(dx, 0, dz).normalize()));
  k.add(g, HOT, { x, y, z, emit: 1, mat: MAT.flat, jit: 0 });
}
// the j-th bulb of n is kept: all on desktop, every second one on lite
const keep = (j, lite) => !lite || j % 2 === 0;

// ---- arvore-natal: circle 3.5, 18 m. Braga é Natal's tree is a tall cone of
// warm-white lights with a lit gold star and a lit gate at its foot (the
// owner's 2025 video). So the body is one smooth dark-green cone (five
// stacked frusta, bottom r 3.5 at y 2.0 to the tip at y 17.4) with 12 vertical
// light strings; by night a warm lit skin and a helix of bulbs, equally spaced
// along its path, turn it into a cone of lights.
const CONE = { y0: 2.0, y1: 17.4, r0: 3.5, n: 5 };
const coneR = (y) => (y <= CONE.y0 ? CONE.r0 : y >= CONE.y1 ? 0 : CONE.r0 * (1 - (y - CONE.y0) / (CONE.y1 - CONE.y0)));
// `n` points at equal arc length on a helix of `turns` turns over y0..y1, `off` m outside the cone
function helix(n, turns, y0, y1, off) {
  const steps = 4000, pts = [];
  let len = 0, prev = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, y = y0 + (y1 - y0) * t, a = t * turns * TAU, R = coneR(y) + off;
    const p = [Math.cos(a) * R, y, Math.sin(a) * R];
    if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    pts.push({ p, a, len });
    prev = p;
  }
  const out = [];
  let k = 0;
  for (let j = 0; j < n; j++) {
    const want = (len * (j + 0.5)) / n;
    while (k < pts.length - 1 && pts[k].len < want) k++;
    out.push({ x: pts[k].p[0], y: pts[k].p[1], z: pts[k].p[2], a: pts[k].a });
  }
  return out;
}
function arvoreNatal(k, b, prop, { lite }) {
  const seg = lite ? 12 : 24, H = (CONE.y1 - CONE.y0) / CONE.n;
  k.cyl(3.4, 3.4, SKIRT, seg, 'wood', 0, -SKIRT, 0);
  k.cyl(0.5, 0.5, 2.5, 12, 'wood', 0, 0, 0);
  for (let i = 0; i < CONE.n; i++) {
    const y = CONE.y0 + H * i, rb = coneR(y), rt = coneR(y + H);
    k.cyl(rt, rb, H, seg, 'foliageDark', 0, y, 0, { smooth: true });
    // the night skin: the same frustum 0.08 m wider, open at both ends, in the lights mesh
    b.cyl(rt + 0.08, rb + 0.08, H, seg, SKIN, 0, y, 0, { open: true, smooth: true, emit: 0.55, mat: MAT.flat, jit: 0.03 });
  }
  // 12 vertical light strings (6 on lite) on the cone, unlit by day
  const strings = lite ? 6 : 12;
  for (let i = 0; i < strings; i++) {
    const a = (i / strings) * TAU, r0 = coneR(2.4) + 0.12, r1 = coneR(17.0) + 0.12;
    k.segment([Math.cos(a) * r0, 2.4, Math.sin(a) * r0], [Math.cos(a) * r1, 17.0, Math.sin(a) * r1], 0.07, 0.07, 'cream');
  }
  k.ico(0.4, 0, 'gold', 0, 17.6, 0, NO); // the star: top 18.0 (TREE_H, a look choice)
  b.ico(0.6, 0, HOT, 0, 17.55, 0, { emit: 1, mat: MAT.flat, jit: 0 }); // the star by night (20 triangles)
  // the gate at the foot: two piers and an arch 3.15 m in front of the axis, lit by night
  const gz = 3.15, gr = 1.25, gy = 3.0;
  for (const x of [-gr, gr]) k.box(0.4, gy, 0.5, 'cream', x, 0, gz);
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI, a1 = ((i + 1) / 6) * Math.PI;
    k.segment([gr * Math.cos(a0), gy + gr * Math.sin(a0), gz], [gr * Math.cos(a1), gy + gr * Math.sin(a1), gz], 0.5, 0.4, 'cream', { ext: 0.05 });
  }
  glow(b, 2.1, gy + 0.6, 0.06, 0, 0, gz - 0.1); // the lit doorway
  const r = bulbR(lite) * (lite ? 1.0 : 1.2);
  // 20 gate bulbs (10 on lite): 5 up each pier, 10 along the arch
  for (let j = 0; j < 20; j++) {
    if (!keep(j, lite)) continue;
    if (j < 10) bulb(b, j < 5 ? -gr : gr, 0.5 + (j % 5) * 0.55, gz + 0.3, r);
    else { const a = ((j - 10 + 0.5) / 10) * Math.PI; bulb(b, gr * Math.cos(a), gy + gr * Math.sin(a), gz + 0.3, r); }
  }
  // 380 bulbs (190 on lite) on a helix of 16 turns, equally spaced along it
  helix(380, 16, 2.4, 17.0, 0.12).forEach((p, j) => {
    if (keep(j, lite)) bulb(b, p.x, p.y, p.z, r, Math.cos(p.a), Math.sin(p.a));
    // 12 ornaments (6 on lite) at every 32nd bulb position, a little further out
    if (j % 32 === 0 && keep(j / 32, lite)) k.ico(0.2, 0, (j / 32) % 2 ? 'gold' : 'flowerRed', p.x + Math.cos(p.a) * 0.15, p.y, p.z + Math.sin(p.a) * 0.15, (j / 32) % 2 ? NO : {});
  });
}

// ---- arco-natal: no footprint, spans the street (local x). A light portal:
// two piers with gold pinnacles, an arch of boxes between them, and a crown
// with a lit star and ring. The owner's 2025 video shows such a portal of warm
// bulbs over a street of the old town. It carries no text: the motif is the star.
function arcoNatal(k, b, prop, { lite }) {
  const hw = (prop.size?.w_m ?? 8) / 2, pierTop = 6.0, rise = 2.4, n = lite ? 7 : 14;
  for (const x of [-hw, hw]) {
    k.box(1.1, 0.8, 1.1, 'granite', x, -SKIRT, 0);
    k.box(0.8, pierTop, 0.8, 'cream', x, 0.2, 0);
    k.cone(0.55, 1.6, 4, 'gold', x, pierTop + 0.2, 0, NO);
  }
  const at = (i) => { const a = (i / n) * Math.PI; return [-hw * Math.cos(a), pierTop + rise * Math.sin(a), 0]; };
  for (let i = 0; i < n; i++) {
    k.segment(at(i), at(i + 1), 0.45, 0.5, 'cream', { ext: 0.06 });
    b.segment(at(i), at(i + 1), 0.55, 0.3, HOT, { ext: 0.06, emit: 0.7, mat: MAT.flat, jit: 0 }); // the lit band of the arch
  }
  // the crown: a pediment block over the keystone and a star of four gold bars
  const cy = pierTop + rise + 1.9;
  k.box(1.4, 1.5, 0.5, 'cream', 0, pierTop + rise - 0.3, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI, c = Math.cos(a), s = Math.sin(a);
    k.segment([-c * 1.5, cy - s * 1.5, 0.05], [c * 1.5, cy + s * 1.5, 0.05], 0.14, 0.14, 'gold', NO);
    b.segment([-c * 1.5, cy - s * 1.5, 0.12], [c * 1.5, cy + s * 1.5, 0.12], 0.2, 0.2, HOT, { emit: 0.8, mat: MAT.flat, jit: 0 });
  }
  const r = bulbR(lite) * 1.3;
  let j = 0;
  const lamp = (x, y) => { if (keep(j++, lite)) bulb(b, x, y, 0.4, r); };
  for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * Math.PI; lamp(-hw * Math.cos(a), pierTop + rise * Math.sin(a)); } // 24 along the arch
  for (const x of [-hw, hw]) for (let i = 0; i < 8; i++) lamp(x, 0.6 + i * 0.7); // 8 up each pier
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; lamp(Math.cos(a) * 1.6, cy + Math.sin(a) * 1.6); } // the 8 tips of the star
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; lamp(Math.cos(a) * 0.8, cy + Math.sin(a) * 0.8); } // the ring round its heart
  for (const x of [-hw, hw]) for (const y of [pierTop + 0.9, pierTop + 1.7]) lamp(x, y); // 4 on the pinnacles
}

// ---- grinalda: no footprint, hangs across the street. A wire of 5 boxes
// (3 on lite) on the sag curve, 16 bulbs (8 on lite) 0.1 m below it.
function grinalda(k, b, prop, { lite }) {
  const w = prop.size?.w_m ?? 8;
  const at = (u) => [-w / 2 + w * u, 5.5 - 3.2 * u * (1 - u), 0];
  const n = lite ? 3 : 5;
  for (let i = 0; i < n; i++) k.segment(at(i / n), at((i + 1) / n), 0.04, 0.04, 'iron');
  for (let j = 0; j < 16; j++) {
    if (!keep(j, lite)) continue;
    const p = at((j + 0.5) / 16);
    bulb(b, p[0], p[1] - 0.1, 0, bulbR(lite));
  }
}

// ---- banca: circle 1.8. A 3.0 x 2.0 m wooden hut: plank walls, a maroon
// pitched roof, a red-and-white valance and red-and-white front posts (the
// stalls of the owner's 2025 video are wooden huts with red-white trim).
function banca(k, b, prop, { lite }) {
  k.box(3.0, 0.8, 2.0, 'wood', 0, -SKIRT, 0);
  for (const x of [-1.4, 1.4]) k.box(0.1, 2.3, 0.1, 'wood', x, 0, -0.9); // back posts
  for (const x of [-1.4, 1.4]) { // front posts: candy red and white (one red post on lite)
    if (lite) k.box(0.12, 2.3, 0.12, 'flowerRed', x, 0, 0.9);
    else { k.box(0.12, 1.15, 0.12, 'flowerRed', x, 0, 0.9); k.box(0.12, 1.15, 0.12, 'white', x, 1.15, 0.9); }
  }
  k.box(3.0, 2.0, 0.08, 'wood', 0, 0.2, -0.96);
  k.box(3.0, 0.9, 0.5, 'wood', 0, 0.2, 0.75);
  k.segment([0, 3.0, 0], [0, 2.3, 1.35], 3.4, 0.1, 'maroon'); // the pitched roof: ridge at y 3.0, eaves at y 2.3
  k.segment([0, 3.0, 0], [0, 2.3, -1.35], 3.4, 0.1, 'maroon');
  const nv = lite ? 4 : 8, vw = 3.2 / nv; // the valance under the front eave
  for (let i = 0; i < nv; i++) k.box(vw, 0.28, 0.04, i % 2 ? 'white' : 'flowerRed', -1.6 + vw * (i + 0.5), 2.0, 1.2);
  if (!lite) {
    k.box(0.4, 0.3, 0.4, 'flowerRed', -0.9, 1.1, 0.75);
    k.box(0.4, 0.3, 0.4, 'gold', 0, 1.1, 0.75, NO);
    k.box(0.4, 0.3, 0.4, 'cream', 0.9, 1.1, 0.75);
  }
  for (let j = 0; j < 12; j++) if (keep(j, lite)) bulb(b, -1.5 + j * (3 / 11), 2.4, 1.38, bulbR(lite)); // on the eave, above the valance
  glow(b, 2.8, 1.0, 0.05, 0, 1.2, -0.9); // the lit inside, on the back wall
  glow(b, 2.9, 0.05, 1.8, 0, 2.2, 0); // the lit ceiling
}

// ---- casa-pai-natal: circle 2.5. A cream house 4.0 x 3.0 m, maroon gable roof, no bulbs.
function casaPaiNatal(k) {
  k.box(4.0, 0.8, 3.0, 'wood', 0, -SKIRT, 0);
  k.box(4.0, 2.4, 3.0, 'cream', 0, 0.2, 0);
  const g = new THREE.Shape();
  g.moveTo(-2.2, 2.6); g.lineTo(2.2, 2.6); g.lineTo(0, 4.2); g.closePath();
  k.extrude(g, 3.4, 'maroon', 0, 0, 0);
  k.box(0.9, 1.9, 0.06, 'wood', -1.0, 0.2, 1.53);
  for (const x of [0.2, 1.3]) k.box(0.7, 0.7, 0.06, 'glass', x, 1.0, 1.53, NO);
  k.box(0.4, 1.2, 0.4, 'brick', 1.2, 3.0, -0.6);
}

// ---- carrossel: circle 4.5, a platform, a gold pole, 8 posts, 8 horses, a maroon cone roof.
function carrossel(k, b, prop, { lite }) {
  const seg = lite ? 12 : 24;
  k.cyl(4.5, 4.5, 1.0, seg, 'white', 0, -SKIRT, 0);
  k.cyl(0.35, 0.35, 3.4, 12, 'gold', 0, 0.4, 0, NO);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.cyl(0.08, 0.08, 3.0, 6, 'gold', Math.cos(a) * 3.8, 0.4, Math.sin(a) * 3.8, NO);
    if (keep(i, lite)) {
      const ha = (i / 8) * TAU;
      k.box(0.5, 0.8, 1.0, i % 2 ? 'terracotta' : 'cream', Math.cos(ha) * 3.0, 0.9, Math.sin(ha) * 3.0, { ry: -ha }); // the long side along the tangent
    }
  }
  k.cone(4.7, 1.8, seg, 'maroon', 0, 3.8, 0);
  k.ico(0.3, 0, 'gold', 0, 5.7, 0, NO);
  // 48 bulbs: 24 at radius 4.6, y 3.75, every 15 deg; 24 at radius 4.55, y 0.45, every 15 deg plus 7.5 deg
  for (let j = 0; j < 48; j++) {
    if (!keep(j, lite)) continue;
    const hi = j < 24, a = ((hi ? j : j - 24) * 15 + (hi ? 0 : 7.5)) * (Math.PI / 180), R = hi ? 4.6 : 4.55;
    bulb(b, Math.cos(a) * R, hi ? 3.75 : 0.45, Math.sin(a) * R, bulbR(lite), Math.cos(a), Math.sin(a));
  }
}

// ---- roda-gigante: circle 6. The ring plane is the local x-y plane; hub at
// (0, 13, 0), ring radius 11.5 (top 24.5 m), 16 spokes, an A-frame, 16 cabins.
function rodaGigante(k, b, prop, { lite }) {
  const cy = 13.0, R = 11.5, br = bulbR(lite) * 1.5;
  k.cyl(0.6, 0.6, 1.2, 12, 'gold', 0, cy - 0.6, 0, { ...NO, rx: Math.PI / 2 });
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    if (keep(i, lite)) k.add(new THREE.BoxGeometry(2.4, 0.3, 0.3), 'steel', { x: Math.cos(a) * R, y: cy + Math.sin(a) * R, z: 0, rz: a + Math.PI / 2 });
    if (keep(i, lite)) bulb(b, Math.cos(a) * 11.55, cy + Math.sin(a) * 11.55, 0, br);
  }
  for (let s = 0; s < 16; s++) {
    if (lite && s % 2) continue;
    const a = (s / 16) * TAU, ex = Math.cos(a) * R, ey = cy + Math.sin(a) * R;
    k.segment([0, cy, 0], [ex, ey, 0], 0.12, 0.12, 'steel');
    for (const f of [1 / 3, 2 / 3]) bulb(b, ex * f, cy + (ey - cy) * f, 0, br);
  }
  for (const x of [-5, 5]) for (const z of [-0.7, 0.7]) {
    k.box(1.2, 0.8, 1.2, 'granite', x, -SKIRT, z);
    k.segment([x, 0.2, z], [0, cy, 0], 0.35, 0.35, 'steel');
  }
  const paint = ['flowerRed', 'flowerYellow', 'white', 'doorBlue'];
  for (let i = 0; i < 16; i++) {
    if (lite && i % 2) continue;
    const a = (i / 16) * TAU;
    k.box(1.2, 1.2, 1.2, paint[i % 4], Math.cos(a) * R, cy + Math.sin(a) * R - 0.9 - 0.6, 0);
  }
}

// ---- pista-gelo: rectangle 12 x 20. A slab, a rail, 16 posts, a hut with a maroon roof.
function pistaGelo(k, b, prop, { lite }) {
  k.box(12, 0.7, 20, ICE, 0, -SKIRT, 0, { mat: MAT.smooth });
  b.box(11.6, 0.02, 19.6, ICE_LIT, 0, 0.14, 0, { emit: 0.5, mat: MAT.flat, jit: 0 }); // the lit ice by night, 0.04 m over the slab
  for (const x of [-6, 6]) k.box(0.1, 0.08, 20, 'wood', x, 1.0, 0);
  for (const z of [-10, 10]) k.box(12, 0.08, 0.1, 'wood', 0, 1.0, z);
  const posts = [];
  for (const x of [-6, 6]) for (const z of [-10, -6, -2, 2, 6, 10]) posts.push([x, z]);
  for (const x of [-2, 2]) for (const z of [-10, 10]) posts.push([x, z]);
  posts.forEach(([x, z], i) => { if (keep(i, lite)) k.box(0.12, 1.1, 0.12, 'wood', x, 0, z); });
  k.box(3.0, 2.4, 1.5, 'cream', 0, 0.1, -8.2);
  k.box(3.3, 0.1, 1.8, 'maroon', 0, 2.5, -8.2);
  for (let j = 0; j < 8; j++) if (keep(j, lite)) bulb(b, -1.4 + j * 0.4, 2.45, -7.35, bulbR(lite));
}

// ---- bolo-rei-gigante: rectangle 8 x 2.2. The long table of the Praça do
// Município where the giant bolo-rei is cut and served (the owner's 2025
// video): a white cloth on trestles, a red runner, the ring cake in the
// middle, and trays of cut slices along the table. No bulbs.
function boloReiGigante(k, b, prop, { lite }) {
  const seg = lite ? 12 : 24, L = 8.0;
  const legs = lite ? [-3.7, 3.7] : [-3.7, 0, 3.7];
  for (const x of legs) for (const z of [-0.8, 0.8]) k.box(0.12, 1.38, 0.12, 'wood', x, -SKIRT, z);
  k.box(L, 0.1, 2.0, 'white', 0, 0.78, 0); // the cloth
  k.box(L - 0.4, 0.03, 0.6, 'flowerRed', 0, 0.88, 0); // the runner
  const trays = lite ? [-2.4, 2.4] : [-3.2, -2.4, -1.6, 1.6, 2.4, 3.2];
  for (const x of trays) {
    k.box(0.6, 0.04, 0.9, 'cream', x, 0.91, 0);
    for (const z of [-0.2, 0.2]) k.box(0.5, 0.14, 0.25, 'terracotta', x, 0.95, z);
  }
  k.lathe([[0.4, 0], [0.98, 0], [0.98, 0.5], [0.82, 0.62], [0.55, 0.62], [0.4, 0.5]], seg, 'terracotta', 0, 0.91, 0, { smooth: true });
  const fruit = ['flowerRed', 'gold', 'foliage'];
  const n = lite ? 6 : 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = fruit[i % 3];
    k.ico(0.12, 0, c, Math.cos(a) * 0.7, 1.58, Math.sin(a) * 0.7, c === 'gold' ? NO : {});
  }
}

export const BUILD = {
  'arvore-natal': arvoreNatal,
  'arco-natal': arcoNatal,
  grinalda,
  banca,
  'casa-pai-natal': casaPaiNatal,
  carrossel,
  'roda-gigante': rodaGigante,
  'pista-gelo': pistaGelo,
  'bolo-rei-gigante': boloReiGigante,
};
