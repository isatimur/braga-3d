// The props of the seasonal dressing (docs/specs/play-mobile-v3.md, Part
// `dress`): one builder per kind of dressing-kit-kinds.js, in metres with Kit
// (models/kit.js), as wayside.js builds its crosses. BUILD[kind](body, bulbs,
// prop, { lite }): the caller has pushed the prop's frame (origin on the
// ground, +z the prop's front); the builder writes the solid parts into the
// `body` kit and the light bulbs into the `bulbs` kit, which dressing.js
// draws only while the set's lights are on. Sizes are model choices, not
// claims. On `lite` a builder draws half the bulbs and less detail.
import * as THREE from 'three';
import { MAT } from './models/kit.js';

// paint (sRGB hex); the Kit palette names (wood, gold, iron, steel…) also work
const C = {
  fir: 0x2c5a2e, firDark: 0x224a27, firLight: 0x3a6e36,
  red: 0xb3262b, redDark: 0x8c1f24, cream: 0xf1e7cf, snow: 0xf4f2ec, green: 0x2f6a3e,
  woodLight: 0x9a6b42, woodMid: 0x7a5233, woodDark: 0x5a3c26, cloth: 0xf5f1e6,
  ice: 0xd9ecf7, iceLine: 0x2f66b0, deck: 0x6f7780, cake: 0xc88a3a, sugar: 0xfaf6ee,
  blue: 0x2f66b0, yellow: 0xe2b33c, glass: 0x27404f,
};
// bulb colours: values over 1 so the landmarks' emissive term (colour × 0.5,
// capped at 0.8) reads as a lamp, not as paint
const lamp = (r, g, b) => new THREE.Color(r, g, b);
const WARM = lamp(1.7, 1.25, 0.62), GOLD = lamp(1.7, 1.0, 0.25), RED = lamp(1.7, 0.22, 0.18), GREEN = lamp(0.25, 1.5, 0.35), BLUE = lamp(0.3, 0.65, 1.7), WHITE = lamp(1.5, 1.5, 1.6);
const PARTY = [WARM, RED, WARM, GREEN, WARM, GOLD, WARM, BLUE];
// night skins: a second, glowing copy of a surface in the bulbs mesh, so a
// prop does not turn black when the sun is down
const GLOW_FIR = lamp(0.1, 0.34, 0.13), GLOW_WARM = lamp(1.5, 1.0, 0.5), GLOW_RED = lamp(1.5, 0.3, 0.25), GLOW_ICE = lamp(0.55, 0.85, 1.3);
const skin = { mat: MAT.flat, jit: 0 };
const TAU = Math.PI * 2;

const SKIRT = 0.6; // metres a base goes below its ground line (sloping ground, spec: 0.6 m)

// one bulb: a small octahedron (8 triangles), fully emissive
function bulb(k, x, y, z, c = WARM, r = 0.13) {
  k.add(new THREE.OctahedronGeometry(r, 0), c, { x, y, z, emit: 1, mat: MAT.flat, jit: 0 });
}
// n bulbs on the line a -> b with a sag (a hanging string); `skip` thins it on lite
function string(k, a, b, n, sag, colours, r) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    bulb(k, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t, colours[i % colours.length], r);
  }
}
// a five-point star in the XY plane, extruded; centred
function star(k, R, depth, color, x, y, z, o = {}) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? R * 0.42 : R;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  k.extrude(s, depth, color, x, y, z, { emit: 1, mat: MAT.metal, ...o });
}

// ---- the tree: a cone of five tiers, 18 m, a star, 240 bulbs
const TIERS = [[1.6, 3.4, 5.2], [5.0, 2.9, 4.8], [8.1, 2.35, 4.4], [11.0, 1.75, 4.0], [13.6, 1.15, 3.6]]; // base y, radius, height
// the radius of the tree's surface at a height
function treeR(y) {
  let r = 0;
  for (const [y0, rad, h] of TIERS) if (y >= y0 && y <= y0 + h) r = Math.max(r, rad * (1 - (y - y0) / h));
  return r;
}
function arvoreNatal(k, b, prop, { lite }) {
  // a round red tub with a gold band, the trunk, parcels
  k.cyl(1.9, 2.1, 0.9 + SKIRT, 16, C.redDark, 0, -SKIRT, 0);
  k.cyl(1.95, 1.95, 0.14, 16, 'gold', 0, 0.78, 0);
  k.cyl(0.4, 0.5, 1.2, 8, 'trunk', 0, 0.9, 0);
  const seg = lite ? 12 : 20;
  TIERS.forEach(([y0, r, h], i) => {
    k.cone(r, h, seg, [C.firDark, C.fir, C.firLight, C.fir, C.firLight][i], 0, y0, 0, { mat: MAT.leaf, smooth: true });
    // the skirt of each tier: a darker ring just under it
    k.cyl(r * 0.96, r * 0.7, 0.35, seg, C.firDark, 0, y0 - 0.3, 0, { mat: MAT.leaf, smooth: true });
  });
  star(k, 0.95, 0.16, 'gold', 0, 17.55, 0);
  star(k, 0.95, 0.16, 'gold', 0, 17.55, 0, { ry: Math.PI / 2 });
  k.cyl(0.07, 0.07, 0.6, 5, 'gold', 0, 16.6, 0);
  // baubles on the surface, by the golden angle
  const balls = lite ? 24 : 78;
  for (let i = 0; i < balls; i++) {
    const y = 2.0 + 14.2 * (1 - Math.sqrt(1 - (i + 0.5) / balls)), a = i * 2.39996;
    const r = treeR(y) + 0.02;
    k.ico(lite ? 0.24 : 0.22, 0, [C.red, 'gold', C.snow][i % 3], Math.cos(a) * r, y, Math.sin(a) * r, { mat: MAT.metal });
  }
  // parcels round the tub
  const parcels = lite ? 3 : 7;
  for (let i = 0; i < parcels; i++) {
    const a = (i / parcels) * TAU + 0.4, s = 0.55 + (i % 3) * 0.15;
    k.push({ x: Math.cos(a) * 2.75, z: Math.sin(a) * 2.75, ry: a * 1.7 });
    k.box(s, s * 0.8, s, [C.red, C.green, C.blue, C.yellow][i % 4], 0, 0, 0);
    k.box(s + 0.02, s * 0.8 + 0.02, 0.1, C.snow, 0, 0, 0);
    k.box(0.1, s * 0.8 + 0.02, s + 0.02, C.snow, 0, 0, 0);
    k.pop();
  }
  // the lights: a spiral of bulbs from the foot to the tip, denser where the tree is wide
  const n = lite ? 120 : 240, turns = 11;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = 1.9 + 15 * (1 - Math.sqrt(1 - t)), a = t * turns * TAU;
    const r = treeR(y) + 0.1;
    bulb(b, Math.cos(a) * r, y, Math.sin(a) * r, i % 5 === 2 ? GOLD : i % 5 === 4 ? RED : WARM, lite ? 0.24 : 0.2);
  }
  // at night the branches catch the light of the bulbs: a faint green shell
  // over each tier, and the star shines
  for (const [y0, r, h] of TIERS) b.cone(r + 0.08, h, seg, GLOW_FIR, 0, y0, 0, { emit: 0.5, mat: MAT.flat, smooth: true, jit: 0 });
  star(b, 1.05, 0.2, GOLD, 0, 17.55, 0);
  star(b, 1.05, 0.2, GOLD, 0, 17.55, 0, { ry: Math.PI / 2 });
}

// ---- a garland across a street: a fir rope on two slim poles, 16 bulbs
// (60 / 40 body triangles, the table of the spec)
function grinalda(k, b, prop, { lite }) {
  const w = prop.size?.w_m ?? 8, top = 5, sag = 0.75, half = w / 2;
  const yAt = (x) => top - sag * (1 - (x / half) ** 2);
  for (const x of [-half, half]) k.box(0.14, top + 0.2 + SKIRT, 0.14, C.woodDark, x - 0.07, -SKIRT, -0.07);
  const n = lite ? 1 : 3; // rope segments (12 triangles each)
  for (let i = 0; i < n; i++) {
    const x0 = -half + (w * i) / n, x1 = -half + (w * (i + 1)) / n;
    k.segment([x0, yAt(x0), 0], [x1, yAt(x1), 0], 0.16, 0.16, i % 2 ? C.fir : C.firLight, { ext: 0.06, mat: MAT.leaf });
  }
  const m = lite ? 8 : 16;
  for (let i = 0; i < m; i++) {
    const x = -half + (w * (i + 0.5)) / m;
    bulb(b, x, yAt(x) - 0.16, 0, PARTY[i % PARTY.length], lite ? 0.2 : 0.16);
  }
}

// ---- a market stall: a wooden hut 3 × 2 m, open to the front
function hut(k, b, lite, roof, bulbs) {
  k.box(3, 0.12 + SKIRT, 2, C.woodDark, 0, -SKIRT, 0);
  k.box(3, 2.1, 0.08, C.woodMid, 0, 0.12, -0.96);
  k.box(0.08, 2.1, 2, C.woodMid, -1.46, 0.12, 0);
  k.box(0.08, 2.1, 2, C.woodMid, 1.46, 0.12, 0);
  k.box(3, 0.95, 0.08, C.woodLight, 0, 0.12, 0.96);
  k.box(3.1, 0.07, 0.55, C.woodDark, 0, 1.07, 0.86);
  // the roof: the ridge runs along the front
  k.push({ y: 2.22, ry: Math.PI / 2 });
  k.gableRoof(2, 3, 0.75, roof, 0, 0, 0, { over: 0.35, overEnd: 0.2, ridge: false, mat: MAT.smooth });
  k.pop();
  // a scalloped white board under the front eave
  const teeth = lite ? 0 : 6;
  k.box(3.4, 0.14, 0.05, C.snow, 0, 2.0, 1.36);
  for (let i = 0; i < teeth; i++) k.box(0.3, 0.14, 0.05, i % 2 ? C.snow : roof, -1.4 + 0.56 * i, 1.86, 1.36);
  if (!lite) {
    // goods on the counter
    k.box(0.45, 0.3, 0.3, C.red, -0.95, 1.14, 0.82, { ry: 0.3 });
    k.box(0.5, 0.22, 0.32, C.yellow, -0.1, 1.14, 0.84);
    k.box(0.4, 0.36, 0.28, C.green, 0.85, 1.14, 0.82, { ry: -0.25 });
  }
  // the lit inside (a warm panel on the back wall) and the string on the eave
  b.box(2.7, 1.0, 0.04, GLOW_WARM, 0, 1.15, -0.9, { ...skin, emit: 0.7 });
  b.box(2.9, 0.05, 1.8, GLOW_WARM, 0, 2.12, 0, { ...skin, emit: 0.45 });
  b.box(3.42, 0.15, 0.06, GLOW_WARM, 0, 2.0, 1.37, { ...skin, emit: 0.6 });
  string(b, [-1.6, 1.84, 1.44], [1.6, 1.84, 1.44], bulbs, 0.1, [WARM, WARM, GOLD], lite ? 0.17 : 0.14);
}
function banca(k, b, prop, { lite }) {
  // the roofs alternate red and green down the row
  hut(k, b, lite, Math.round(Math.abs(prop.dz || 0) / 10) % 2 ? C.green : C.red, lite ? 6 : 12);
}

// ---- the Casa do Pai Natal: a red hut 4 × 3 m, a white gable roof
function casaPaiNatal(k, b, prop, { lite }) {
  k.box(4.3, 0.15 + SKIRT, 3.3, C.woodDark, 0, -SKIRT, 0);
  k.box(4, 2.6, 3, C.red, 0, 0.15, 0, { mat: MAT.render });
  k.gableRoof(4, 3, 1.5, C.snow, 0, 2.75, 0, { over: 0.4, overEnd: 0.35, ridge: false, mat: MAT.smooth });
  // the gable wall under the roof, front and back
  for (const z of [-1.5, 1.5]) {
    const g = new THREE.Shape();
    g.moveTo(-2, 0); g.lineTo(2, 0); g.lineTo(0, 1.5); g.closePath();
    k.extrude(g, 0.06, C.redDark, 0, 2.75, z, { mat: MAT.render });
  }
  // door, window, chimney
  k.box(1.0, 1.9, 0.08, C.woodDark, -0.7, 0.15, 1.5);
  k.box(1.16, 0.1, 0.1, C.snow, -0.7, 2.05, 1.5);
  k.box(1.0, 0.9, 0.06, 'window', 0.95, 1.05, 1.5, { mat: MAT.flat, emit: 0.5 });
  k.box(0.55, 1.3, 0.55, 'brick', 1.15, 3.3, -0.6);
  // a wreath on the door, a star on the gable
  k.add(new THREE.TorusGeometry(0.26, 0.08, 4, 8), C.fir, { x: -0.7, y: 1.6, z: 1.56, mat: MAT.leaf });
  star(k, 0.32, 0.08, 'gold', 0, 3.75, 1.56, { emit: 1 });
  if (!lite) {
    // two candy canes by the door
    for (const x of [-1.45, 0.05]) for (let i = 0; i < 4; i++) k.cyl(0.07, 0.07, 0.4, 5, i % 2 ? C.snow : C.red, x, 0.15 + i * 0.4, 1.75);
  }
  // the back wall, towards the market: a window
  k.box(1.2, 0.9, 0.06, 'window', 0, 1.05, -1.5, { mat: MAT.flat, emit: 0.5 });
  // no bulbs (the spec's table gives this kind none): the windows and the star glow in the body
}

// ---- the carousel: a disc, a striped cone roof, 8 posts, 9 m wide
function carrossel(k, b, prop, { lite }) {
  const seg = lite ? 16 : 24;
  k.cyl(4.5, 4.5, 0.18 + SKIRT, seg, C.redDark, 0, -SKIRT, 0);
  k.cyl(4.25, 4.25, 0.2, seg, C.cream, 0, 0.18, 0);
  k.cyl(0.55, 0.65, 3.3, 10, C.cream, 0, 0.38, 0);
  for (const y of [0.9, 2.0, 3.1]) k.cyl(0.7, 0.7, 0.14, 10, 'gold', 0, y, 0);
  // the canopy: 16 wedges, red and cream; a valance; a gold ball on top
  k.cyl(4.6, 4.6, 0.12, seg, C.cream, 0, 3.6, 0);
  for (let i = 0; i < 16; i++) k.cyl(0.12, 4.75, 1.9, 1, i % 2 ? C.cream : C.red, 0, 3.72, 0, { open: true, t0: (i / 16) * TAU, tl: TAU / 16, mat: MAT.smooth });
  k.cyl(4.75, 4.75, 0.42, seg, C.red, 0, 3.3, 0, { open: true, mat: MAT.smooth, smooth: true });
  k.cyl(4.78, 4.78, 0.1, seg, 'gold', 0, 3.26, 0, { open: true, smooth: true });
  k.sphere(0.32, 'gold', 0, 5.85, 0, { seg: 8, rings: 5 });
  // posts and horses
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, x = Math.cos(a) * 3.5, z = Math.sin(a) * 3.5, up = i % 2 ? 0.35 : 0;
    k.cyl(0.05, 0.05, 3.25, 6, 'gold', x, 0.38, z);
    k.push({ x, y: 1.0 + up, z, ry: -a });
    const coat = [C.snow, C.cream, 0x8a5a3a, 0xc9c5bd][i % 4];
    k.box(0.34, 0.46, 1.15, coat, 0, 0, 0);
    k.box(0.26, 0.6, 0.3, coat, 0, 0.36, 0.6, { rx: 0.5 });
    k.box(0.38, 0.1, 0.5, C.red, 0, 0.46, -0.05);
    if (!lite) for (const [lx, lz] of [[-0.12, 0.4], [0.12, 0.4], [-0.12, -0.4], [0.12, -0.4]]) k.box(0.09, 0.55, 0.09, coat, lx, -0.55, lz);
    k.pop();
  }
  const n = lite ? 24 : 48;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    bulb(b, Math.cos(a) * 4.85, 3.5, Math.sin(a) * 4.85, i % 2 ? WARM : GOLD, lite ? 0.2 : 0.17);
  }
  // at night the canopy and the column are lit from inside
  for (let i = 0; i < 16; i++) b.cyl(0.13, 4.78, 1.91, 1, i % 2 ? GLOW_WARM : GLOW_RED, 0, 3.73, 0, { ...skin, open: true, t0: (i / 16) * TAU, tl: TAU / 16, emit: 0.55 });
  b.cyl(0.58, 0.68, 3.3, 10, GLOW_WARM, 0, 0.38, 0, { ...skin, emit: 0.8 });
  b.cyl(4.4, 4.4, 0.04, seg, GLOW_WARM, 0, 3.52, 0, { ...skin, emit: 0.5 });
}

// ---- the big wheel: a ring of 16 cabins on an A-frame, 25 m, standing still (D28)
function rodaGigante(k, b, prop, { lite }) {
  const cy = 13.4, R = 11.2, dz = 1.0;
  k.box(11, 0.35 + SKIRT, 4.6, C.deck, 0, -SKIRT, 0);
  // the A-frame: two legs each side, a hub
  for (const z of [-1.9, 1.9]) for (const x of [-5, 5]) k.segment([x, 0.3, z], [0, cy, z * 0.75], 0.4, 0.4, C.snow, { round: true, seg: 6 });
  k.add(new THREE.CylinderGeometry(0.75, 0.75, 3.4, 10).rotateX(Math.PI / 2), C.red, { y: cy });
  // the rims and the spokes
  const rims = lite ? [0] : [-dz, dz];
  for (const z of rims) {
    k.add(new THREE.TorusGeometry(R, 0.13, lite ? 4 : 5, lite ? 32 : 48), C.snow, { y: cy, z });
    if (!lite) k.add(new THREE.TorusGeometry(R * 0.55, 0.08, 4, 32), C.snow, { y: cy, z });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      k.segment([0, cy, z], [Math.cos(a) * R, cy + Math.sin(a) * R, z], 0.09, 0.09, C.snow);
    }
  }
  // the cabins hang under the rim
  const paint = [C.red, C.yellow, C.blue, C.green];
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU, x = Math.cos(a) * R, y = cy + Math.sin(a) * R;
    k.box(0.1, 0.1, 2 * dz + 0.3, C.snow, x, y - 0.05, 0);
    k.box(1.25, 0.5, 1.3, paint[i % 4], x, y - 1.75, 0);
    k.box(1.2, 0.5, 1.25, C.glass, x, y - 1.25, 0);
    k.box(1.35, 0.14, 1.4, paint[i % 4], x, y - 0.75, 0);
    k.box(0.06, 0.65, 0.06, C.snow, x, y - 0.65, 0);
  }
  if (!lite) {
    // the pay hut by the platform
    k.box(1.6, 2.2, 1.6, C.red, -4.3, 0.35, 1.2);
    k.box(1.9, 0.14, 1.9, C.snow, -4.3, 2.55, 1.2);
  }
  const n = lite ? 32 : 64;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    bulb(b, Math.cos(a) * (R + 0.2), cy + Math.sin(a) * (R + 0.2), 0, PARTY[i % PARTY.length], lite ? 0.3 : 0.26);
  }
  // at night the spokes are strips of light and the cabins glow
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, c = ((i + 0.5) / 16) * TAU;
    b.segment([Math.cos(a) * 1.2, cy + Math.sin(a) * 1.2, 0], [Math.cos(a) * R, cy + Math.sin(a) * R, 0], 0.22, 0.18, i % 2 ? GLOW_WARM : WHITE, { ...skin, emit: 0.7 });
    b.box(1.24, 0.52, 1.29, GLOW_WARM, Math.cos(c) * R, cy + Math.sin(c) * R - 1.26, 0, { ...skin, emit: 0.7 });
  }
  b.add(new THREE.CylinderGeometry(0.8, 0.8, 3.5, 10).rotateX(Math.PI / 2), GLOW_RED, { ...skin, y: cy, emit: 0.8 });
}

// ---- the ice rink: a white slab 20 × 12 m, a rail, a hut
function pistaGelo(k, b, prop, { lite }) {
  // 12 m across (x) and 20 m along the prop's front (z): the solid_wd [12, 20] of the data
  k.box(13.4, 0.1 + SKIRT, 21.4, C.deck, 0, -SKIRT, 0);
  k.box(12, 0.08, 20, C.ice, 0, 0.1, 0, { mat: MAT.smooth });
  // the rail: white boards with a blue cap
  for (const [w, d, x, z] of [[0.14, 20.3, -6.07, 0], [0.14, 20.3, 6.07, 0], [12, 0.14, 0, -10.07], [12, 0.14, 0, 10.07]]) {
    k.box(w, 0.95, d, C.snow, x, 0.1, z);
    k.box(w + 0.06, 0.1, d + 0.06, C.iceLine, x, 1.05, z);
  }
  // a hire hut beside the long side: a blue box with a white roof board
  k.box(2.2, 2.4, 3.4, C.blue, -7.7, -SKIRT, 4.3);
  k.box(2.6, 0.14, 3.8, C.snow, -7.7, 1.8, 4.3);
  // four poles; two strings of lights over the ice (8 bulbs, 4 on lite)
  const H = 4.2;
  const posts = [[-6.2, -10.2], [6.2, -10.2], [6.2, 10.2], [-6.2, 10.2]];
  for (const [x, z] of posts) k.cyl(0.07, 0.09, H, 5, C.snow, x, 0, z);
  const per = lite ? 2 : 4;
  string(b, [-6.2, H, -10.2], [-6.2, H, 10.2], per, 0.9, [WHITE, BLUE, WARM], lite ? 0.22 : 0.18);
  string(b, [6.2, H, -10.2], [6.2, H, 10.2], per, 0.9, [WHITE, WARM, BLUE], lite ? 0.22 : 0.18);
}

// ---- the giant Bolo-Rei: a ring cake on a round table, 4 m
function boloReiGigante(k, b, prop, { lite }) {
  const seg = lite ? 10 : 18;
  k.cyl(2.0, 2.0, 0.78 + SKIRT, seg, C.cloth, 0, -SKIRT, 0, { mat: MAT.render });
  k.cyl(2.03, 2.03, 0.12, seg, C.red, 0, 0.6, 0, { open: true, smooth: true });
  k.cyl(1.9, 1.9, 0.05, seg, 'gold', 0, 0.78, 0);
  k.add(new THREE.TorusGeometry(1.32, 0.44, lite ? 6 : 8, seg).rotateX(Math.PI / 2), C.cake, { y: 1.12, sy: 0.72, mat: MAT.smooth });
  // candied fruit and sugar on top
  const n = lite ? 12 : 24;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, r = 1.32 + (i % 3 - 1) * 0.16;
    k.box(0.22, 0.09, 0.14, [C.red, C.green, 0xd9772b, C.sugar][i % 4], Math.cos(a) * r, 1.4, Math.sin(a) * r, { ry: -a + 0.6 });
  }
  // no bulbs: the spec's table gives this kind none
}

export const BUILD = {
  'arvore-natal': arvoreNatal,
  grinalda,
  banca,
  'casa-pai-natal': casaPaiNatal,
  carrossel,
  'roda-gigante': rodaGigante,
  'pista-gelo': pistaGelo,
  'bolo-rei-gigante': boloReiGigante,
};
