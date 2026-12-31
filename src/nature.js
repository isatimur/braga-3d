// Nature from OpenStreetMap (data/nature.json, fetched by
// scripts/fetch-nature.mjs): land cover painted into a mask texture the
// ground shader reads, instanced trees in the woods and parks, and water.
//
// Trees: every instance is a small clump (two or three crowns), so a few
// thousand instances read as woodland. Near the camera they are low-poly
// meshes that sway in the wind and cast shadows; farther out they switch to
// camera-facing billboards. The split is recomputed on the CPU when the
// camera moves, so the far set costs two triangles per clump.
//
// Trees never stand on a street, a building, a landmark or water: those
// are rasterised into an occupancy mask first and every candidate point is
// tested against it.
import * as THREE from 'three';
import { S, METRES_PER_UNIT } from './geo.js';
import { anisotropy } from './aniso.js';
import { FOG_UNIFORMS, WEATHER_UNIFORMS, CLOUD_GLSL, SEASON_GLSL } from './scene.js';
import { createWater } from './water.js';
import { setRingBounds } from './bounds.js';
import { CITY } from './city.js';
import { drawLeavesOnly, leafLayerGeometry, leafSprigTexture, shrinkCrownUnderLeaves } from './leaf-cards.js';

// ------------------------------------------------------------ tuning
const LAND_PX = 0.5; // land-cover mask: pixels per world unit (8 m per pixel)
const TOWN_STREET = { primary: 1, secondary: 1, minor: 1 };
const NEAR = 360; // world units (1.4 km): nearer clumps are meshes, farther billboards
const REPART_MOVE = 18; // re-split after the camera moved this far
const LEAF_MOVE = 2;
const LEAFY_TREES = 260;
const WOOD_KINDS =new Set(['forest', 'park', 'garden']);
// relative tree density per square metre, by land-cover kind
const DENSITY = { forest: 1, scrub: 0.45, park: 0.8, garden: 0.4, orchard: 0.8, grass: 0.03, farmland: 0.008 };
// the wooded sanctuary hills get more of the budget: they are the views
// (cities/<id>.json nature.hills: Braga's Bom Jesus do Monte and Sameiro)
const HILLS = () => CITY.nature?.hills || [];
const HILL_BOOST = 6;

// species: 0 maritime pine, 1 eucalyptus, 2 broadleaf oak, 3 shrub,
// 4 closed woodland canopy, then the Minho broadleaves (5 chestnut,
// 6 plane, 7 poplar, 8 willow / osier) and the understory (9 reed,
// 10 hedgerow, 11 wildflower meadow). The first five keep their indices:
// the streamed tiles in src/tile-worker.js pick from the same tables.
const SPECIES = [
  { h: [14, 22], w: 0.95, tint: 0x334221, trunk: 0x5a4030 },
  { h: [20, 32], w: 0.7, tint: 0x4d5a3a, trunk: 0x8c806c },
  { h: [10, 18], w: 1.05, tint: 0x42592a, trunk: 0x54443a },
  { h: [2.5, 4.5], w: 1.7, tint: 0x4d5a2c, trunk: 0x4a3e30 },
  { h: [15, 24], w: 1.9, tint: 0x384d24, trunk: 0x4f3d30 },
  { h: [12, 20], w: 1.0, tint: 0x3f5c26, trunk: 0x5a4535 },
  { h: [14, 22], w: 1.15, tint: 0x466a2c, trunk: 0x7d7462 },
  { h: [16, 26], w: 0.55, tint: 0x4e6f2c, trunk: 0x9a9480 },
  { h: [8, 15], w: 1.1, tint: 0x5d7f43, trunk: 0x7a6f5a },
  { h: [1.4, 2.4], w: 0.6, tint: 0x7d8a44, trunk: 0x6a7a3a },
  { h: [1.5, 2.2], w: 1.0, tint: 0x3f5c24, trunk: 0x4a3e30 },
  { h: [0.8, 1.6], w: 0.7, tint: 0x6f8f3a, trunk: 0x5a6a34 },
];
// The tree species the land-cover scatter draws from; 9..11 are placed
// by hand (riverbanks, field hedges, meadows) and never enter the leaf
// field or the streamed tiles.
const TREE_SPECIES = 9;
// Seasons (src/seasons.js, WEATHER_UNIFORMS.seasonW), per species:
//   pal:   crown colours, sRGB: spring, summer, autumn A, autumn B, winter
//          (for the deciduous crowns: the bare twig mass);
//   pal:   share of crowns that follow the palette (the rest stay evergreen);
//   bare:  share of crowns that drop their leaves: in winter they shrink to
//          half size and turn twig-grey, so the trunks show;
//   bloom: share of trees that blossom in spring (lime and fruit trees in
//          the avenues, gardens and orchards);
//   phase: signed timing, -1 leads and +1 lags: an early species leafs out
//          and turns before a late one (chestnut early, plane late).
// Eucalyptus and the maritime pine stay green all year.
const SEASON_CROWNS = [
  { pal: [0x3c4d25, 0x334221, 0x34411f, 0x34411f, 0x2d3721], share: 1, bare: 0, bloom: 0, phase: 0 },
  { pal: [0x56653f, 0x4d5a3a, 0x4d5a3a, 0x4b5839, 0x48533b], share: 1, bare: 0, bloom: 0, phase: 0 },
  { pal: [0x587e38, 0x3c5625, 0xa87530, 0x874626, 0x5e5249], share: 1, bare: 1, bloom: 0.6, phase: 0 },
  { pal: [0x607e33, 0x4a5829, 0x7e6a2e, 0x6a4a24, 0x524c36], share: 0.5, bare: 0.5, bloom: 0.4, phase: 0 },
  { pal: [0x52722c, 0x33491f, 0x86682e, 0x684824, 0x4f473b], share: 0.4, bare: 0.4, bloom: 0.12, phase: 0 },
  { pal: [0x6f8f3a, 0x3f5c26, 0xb0802a, 0x94481f, 0x5b4c40], share: 1, bare: 1, bloom: 0.15, phase: -0.55 },
  { pal: [0x6f9440, 0x466a2c, 0xc08a2a, 0x7d5a1e, 0x60544a], share: 1, bare: 1, bloom: 0.1, phase: 0.6 },
  { pal: [0x7aa03c, 0x4e6f2c, 0xd0a52e, 0xa8701f, 0x5e5648], share: 1, bare: 1, bloom: 0.05, phase: -0.35 },
  { pal: [0x8fae55, 0x5d7f43, 0xc4b055, 0x9a8a3a, 0x6d6a4e], share: 1, bare: 1, bloom: 0.05, phase: 0.5 },
  { pal: [0x6f8a3c, 0x7d8a44, 0xb09a4a, 0x9a7f38, 0x7a6f48], share: 1, bare: 0, bloom: 0, phase: 0.2 },
  { pal: [0x5f8434, 0x3f5c24, 0x5a6b2c, 0x4a5a24, 0x46512c], share: 0.6, bare: 0, bloom: 0, phase: 0.1 },
  { pal: [0x7fae3e, 0x9aa83c, 0xb59a3e, 0x9a7a30, 0x6e6238], share: 1, bare: 0, bloom: 0, phase: -0.2 },
];
// Land-cover mixes, species 0..8 (the valley and the riverbanks tilt this
// farther, see the site rules in buildNature). Row sums are 1. Braga keeps
// its eucalyptus-and-pine hills: the forest row stays close to the old one.
const MIX = {
  forest: [0.14, 0.14, 0.08, 0.02, 0.42, 0.08, 0.02, 0.05, 0.05],
  scrub: [0.03, 0.03, 0.14, 0.62, 0, 0.06, 0.03, 0.05, 0.04],
  park: [0.12, 0.03, 0.34, 0.05, 0.1, 0.1, 0.16, 0.05, 0.05],
  garden: [0.1, 0, 0.4, 0.12, 0, 0.12, 0.12, 0.08, 0.06],
  orchard: [0, 0, 0.3, 0.2, 0, 0.5, 0, 0, 0],
  grass: [0.12, 0.06, 0.34, 0, 0, 0.18, 0.1, 0.12, 0.08],
  farmland: [0.05, 0.05, 0.25, 0, 0, 0.25, 0.1, 0.15, 0.15],
};
// Below VALLEY_Y (world height, 0 at the city centre, 1 unit = 4 m) the
// lower slopes get chestnut groves and the warm broadleaves; within
// RIVER_REACH of a water line the osier willows and poplars line the bank.
const VALLEY_Y = 10;
const RIVER_REACH = 9; // world units: 36 m either side of a water line
const CELLS = SPECIES.length; // billboard atlas cells

function lcg(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function pickSpecies(mix, r) {
  let acc = 0;
  for (let i = 0; i < mix.length; i++) {
    acc += mix[i];
    if (r < acc) return i;
  }
  return 2;
}

// Ray-cast point in polygon with holes; rings = [[{x,z}]].
function inRings(x, z, rings) {
  let inside = false;
  for (const poly of rings) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
  }
  return inside;
}

function ringArea(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j].x + poly[i].x) * (poly[j].z - poly[i].z);
  return Math.abs(a) / 2;
}

// ------------------------------------------------------------ geometry
// A crown: an icosahedron squashed to an ellipsoid, normals pointing out
// from its centre (soft, rounded shading), jittered so no two look alike.
// 20 faces: with 80 a wooded hillside draws 1.2 million triangles more for a
// slightly rounder outline; the leaf pattern in the shader does more.
function crown(geos, cx, cy, cz, rx, ry, seed, color) {
  const g = new THREE.IcosahedronGeometry(1, 0); // already non-indexed
  const r = lcg(seed);
  const p = g.attributes.position;
  const n = new Float32Array(p.count * 3);
  const c = new Float32Array(p.count * 3);
  const k = new Float32Array(p.count);
  // crown centre (unit clump space) and a per-crown random: the winter
  // shrink and the per-crown autumn colour read them
  const ctr = new Float32Array(p.count * 4);
  const cr = r();
  (geos.crowns ??= []).push({ cx, cy, cz, rx, ry, hue: cr });
  for (let i = 0; i < p.count; i++) ctr.set([cx, cy, cz, cr], i * 4);
  // jitter the shared corners consistently: key by rounded position
  const jit = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    if (!jit.has(key)) jit.set(key, 0.82 + r() * 0.36);
    const j = jit.get(key);
    p.setXYZ(i, cx + x * rx * j, cy + y * ry * j, cz + z * rx * j);
    const l = Math.hypot(x, y * 0.8, z) || 1;
    n[i * 3] = x / l;
    n[i * 3 + 1] = (y * 0.8) / l + 0.25;
    n[i * 3 + 2] = z / l;
    const shade = 0.62 + 0.48 * (y * 0.5 + 0.5); // darker underneath
    c[i * 3] = color.r * shade;
    c[i * 3 + 1] = color.g * shade;
    c[i * 3 + 2] = color.b * shade;
    k[i] = 1;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aCrown', new THREE.BufferAttribute(k, 1));
  g.setAttribute('aCenter', new THREE.BufferAttribute(ctr, 4));
  geos.push(g);
}

// A conifer tier: an open cone, normals biased outward and up so the rings
// shade like needles rather than a smooth lampshade. Same attribute set as a
// crown so the season palette, the wind sway and the merge all apply. Here it
// also builds the reed blades and the meadow grass.
function cone(geos, cx, cy, cz, r, h, color, seed, seg = 8) {
  const cg = new THREE.ConeGeometry(r, h, seg, 1, true);
  const g = cg.index ? cg.toNonIndexed() : cg;
  g.translate(cx, cy, cz);
  const rnd = lcg(seed);
  const p = g.attributes.position;
  const n = new Float32Array(p.count * 3);
  const c = new Float32Array(p.count * 3);
  const k = new Float32Array(p.count);
  const ctr = new Float32Array(p.count * 4);
  const cr = rnd();
  const y0 = cy - h / 2;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - cx;
    const y = p.getY(i);
    const z = p.getZ(i) - cz;
    const up = (y - y0) / h; // 0 base .. 1 tip
    const l = Math.hypot(x, z) || 1;
    n[i * 3] = (x / l) * 0.75;
    n[i * 3 + 1] = 0.55 + 0.25 * up;
    n[i * 3 + 2] = (z / l) * 0.75;
    const shade = 0.6 + 0.5 * up; // darker at the skirt, lighter at the tip
    c[i * 3] = color.r * shade;
    c[i * 3 + 1] = color.g * shade;
    c[i * 3 + 2] = color.b * shade;
    k[i] = 1;
    ctr.set([cx, cy, cz, cr], i * 4);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aCrown', new THREE.BufferAttribute(k, 1));
  g.setAttribute('aCenter', new THREE.BufferAttribute(ctr, 4));
  geos.push(g);
}

// A wildflower head: a tiny baked-colour blob that keeps its own hue against
// the season (aCenter.w < 0: no tint, no winter shrink), for the meadows.
function flower(geos, cx, cy, cz, r, hex, seed) {
  const ico = new THREE.IcosahedronGeometry(r, 0); // polyhedra are already non-indexed
  const g = ico.index ? ico.toNonIndexed() : ico;
  g.translate(cx, cy, cz);
  const rnd = lcg(seed);
  const p = g.attributes.position;
  const n = new Float32Array(p.count * 3);
  const c = new Float32Array(p.count * 3);
  const col = new THREE.Color(hex);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - cx;
    const y = p.getY(i) - cy;
    const z = p.getZ(i) - cz;
    const l = Math.hypot(x, y, z) || 1;
    n[i * 3] = x / l;
    n[i * 3 + 1] = y / l;
    n[i * 3 + 2] = z / l;
    const shade = 0.8 + rnd() * 0.35;
    c[i * 3] = col.r * shade;
    c[i * 3 + 1] = col.g * shade;
    c[i * 3 + 2] = col.b * shade;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aCrown', new THREE.BufferAttribute(new Float32Array(p.count), 1));
  const ctr = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) ctr.set([cx, cy, cz, -1], i * 4);
  g.setAttribute('aCenter', new THREE.BufferAttribute(ctr, 4));
  geos.push(g);
}

// Trunks reach 0.25 (a quarter of the clump height) below the base, so on a
// hillside the downhill trunks of a clump still meet the ground.
const TRUNK_FOOT = 0.25;
function trunk(geos, x, z, h, r, color) {
  (geos.trunks ??= []).push({ x, z, height: h, radius: r });
  const g = new THREE.CylinderGeometry(r * 0.7, r, h + TRUNK_FOOT, 4, 1, true).toNonIndexed();
  g.translate(x, (h - TRUNK_FOOT) / 2, z);
  const count = g.attributes.position.count;
  const c = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    c[i * 3] = color.r;
    c[i * 3 + 1] = color.g;
    c[i * 3 + 2] = color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aCrown', new THREE.BufferAttribute(new Float32Array(count), 1));
  // w < 0: a trunk, never shrinks
  const ctr = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) ctr.set([x, 0, z, -1], i * 4);
  g.setAttribute('aCenter', new THREE.BufferAttribute(ctr, 4));
  geos.push(g);
}

function merge(geos) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['aCrown', 1], ['aCenter', 4]]) {
    const arr = new Float32Array(n * size);
    let o = 0;
    for (const g of geos) {
      arr.set(g.attributes[name].array, o);
      o += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  for (const g of geos) g.dispose();
  out.computeBoundingSphere();
  return out;
}

// Unit clumps: height 1 (the tallest crown top), footprint about the
// species width ratio. White crown colour; the instance tint colours it.
function clumpGeometry(species) {
  const geos = [];
  const white = new THREE.Color(1, 1, 1);
  const bark = new THREE.Color(SPECIES[species].trunk);
  const r = lcg(101 + species * 17);
  if (species === 0) {
    // maritime pine: tall bare trunks, umbrella crowns at the top
    const spots = [[0, 0, 1], [0.26, 0.14, 0.84], [-0.18, -0.24, 0.9], [0.06, -0.34, 0.8]];
    for (const [x, z, h] of spots) {
      trunk(geos, x, z, h * 0.8, 0.022, bark);
      crown(geos, x, h * 0.86, z, 0.2, 0.11, r() * 1e6, white);
    }
  } else if (species === 1) {
    // eucalyptus: slender trunks, tall loose crowns
    const spots = [[0, 0, 1], [0.2, 0.12, 0.82], [-0.14, -0.18, 0.9], [0.1, -0.3, 0.76]];
    for (const [x, z, h] of spots) {
      trunk(geos, x, z, h * 0.5, 0.016, bark);
      crown(geos, x, h * 0.72, z, 0.13, 0.28, r() * 1e6, white);
    }
  } else if (species === 2) {
    // broadleaf: short trunk, one broad crown and two smaller lobes
    trunk(geos, 0, 0, 0.42, 0.035, bark);
    crown(geos, 0, 0.62, 0, 0.42, 0.36, r() * 1e6, white);
    crown(geos, 0.3, 0.5, 0.18, 0.26, 0.24, r() * 1e6, white);
    crown(geos, -0.24, 0.48, -0.2, 0.24, 0.22, r() * 1e6, white);
  } else if (species === 3) {
    // shrubs: three low blobs
    crown(geos, 0, 0.45, 0, 0.5, 0.45, r() * 1e6, white);
    crown(geos, 0.55, 0.32, 0.2, 0.36, 0.32, r() * 1e6, white);
    crown(geos, -0.3, 0.3, -0.45, 0.34, 0.3, r() * 1e6, white);
  } else if (species === 4) {
    // closed canopy: seven crowns of mixed height on a disc; the trunks
    // are hidden under it, two short ones show at the edge
    const spots = [[0, 0, 1], [0.52, 0.18, 0.86], [-0.46, 0.3, 0.92], [0.12, 0.6, 0.8], [-0.2, -0.52, 0.9], [0.5, -0.4, 0.84], [-0.62, -0.18, 0.78]];
    spots.forEach(([x, z, h], i) => {
      if (i === 1 || i === 6) trunk(geos, x, z, h * 0.6, 0.024, bark);
      const wide = i % 3 === 0;
      crown(geos, x, h * (wide ? 0.74 : 0.7), z, wide ? 0.34 : 0.3, wide ? 0.26 : 0.3, r() * 1e6, white);
    });
  } else if (species === 5) {
    // chestnut: a tall, slightly upright lobed crown on a broad trunk
    trunk(geos, 0, 0, 0.5, 0.03, bark);
    crown(geos, 0, 0.58, 0, 0.40, 0.32, r() * 1e6, white);
    crown(geos, 0.15, 0.76, 0.08, 0.26, 0.2, r() * 1e6, white);
    crown(geos, -0.19, 0.56, -0.13, 0.25, 0.2, r() * 1e6, white);
    crown(geos, 0.0, 0.9, -0.03, 0.15, 0.13, r() * 1e6, white);
  } else if (species === 6) {
    // plane: broad, spreading, four wide lobes over a mottled trunk
    trunk(geos, 0, 0, 0.42, 0.04, bark);
    crown(geos, 0, 0.54, 0, 0.5, 0.3, r() * 1e6, white);
    crown(geos, 0.27, 0.66, 0.1, 0.3, 0.21, r() * 1e6, white);
    crown(geos, -0.3, 0.6, -0.12, 0.3, 0.21, r() * 1e6, white);
    crown(geos, 0, 0.82, 0, 0.23, 0.17, r() * 1e6, white);
  } else if (species === 7) {
    // poplar: a fastigiate column of small, stacked crowns
    trunk(geos, 0, 0, 0.55, 0.022, bark);
    crown(geos, 0, 0.5, 0, 0.22, 0.33, r() * 1e6, white);
    crown(geos, 0.05, 0.72, 0.03, 0.19, 0.27, r() * 1e6, white);
    crown(geos, -0.04, 0.9, -0.02, 0.14, 0.19, r() * 1e6, white);
    crown(geos, 0.02, 0.99, 0, 0.08, 0.12, r() * 1e6, white);
  } else if (species === 8) {
    // osier willow: a rounded crown with lower, drooping side lobes
    trunk(geos, 0, 0, 0.4, 0.038, bark);
    crown(geos, 0, 0.52, 0, 0.46, 0.34, r() * 1e6, white);
    crown(geos, 0.3, 0.38, 0.14, 0.26, 0.28, r() * 1e6, white);
    crown(geos, -0.3, 0.4, -0.1, 0.26, 0.28, r() * 1e6, white);
    crown(geos, 0.05, 0.76, 0.02, 0.2, 0.17, r() * 1e6, white);
  } else if (species === 9) {
    // reed: a tight tuft of thin blades, tallest down the middle
    const spots = [[0, 0], [0.1, 0.06], [-0.09, 0.05], [0.04, -0.1], [-0.06, -0.08]];
    spots.forEach(([x, z], i) => cone(geos, x, 0.48 - i * 0.03, z, 0.035, 0.94 - i * 0.07, white, r() * 1e6, 4));
  } else if (species === 10) {
    // hedgerow: a low, dense, clipped run of lobes
    crown(geos, 0, 0.27, 0, 0.5, 0.32, r() * 1e6, white);
    crown(geos, 0.32, 0.25, 0.05, 0.32, 0.26, r() * 1e6, white);
    crown(geos, -0.34, 0.23, -0.04, 0.32, 0.26, r() * 1e6, white);
    crown(geos, 0.05, 0.3, 0.2, 0.26, 0.22, r() * 1e6, white);
  } else {
    // wildflower meadow: tall grass blades with a scatter of flower heads
    const blades = [[0, 0], [0.12, 0.05], [-0.1, 0.07], [0.05, -0.11], [-0.06, -0.08], [0.16, -0.02], [-0.16, 0]];
    blades.forEach(([x, z], i) => cone(geos, x, 0.44, z, 0.028, 0.88 - (i % 3) * 0.1, white, r() * 1e6, 4));
    flower(geos, 0.14, 0.84, 0.04, 0.035, 0xe8c33a, r() * 1e6);
    flower(geos, -0.12, 0.9, -0.06, 0.03, 0xeae7d0, r() * 1e6);
    flower(geos, 0.02, 0.78, 0.12, 0.028, 0xd98a9a, r() * 1e6);
  }
  const { crowns = [], trunks = [] } = geos;
  const clump = merge(geos);
  clump.userData.leaves = crowns.length ? { crowns, trunks, bark, seed: 401 + species } : null;
  return clump;
}

// Billboard atlas: four cells (one per species), grey shading with alpha;
// the instance tint colours it in the shader.
function billboardAtlas() {
  const W = 128;
  const H = 128;
  const cv = document.createElement('canvas');
  cv.width = W * CELLS;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const r = lcg(9);
  const blob = (x, y, rx, ry) => {
    const g = ctx.createRadialGradient(x - rx * 0.35, y - ry * 0.45, rx * 0.1, x, y, Math.max(rx, ry));
    g.addColorStop(0, 'rgb(255,255,255)');
    g.addColorStop(0.7, 'rgb(170,170,170)');
    g.addColorStop(1, 'rgb(105,105,105)');
    ctx.fillStyle = g;
    ctx.beginPath();
    // lumpy outline
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = 0.86 + r() * 0.2;
      const px = x + Math.cos(a) * rx * k;
      const py = y + Math.sin(a) * ry * k;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.fill();
  };
  const stem = (x, y0, y1, w, shade) => {
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x - w / 2, y1, w, y0 - y1);
  };
  const cell = (i, draw) => {
    ctx.save();
    ctx.translate(i * W, 0);
    draw();
    ctx.restore();
  };
  // y grows downward: the ground line is at H
  cell(0, () => {
    for (const [x, h] of [[64, 1], [92, 0.84], [42, 0.9]]) {
      stem(x, H, H - H * h * 0.82, 3, 120);
      blob(x, H - H * h * 0.86, 22, 11);
    }
  });
  cell(1, () => {
    for (const [x, h] of [[64, 1], [86, 0.82], [46, 0.9]]) {
      stem(x, H, H - H * h * 0.6, 2, 200);
      blob(x, H - H * h * 0.7, 13, 24);
      blob(x + 3, H - H * h * 0.88, 10, 13);
    }
  });
  cell(2, () => {
    stem(64, H, H - 50, 5, 110);
    blob(64, H - 78, 46, 40);
    blob(92, H - 62, 26, 26);
  });
  cell(3, () => {
    blob(64, H - 34, 34, 30);
    blob(98, H - 24, 22, 20);
    blob(40, H - 22, 22, 19);
  });
  cell(4, () => {
    // a canopy patch seen from the side: a lumpy band of crowns
    for (const [x, h, rx] of [[18, 0.72, 18], [40, 0.86, 20], [64, 1, 22], [88, 0.84, 20], [110, 0.74, 17]]) {
      stem(x, H, H - H * h * 0.5, 3, 105);
      blob(x, H - H * h * 0.68, rx, H * h * 0.3);
    }
  });
  cell(5, () => {
    // chestnut: a tall, slightly pointed lobed crown
    stem(64, H, H - 52, 5, 110);
    blob(64, H - 82, 38, 34);
    blob(60, H - 108, 24, 20);
    blob(84, H - 66, 24, 24);
    blob(44, H - 64, 22, 22);
  });
  cell(6, () => {
    // plane: a broad, spreading crown of wide lobes
    stem(64, H, H - 42, 6, 115);
    blob(64, H - 70, 48, 30);
    blob(40, H - 56, 26, 24);
    blob(90, H - 58, 26, 24);
    blob(64, H - 100, 24, 18);
  });
  cell(7, () => {
    // poplar: a fastigiate column
    stem(64, H, H - 60, 4, 150);
    blob(64, H - 58, 17, 40);
    blob(64, H - 96, 14, 30);
    blob(64, H - 122, 10, 20);
  });
  cell(8, () => {
    // osier willow: rounded with lower drooping lobes
    stem(64, H, H - 46, 6, 120);
    blob(64, H - 74, 44, 34);
    blob(38, H - 54, 24, 26);
    blob(90, H - 56, 24, 26);
    blob(64, H - 104, 22, 17);
  });
  cell(9, () => {
    // reed: thin blades with a seed head
    for (const [x, h] of [[52, 0.82], [64, 1], [76, 0.88], [58, 0.9], [70, 0.86]]) {
      ctx.fillStyle = 'rgb(150,150,150)';
      ctx.fillRect(x - 1, H - H * h, 2, H * h);
      ctx.fillStyle = 'rgb(200,200,200)';
      ctx.fillRect(x - 2, H - H * h - 8, 4, 9);
    }
  });
  cell(10, () => {
    // hedgerow: a low, wide clipped band
    blob(40, H - 22, 30, 22);
    blob(64, H - 26, 30, 24);
    blob(88, H - 22, 30, 22);
    blob(112, H - 20, 22, 20);
  });
  cell(11, () => {
    // meadow: a low tuft with pale flower specks
    for (const [x, h] of [[48, 0.5], [64, 0.62], [80, 0.55], [56, 0.58], [72, 0.52]]) {
      ctx.fillStyle = 'rgb(140,140,140)';
      ctx.fillRect(x - 1, H - H * h, 2, H * h);
    }
    ctx.fillStyle = 'rgb(235,235,235)';
    for (const [x, y] of [[48, 0.5], [64, 0.62], [80, 0.55]]) {
      ctx.beginPath();
      ctx.arc(x, H - H * y - 4, 4, 0, 6.283);
      ctx.fill();
    }
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = anisotropy(4);
  return tex;
}

// River and stream centrelines as world segments, bucketed by a grid so the
// scatter can ask "how far to the water" in constant-ish time. The bank
// band around these picks the osier and the reeds.
function waterSegments(data, project) {
  const segs = [];
  for (const l of data.lines || []) {
    if (l.k !== 'river' && l.k !== 'stream') continue;
    const w = ((l.w || 3) + 2) * S;
    for (let i = 1; i < l.p.length; i++) {
      const a = project(l.p[i - 1][0], l.p[i - 1][1]);
      const b = project(l.p[i][0], l.p[i][1]);
      segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, w });
    }
  }
  return segs;
}

// The drawn ribbon of each river and stream reach as a four-point outline
// (src/water.js draws it with the same half width). Each outline runs half a
// width past its ends, so two reaches leave no dry wedge at a bend.
function lineRings(data, project) {
  const rings = [];
  for (const l of data.lines || []) {
    if (!Array.isArray(l.p) || l.p.length < 2) continue;
    const half = ((l.w || 3) * S) / 2;
    for (let i = 1; i < l.p.length; i++) {
      const a = project(l.p[i - 1][0], l.p[i - 1][1]);
      const b = project(l.p[i][0], l.p[i][1]);
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      if (L < 1e-6) continue;
      const ux = ((b.x - a.x) / L) * half;
      const uz = ((b.z - a.z) / L) * half;
      rings.push([
        { x: a.x - ux + uz, z: a.z - uz - ux },
        { x: b.x + ux + uz, z: b.z + uz - ux },
        { x: b.x + ux - uz, z: b.z + uz + ux },
        { x: a.x - ux - uz, z: a.z - uz + ux },
      ]);
    }
  }
  return rings;
}

function segmentIndex(segs, cell = 32) {
  const map = new Map();
  const key = (i, j) => (i * 73856093) ^ (j * 19349663);
  const put = (i, j, s) => {
    const k = key(i, j);
    const a = map.get(k);
    if (a) a.push(s);
    else map.set(k, [s]);
  };
  for (const s of segs) {
    const x0 = Math.floor(Math.min(s.ax, s.bx) / cell);
    const x1 = Math.floor(Math.max(s.ax, s.bx) / cell);
    const z0 = Math.floor(Math.min(s.az, s.bz) / cell);
    const z1 = Math.floor(Math.max(s.az, s.bz) / cell);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) put(i, j, s);
  }
  return { map, cell, key };
}

function waterDist(index, x, z, reach) {
  const { map, cell, key } = index;
  const ci = Math.floor(x / cell);
  const cj = Math.floor(z / cell);
  let best = reach;
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const a = map.get(key(ci + di, cj + dj));
      if (!a) continue;
      for (const s of a) {
        const vx = s.bx - s.ax;
        const vz = s.bz - s.az;
        const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / (vx * vx + vz * vz || 1)));
        const d = Math.hypot(x - (s.ax + vx * t), z - (s.az + vz * t));
        if (d < best) best = d;
      }
    }
  }
  return best;
}

// ------------------------------------------------------------ build
// opts: { data, project, heightAt, rect: {x0,zN,x1,zS}, roads, buildings,
//         avoid: { outlines: [[{x,z}]], plans: [{cx,cz,ux,uz,hu,hv}], boxes: [Box3] },
//         budget, mobile }
// Tree kinds for the streamed tiles (src/tile-worker.js scatters their
// trees with the same heights, mixes and densities).
export const TREE_TABLES = { heights: SPECIES.map((s) => s.h), mix: MIX, density: DENSITY };

const snapDown = (value, from) => from + Math.floor((value - from) * LAND_PX) / LAND_PX;
const cutTo = (rect, { x, z, r }) => ({
  x0: Math.max(rect.x0, snapDown(x - r, rect.x0)),
  x1: Math.min(rect.x1, x + r),
  zN: Math.max(rect.zN, snapDown(z - r, rect.zN)),
  zS: Math.min(rect.zS, z + r),
});

export function* buildLand({ data, project, rect: whole, around = null }) {
  let rect = whole;
  if (data.bbox) {
    const sw = project(data.bbox.s, data.bbox.w);
    const ne = project(data.bbox.n, data.bbox.e);
    rect = { x0: Math.max(rect.x0, sw.x), x1: Math.min(rect.x1, ne.x), zN: Math.max(rect.zN, ne.z), zS: Math.min(rect.zS, sw.z) };
  }
  if (around) rect = cutTo(rect, around);
  const notWater = new Set(CITY.not_water || []);
  const areas = [];
  for (const a of data.areas) {
    if (!Array.isArray(a.r) || !a.r.length) continue;
    if (a.k === 'water' && notWater.has(a.id)) continue;
    const rings = a.r.map((ring) => ring.map((q) => project(q[0], q[1]))).filter((r) => r.length >= 3);
    if (!rings.length) continue;
    const area = Math.max(0, ringArea(rings[0]) - rings.slice(1).reduce((s, r) => s + ringArea(r), 0));
    areas.push({ k: a.k, id: a.id, rings, area });
  }
  const lw = Math.ceil((rect.x1 - rect.x0) * LAND_PX);
  const lh = Math.ceil((rect.zS - rect.zN) * LAND_PX);
  const layer = () => {
    const cv = document.createElement('canvas');
    cv.width = lw;
    cv.height = lh;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.setTransform(LAND_PX, 0, 0, LAND_PX, -rect.x0 * LAND_PX, -rect.zN * LAND_PX);
    return { cv, ctx };
  };
  const path = (ctx, rings) => {
    ctx.beginPath();
    for (const ring of rings) {
      ring.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
      ctx.closePath();
    }
  };
  const fillKinds = (ctx, kinds) => {
    for (const a of areas) {
      const v = kinds[a.k];
      if (v == null) continue;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      path(ctx, a.rings);
      ctx.fill('evenodd');
    }
  };
  const pixels = (L) => L.ctx.getImageData(0, 0, lw, lh).data;
  const Lf = layer();
  fillKinds(Lf.ctx, { scrub: 150, forest: 255 });
  yield;
  const Lg = layer();
  fillKinds(Lg.ctx, { grass: 200, park: 225, garden: 235 });
  yield;
  const Lb = layer();
  fillKinds(Lb.ctx, { orchard: 85, vineyard: 170, farmland: 255 });
  yield;
  const Lw = layer();
  fillKinds(Lw.ctx, { water: 255 });
  Lw.ctx.strokeStyle = '#fff';
  Lw.ctx.lineCap = 'round';
  for (const l of data.lines || []) {
    if (!Array.isArray(l.p) || l.p.length < 2) continue;
    Lw.ctx.lineWidth = Math.max((l.w || 4) * S, 1.5 / LAND_PX);
    Lw.ctx.beginPath();
    l.p.forEach((q, i) => {
      const p = project(q[0], q[1]);
      if (i) Lw.ctx.lineTo(p.x, p.z);
      else Lw.ctx.moveTo(p.x, p.z);
    });
    Lw.ctx.stroke();
  }
  yield;
  const f = pixels(Lf);
  yield;
  const g = pixels(Lg);
  yield;
  const b = pixels(Lb);
  yield;
  const wtr = pixels(Lw);
  yield;
  const open = new Uint8Array(lw * lh);
  for (let i = 0; i < open.length; i++) open[i] = f[i * 4] > 40 || g[i * 4] > 40 || b[i * 4] > 40 || wtr[i * 4] > 40 ? 255 : 0;
  yield;
  const openSoft = blur(open, lw, lh, 1, 1);
  const openAt = (x, z) => {
    const c = Math.floor((x - rect.x0) * LAND_PX);
    const r = Math.floor((z - rect.zN) * LAND_PX);
    if (c < 0 || r < 0 || c >= lw || r >= lh) return true;
    return openSoft[r * lw + c] > 20;
  };
  return { rect, areas, lw, lh, layer, path, pixels, f, g, b, openAt };
}

export function* buildNature(opts) {
  const { data, project, heightAt } = opts;
  const group = new THREE.Group();
  group.name = 'nature';
  const stats = { areas: 0, trees: 0, near: 0, far: 0, water: 0, rejected: 0, landPx: '', stream: 0 };
  const leafShare = opts.mobile ? 0.12 : 0.2;
  const leafReach = { value: NEAR * leafShare };
  const uniforms = {
    uTime: { value: 0 },
    uSunView: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 1, 1) },
    uLeafReach: leafReach,
  };
  if (!data || !Array.isArray(data.areas)) return { group, stats, landcover: null, update() {}, uniforms, setStreamTrees() {} };
  const { rect, areas, lw, lh, layer, path, pixels: rd, f, g, b, openAt } = yield* buildLand(opts);
  stats.areas = areas.length;
  // room for the streamed trees of the tiles around the core
  const STREAM = opts.streamCap ?? (opts.mobile ? 2500 : 8000);
  const PLACE_TREES = opts.mobile ? 300 : 1200;

  const W = rect.x1 - rect.x0;
  const D = rect.zS - rect.zN;

  // ---- land-cover mask (R forest, G green, B fields, A built-up)
  stats.landPx = `${lw}x${lh}`;
  const Lu = layer();
  if (opts.buildings?.length) {
    Lu.ctx.fillStyle = '#fff';
    Lu.ctx.strokeStyle = '#fff';
    Lu.ctx.lineWidth = 3 / LAND_PX;
    for (const poly of opts.buildings) {
      yield;
      path(Lu.ctx, [poly]);
      Lu.ctx.fill();
      Lu.ctx.stroke();
    }
  }
  const px = lw * lh;
  const mask = new Uint8Array(px * 4);
  const built = rd(Lu);
  yield;
  const u = blur(built, lw, lh, 3);
  yield;
  // The town's open ground: a square, a yard or a gap between two streets is
  // paved or bare, not meadow. Houses and streets, closed over gaps up to
  // about 50 m, and only where the houses stand dense (a village road in the
  // fields keeps its grass verge).
  if (opts.roads?.features?.length) {
    Lu.ctx.lineCap = 'round';
    Lu.ctx.lineJoin = 'round';
    Lu.ctx.lineWidth = 3 / LAND_PX;
    for (const feat of opts.roads.features) {
      yield;
      if (!TOWN_STREET[feat.kind] || !Array.isArray(feat.pts) || feat.pts.length < 2) continue;
      Lu.ctx.beginPath();
      feat.pts.forEach((q, i) => {
        const p = project(q[0], q[1]);
        if (i) Lu.ctx.lineTo(p.x, p.z);
        else Lu.ctx.moveTo(p.x, p.z);
      });
      Lu.ctx.stroke();
    }
  }
  const fabric = rd(Lu);
  yield;
  const grown = blur(fabric, lw, lh, 3);
  for (let i = 0; i < px; i++) grown[i] = grown[i] > 10 ? 255 : 0;
  yield;
  const closed = blur(grown, lw, lh, 3, 1);
  for (let i = 0; i < px; i++) closed[i] = closed[i] > 250 ? 255 : 0;
  yield;
  const soft = blur(closed, lw, lh, 1, 1);
  yield;
  const dense = blur(built, lw, lh, 12);
  yield;
  for (let i = 0; i < px; i++) {
    mask[i * 4] = f[i * 4];
    mask[i * 4 + 1] = g[i * 4];
    mask[i * 4 + 2] = b[i * 4];
    const town = soft[i] * Math.min(1, Math.max(0, (dense[i] - 30) / 30));
    mask[i * 4 + 3] = Math.min(255, Math.max(u[i] * 1.6, town));
  }
  // canvas rows run north to south, as do world z; no flip needed
  const landcover = new THREE.DataTexture(mask, lw, lh, THREE.RGBAFormat);
  landcover.flipY = false;
  landcover.magFilter = THREE.LinearFilter;
  landcover.minFilter = THREE.LinearMipmapLinearFilter;
  landcover.generateMipmaps = true;
  landcover.anisotropy = anisotropy(4); // read across the whole ground at grazing angles
  landcover.colorSpace = THREE.NoColorSpace;
  landcover.needsUpdate = true;
  // uv = (world - rect origin) / size: rows from zN downward
  const landRect = { x0: rect.x0, z0: rect.zN, w: lw / LAND_PX, d: lh / LAND_PX };

  // ---- occupancy: where no tree may stand (1 px per world unit)
  const OCC = opts.mobile ? 0.5 : 1;
  const ow = Math.ceil(W * OCC);
  const oh = Math.ceil(D * OCC);
  const occCv = document.createElement('canvas');
  occCv.width = ow;
  occCv.height = oh;
  const oc = occCv.getContext('2d', { willReadFrequently: true });
  oc.setTransform(OCC, 0, 0, OCC, -rect.x0 * OCC, -rect.zN * OCC);
  oc.fillStyle = '#fff';
  oc.strokeStyle = '#fff';
  oc.lineCap = 'round';
  oc.lineJoin = 'round';
  // streets at their real width plus a verge
  const ROAD_M = { primary: 8 + 8, secondary: 5 + 6, minor: 3 + 5, rail: 3 + 6, water: 10 };
  for (const feat of opts.roads?.features || []) {
    yield;
    const wM = ROAD_M[feat.kind];
    if (!wM || !Array.isArray(feat.pts) || feat.pts.length < 2) continue;
    oc.lineWidth = wM * S;
    oc.beginPath();
    feat.pts.forEach((q, i) => {
      const p = project(q[0], q[1]);
      if (i) oc.lineTo(p.x, p.z);
      else oc.moveTo(p.x, p.z);
    });
    oc.stroke();
  }
  oc.lineWidth = 2;
  for (const poly of opts.buildings || []) {
    yield;
    path(oc, [poly]);
    oc.fill();
    oc.stroke();
  }
  // landmarks: their OSM outlines, fitted plans and model boxes, with a margin
  oc.lineWidth = 6;
  for (const poly of opts.avoid?.outlines || []) {
    path(oc, [poly]);
    oc.fill();
    oc.stroke();
  }
  for (const r of opts.avoid?.plans || []) {
    const hu = r.hu + 3;
    const hv = r.hv + 3;
    const corners = [[hu, hv], [-hu, hv], [-hu, -hv], [hu, -hv]].map(([a, c]) => ({ x: r.cx + a * r.ux - c * r.uz, z: r.cz + a * r.uz + c * r.ux }));
    path(oc, [corners]);
    oc.fill();
  }
  for (const bx of opts.avoid?.boxes || []) oc.fillRect(bx.min.x - 3, bx.min.z - 3, bx.max.x - bx.min.x + 6, bx.max.z - bx.min.z + 6);
  for (const a of areas) {
    if (a.k !== 'water') continue;
    path(oc, a.rings);
    oc.fill('evenodd');
  }
  for (const l of data.lines || []) {
    oc.lineWidth = ((l.w || 3) + 6) * S;
    oc.beginPath();
    l.p.forEach((q, i) => {
      const p = project(q[0], q[1]);
      if (i) oc.lineTo(p.x, p.z);
      else oc.moveTo(p.x, p.z);
    });
    oc.stroke();
  }
  const occ = oc.getImageData(0, 0, ow, oh).data;
  const blocked = (x, z) => {
    const i = Math.floor((x - rect.x0) * OCC);
    const j = Math.floor((z - rect.zN) * OCC);
    if (i < 0 || j < 0 || i >= ow || j >= oh) return true;
    return occ[(j * ow + i) * 4] > 40;
  };

  // ---- water lines, for the site rules and the riverbank scatter
  const segs = waterSegments(data, project);
  const waterGrid = segmentIndex(segs);
  const inRect = (x, z) => x >= rect.x0 && x <= rect.x1 && z >= rect.zN && z <= rect.zS;

  // ---- scatter
  const hills = HILLS().map((h) => ({ ...project(h.lat, h.lon), r: h.r * S }));
  const boostAt = (x, z) => {
    let k = 1;
    for (const h of hills) {
      const d = Math.hypot(x - h.x, z - h.z);
      if (d < h.r) k = Math.max(k, 1 + (HILL_BOOST - 1) * (1 - d / h.r));
    }
    return k;
  };
  const cands = areas.filter((a) => DENSITY[a.k] > 0 && a.area > 4);
  let weightSum = 0;
  for (const a of cands) {
    let cx = 0;
    let cz = 0;
    for (const p of a.rings[0]) {
      cx += p.x;
      cz += p.z;
    }
    cx /= a.rings[0].length;
    cz /= a.rings[0].length;
    a.weight = a.area * DENSITY[a.k] * boostAt(cx, cz);
    weightSum += a.weight;
  }
  const budget = opts.budget ?? 5000;
  const rnd = lcg(20260928);
  const trees = []; // { x, y, z, h, rot, s, tint }
  const tint = new THREE.Color();
  const samples = { 8: [], 9: [], 10: [], 11: [] };
  const seen = { 8: 0, 9: 0, 10: 0, 11: 0 };
  const addRecord = (s, x, z, hW, gy, o = {}) => {
    tint.set(SPECIES[s].tint).multiplyScalar(0.8 + rnd() * 0.4);
    tint.offsetHSL((rnd() - 0.5) * 0.03, 0, 0);
    if (samples[s] && seen[s]++ % 8 === 0 && samples[s].length < 8) samples[s].push([Math.round(x), Math.round(z)]);
    trees.push({
      x,
      // sink the base a little: the trunk foot stays in the ground on a slope
      y: gy - Math.min(0.35, hW * 0.12),
      z,
      h: hW,
      s,
      rot: o.rot ?? rnd() * Math.PI * 2,
      tint: [tint.r, tint.g, tint.b],
      phase: rnd() * 6.283,
      wx: o.wx ?? 0.84 + rnd() * 0.32,
      wz: o.wz ?? 0.84 + rnd() * 0.32,
      wy: o.wy ?? 0.92 + rnd() * 0.16,
    });
  };
  for (const a of cands) {
    yield;
    const want = (budget * a.weight) / weightSum;
    let n = Math.floor(want) + (rnd() < want % 1 ? 1 : 0);
    if (!n) continue;
    const xs = a.rings[0].map((p) => p.x);
    const zs = a.rings[0].map((p) => p.z);
    const bx0 = Math.min(...xs);
    const bx1 = Math.max(...xs);
    const bz0 = Math.min(...zs);
    const bz1 = Math.max(...zs);
    // dart throwing with a minimum spacing: an even, natural scatter
    const minD = Math.sqrt(a.area / n) * 0.62;
    const cell = minD / Math.SQRT2;
    const grid = new Map();
    const key = (i, j) => i * 73856093 ^ j * 19349663;
    const mix = MIX[a.k];
    let tries = n * 14;
    while (n > 0 && tries-- > 0) {
      const x = bx0 + rnd() * (bx1 - bx0);
      const z = bz0 + rnd() * (bz1 - bz0);
      if (!inRings(x, z, a.rings)) continue;
      const gi = Math.floor(x / cell);
      const gj = Math.floor(z / cell);
      let close = false;
      for (let di = -2; di <= 2 && !close; di++) {
        for (let dj = -2; dj <= 2 && !close; dj++) {
          const q = grid.get(key(gi + di, gj + dj));
          if (q && Math.hypot(q.x - x, q.z - z) < minD) close = true;
        }
      }
      if (close) continue;
      let s = pickSpecies(mix, rnd());
      const gy = heightAt(x, z);
      if (waterDist(waterGrid, x, z, RIVER_REACH) < RIVER_REACH) {
        // the wet bank: osier willow and poplar take over from the oak
        if (s === 2 || s === 5 || s === 6) s = rnd() < 0.68 ? 8 : 7;
      } else if (gy < VALLEY_Y) {
        // the lower valley: chestnut groves and warm broadleaves
        if (s === 2 && rnd() < 0.35) s = 5 + Math.floor(rnd() * 3);
      }
      const sp = SPECIES[s];
      const hM = sp.h[0] + rnd() * (sp.h[1] - sp.h[0]);
      // the whole clump keeps clear, not only its centre
      const reach = hM * S * (s === 4 ? 0.62 : s === 3 ? 0.4 : 0.25);
      if (blocked(x, z) || blocked(x + reach, z) || blocked(x - reach, z) || blocked(x, z + reach) || blocked(x, z - reach)) {
        stats.rejected++;
        continue;
      }
      grid.set(key(gi, gj), { x, z });
      addRecord(s, x, z, hM * S, gy);
      n--;
    }
  }

  // ---- riverbank: reeds and osier right on the water, distinct from the
  // upland wood. Each bank sample puts a reed tuft at the waterline and,
  // now and then, an osier willow a little way back.
  {
    const step = 4.5; // world units between bank samples
    const minD = 2.4;
    const grid = new Map();
    const key = (i, j) => (i * 73856093) ^ (j * 19349663);
    const near = (x, z) => {
      const gi = Math.floor(x / minD);
      const gj = Math.floor(z / minD);
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          const q = grid.get(key(gi + di, gj + dj));
          if (q && Math.hypot(q.x - x, q.z - z) < minD) return true;
        }
      }
      return false;
    };
    let reeds = 0;
    let willows = 0;
    for (const s of segs) {
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
      if (len < 1) continue;
      const tx = (s.bx - s.ax) / len;
      const tz = (s.bz - s.az) / len;
      const n = Math.max(1, Math.round(len / step));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const cx = s.ax + (s.bx - s.ax) * t;
        const cz = s.az + (s.bz - s.az) * t;
        const wide = rnd() < 0.28;
        const off = s.w + (wide ? 3 + rnd() * 5 : 0.6 + rnd() * 2.2);
        const side = rnd() < 0.5 ? -1 : 1;
        const x = cx - tz * side * off;
        const z = cz + tx * side * off;
        if (!inRect(x, z) || blocked(x, z) || near(x, z)) continue;
        grid.set(key(Math.floor(x / minD), Math.floor(z / minD)), { x, z });
        const y = heightAt(x, z);
        if (wide) {
          addRecord(8, x, z, (7 + rnd() * 6) * S, y);
          willows++;
        } else {
          addRecord(9, x, z, (1.4 + rnd()) * S, y);
          reeds++;
        }
      }
    }
    stats.reeds = reeds;
    stats.bankWillows = willows;
  }

  // ---- hedgerows: the Minho bouças, low clipped runs along field edges
  {
    let hedges = 0;
    const placed = new Map();
    const key = (i, j) => (i * 73856093) ^ (j * 19349663);
    const overlap = (x, z) => {
      const gi = Math.floor(x / 3);
      const gj = Math.floor(z / 3);
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          const q = placed.get(key(gi + di, gj + dj));
          if (q && Math.hypot(q.x - x, q.z - z) < 3.2) return true;
        }
      }
      return false;
    };
    const mark = (x, z) => placed.set(key(Math.floor(x / 3), Math.floor(z / 3)), { x, z });
    const hedgeLine = (x0, z0, x1, z1, guard) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 5) return;
      const hW = (1.5 + rnd() * 0.7) * S;
      const segLen = hW * (3.4 + rnd() * 1.8);
      const n = Math.max(1, Math.round(len / (segLen * 0.72)));
      const rot = Math.atan2(-(z1 - z0), x1 - x0);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const x = x0 + (x1 - x0) * t;
        const z = z0 + (z1 - z0) * t;
        if (!inRect(x, z) || overlap(x, z)) continue;
        if (guard && blocked(x, z)) continue;
        mark(x, z);
        addRecord(10, x, z, hW, heightAt(x, z), { rot, wx: segLen / hW, wz: 1.15, wy: 0.95 });
        hedges++;
      }
    };
    for (const a of cands) {
      if (a.k !== 'farmland' && a.k !== 'grass') continue;
      const ring = a.rings[0];
      let cx = 0;
      let cz = 0;
      for (const p of ring) {
        cx += p.x;
        cz += p.z;
      }
      cx /= ring.length;
      cz /= ring.length;
      if (heightAt(cx, cz) > VALLEY_Y + 10 || rnd() > 0.34) continue;
      const edges = [];
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i];
        const q = ring[(i + 1) % ring.length];
        const l = Math.hypot(q.x - p.x, q.z - p.z);
        if (l > 8 && l < 90) edges.push([p, q, l]);
      }
      edges.sort((u, v) => v[2] - u[2]);
      for (const [p, q] of edges.slice(0, rnd() < 0.4 ? 2 : 1)) hedgeLine(p.x, p.z, q.x, q.z, true);
    }
    stats.hedges = hedges;
  }

  // ---- wildflower meadows: patches of taller grass and flowers on the
  // lower slopes, in clumps so they read as meadows, not a finer scatter.
  {
    let meadows = 0;
    for (const a of cands) {
      if (a.k !== 'grass' && a.k !== 'farmland') continue;
      const ring = a.rings[0];
      let cx = 0;
      let cz = 0;
      for (const p of ring) {
        cx += p.x;
        cz += p.z;
      }
      cx /= ring.length;
      cz /= ring.length;
      if (heightAt(cx, cz) > VALLEY_Y + 8 || rnd() > 0.3) continue;
      const xs = ring.map((p) => p.x);
      const zs = ring.map((p) => p.z);
      const bx1 = Math.max(...xs);
      const bx0 = Math.min(...xs);
      const bz1 = Math.max(...zs);
      const bz0 = Math.min(...zs);
      const patches = 1 + (rnd() < 0.4 ? 1 : 0);
      for (let k = 0; k < patches; k++) {
        const px = cx + (rnd() - 0.5) * (bx1 - bx0) * 0.5;
        const pz = cz + (rnd() - 0.5) * (bz1 - bz0) * 0.5;
        const rad = 6 + rnd() * 10;
        const count = 10 + Math.floor(rnd() * 16);
        for (let i = 0; i < count; i++) {
          const ang = rnd() * 6.283;
          const rr = Math.sqrt(rnd()) * rad;
          const x = px + Math.cos(ang) * rr;
          const z = pz + Math.sin(ang) * rr;
          if (!inRect(x, z) || !inRings(x, z, a.rings) || blocked(x, z)) continue;
          addRecord(11, x, z, (0.8 + rnd() * 0.8) * S, heightAt(x, z));
          meadows++;
        }
      }
    }
    stats.meadows = meadows;
  }
  stats.trees = trees.length;
  stats.samples = samples;

  // ---- tree meshes (near) and billboards (far)
  const bySpecies = SPECIES.map(() => []);
  for (const t of trees) bySpecies[t.s].push(t);
  const near = bySpecies.map((list, s) => {
    const geo = clumpGeometry(s);
    const cap = Math.max(1, list.length + STREAM + PLACE_TREES);
    const tintAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    tintAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aTint', tintAttr);
    const mat = treeMaterial(uniforms, s);
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    // the shadow pass shrinks and sways the crowns the same way: bare
    // winter crowns cast no summer shadows
    mesh.customDepthMaterial = treeDepthMaterial(uniforms, s);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false; // until partition() fills it
    // bounds: the ball around the camera that holds its trees (partition)
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), -1);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `trees-${s}`;
    group.add(mesh);
    return { mesh, list, stream: [], place: [], tintAttr };
  });

  const leafMaps = { sprig: leafSprigTexture(), reach: leafReach };
  const leafy = near.map(({ mesh }, s) => {
    const recipe = mesh.geometry.userData.leaves;
    if (!recipe) return null;
    const geo = leafLayerGeometry(recipe);
    const tintAttr = new THREE.InstancedBufferAttribute(new Float32Array(LEAFY_TREES * 3), 3);
    tintAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aTint', tintAttr);
    const leaves = new THREE.InstancedMesh(geo, treeMaterial(uniforms, s, leafMaps), LEAFY_TREES);
    leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    leaves.count = 0;
    leaves.visible = false;
    leaves.boundingSphere = new THREE.Sphere(new THREE.Vector3(), -1);
    leaves.receiveShadow = true;
    leaves.name = `tree-leaves-${s}`;
    group.add(leaves);
    return { mesh: leaves, tintAttr, trees: [] };
  });
  const lastLeafCam = new THREE.Vector3(Infinity, 0, 0);
  function dressNearTrees(cam) {
    lastLeafCam.copy(cam);
    stats.leafy = 0;
    leafy.forEach((L) => {
      if (!L) return;
      const away = (t) => Math.hypot(t.x - cam.x, t.y - cam.y, t.z - cam.z);
      let k = 0;
      let tallest = 0;
      L.trees.sort((a, b) => away(a) - away(b));
      for (const t of L.trees) {
        if (k === LEAFY_TREES || away(t) > leafReach.value) break;
        L.mesh.setMatrixAt(k, treeMatrix(t));
        L.tintAttr.setXYZ(k, t.tint[0], t.tint[1], t.tint[2]);
        tallest = Math.max(tallest, t.h * Math.max(t.wx || 1, t.wy || 1, t.wz || 1, 1));
        k++;
      }
      L.mesh.count = k;
      L.mesh.visible = k > 0;
      if (k) setRingBounds(L.mesh, cam.x, cam.z, leafReach.value, cam.y, cam.y, tallest * 1.25);
      L.mesh.instanceMatrix.needsUpdate = true;
      L.tintAttr.needsUpdate = true;
      stats.leafy += k;
    });
  }

  const bbGeo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  bbGeo.index = quad.index;
  bbGeo.setAttribute('position', quad.attributes.position);
  bbGeo.setAttribute('uv', quad.attributes.uv);
  const bbCap = trees.length + STREAM + PLACE_TREES + 1;
  const bbInst = new THREE.InstancedBufferAttribute(new Float32Array(bbCap * 4), 4);
  const bbInfo = new THREE.InstancedBufferAttribute(new Float32Array(bbCap * 4), 4);
  const bbTint = new THREE.InstancedBufferAttribute(new Float32Array(bbCap * 3), 3);
  for (const a of [bbInst, bbInfo, bbTint]) a.setUsage(THREE.DynamicDrawUsage);
  bbGeo.setAttribute('aInst', bbInst);
  bbGeo.setAttribute('aInfo', bbInfo);
  bbGeo.setAttribute('aTint', bbTint);
  bbGeo.instanceCount = 0;
  const bbMat = billboardMaterial(uniforms, billboardAtlas());
  const billboards = new THREE.Mesh(bbGeo, bbMat);
  billboards.frustumCulled = false;
  billboards.name = 'tree-billboards';
  group.add(billboards);

  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const lastCam = new THREE.Vector3(Infinity, 0, 0);
  let nearR = NEAR;
  function treeMatrix(t) {
    _p.set(t.x, t.y, t.z);
    _q.setFromAxisAngle(_up, t.rot);
    _s.set(t.h * (t.wx || 1), t.h * (t.wy || 1), t.h * (t.wz || 1));
    return _m.compose(_p, _q, _s);
  }
  function partition(cam) {
    lastCam.copy(cam);
    lastLeafCam.set(Infinity, 0, 0);
    const r2 = nearR * nearR;
    const dressR2 = (leafReach.value + REPART_MOVE) ** 2;
    let far = 0;
    let nearCount = 0;
    for (let s = 0; s < near.length; s++) {
      const N = near[s];
      let k = 0;
      let smax = 0;
      const wr = SPECIES[s].w;
      if (leafy[s]) leafy[s].trees = [];
      for (let ti = 0, nl = N.list.length, ns = nl + N.stream.length, nt = ns + N.place.length; ti < nt; ti++) {
        const t = ti < nl ? N.list[ti] : ti < ns ? N.stream[ti - nl] : N.place[ti - ns];
        const dx = t.x - cam.x;
        const dy = t.y - cam.y;
        const dz = t.z - cam.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (leafy[s] && d2 < dressR2) leafy[s].trees.push(t);
        if (d2 < r2) {
          N.mesh.setMatrixAt(k, treeMatrix(t));
          N.tintAttr.setXYZ(k, t.tint[0], t.tint[1], t.tint[2]);
          smax = Math.max(smax, t.h * Math.max(t.wx || 1, t.wy || 1, t.wz || 1, 1));
          k++;
        } else {
          bbInst.setXYZW(far, t.x, t.y, t.z, t.h * (t.wy || 1));
          bbInfo.setXYZW(far, s, wr * (t.wx || 1), t.phase, 0);
          bbTint.setXYZ(far, t.tint[0], t.tint[1], t.tint[2]);
          far++;
        }
      }
      N.mesh.count = k;
      // an empty species is no draw at all (it was one in the view and one in
      // the shadow pass); a filled one is culled when its ball is out of view.
      // Every near tree stands within nearR of `cam` (3D): the ball holds it
      // until the next partition, wherever the camera goes meanwhile.
      N.mesh.visible = k > 0;
      if (k) setRingBounds(N.mesh, cam.x, cam.z, nearR, cam.y, cam.y, smax * 1.15); // +15 %: the wind sway
      N.mesh.instanceMatrix.needsUpdate = true;
      N.tintAttr.needsUpdate = true;
      nearCount += k;
    }
    bbGeo.instanceCount = far;
    bbInst.needsUpdate = true;
    bbInfo.needsUpdate = true;
    bbTint.needsUpdate = true;
    stats.near = nearCount;
    stats.far = far;
  }

  // ---- water: river ribbons and pond / reservoir polygons (src/water.js)
  // a basin a landmark model draws itself (cities/<id>.json model_water,
  // OSM ids) is not drawn again: the flat pond floated over the Praça
  // fountain's rim as a white slab (issue #2)
  const modelWater = new Set(CITY.model_water || []);
  yield;
  const water = createWater({ data, areas: areas.filter((a) => !modelWater.has(a.id)), project, heightAt });
  if (water) {
    group.add(water.mesh);
    stats.water = water.triangles;
  }

  // ---- leaf field for the falling leaves and petals (src/leaves.js)
  yield;
  const leafField = buildLeafField(trees, rect, heightAt);

  const _sv = new THREE.Vector3();
  function update(dt, camera, light) {
    uniforms.uTime.value += dt;
    water?.update(dt, light);
    if (light) {
      _sv.copy(light.dir).transformDirection(camera.matrixWorldInverse);
      uniforms.uSunView.value.copy(_sv);
      uniforms.uSunColor.value.copy(light.color);
      bbMat.uniforms.uSunDir.value.copy(light.dir);
      bbMat.uniforms.uSunColor.value.copy(light.color);
      bbMat.uniforms.uAmbient.value.copy(light.ambient);
    }
    if (lastCam.distanceToSquared(camera.position) > REPART_MOVE * REPART_MOVE) partition(camera.position);
    if (lastLeafCam.distanceToSquared(camera.position) > LEAF_MOVE * LEAF_MOVE) dressNearTrees(camera.position);
  }

  return {
    group,
    stats,
    data, // the OSM lines and areas (life.js puts a flock over the Rio Este)
    landcover,
    landRect,
    openAt,
    // the outlines of the lakes, ponds and wide rivers (walk mode: no walking on water)
    // and every reach of a river or stream drawn from a centreline
    waterRings: [...areas.filter((a) => a.k === 'water').map((a) => a.rings[0]), ...lineRings(data, project)],
    uniforms,
    water,
    leafField,
    update,
    setNearRadius(r) {
      nearR = r;
      leafReach.value = r * leafShare;
      lastCam.set(Infinity, 0, 0);
    },
    setShadows(on) {
      for (const N of near) N.mesh.castShadow = on;
    },
    // Trees of the streamed tiles (src/tiles.js): a list of Float32Arrays,
    // 9 floats per clump: x, y (base), z, height, species, rotation, sway
    // phase, and two randoms for the tint. Replaces the previous set; at
    // most `streamCap` clumps are kept. They join the same meshes and
    // billboards as the core's trees, so they sway, turn with the seasons
    // and switch to billboards the same way.
    streamCap: STREAM,
    setStreamTrees(chunks) {
      stats.stream = fillAddedTrees('stream', chunks, STREAM);
    },
    placeCap: PLACE_TREES,
    woods: areas.filter((a) => WOOD_KINDS.has(a.k)).map((a) => a.rings),
    setPlaceTrees(chunks) {
      stats.place = fillAddedTrees('place', chunks, PLACE_TREES);
    },
  };

  function fillAddedTrees(set, chunks, limit) {
    for (const N of near) N[set] = [];
    let n = 0;
    const c = new THREE.Color();
    for (const arr of chunks) {
      for (let i = 0; i + 8 < arr.length && n < limit; i += 9, n++) {
        const s = arr[i + 4] | 0;
        const sp = SPECIES[s];
        if (!sp) continue;
        c.set(sp.tint).multiplyScalar(0.8 + arr[i + 7] * 0.4);
        c.offsetHSL((arr[i + 8] - 0.5) * 0.03, 0, 0);
        near[s][set].push({ x: arr[i], y: arr[i + 1], z: arr[i + 2], h: arr[i + 3], s, rot: arr[i + 5], phase: arr[i + 6], tint: [c.r, c.g, c.b] });
      }
    }
    lastCam.set(Infinity, 0, 0);
    return n;
  }
}

// The field the falling leaves and petals read (src/leaves.js), one texel
// per 4 world units (16 m) over the data rectangle, half float:
//   R ground height (world y), G deciduous crowns nearby 0..1 (autumn
//   leaves), B blossoming trees nearby 0..1 (spring petals), A the mean
//   crown height there (world units).
const FIELD_UNIT = 4;
function buildLeafField(trees, rect, heightAt) {
  const w = Math.ceil((rect.x1 - rect.x0) / FIELD_UNIT);
  const h = Math.ceil((rect.zS - rect.zN) / FIELD_UNIT);
  const n = w * h;
  const dec = new Float32Array(n * 4);
  const blo = new Float32Array(n * 4);
  const cnt = new Float32Array(n * 4);
  const hgt = new Float32Array(n * 4);
  for (const t of trees) {
    if (t.s >= TREE_SPECIES) continue; // understory never seeds the leaf field
    const i = Math.floor((t.x - rect.x0) / FIELD_UNIT);
    const j = Math.floor((t.z - rect.zN) / FIELD_UNIT);
    if (i < 0 || j < 0 || i >= w || j >= h) continue;
    const k = (j * w + i) * 4;
    const sc = SEASON_CROWNS[t.s];
    dec[k] += sc.bare;
    blo[k] += sc.bloom;
    cnt[k] += 1;
    hgt[k] += t.h;
  }
  const bd = blur(dec, w, h, 2);
  const bb = blur(blo, w, h, 2);
  const bc = blur(cnt, w, h, 2);
  const bh = blur(hgt, w, h, 2);
  // each clump stands for a few crowns: scale so the densest tenth of the
  // wooded cells reads as full cover
  const p90 = (a) => {
    const v = Array.from(a).filter((x) => x > 1e-4).sort((x, y) => x - y);
    return v.length ? v[Math.floor(v.length * 0.9)] : 1;
  };
  const kd = 0.9 / p90(bd);
  const kb = 0.9 / p90(bb);
  const data = new Uint16Array(n * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const x = rect.x0 + (i + 0.5) * FIELD_UNIT;
      const z = rect.zN + (j + 0.5) * FIELD_UNIT;
      data[k * 4] = half(heightAt(x, z));
      data[k * 4 + 1] = half(Math.min(1, bd[k] * kd));
      data[k * 4 + 2] = half(Math.min(1, bb[k] * kb));
      data[k * 4 + 3] = half(bc[k] > 1e-3 ? bh[k] / bc[k] : 0);
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  // uv = (world xz - origin) / size; rows run north to south like world z
  return { texture: tex, rect: { x0: rect.x0, z0: rect.zN, w: w * FIELD_UNIT, d: h * FIELD_UNIT } };
}

// separable box blur of the red channel of RGBA data; returns one channel
function blur(rgba, w, h, r, stride = 4) {
  const a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = rgba[i * stride];
  const tmp = new Float32Array(w * h);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += a[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = s * k;
      s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      a[y * w + x] = s * k;
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return a;
}

// ------------------------------------------------------------ materials
// Per-species season uniforms: the palette in linear light and the shares
// (see SEASON_CROWNS). One object per species, shared by the colour and
// the shadow material.
const speciesUniforms = [];
function seasonUniforms(s) {
  if (speciesUniforms[s]) return speciesUniforms[s];
  const sc = SEASON_CROWNS[s];
  speciesUniforms[s] = {
    uPal: { value: sc.pal.map((h) => new THREE.Color(h)) },
    uBase: { value: new THREE.Color(SPECIES[s].tint) },
    uKind: { value: new THREE.Vector4(sc.share, sc.bare, sc.bloom, sc.phase || 0) },
  };
  return speciesUniforms[s];
}

// Vertex code shared by the tree colour and shadow materials: per-tree and
// per-crown hashes, the winter shrink of the bare crowns, the wind sway.
const TREE_VERT_PARS = /* glsl */ `
uniform float uTime;
uniform vec4 seasonW;
uniform vec4 uKind; // x palette share, y bare share, z bloom share, w timing phase
attribute vec4 aCenter;
float tHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;
const TREE_DEFORM = /* glsl */ `
#ifdef USE_INSTANCING
  vec2 wp = instanceMatrix[3].xz;
#else
  vec2 wp = vec2(0.0);
#endif
float tHI = tHash(wp * 0.37 + 0.11);
float tHC = fract(tHI * 7.31 + aCenter.w * 3.17);
float tCrown = step(0.0, aCenter.w);
float tPal = tCrown * step(tHC, uKind.x);
float tBare = tCrown * step(tHC, uKind.y);
// bare crowns wait longer in late species
float tBareW = clamp(seasonW.w - clamp(uKind.w, 0.0, 1.0) * 0.25, 0.0, 1.0);
// winter: bare crowns shrink to a twig mass; autumn thins them a little
transformed = mix(transformed, aCenter.xyz, tBare * (tBareW * 0.5 + seasonW.z * 0.08));
// wind: the crown sways, more toward the top; phase from the position
float sway = sin(uTime * 1.3 + wp.x * 0.05 + wp.y * 0.07) + 0.4 * sin(uTime * 2.9 + wp.y * 0.11);
float bend = position.y * position.y * 0.035;
transformed.x += sway * bend;
transformed.z += sway * bend * 0.6;
`;
// Crown colour for the season, resolved from the authored palette every
// frame (never from last frame's colour, so nothing drifts). A per-species
// phase leads or lags the global weights, so the chestnut turns before the
// plane and the osier leafs out last.
const TREE_SEASON_COLOR = /* glsl */ `
{
  vec3 vary = aTint / max(uBase, vec3(1e-3)); // this tree's own variation
  vec3 cSum = uPal[1];
  vec3 ever = cSum * (seasonW.x * vec3(1.06, 1.1, 1.0) + vec3(seasonW.y) + seasonW.z * vec3(1.0, 0.97, 0.92) + seasonW.w * vec3(0.86, 0.88, 0.9));
  vec3 cFall = mix(uPal[2], uPal[3], fract(tHC * 5.3 + tHI));
  // one tree in six turns late: still half green
  cFall = mix(cFall, mix(cSum, uPal[2], 0.5), step(0.83, fract(tHI * 13.7)));
  float ph = clamp(uKind.w, -1.0, 1.0);
  vec4 lw = vec4(max(seasonW.x - ph * 0.32, 0.0), seasonW.y, max(seasonW.z - ph * 0.30, 0.0), seasonW.w);
  lw /= max(lw.x + lw.y + lw.z + lw.w, 1e-3);
  vec3 own = lw.x * uPal[0] + lw.y * cSum + lw.z * cFall + lw.w * uPal[4];
  vec3 leaf = mix(ever, own, tPal) * vary;
  // spring blossom: whole trees, in specks over the crown
  float bloom = step(tHI, uKind.z) * seasonW.x * aCrown;
  float speck = smoothstep(0.3, 0.7, tHash(position.xz * 23.0 + position.y * 7.0 + tHI * 9.0));
  vec3 blossom = mix(vec3(0.84, 0.44, 0.52), vec3(0.86, 0.72, 0.7), fract(tHI * 3.1));
  float b = bloom * speck * 0.8;
  vTint = mix(leaf, blossom, b);
  // blossom and bare twigs do not glow against the sun like leaves
  vBack = aCrown * (1.0 - b) * (1.0 - tBare * seasonW.w * 0.8);
}
`;

// Leaves on a crown (also the street trees, streetscape.js): clusters of
// about 0.3 m in light and shade, and larger boughs, as a factor on the
// colour around 1. p in metres. It fades out where a cluster is smaller than
// a pixel, so a far wood does not shimmer.
export const LEAF_GLSL = /* glsl */ `
float brgLeafH(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float brgLeafN(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(brgLeafH(i), brgLeafH(i + vec3(1, 0, 0)), f.x), mix(brgLeafH(i + vec3(0, 1, 0)), brgLeafH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(brgLeafH(i + vec3(0, 0, 1)), brgLeafH(i + vec3(1, 0, 1)), f.x), mix(brgLeafH(i + vec3(0, 1, 1)), brgLeafH(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float brgLeaf(vec3 p) {
  float px = length(fwidth(p));
  float fine = 1.0 - smoothstep(0.06, 0.3, px);
  float bough = 1.0 - smoothstep(0.3, 1.4, px);
  float c = brgLeafN(p * 3.4);
  float d = brgLeafN(p * 9.0);
  float b = brgLeafN(p * 0.8);
  float leaf = 0.58 + 0.62 * smoothstep(0.2, 0.8, c) + 0.3 * (d - 0.5);
  return mix(1.0, leaf, fine) * mix(1.0, 0.8 + 0.4 * b, bough);
}
`;

function treeMaterial(uniforms, s, leaves = null) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, side: leaves ? THREE.DoubleSide : THREE.FrontSide });
  mat.name = leaves ? 'tree-leaves' : 'trees';
  mat.customProgramCacheKey = () => mat.name;
  const su = seasonUniforms(s);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, su);
    sh.uniforms.seasonW = WEATHER_UNIFORMS.seasonW;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${TREE_VERT_PARS}\nuniform vec3 uPal[5];\nuniform vec3 uBase;\nattribute float aCrown;\nattribute vec3 aTint;\nvarying float vCrown;\nvarying float vBack;\nvarying vec3 vTint;\nvarying vec3 vLeafP;`,
      )
      // the leaf pattern rides on the tree (the place before the wind sway), in metres
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCrown = aCrown;\nvLeafP = (instanceMatrix * vec4(position, 1.0)).xyz * ${METRES_PER_UNIT.toFixed(1)};\n${TREE_DEFORM}\n${TREE_SEASON_COLOR}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uSunView;\nuniform vec3 uSunColor;\nvarying float vCrown;\nvarying float vBack;\nvarying vec3 vTint;\nvarying vec3 vLeafP;\n${LEAF_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), vTint, vCrown);\ndiffuseColor.rgb *= mix(1.0, brgLeaf(vLeafP), vCrown);')
      // leaves glow a little when the sun is behind them
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  // vViewPosition points from the fragment to the camera
  float back = pow(max(dot(-normalize(vViewPosition), uSunView), 0.0), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * uSunColor * back * 0.35 * vBack;
}`,
      );
    if (leaves) drawLeavesOnly(sh, leaves);
    else shrinkCrownUnderLeaves(sh, uniforms.uLeafReach);
  };
  return mat;
}

// Shadow caster with the same shrink and sway as the colour material.
function treeDepthMaterial(uniforms, s) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.name = 'trees-depth';
  const su = seasonUniforms(s);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uKind = su.uKind;
    sh.uniforms.seasonW = WEATHER_UNIFORMS.seasonW;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${TREE_VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${TREE_DEFORM}`);
  };
  return mat;
}

function billboardMaterial(uniforms, atlas) {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...FOG_UNIFORMS,
      ...WEATHER_UNIFORMS,
      uTime: uniforms.uTime,
      tAtlas: { value: atlas },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 1, 1) },
      uAmbient: { value: new THREE.Color(0.3, 0.3, 0.3) },
      // the season palettes of all species, five colours each (SEASON_CROWNS)
      uBPal: { value: SPECIES.flatMap((_, s) => seasonUniforms(s).uPal.value) },
      uBBase: { value: SPECIES.map((_, s) => seasonUniforms(s).uBase.value) },
      uBKind: { value: SPECIES.map((_, s) => seasonUniforms(s).uKind.value) },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      uniform float uTime;
      uniform vec4 seasonW;
      uniform vec3 uBPal[${CELLS * 5}];
      uniform vec3 uBBase[${CELLS}];
      uniform vec4 uBKind[${CELLS}];
      attribute vec4 aInst;
      attribute vec4 aInfo;
      attribute vec3 aTint;
      varying vec2 vUv;
      varying vec3 vTint;
      varying float vUp;
      varying float vBare;
      float bHash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      // the same season colour as the near meshes, one crown per tree
      vec3 seasonTint(int s, vec3 tint, vec3 base) {
        float h = bHash(aInst.xz * 0.37 + 0.11);
        float hc = fract(h * 7.31 + 1.7);
        vec4 k = uBKind[s];
        float pal = step(hc, k.x);
        vec3 cSum = uBPal[s * 5 + 1];
        vec3 ever = cSum * (seasonW.x * vec3(1.06, 1.1, 1.0) + vec3(seasonW.y) + seasonW.z * vec3(1.0, 0.97, 0.92) + seasonW.w * vec3(0.86, 0.88, 0.9));
        vec3 cFall = mix(uBPal[s * 5 + 2], uBPal[s * 5 + 3], fract(hc * 5.3 + h));
        cFall = mix(cFall, mix(cSum, uBPal[s * 5 + 2], 0.5), step(0.83, fract(h * 13.7)));
        float ph = clamp(k.w, -1.0, 1.0);
        vec4 lw = vec4(max(seasonW.x - ph * 0.32, 0.0), seasonW.y, max(seasonW.z - ph * 0.30, 0.0), seasonW.w);
        lw /= max(lw.x + lw.y + lw.z + lw.w, 1e-3);
        vec3 own = lw.x * uBPal[s * 5] + lw.y * cSum + lw.z * cFall + lw.w * uBPal[s * 5 + 4];
        vec3 c = mix(ever, own, pal) * tint / max(base, vec3(1e-3));
        float bloom = step(h, k.z) * seasonW.x;
        c = mix(c, vec3(0.84, 0.66, 0.7), bloom * 0.45);
        vBare = step(hc, k.y) * clamp(seasonW.w - clamp(k.w, 0.0, 1.0) * 0.25, 0.0, 1.0);
        return c;
      }
      void main() {
        vec3 base = aInst.xyz;
        float h = aInst.w;
        float w = h * aInfo.y * 1.15;
        vec3 toCam = cameraPosition - base;
        vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-4, 0.0, 0.0));
        float sway = sin(uTime * 1.3 + base.x * 0.05 + base.z * 0.07) * position.y * position.y * 0.03 * h;
        vec3 p = base + right * (position.x * w + sway) + vec3(0.0, position.y * h, 0.0);
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        vUv = vec2((aInfo.x + uv.x) / ${CELLS.toFixed(1)}, uv.y);
        int sp = int(aInfo.x + 0.5);
        vTint = seasonTint(sp, aTint, uBBase[sp]);
        vUp = position.y;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform sampler2D tAtlas;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uAmbient;
      varying vec2 vUv;
      varying vec3 vTint;
      varying float vUp;
      varying float vBare;
      ${CLOUD_GLSL}
      ${SEASON_GLSL}
      void main() {
        vec4 t = texture2D(tAtlas, vUv);
        if (t.a < 0.5) discard;
        // winter: a bare crown lets the sky through in a twiggy pattern
        if (vBare > 0.01 && fract(sin(dot(floor(vUv * vec2(640.0, 128.0)), vec2(12.9898, 78.233))) * 43758.5453) < vBare * 0.55) discard;
        // crowns take the tint; the grey level is baked shading
        float lum = t.r;
        vec3 albedo = vTint * (0.55 + 0.7 * lum);
        // winter: snow on the upper crowns above the snow line (scene.js)
        float snowAlt = smoothstep(seasonSnow.z - 3.0, seasonSnow.z + 6.0, vFogWorld.y);
        albedo = mix(albedo, vec3(0.62, 0.65, 0.7), seasonSnow.x * snowAlt * 0.6 * smoothstep(0.4, 0.9, vUp) * step(0.4, lum));
        // the woods far away lie under the same cloud shadows as the ground
        float sun = clamp(uSunDir.y * 0.8 + 0.35, 0.0, 1.0) * brgCloudShade(vFogWorld, uSunDir);
        vec3 col = albedo * (uAmbient + uSunColor * sun * 0.32 * (0.6 + 0.4 * vUp));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

