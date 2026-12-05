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
// the bulb itself: a warm gold-white. The landmarks' material clamps colour * emit * 0.5 at 0.8 per channel
// and triples a full-emit light, so (2.2, 1.35, 0.5) reaches about (2.6, 2.2, 0.8): over the bloom threshold, warm, not white
const WARM = new THREE.Color(2.2, 1.35, 0.5);
// the tree's many small bulbs: dimmer than the spheres and the star, so they read as points on a dark tree
const PIN = new THREE.Color(0.9, 0.48, 0.14);
// the night skin of the tree: warm white with a touch of gold, dimmer than the
// bulbs (emit 0.55 against 1), so the bulbs read as points on a lit net
const SKIN = new THREE.Color(PALETTE.foliageDark).lerp(new THREE.Color(PALETTE.gold), 0.05).multiplyScalar(1.7);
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
function bulb(k, x, y, z, r, dx = 0, dz = 1, col = WARM) {
  const g = new THREE.OctahedronGeometry(r, 0);
  g.applyQuaternion(_q.setFromUnitVectors(FACE, _d.set(dx, 0, dz).normalize()));
  // radial normals + MAT.bulb: the landmarks' shader fades the glow toward the rim, so the hexagon reads as a round light
  const P = g.attributes.position, N = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) _d.set(P.getX(i), P.getY(i), P.getZ(i)).normalize().toArray(N, i * 3);
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  k.add(g, col, { x, y, z, emit: 1, mat: MAT.bulb, jit: 0 });
}
// the j-th bulb of n is kept: all on desktop, every second one on lite
const keep = (j, lite) => !lite || j % 2 === 0;

// ---- arvore-natal: circle 7.0, 28 m. Braga é Natal's tree is a very tall dome-
// cone of warm-white lights with a lit gold star and a lit walk-through gate
// at its foot (the owner's 2025 video: about 28 m high, 13 m across). So the
// body is one smooth dark-green cone (eight stacked frusta, bottom r 6.5 at
// the ground to the tip at y 27.2, a slightly convex profile) with 12 dark
// and 24 lit vertical strings; by night a warm lit skin and a helix of bulbs,
// equally spaced along its path, turn it into a dense cone of lights.
const CONE = { y0: 0, y1: 27.2, r0: 6.5, n: 8 };
const coneR = (y) => (y <= CONE.y0 ? CONE.r0 : y >= CONE.y1 ? 0 : CONE.r0 * Math.pow(1 - (y - CONE.y0) / (CONE.y1 - CONE.y0), 0.8));
// `n` points at equal arc length on a helix of `turns` turns over y0..y1, `off` m outside the cone
function helix(n, turns, y0, y1, off) {
  const steps = 1600, pts = []; // 1 600 samples place the bulbs to a few centimetres, and cost under half the time of 4 000 (the phone build budget)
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
function arvoreNatal(k, b, prop, { lite, drop = 0 }) {
  const seg = lite ? 12 : 24, H = (CONE.y1 - CONE.y0) / CONE.n;
  k.cyl(6.4, 6.4, SKIRT + drop, seg, 'wood', 0, -SKIRT - drop, 0);
  for (let i = 0; i < CONE.n; i++) {
    const y = CONE.y0 + H * i, rb = coneR(y), rt = coneR(y + H);
    k.cyl(rt, rb, H, seg, 'foliageDark', 0, y, 0, { smooth: true });
    // the night skin: the same frustum 0.08 m wider, open at both ends, in the lights mesh
    b.cyl(rt + 0.08, rb + 0.08, H, seg, SKIN, 0, y, 0, { open: true, smooth: true, emit: 0.22, mat: MAT.flat, jit: 0.03 });
  }
  // 12 dark vertical strings (6 on lite) on the cone by day, and 24 lit ones (12) in the lights mesh
  const strings = lite ? 6 : 12;
  for (let i = 0; i < strings; i++) {
    const a = ((i + 0.5) / strings) * TAU, r0 = coneR(5.0) + 0.12, r1 = coneR(26.0) + 0.12;
    k.segment([Math.cos(a) * r0, 5.0, Math.sin(a) * r0], [Math.cos(a) * r1, 26.0, Math.sin(a) * r1], 0.1, 0.1, 'cream');
  }
  const lit = lite ? 12 : 24;
  for (let i = 0; i < lit; i++) {
    const a = (i / lit) * TAU, r0 = coneR(5.0) + 0.2, r1 = coneR(26.5) + 0.2;
    b.segment([Math.cos(a) * r0, 5.0, Math.sin(a) * r0], [Math.cos(a) * r1, 26.5, Math.sin(a) * r1], 0.16, 0.16, PIN, { emit: 0.8, mat: MAT.flat, jit: 0 });
  }
  k.ico(0.7, 0, 'gold', 0, 27.4, 0, NO); // the star: top 28.1 (TREE_H, a look choice)
  // the star by night: a hub and five tapered spikes in each of two crossed planes, so it reads as a star from every side
  b.ico(0.8, 0, WARM, 0, 27.4, 0, { emit: 1, mat: MAT.flat, jit: 0 });
  for (let i = 0; i < 10; i++) {
    const a = (i % 5) * (TAU / 5) + Math.PI / 2, sx = Math.cos(a) * 2.0, sy = Math.sin(a) * 2.0;
    b.segment([0, 27.4, 0], i < 5 ? [sx, 27.4 + sy, 0] : [0, 27.4 + sy, sx], 0.55, 0.06, WARM, { emit: 1, mat: MAT.flat, jit: 0 });
  }
  const r = bulbR(lite) * 1.25;
  // 1 180 bulbs (394 on lite: every third, to keep the phone build of the
  // republica site under its 40 ms tripwire) on a helix of 38 turns: a 0.7 m pitch, so the
  // lights read as a scatter on the cone, not as rows
  helix(1180, 38, 0.6, 26.5, 0.12).forEach((p, j) => {
    if (!lite || j % 3 === 0) bulb(b, p.x, p.y, p.z, r, Math.cos(p.a), Math.sin(p.a), PIN);
  });
  // the glowing wire spheres of the municipal tree (photos 58-62): 10 (5 on lite), r 1.5 m low to 0.8 m high,
  // set on the cone along a golden-angle spiral. By day a gold ball at the centre; by night three open
  // rings (the equator and two meridians, 12 segments each, 8 on lite) that glow like a wire globe.
  // r 1.9 m low to 1.1 m high; rings: the equator and two meridians (16 segments, 10 on lite)
  const ns = lite ? 5 : 10, rs = lite ? 6 : 12, th = 0.3;
  for (let i = 0; i < ns; i++) {
    const f = lite ? 2 : 1, y = 4.5 + i * f * 2.1, a = i * f * 2.4, sr = 1.9 - 0.8 * (y / 24);
    const R = coneR(y) + sr * 0.45, cx = Math.cos(a) * R, cz = Math.sin(a) * R;
    k.ico(sr * 0.3, 0, 'gold', cx, y, cz, NO);
    const ring = { open: true, emit: 1, mat: MAT.flat, jit: 0 };
    // desktop adds two diagonal rings, so the globe reads as a lattice like the municipal ones
    for (const rot of lite ? [{}, { rx: Math.PI / 2 }, { rz: Math.PI / 2 }] : [{}, { rx: Math.PI / 2 }, { rz: Math.PI / 2 }, { rx: Math.PI / 4 }, { rz: Math.PI / 4 }]) b.cyl(sr, sr, th, rs, WARM, cx, y - th / 2, cz, { ...ring, ...rot });
  }
}

// ---- contorno-porta-nova: no footprint. The Arco da Porta Nova (src/models/
// arco.js, landmark `arco-porta-nova`) outlined with warm bulbs, as in the
// owner's 2025 video, and a lit crown hung under its opening. The prop frame
// is the model's frame: x across the 7.9 m gate, y up, +z the richer (west)
// face, origin on the street at the centre of the footprint. The numbers are
// those of arco.js (opening 3.7 m wide, 7.1 m to the keystone, entablature top
// 8.5 m, pinnacles 12 m, statue 13.5 m). Both faces carry the outline, 1.6 m
// out from the middle for the piers, arch and cornice, closer for the parts
// that stand nearer the middle. Bulbs sit on lines at a fixed spacing; `lite`
// keeps every second one. No text: the motif is the crown.
const PN = { hw: 3.95, spring: 5.25, arch: 2.15, ey: 8.5 };
// bulb positions at `step` m along the polyline `pts` (the end points included)
function along(pts, step) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / step));
    for (let s = i === 1 ? 0 : 1; s <= n; s++) out.push([ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n]);
  }
  return out;
}
function contornoPortaNova(k, b, prop, { lite }) {
  const { hw, spring, arch, ey } = PN, r = bulbR(lite) * 1.4;
  // footings under the street (the 0.6 m skirt), inside the piers
  for (const x of [-hw + 0.2, hw - 0.2]) k.box(0.3, 0.8, 0.3, 'granite', x, -SKIRT, 0);
  const mirror = (pts) => pts.slice().reverse().map(([x, y]) => [-x, y]);
  const archPts = [];
  for (let i = 0; i <= 24; i++) { const a = Math.PI - (i / 24) * Math.PI; archPts.push([arch * Math.cos(a), spring + arch * Math.sin(a)]); }
  const ped = [[hw, ey + 0.35], [3.0, ey + 0.45], [2.35, ey + 0.8], [1.95, ey + 1.3], [1.75, ey + 1.6], [1.2, ey + 1.9], [0.6, ey + 2.8]]; // pediment and crest, right half
  const lines = [
    { z: 1.6, step: 0.42, pts: archPts }, // the round arch round the opening
    { z: 1.6, step: 0.5, pts: [[-arch, 0.3], [-arch, spring]] },
    { z: 1.6, step: 0.5, pts: [[arch, 0.3], [arch, spring]] },
    { z: 1.6, step: 0.5, pts: [[-hw, 0.3], [-hw, ey + 0.35]] }, // the outer edges of the piers
    { z: 1.6, step: 0.5, pts: [[hw, 0.3], [hw, ey + 0.35]] },
    { z: 1.6, step: 0.45, pts: [[-hw, ey + 0.35], [hw, ey + 0.35]] }, // the cornice
    { z: 1.25, step: 0.45, pts: [...mirror(ped), ...ped.slice(1)] }, // the pediments, the crest
    { z: 0.55, step: 0.4, pts: [[0, ey + 3.0], [0, 13.5]] }, // the statue
    { z: 0.6, step: 0.4, pts: [[-3.45, ey + 0.1], [-3.45, 12]] }, // four pinnacles
    { z: 0.6, step: 0.4, pts: [[-2.55, ey + 0.1], [-2.55, 12]] },
    { z: 0.6, step: 0.4, pts: [[2.55, ey + 0.1], [2.55, 12]] },
    { z: 0.6, step: 0.4, pts: [[3.45, ey + 0.1], [3.45, 12]] },
    { z: 1.6, step: 0.5, pts: [[-2.9, 0.5], [-2.9, ey - 0.3]] }, // four strings up the piers
    { z: 1.6, step: 0.5, pts: [[-3.45, 0.5], [-3.45, ey - 0.3]] },
    { z: 1.6, step: 0.5, pts: [[2.9, 0.5], [2.9, ey - 0.3]] },
    { z: 1.6, step: 0.5, pts: [[3.45, 0.5], [3.45, ey - 0.3]] },
  ];
  // one list per face (the lines, then the crown under the opening); an even count, so lite is exactly half
  const crown = [[-1, 3.6], [-1, 4.8], [-0.5, 4.2], [0, 5.1], [0.5, 4.2], [1, 4.8], [1, 3.6], [-1, 3.6]];
  const face = [];
  for (const ln of lines) for (const [x, y] of along(ln.pts, ln.step)) face.push([x, y, ln.z]);
  for (const [x, y] of along(crown, 0.32)) face.push([x, y, 0.16]);
  if (face.length % 2) face.pop();
  for (const f of [1, -1]) face.forEach(([x, y, z], j) => { if (keep(j, lite)) bulb(b, f > 0 ? x : -x, y, f * z, r, 0, f); });
  // the crown under the opening, hung from the keystone by two iron rods; gold by day, lit by night
  for (let i = 1; i < crown.length; i++) {
    const [ax, ay] = crown[i - 1], [bx, by] = crown[i];
    k.segment([ax, ay, 0], [bx, by, 0], 0.14, 0.14, 'gold', NO);
    b.segment([ax, ay, 0], [bx, by, 0], 0.2, 0.2, HOT, { emit: 0.8, mat: MAT.flat, jit: 0 });
  }
  for (const x of [-0.6, 0.6]) k.segment([x, 4.3, 0], [x, 6.85, 0], 0.05, 0.05, 'iron');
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
function banca(k, b, prop, { lite, drop = 0 }) {
  k.box(3.0, 0.8 + drop, 2.0, 'wood', 0, -SKIRT - drop, 0);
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
  // the festive ridge (Natal v2): a red name board with no text, a red bow, a garland; all over 3.0 m
  k.box(3.4, 0.12, 0.12, 'foliageDark', 0, 2.98, 0);
  k.box(1.6, 0.4, 0.06, RED, 0, 3.05, 0.1);
  if (!lite) for (const rz of [0.5, -0.5]) k.box(0.4, 0.22, 0.07, RED, 0, 3.15, 0.16, { rz });
  for (let j = 0; j < 12; j++) if (keep(j, lite)) bulb(b, -1.5 + j * (3 / 11), 2.4, 1.38, bulbR(lite)); // on the eave, above the valance
  glow(b, 2.8, 1.0, 0.05, 0, 1.2, -0.9); // the lit inside, on the back wall
  glow(b, 2.9, 0.05, 1.8, 0, 2.2, 0); // the lit ceiling
  // the open shop front by night: lit side walls, a lit counter edge, a shelf of lit wares and a lit
  // strip under the eave, so a stall reads as a warm window from across the praça
  glow(b, 2.8, 0.08, 0.5, 0, 1.15, 0.75);
  glow(b, 2.4, 0.3, 0.1, 0, 1.5, -0.8);
  if (!lite) for (const x of [-1.42, 1.42]) glow(b, 0.05, 1.0, 1.7, x, 1.2, 0);
}

// ---- casa-pai-natal: circle 2.5. A cream house 4.0 x 3.0 m, maroon gable roof, no bulbs.
function casaPaiNatal(k, b, prop, { drop = 0 } = {}) {
  k.box(4.0, 0.8 + drop, 3.0, 'wood', 0, -SKIRT - drop, 0);
  k.box(4.0, 2.4, 3.0, 'cream', 0, 0.2, 0);
  const g = new THREE.Shape();
  g.moveTo(-2.2, 2.6); g.lineTo(2.2, 2.6); g.lineTo(0, 4.2); g.closePath();
  k.extrude(g, 3.4, 'maroon', 0, 0, 0);
  k.box(0.9, 1.9, 0.06, 'wood', -1.0, 0.2, 1.53);
  for (const x of [0.2, 1.3]) k.box(0.7, 0.7, 0.06, 'glass', x, 1.0, 1.53, NO);
  k.box(0.4, 1.2, 0.4, 'brick', 1.2, 3.0, -0.6);
}

// ---- carrossel: circle 4.5, a platform, a gold pole, 8 posts, 8 horses, a maroon cone roof.
// Dream round (photos 47, 48 and the municipal night shots): a two-deck carousel. A white drum with a red band, a
// gold pole and eight gold posts, eight horses on the lower deck and eight on the upper (a cream floor and a
// ring rail at 3.7 m), a gold-and-green frieze under a red-and-white striped canopy, a gold horse on top; by
// night the frieze, the rim of each deck and the canopy edge glow. The upper deck is a little smaller.
function carrossel(k, b, prop, { lite, drop = 0 }) {
  const seg = lite ? 12 : 24;
  k.cyl(4.5, 4.5, 1.0 + drop, seg, 'white', 0, -SKIRT - drop, 0);
  k.cyl(4.52, 4.52, 0.3, seg, RED, 0, 0.1, 0, { open: true }); // the red band of the drum
  k.cyl(0.35, 0.35, 5.0, 12, 'gold', 0, 0.4, 0, NO);
  k.cyl(4.2, 4.2, 0.25, seg, 'cream', 0, 3.55, 0); // the upper floor
  k.cyl(4.1, 4.1, 0.9, seg, 'cream', 0, 3.8, 0, { open: true }); // its rail, a solid band
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.cyl(0.08, 0.08, 3.5, 6, 'gold', Math.cos(a) * 3.8, 0.4, Math.sin(a) * 3.8, NO);
    if (keep(i, lite)) {
      const ha = (i / 8) * TAU, pc = i % 2 ? 'terracotta' : 'cream';
      k.box(0.5, 0.8, 1.0, pc, Math.cos(ha) * 3.0, 0.9, Math.sin(ha) * 3.0, { ry: -ha }); // the long side along the tangent
      k.box(0.45, 0.7, 0.9, i % 2 ? 'cream' : 'doorBlue', Math.cos(ha + 0.4) * 3.2, 4.0, Math.sin(ha + 0.4) * 3.2, { ry: -ha - 0.4 }); // the upper deck
    }
  }
  k.cyl(4.75, 4.75, 0.8, seg, 'gold', 0, 4.4, 0, { ...NO, open: true }); // the frieze
  k.cyl(4.78, 4.78, 0.4, seg, 'foliageDark', 0, 4.6, 0, { open: true }); // the green panel in it
  // the canopy: a red cone with six white wedges
  k.cone(5.0, 1.8, seg, RED, 0, 5.2, 0);
  for (let w = 0; w < (lite ? 4 : 6); w++) {
    const t0 = (w / (lite ? 4 : 6)) * TAU, tl = TAU / (lite ? 8 : 12);
    k.add(new THREE.ConeGeometry(5.02, 1.8, 6, 1, false, t0, tl), 'white', { x: 0, y: 5.2 + 0.9, z: 0, flat: true });
  }
  k.ico(0.3, 0, 'gold', 0, 7.0, 0, NO);
  k.box(0.2, 0.6, 0.9, 'gold', 0, 7.2, 0, NO); // the gold horse on top, reduced to its body
  // 48 bulbs: 24 at radius 4.8, y 4.4 (the frieze), every 15 deg; 24 at radius 4.55, y 0.45, every 15 deg plus 7.5 deg
  for (let j = 0; j < 48; j++) {
    if (!keep(j, lite)) continue;
    const hi = j < 24, a = ((hi ? j : j - 24) * 15 + (hi ? 0 : 7.5)) * (Math.PI / 180), R = hi ? 4.8 : 4.55;
    bulb(b, Math.cos(a) * R, hi ? 4.35 : 0.45, Math.sin(a) * R, bulbR(lite), Math.cos(a), Math.sin(a));
  }
  // the lit strips: the frieze, the rim of the upper deck, the canopy edge
  const strip = { open: true, emit: 0.8, mat: MAT.flat, jit: 0 };
  b.cyl(4.8, 4.8, 0.25, seg, HOT, 0, 4.65, 0, strip);
  b.cyl(4.14, 4.14, 0.12, seg, HOT, 0, 3.75, 0, strip);
  b.cyl(5.03, 5.03, 0.1, seg, HOT, 0, 5.2, 0, strip);
}

// ---- roda-gigante: circle 6. The ring plane is the local x-y plane; hub at
// (0, 13, 0), ring radius 11.5 (top 24.5 m), 16 spokes, an A-frame, 16 cabins.
function rodaGigante(k, b, prop, { lite, drop = 0 }) {
  const cy = 22.0, R = 19.0, br = bulbR(lite) * 1.5; // a taller wheel (R 11.5 before), so it shows over the stalls from the praça
  k.cyl(0.6, 0.6, 1.2, 12, 'gold', 0, cy - 0.6, 0, { ...NO, rx: Math.PI / 2 });
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    if (keep(i, lite)) k.add(new THREE.BoxGeometry(2.4, 0.3, 0.3), 'steel', { x: Math.cos(a) * R, y: cy + Math.sin(a) * R, z: 0, rz: a + Math.PI / 2 });
    if (keep(i, lite)) bulb(b, Math.cos(a) * (R + 0.05), cy + Math.sin(a) * (R + 0.05), 0, br);
  }
  // the lit rim by night: two open rings, so the wheel reads as a glowing circle from the praça
  // (a flat cone band 0.7 m wide, so it shows face-on and not as a line; seen from both sides)
  b.cyl(R + 0.35, R - 0.35, 0.1, lite ? 24 : 40, WARM, 0, cy - 0.05, 0.15, { open: true, emit: 1, mat: MAT.flat, jit: 0, rx: Math.PI / 2 });
  b.cyl(R - 0.35, R + 0.35, 0.1, lite ? 24 : 40, WARM, 0, cy - 0.05, -0.15, { open: true, emit: 1, mat: MAT.flat, jit: 0, rx: Math.PI / 2 });
  for (let s = 0; s < 16; s++) {
    if (lite && s % 2) continue;
    const a = (s / 16) * TAU, ex = Math.cos(a) * R, ey = cy + Math.sin(a) * R;
    k.segment([0, cy, 0], [ex, ey, 0], 0.12, 0.12, 'steel');
    for (const f of [1 / 3, 2 / 3]) bulb(b, ex * f, cy + (ey - cy) * f, 0, br);
  }
  for (const x of [-5, 5]) for (const z of [-0.7, 0.7]) {
    k.box(1.2, 0.8 + drop, 1.2, 'granite', x, -SKIRT - drop, z);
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
function pistaGelo(k, b, prop, { lite, drop = 0 }) {
  // a granite plinth from the lowest ground to the ice, so on a slope the rink reads as a platform, not a pale slab in the air
  k.box(12, SKIRT + drop, 20, 'granite', 0, -SKIRT - drop, 0);
  k.box(12, 0.1, 20, ICE, 0, 0, 0, { mat: MAT.smooth });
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
function boloReiGigante(k, b, prop, { lite, drop = 0 }) {
  const seg = lite ? 12 : 24, L = 8.0;
  const legs = lite ? [-3.7, 3.7] : [-3.7, 0, 3.7];
  for (const x of legs) for (const z of [-0.8, 0.8]) k.box(0.12, 1.38 + drop, 0.12, 'wood', x, -SKIRT - drop, z);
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

// ---- palco-arvore: circle 11.4. The red stage under the tree (municipal photos
// of Braga é Natal): a drum of radius 11.0 m whose top is 0.4 m over the base,
// a white band on its rim, two low steps on the +z side, 24 bulbs (12 on
// lite) on the rim. The tree stands 0.4 m into the drum. No text on the band.
const STAGE_R = 11.0; // the drum is far wider than the tree (photos 58 and 62); circle 11.4
// Dream round: the drum is 0.9 m high (it stands over the Praça fountain, whose
// basin main.js hides: fountain-cover.js), with a silver rail round its top and
// two steps on the +z side; by night its side glows red.
const STAGE_H = 0.9;
const RED = 0xb3161c; // the municipal red of the stage, the gate and the bows (photos 58-62); the palette's flowerRed is a brick
const GLOW_RED = new THREE.Color(RED).multiplyScalar(2.2);
// The lettering "Mercado de Natal" of the target: a single-stroke script font, each letter a few polylines in a
// cell of width 1 and cap height 1 (x-height 0.55), sheared like italics. Drawn as flat ribbons (2 triangles a
// stroke) on a smooth arc just outside the drum, in one lit gold piece of the night mesh (no texture).
// Each stroke is a string of (x, y) letter pairs, 'a' = 0 to 'u' = 1 in steps of 0.05; a space starts a new stroke.
const SCRIPT = {
  M: 'aabukgtuua', e: 'bgtgsjmlfkbgcciarc', r: 'cacl chilqk', c: 'sklldiceiasc', a: 'rjkldicdiarc rlra',
  d: 'rjkldicdiarc rura', o: 'kldicdjardsikl', N: 'aaausasu', t: 'irhclaqc clpl', l: 'hugclapc',
};
function drumText(b, rg, y0, lite) {
  const R = rg + 0.03, H = 0.46, W = 0.38, TH = lite ? 0.125 : 0.1, SHEAR = 0.22;
  const pos = [], nor = [];
  const P = (u, v) => {
    const a = u / R;
    return [Math.sin(a) * R, y0 + v, Math.cos(a) * R, Math.sin(a), Math.cos(a)];
  };
  const quad = (p0, p1, hw) => {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.hypot(dx, dy);
    if (len < 1e-4) return;
    const nx = (-dy / len) * hw, ny = (dx / len) * hw;
    const c = [P(p0[0] + nx, p0[1] + ny), P(p1[0] + nx, p1[1] + ny), P(p1[0] - nx, p1[1] - ny), P(p0[0] - nx, p0[1] - ny)];
    // c runs clockwise on the face as seen from outside (u right, v up), so this order faces out
    for (const i of [0, 2, 1, 0, 3, 2]) { const q = c[i]; pos.push(q[0], q[1], q[2]); nor.push(q[3], 0, q[4]); }
  };
  const stroke = (pts, u0, sc) => { // pts in cell units; (u, v) in metres on the drum face, sheared
    for (let i = 1; i < pts.length; i++) {
      const m = ([x, y]) => [u0 + (x + SHEAR * y) * W * sc, y * H * sc];
      quad(m(pts[i - 1]), m(pts[i]), TH / 2);
    }
  };
  const text = 'Mercado de Natal';
  const adv = (ch) => (ch === ' ' ? 0.8 : ch === 'M' ? 1.35 : 1.18);
  let total = 0;
  for (const ch of text) total += adv(ch);
  let u = (-total * W) / 2;
  for (const ch of text) {
    for (const s of (SCRIPT[ch] || '').split(' ')) {
      const pts = [];
      for (let i = 1; i < s.length; i += 2) pts.push([(s.charCodeAt(i - 1) - 97) / 20, (s.charCodeAt(i) - 97) / 20]);
      stroke(pts, u, 1);
    }
    u += adv(ch) * W;
  }
  // a swash under the name
  const half = (total * W) / 2;
  const sw = [[0, 0.1], [0.12, 0.02], [0.3, 0], [0.5, 0.06], [0.7, 0.02], [0.88, 0.0], [1, 0.1]].map(([x, y]) => [-half * 0.42 + x * half * 0.84, -0.09 + y * 0.5]);
  for (let i = 1; i < sw.length; i++) quad(sw[i - 1], sw[i], TH / 2 * 0.8);
  // a snowflake at each side: three crossed spokes
  for (const side of [-1, 1]) {
    const cx = side * (half + 0.75), cy = 0.27, r = 0.24;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      quad([cx - Math.cos(a) * r, cy - Math.sin(a) * r], [cx + Math.cos(a) * r, cy + Math.sin(a) * r], TH / 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  b.add(g, GOLD, { emit: 1, mat: MAT.flat, jit: 0 });
}
const GOLD = new THREE.Color(2.0, 1.25, 0.42);
function palcoArvore(k, b, prop, { lite, drop = 0 }) {
  const seg = lite ? 12 : 24;
  drumText(b, STAGE_R + 0.04, 0.13, lite);
  k.cyl(STAGE_R, STAGE_R, STAGE_H + SKIRT + drop, seg, RED, 0, -SKIRT - drop, 0);
  // the rim band, y 0.62 to 0.78; open at both ends, so the drum top stays red
  k.cyl(STAGE_R + 0.02, STAGE_R + 0.02, 0.16, seg, 'white', 0, 0.62, 0, { open: true });
  b.cyl(STAGE_R + 0.04, STAGE_R + 0.04, 0.4, seg, GLOW_RED, 0, 0.12, 0, { open: true, emit: 0.9, mat: MAT.flat, jit: 0 }); // the lit red side
  // two steps, 2.8 m wide, inside the solid circle 11.4 (every corner within 11.39 m of the axis)
  k.box(2.8, 0.3 + SKIRT + drop, 0.3, RED, 0, -SKIRT - drop, STAGE_R + 0.15); // step 1: top 0.3, z 11.0 to 11.3
  k.box(2.8, 0.6 + SKIRT + drop, 0.3, RED, 0, -SKIRT - drop, STAGE_R - 0.15); // step 2: top 0.6, z 10.7 to 11.0
  // the silver rail round the top edge (photos 58, 62): two rails and posts, open on the step side
  // (open bands of CylinderGeometry: x = r sin t, z = r cos t, so t = 0 is the step side; the band leaves a 0.34 rad gap there)
  const rr = STAGE_R - 0.35, gapH = 0.17;
  for (const y of [STAGE_H + 0.5, STAGE_H + 1.0]) k.cyl(rr, rr, 0.06, lite ? 12 : 24, 'steel', 0, y, 0, { open: true, t0: gapH, tl: TAU - 2 * gapH });
  for (let j = 0; j < (lite ? 6 : 12); j++) {
    const a = ((j + 0.5) / (lite ? 6 : 12)) * TAU; // a post every 30 deg (60 on lite), none in the gap
    if (Math.sin(a) > 0.985) continue;
    k.box(0.07, 1.0, 0.07, 'steel', Math.cos(a) * rr, STAGE_H, Math.sin(a) * rr);
  }
  for (let j = 0; j < 24; j++) {
    if (!keep(j, lite)) continue;
    const a = (j / 24) * TAU;
    bulb(b, Math.cos(a) * (STAGE_R - 0.2), STAGE_H + 0.15, Math.sin(a) * (STAGE_R - 0.2), bulbR(lite), Math.cos(a), Math.sin(a));
  }
}

// ---- portico-mercado: two anchors, 12 m apart across the promenade (circle
// 1.6 at each). The timber gate of the Christmas market: a post pair at each
// end, a level tie beam 4.2 m over the base of A, two rafters to a ridge, a
// garland on each rafter with bulbs, a red name board (no text) with a white
// band, a bow, and a potted pine at each end (desktop). The front is +z.
// span = { len, dy, dropB }: B stands at local x = len, dy higher, with its own skirt.
const SPAN18 = { len: 18, dy: 0, dropB: 0 };
function porticoMercado(k, b, prop, { lite, drop = 0, span = SPAN18 }) {
  const { len, dy, dropB } = span, TOP = 4.2, mid = len / 2;
  // the posts and the end beams; the truss stays level, B's posts run from B's own base up to the same height
  for (const [x, base, skirt] of [[0, 0, drop], [len, dy, dropB]]) {
    for (const z of [-1.2, 1.2]) {
      k.box(0.4, TOP - base + SKIRT + skirt, 0.4, 'earth', x, base - SKIRT - skirt, z);
      k.box(0.66, TOP - base - 0.9, 0.66, 'foliageDark', x, base + 0.5, z); // the pine garland round the post
    }
    k.box(0.4, 0.3, 2.8, 'earth', x, TOP, 0);
    if (!lite) {
      k.cyl(0.45, 0.45, 0.5, 6, 'terracotta', x, base, 0);
      k.cone(0.75, 1.9, 12, 'foliageDark', x, base + 0.5, 0);
    }
  }
  const garland = [];
  for (const f of [1, -1]) {
    const z = f * 1.2;
    k.box(len + 0.8, 0.3, 0.2, 'earth', mid, TOP, z); // the tie beam
    const ridge = [mid, 7.0, z];
    k.segment([-0.4, TOP, z], ridge, 0.2, 0.2, 'earth');
    k.segment(ridge, [len + 0.4, TOP, z], 0.2, 0.2, 'earth');
    k.box(0.2, 2.8, 0.2, 'earth', mid, TOP, z); // the king post
    // the garland on each rafter, a little outside the face
    const gz = f * 1.35;
    const ends = [[[-0.4, TOP + 0.2], [mid, 6.8]], [[mid, 6.8], [len + 0.4, TOP + 0.2]]];
    for (const [p, q] of ends) {
      k.segment([p[0], p[1], gz], [q[0], q[1], gz], 0.3, 0.3, 'foliageDark');
      for (let j = 0; j < 4; j++) {
        const u = (j + 0.5) / 4;
        garland.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u - 0.15, f * 1.6, f]);
      }
    }
    // the bow at the ridge: two ribbons turned the two ways (one on lite)
    // the big red bow of photos 58-62: two wide loops turned the two ways and a knot, 2.4 m across
    k.box(1.3, 0.75, 0.12, RED, mid - f * 0.6, 6.5, f * 1.52, { rz: 0.45 * f });
    k.box(1.3, 0.75, 0.12, RED, mid + f * 0.6, 6.5, f * 1.52, { rz: -0.45 * f });
    k.box(0.45, 0.45, 0.16, RED, mid, 6.5, f * 1.54);
    // the name board, red with a white band, no text
    k.box(2.0, 0.55, 0.06, RED, mid, 5.0, f * 1.3);
    if (!lite) k.box(2.0, 0.1, 0.07, 'white', mid, 5.2, f * 1.3);
  }
  k.box(0.2, 0.2, 2.6, 'earth', mid, 6.9, 0); // the ridge purlin
  garland.forEach(([x, y, z, f], j) => { if (keep(j, lite)) bulb(b, x, y, z, bulbR(lite), 0, f); });
}

// ---- festao: two anchors, 4 to 20 m apart (circle 0.35 at each pole). A string
// of bulbs on a wire between two steel poles 6.0 m over their own bases: the
// municipal strings over the promenade. Wire sag 0.6 m on a parabola from the
// top of A to the top of B (dy higher); n = 2 * round(len / 1.6) bulbs, 0.1 m
// under the wire (half on lite). Poles reach 0.6 m under their own base.
function festao(k, b, prop, { lite, drop = 0, span = SPAN18 }) {
  const { len, dy, dropB } = span, sides = lite ? 6 : 8;
  for (const [x, base, skirt] of [[0, 0, drop], [len, dy, dropB]]) k.cyl(0.12, 0.16, 6.0 + SKIRT + skirt, sides, 'steel', x, base - SKIRT - skirt, 0);
  const wy = (u) => 6 + dy * u - 4 * 0.6 * u * (1 - u);
  const nw = lite ? 4 : 8;
  for (let i = 0; i < nw; i++) k.segment([(len * i) / nw, wy(i / nw), 0], [(len * (i + 1)) / nw, wy((i + 1) / nw), 0], 0.04, 0.04, 'iron');
  const n = 2 * Math.round(len / 1.6);
  for (let j = 0; j < n; j++) {
    const u = (j + 0.5) / n;
    if (keep(j, lite)) bulb(b, len * u, wy(u) - 0.1, 0, bulbR(lite));
  }
}

// ---- tunel-luz: two anchors, 4 to 20 m apart (circle 0.35 at each). One run of the
// light tunnel to the wheel: n = round(len / 2.25) hoop arches of warm bulbs, each
// 6.4 m wide and 4.6 m to the crown, standing across the run. A and B are the foot
// posts (3.2 m, steel) of the first and last arch on the left edge; the tunnel
// centre lies 3.2 m to the +z side. 15 bulbs per arch (4 on the legs, 11 on the
// arc); `lite` draws every second arch. The bulbs face back toward A.
function tunelLuz(k, b, prop, { lite, drop = 0, span = SPAN18 }) {
  const { len, dy, dropB } = span, sides = lite ? 6 : 8, W = 3.2;
  for (const [x, base, skirt] of [[0, 0, drop], [len, dy, dropB]]) k.cyl(0.1, 0.13, 3.2 + SKIRT + skirt, sides, 'steel', x, base - SKIRT - skirt, 0);
  const n = Math.round(len / 2.25);
  for (let i = 0; i < n; i++) {
    if (lite && i % 2) continue;
    const u = (i + 0.5) / n, x = len * u, y0 = dy * u;
    for (const f of [0, 1]) for (const y of [0.35, 0.9]) bulb(b, x, y0 + y, f * 2 * W, bulbR(lite), -1, 0);
    for (let j = 0; j <= 10; j++) {
      const a = (j * Math.PI) / 10;
      bulb(b, x, y0 + 1.4 + W * Math.sin(a), W - W * Math.cos(a), bulbR(lite), -1, 0);
    }
  }
}

// ---- presepio: circle 4.0. The nativity scene of the Avenida Central (photos 42,
// 50, 52): an open timber stable on a sand platform 6.0 x 5.0 m, eight figures
// and six sheep, a low railing (rail, posts, a garland on the front rail and
// red bows). The front is +z. No text. Bulbs: 12 on the front rail (6 on lite).
const PLAT = { w: 6.0, d: 5.0, top: 0.3 };
const FIGURES = [ // x, z, robe: the holy family under the roof, shepherds and kings in front
  [-0.6, -0.1, 'doorBlue'], [0.6, -0.1, 'rust'], [-2.0, 1.4, 'ochre'], [-1.2, 1.6, 'maroon'],
  [1.2, 1.6, 'flowerYellow'], [2.0, 1.4, 'flowerPink'], [-2.2, -1.2, 'cream'], [2.2, -1.2, 'doorBlue'],
];
const SHEEP = [[-2.3, 0.3], [-1.9, -0.6], [2.3, 0.2], [1.9, -0.7], [0.0, 1.9], [-0.6, 2.0]];
function presepio(k, b, prop, { lite, drop = 0 }) {
  const T = PLAT.top;
  k.box(PLAT.w, T + SKIRT + drop, PLAT.d, 'sand', 0, -SKIRT - drop, 0);
  // the railing, inset 0.05 m from the platform edge
  const hx = PLAT.w / 2 - 0.05, hz = PLAT.d / 2 - 0.05;
  for (const z of [-hz, hz]) k.box(2 * hx, 0.08, 0.08, 'wood', 0, 1.0, z);
  for (const x of [-hx, hx]) k.box(0.08, 0.08, 2 * hz, 'wood', x, 1.0, 0);
  const posts = [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]];
  if (!lite) posts.push([0, -hz], [0, hz], [-hx, 0], [hx, 0]);
  for (const [x, z] of posts) k.box(0.1, 1.1, 0.1, 'wood', x, T, z);
  k.box(5.8, 0.1, 0.1, 'foliageDark', 0, 1.05, hz + 0.02); // the garland on the front rail
  for (const x of [-2.6, -1.0, 1.0, 2.6]) k.add(new THREE.TetrahedronGeometry(0.16, 0), 'flowerRed', { x, y: 1.0, z: hz + 0.04, sy: 0.7 }); // red bows
  // the stable: four posts, a gabled roof of two sand slopes, open on all sides
  for (const x of [-1.6, 1.6]) for (const z of [-0.9, 0.9]) k.box(0.2, 2.6, 0.2, 'earth', x, T, z);
  k.segment([0, 3.2, 0], [0, 2.7, 1.4], 3.8, 0.3, 'sand');
  k.segment([0, 3.2, 0], [0, 2.7, -1.4], 3.8, 0.3, 'sand');
  const nf = lite ? 4 : 8, ns = lite ? 3 : 6;
  for (let i = 0; i < nf; i++) { // lite keeps every second figure and sheep
    const [x, z, robe] = FIGURES[lite ? i * 2 : i];
    k.cyl(0.2, 0.2, 1.0, 6, robe, x, T, z);
    k.ico(0.15, 0, 'plaster', x, T + 1.1, z);
  }
  for (let i = 0; i < ns; i++) {
    const [x, z] = SHEEP[lite ? i * 2 : i];
    k.box(0.5, 0.35, 0.3, 'white', x, T + 0.1, z);
    k.ico(0.15, 0, 'dark', x + 0.3, T + 0.3, z);
  }
  for (let j = 0; j < 12; j++) if (keep(j, lite)) bulb(b, -2.75 + j * 0.5, 1.15, hz + 0.1, bulbR(lite));
}

// ---- rena: circle 0.9. A reindeer 1.1 m long at the shoulder of the Pai Natal
// house (photo 51): a box body, neck, head, four thin legs and two antlers.
// prop.coat is "white" or "brown" (default white). Two wide legs on lite.
function rena(k, b, prop, { lite, drop = 0 }) {
  const coat = prop?.coat === 'brown' ? 'earth' : 'white';
  k.box(0.4, 0.5, 1.1, coat, 0, 0.6, 0);
  k.box(0.18, 0.5, 0.18, coat, 0, 1.0, 0.59); // neck
  k.box(0.18, 0.2, 0.32, coat, 0, 1.3, 0.72); // head
  const h = 1.3 + SKIRT + drop;
  if (lite) for (const z of [-0.4, 0.4]) k.box(0.36, h, 0.08, coat, 0, -SKIRT - drop, z);
  else for (const x of [-0.14, 0.14]) for (const z of [-0.4, 0.4]) k.box(0.08, h, 0.08, coat, x, -SKIRT - drop, z);
  for (const s of [-1, 1]) k.segment([s * 0.05, 1.5, 0.6], [s * 0.25, 1.9, 0.7], 0.06, 0.06, 'wood');
}

export const BUILD = {
  'arvore-natal': arvoreNatal,
  'contorno-porta-nova': contornoPortaNova,
  grinalda,
  banca,
  'casa-pai-natal': casaPaiNatal,
  carrossel,
  'roda-gigante': rodaGigante,
  'pista-gelo': pistaGelo,
  'bolo-rei-gigante': boloReiGigante,
  'palco-arvore': palcoArvore,
  'portico-mercado': porticoMercado,
  festao,
  'tunel-luz': tunelLuz,
  presepio,
  rena,
};
