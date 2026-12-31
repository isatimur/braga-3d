// The city fabric: every OSM building footprint from data/buildings.json,
// extruded to its real height on the real terrain. One BufferGeometry per
// 1 km tile, one shared material, vertex colours; no per-building draws.
// Walls carry wall-aligned coordinates (aWall: metres along the wall,
// metres above the foot, building height, seed), so the shader draws a
// window grid: dark glass by day, a random share lit warm at night.
// Buildings under a landmark (inside its OSM outline or its fitted model
// plan) are skipped, so the grey mass never pokes through a landmark.
// Roofs (pitched or flat with a parapet), the facade style by district and
// the facade shader live in src/facades.js.
import * as THREE from 'three';
import { S } from './geo.js';
import { passagePlan, raisedOf, cutsOf, vaultGeometry } from './passages.js';
import { planMask } from './model-cover.js';
import { seenRoofs } from './roofs-seen.js';
import { setFacadeConfig, facadeStyle, courtPitched, wallBase, roofBase, roofPlan, extrudeRoofed, minRect, STYLE, CHURCH_W, SCHOOL_HIP_M2, FACADE_VERT_PARS, FACADE_VERT, FACADE_FRAG_PARS, FACADE_FRAG } from './facades.js';

const TILE_M = 1000; // 1 km: about 60 draw calls for the city, not 230
const MAX_TRIS = 1_500_000;
const SMALL_M2 = 30; // dropped first if over budget ...
const FAR_M = 2500; // ... when farther than this from the centre
const SKIRT = 0.4; // world units the walls reach below the lowest ground point
const STREET_UP = 0.12; // world units: the streets' lift over the terrain
const FLAT = { shape: 'flat', planes: [], parapet: false, clutter: 0 }; // far LOD: a plain box
// core tiles farther than this from the camera draw flat caps for their
// pitched roofs (a ridge is a pixel or two out there)
const MID_M = 1400;

// Braga's fabric by district (src/facades.js): plaster in white, cream,
// ochre, pale pink and blue, granite in the centre, concrete further out;
// terracotta roofs, grey flat roofs on sheds and modern blocks. Picked per
// building from a hash, then varied a little in value.
const CHURCH_WALL = [0xd9, 0xd2, 0xc4].map((c) => Math.pow(c / 255, 2.2));
const WALL_DIM = 0.74; // keeps a sunlit white wall well below bloom threshold

export const BUILDING_UNIFORMS = {
  uNight: { value: 0 },
  // seconds, for the streamed tiles' fade-in (src/tiles.js advances it)
  uClock: { value: 0 },
};

// Ray-cast point in polygon; poly = [{x, z}].
function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

export function hash(i) {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Facade style, wall and roof colour of one building (linear rgb arrays)
// and the aWall.w its walls carry: style * 2 + seed (churches: -1, no
// windows). x, z: its centre (world); hM: wall height (m); a: OSM extras.
// hOwn: the building's own height (m) without the slope's extra wall
export function buildingColors(seed, k, areaM2, x = 0, z = 0, hM = 7, a = null, hOwn = hM) {
  const h1 = hash(seed);
  const h2 = hash(seed + 7919);
  const h4 = hash(seed + 31337);
  const tint = 0.9 + h2 * 0.2;
  const church = k === 'church' || k === 'tower';
  const style = facadeStyle(x, z, k, areaM2, hM, a, h1, hOwn);
  // the church facade (STYLE.CHURCH); ?facades=0 keeps the old plain stone
  const cs = church && style === STYLE.CHURCH;
  // a school block larger than a parish school has a flat roof (facades.js roofPlan)
  // (a tiled roof over the wings of a building round courtyards)
  const shed = !cs && !courtPitched(style, a) && (k === 'industrial' || style === STYLE.IND || style === STYLE.MODERN || (k === 'commercial' && areaM2 > 300) || (style === STYLE.SCHOOL && areaM2 > SCHOOL_HIP_M2) || (style === STYLE.CIVIC ? areaM2 > 3000 : areaM2 > 1600));
  const wb = church && !cs ? CHURCH_WALL : wallBase(style, h4, a);
  const wk = tint * WALL_DIM;
  const rb = roofBase(shed, h2, a);
  const rk = a?.roofSeen && !a.rc ? 1 : 0.92 + h1 * 0.16;
  return {
    wc: [wb[0] * wk, wb[1] * wk, wb[2] * wk],
    rc: [rb[0] * rk, rb[1] * rk, rb[2] * rk],
    win: cs ? CHURCH_W + (k === 'tower' ? 1 : 0) + Math.min(h1, 0.999) : church ? -1 : style * 2 + Math.min(h1, 0.999),
    style,
    h1,
    h2,
  };
}

// One building, extruded into T = { pos, nor, col, wall, idx } (plain
// arrays). pts: [{x, z}] world units, counter-clockwise seen from above
// (positive area), no closing duplicate; h metres; heightAt(x, z) the ground.
// The core (below), the streamed tiles (src/tile-worker.js) and the
// Microsoft footprints (src/buildings-ms.js) all call it.
// attrs (optional): the OSM extras { r roof:shape, rc roof colour, wc wall
// colour, m material, ro roof:orientation, sf Set of shop-front edge
// indices (in pts order) }; { far: true } for the far LOD boxes (flat, as
// cheap as before).
const contour = [];
export const lastPlan = { plan: null, style: 0 };
// roofOnly: the very far LOD (beyond ~6 km, a house is a few pixels): the
// flat roof at the same height and colour, without the walls (2 triangles
// for a box instead of 10).
export function extrudeBuilding(T, pts, h, k, areaM2, seedIndex, heightAt, roofOnly = false, attrs = null) {
  const n = pts.length;
  const gs = pts.map((p) => heightAt(p.x, p.z));
  // the ground floor stands at street level: the streets lie about 0.5 m
  // over the terrain (RIBBON_LIFT in src/roads.js), and so does the town
  // ground between them; a door at terrain level would be half buried
  // On a slope the floor takes the mean ground, at most 1.6 m over the low
  // side: the low side shows a plinth, the high side sinks half as deep as
  // it did with the floor at the lowest corner.
  const low = Math.min(...gs);
  const gmin = Math.min(gs.reduce((a, b) => a + b, 0) / n, low + 0.4) + STREET_UP;
  const base = low - SKIRT;
  const gmax = Math.max(...gs);
  const top = Math.max(gmin + h * S, gmax + 0.5);
  // metres, for the window grid
  const hM = (top - gmin) / S;
  const footM = (gmin - base) / S;
  let cx = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p.x;
    cz += p.z;
  }
  cx /= n;
  cz /= n;
  const { wc, rc, win: seed, style, h2 } = buildingColors(seedIndex, k, areaM2, cx, cz, hM, attrs, h);

  if (!roofOnly) {
    if (k === 'roof' && !attrs?.far) {
      canopy(T, pts, top, gmin, wc, rc, heightAt);
      return top;
    }
    const plan = attrs?.far ? FLAT : roofPlan(pts, areaM2, k, hM, style, top, attrs, h2, hash(seedIndex + 104729));
    lastPlan.plan = plan; // tests (count the roof kinds)
    lastPlan.style = style;
    const sf = attrs?.sf;
    // a church's walls carry their own coordinates (facades.js); the far
    // boxes no cross or bell-cote; tw 2: a monument model draws the front
    // and the tower (src/models/saovicente.js)
    const modelled = attrs?.tw === 2;
    const church = style === STYLE.CHURCH ? { tower: k === 'tower', tw: !!attrs?.tw, front: k === 'church' && !attrs?.far && !modelled ? frontEdge(pts, attrs) : -1, extras: !attrs?.far && !modelled } : null;
    // a raised floor (src/passages.js): the walls start there, a soffit
    // closes the underside; a passage through the house: arched openings
    // in the walls it crosses and the vault inside
    const near = !attrs?.far;
    const floor = near && attrs?.raisedM > 0 && top - (gmin + attrs.raisedM * S) > 2.5 * S ? gmin + attrs.raisedM * S : null;
    const cuts = near && floor == null ? attrs?.cuts ?? null : null;
    const ground = (x, z) => heightAt(x, z) + STREET_UP;
    extrudeRoofed(T, pts, plan, { base, gmin, top, footM, hM, wc, rc, w: seed, seed: seedIndex, shop: sf && sf.size && floor == null ? (i) => sf.has(i) : null, church, holes: attrs?.far ? null : attrs?.holes, cuts, ground, floor });
    if (floor != null) soffit(T, pts, floor, wc, seed);
    if (cuts) {
      const vc = [wc[0] * 0.62, wc[1] * 0.62, wc[2] * 0.62];
      for (const v of cuts.vaults) vaultGeometry(T, v, ground, vc, seed, top);
    }
    return top;
  }

  // roof-only: the flat roof
  contour.length = 0;
  for (const p of pts) contour.push(new THREE.Vector2(p.x, p.z));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  const v0 = T.pos.length / 3;
  // roof-only: the missing walls were ~35 % of the house's pixels seen from
  // above at an angle, and lighter than the roof: blend their colour in
  const W = 0.35;
  const cr = rc[0] * (1 - W) + wc[0] * 0.81 * W;
  const cg = rc[1] * (1 - W) + wc[1] * 0.81 * W;
  const cb = rc[2] * (1 - W) + wc[2] * 0.81 * W;
  for (const p of pts) {
    T.pos.push(p.x, top, p.z);
    T.nor.push(0, 1, 0);
    T.col.push(cr, cg, cb);
    T.wall.push(0, -1, 0, seed);
  }
  for (const [a, b, c] of faces) {
    const A = pts[a];
    const B = pts[b];
    const C = pts[c];
    const up = (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z);
    if (up >= 0) T.idx.push(v0 + a, v0 + b, v0 + c);
    else T.idx.push(v0 + a, v0 + c, v0 + b);
  }
  return top;
}

// the underside of a raised building, facing down, no window grid
function soffit(T, pts, y, wc, seed) {
  contour.length = 0;
  for (const p of pts) contour.push(new THREE.Vector2(p.x, p.z));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  const v0 = T.pos.length / 3;
  for (const p of pts) {
    T.pos.push(p.x, y, p.z);
    T.nor.push(0, -1, 0);
    T.col.push(wc[0] * 0.55, wc[1] * 0.55, wc[2] * 0.55);
    T.wall.push(0, -1, 0, seed);
  }
  for (const [a, b, c] of faces) {
    const A = pts[a];
    const B = pts[b];
    const C = pts[c];
    const up = (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z);
    // the roof's winding reversed: front face down
    if (up >= 0) T.idx.push(v0 + a, v0 + c, v0 + b);
    else T.idx.push(v0 + a, v0 + b, v0 + c);
  }
}

// The entrance front of a church: the edge index (in pts order) from the
// data (attrs.fi, scripts/fetch-buildings.mjs b.f), else the longest of the
// short ends of its minimum rectangle; -1 when there is none.
export function frontEdge(pts, attrs) {
  if (attrs?.fi != null && attrs.fi >= 0 && attrs.fi < pts.length) return attrs.fi;
  const R = minRect(pts);
  if (!R) return -1;
  let best = -1;
  let bestL = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    if (L < 1e-6 || Math.abs(((b.x - a.x) * R.ux + (b.z - a.z) * R.uz) / L) > 0.45) continue;
    if (L > bestL) {
      bestL = L;
      best = i;
    }
  }
  return best;
}

// building=roof outside a school (petrol stations, markets, car ports): a
// thin roof on steel posts, not a solid box. pts counter-clockwise (world),
// top: the roof's top (world y).
const CANOPY_T = 0.4; // m
const POST = [0.3, 0.31, 0.32];
const canopyContour = [];
function canopy(T, pts, top, gmin, wc, rc, heightAt) {
  const n = pts.length;
  const y0 = Math.max(gmin + 2.4 * S, top - CANOPY_T * S);
  // the fascia: a band round the edge
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) continue;
    const nx = (b.z - a.z) / len;
    const nz = -(b.x - a.x) / len;
    const v = T.pos.length / 3;
    T.pos.push(a.x, y0, a.z, b.x, y0, b.z, b.x, top, b.z, a.x, top, a.z);
    for (let q = 0; q < 4; q++) {
      T.nor.push(nx, 0, nz);
      T.col.push(wc[0], wc[1], wc[2]);
      T.wall.push(0, -1, 0, -1);
    }
    T.idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
  }
  // the top and the soffit
  canopyContour.length = 0;
  for (const p of pts) canopyContour.push(new THREE.Vector2(p.x, p.z));
  const faces = THREE.ShapeUtils.triangulateShape(canopyContour, []);
  for (const [y, ny, c] of [
    [top, 1, rc],
    [y0, -1, [wc[0] * 0.55, wc[1] * 0.55, wc[2] * 0.55]],
  ]) {
    const v0 = T.pos.length / 3;
    for (const p of pts) {
      T.pos.push(p.x, y, p.z);
      T.nor.push(0, ny, 0);
      T.col.push(c[0], c[1], c[2]);
      T.wall.push(0, -1, 0, -1);
    }
    for (const [a, b, cc] of faces) {
      const A = pts[a];
      const B = pts[b];
      const C = pts[cc];
      const up = ((B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z)) * ny;
      if (up >= 0) T.idx.push(v0 + a, v0 + b, v0 + cc);
      else T.idx.push(v0 + a, v0 + cc, v0 + b);
    }
  }
  // posts: at the corners (every few vertices on a long outline), set in
  const step = Math.max(1, Math.ceil(n / 8));
  let cx = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p.x;
    cz += p.z;
  }
  cx /= n;
  cz /= n;
  const hw = 0.11 * S;
  const pc = [POST[0] * WALL_DIM, POST[1] * WALL_DIM, POST[2] * WALL_DIM];
  for (let i = 0; i < n; i += step) {
    const p = pts[i];
    const d = Math.hypot(cx - p.x, cz - p.z) || 1;
    const k = Math.min(0.6 * S, d * 0.3) / d;
    const x = p.x + (cx - p.x) * k;
    const z = p.z + (cz - p.z) * k;
    const g = heightAt(x, z) - 0.2 * S;
    const c4 = [
      [x - hw, z - hw],
      [x + hw, z - hw],
      [x + hw, z + hw],
      [x - hw, z + hw],
    ];
    const ns = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    for (let s = 0; s < 4; s++) {
      const A = c4[s];
      const B = c4[(s + 1) % 4];
      const v = T.pos.length / 3;
      T.pos.push(A[0], g, A[1], B[0], g, B[1], B[0], y0, B[1], A[0], y0, A[1]);
      for (let q = 0; q < 4; q++) {
        T.nor.push(ns[s][0], 0, ns[s][1]);
        T.col.push(pc[0], pc[1], pc[2]);
        T.wall.push(0, -1, 0, -1);
      }
      // (A, B, B top) faces (-dz, dx), inward here: the other order
      T.idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
    }
  }
}

// Fade-in for the streamed tiles (src/tiles.js): each vertex carries the
// clock time it appeared (aBorn); for 0.6 s after that a growing share of
// its pixels is drawn (ordered dither), so a tile appears without a pop and
// stays opaque (shadows, depth, no sorting).
export const FADE_S = 0.6;
export const FADE_VERT_PARS = /* glsl */ `
#ifdef BRG_FADE
attribute float aBorn;
varying float vBorn;
#endif
`;
export const FADE_VERT = /* glsl */ `
#ifdef BRG_FADE
vBorn = aBorn;
#endif
`;
export const FADE_FRAG_PARS = /* glsl */ `
#ifdef BRG_FADE
uniform float uClock;
varying float vBorn;
#endif
`;
export const FADE_FRAG = /* glsl */ `
#include <clipping_planes_fragment>
#ifdef BRG_FADE
{
  float brgK = clamp((uClock - vBorn) / ${FADE_S.toFixed(2)}, 0.0, 1.0);
  // interleaved gradient noise: an even dither without a visible pattern
  float brgB = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (brgK < 1.0 && brgB >= brgK) discard;
}
#endif
`;

// The building material: vertex colours, the window grid, night lights.
// fade: the streamed-tile variant (BRG_FADE, aBorn, uClock); a separate
// program, so the core's shader stays exactly as it was.
// Light mode (main.js): the night windows in one tone (BRG_WIN_LITE). Set
// before the first building material is made.
let WIN_LITE = false;
export function setBuildingsLite(on) {
  WIN_LITE = !!on;
  // light mode: roofs yes, parapets and rooftop boxes no (src/facades.js)
  setFacadeConfig({ lite: WIN_LITE });
}

export function createBuildingMaterial({ fade = false } = {}) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  material.name = fade ? 'buildings-tiles' : 'buildings';
  material.defines = {};
  if (fade) material.defines.BRG_FADE = '';
  if (WIN_LITE) material.defines.BRG_WIN_LITE = '';
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, BUILDING_UNIFORMS);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${FACADE_VERT_PARS}\n${FADE_VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${FACADE_VERT}\n${FADE_VERT}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FACADE_FRAG_PARS}\n${FADE_FRAG_PARS}`)
      .replace('#include <clipping_planes_fragment>', FADE_FRAG)
      .replace('#include <emissivemap_fragment>', FACADE_FRAG);
  };
  return material;
}

// The OSM extras of a data/buildings.json entry for extrudeBuilding, or
// null. b.s lists shop-front edges by index into b.p (edge i: p[i] ->
// p[i + 1]); pts carry their b.p index (i) and may have been reversed.
export function attrsOf(b, pts, reversed) {
  if (!b.r && !b.rc && !b.wc && !b.m && !b.ro && !b.s && b.f == null && !b.tw && !b.sc) return null;
  const a = { r: b.r, rc: b.rc, wc: b.wc, m: b.m, ro: b.ro };
  // a school building OSM tags as one, outside a school site (braga-059)
  if (b.sc) a.sc = 1;
  // a church: its front edge (b.f, an index into b.p) in pts order; a tower beside it
  if (b.tw) a.tw = b.tw;
  if (b.f != null) {
    const n = pts.length;
    for (let k = 0; k < n; k++) {
      if ((reversed ? pts[(k + 1) % n].i : pts[k].i) === b.f) {
        a.fi = k;
        break;
      }
    }
  }
  if (Array.isArray(b.s) && b.s.length) {
    const want = new Set(b.s);
    const sf = new Set();
    const n = pts.length;
    for (let k = 0; k < n; k++) {
      const o = reversed ? pts[(k + 1) % n].i : pts[k].i;
      if (want.has(o)) sf.add(k);
    }
    a.sf = sf;
  }
  return a;
}

// masks: { outlines: [[{x,z}]], plans: [{cx,cz,ux,uz,hu,hv}] } in world units
// passages: data/passages.json (src/passages.js), or null
export function buildBuildings(...args) {
  const steps = buildBuildingsSteps(...args);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

const HOUSES_PER_STEP = 64;

export function* buildBuildingsSteps(data, project, heightAt, masks = { outlines: [], plans: [] }, passages = null, opts = {}) {
  // Passes (the boot, main.js): `region` { x, z, r0, r1 } (world units) builds
  // only the houses whose centre lies at r0 <= distance < r1; the later calls
  // pass the first call's result as `into` and add to its group, stats and
  // arrays. The facade seed is the building's index, so the passes draw the
  // same houses as one. The 1.5 M triangle rule (below) needs the whole list
  // and is skipped when a region is given.
  const region = opts.region || null;
  const into = opts.into || null;
  const wanted = (cx, cz) => {
    if (!region) return true;
    const d = Math.hypot(cx - region.x, cz - region.z);
    return d >= region.r0 && d < region.r1;
  };
  const group = into?.group ?? new THREE.Group();
  group.name = 'buildings';
  const stats = into?.stats ?? { input: 0, built: 0, skippedOutline: 0, skippedPlan: 0, keptInPlan: 0, droppedSmall: 0, degenerate: 0, tiles: 0, triangles: 0, vertices: 0, raised: 0, passageBuildings: 0, openings: 0, vaults: 0, passageWays: 0 };
  const plan = passagePlan(passages, project);
  const corridors = into?.corridors ?? [];
  const cutWays = into?.cutWays ?? new Set();
  // `list` is the JSON array, or the packed list of buildings-pack.js (length
  // and at(i), both work on an array too)
  const list = data?.buildings;
  if (!list || !(list.length > 0) || typeof list.at !== 'function') return { group, stats, material: null };
  stats.input = list.length;
  // the historic centre the facade zones count from (scripts/fetch-buildings.mjs
  // writes it; older files: the map origin)
  const hist = Array.isArray(data.hist) ? data.hist : data.origin ? [data.origin.lat, data.origin.lon] : null;
  setFacadeConfig({ centre: hist ? project(hist[0], hist[1]) : null, lite: WIN_LITE });

  const outlineBoxes = masks.outlines.map((poly) => {
    const xs = poly.map((p) => p.x);
    const zs = poly.map((p) => p.z);
    return { poly, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });

  // --- pass 1: project, clean, classify
  const items = [];
  let tris = 0;
  // the facade seed of building bi: bi plus the seeds the file skips at or
  // below it (data.gaps, ascending; scripts/fetch-buildings.mjs), so leaving
  // a building out does not re-roll every facade after it
  const gaps = Array.isArray(data.gaps) ? data.gaps : [];
  const roofSeenAt = seenRoofs(data);
  let gi = 0;
  const seedOf = (bi) => {
    while (gi < gaps.length && gaps[gi] <= bi + gi) gi++;
    return bi + gi;
  };
  for (let bi = 0; bi < list.length; bi++) {
    if (bi % HOUSES_PER_STEP === 0) yield;
    const seed = seedOf(bi);
    const b = list.at(bi);
    if (!Array.isArray(b.p) || b.p.length < 3 || !(b.h > 0)) {
      if (!region || region.r0 === 0) stats.degenerate++; // once, in the first pass
      continue;
    }
    // A building more than 300 m from the circle's edge is decided by its
    // first corner (no house is 300 m long): the other pass skips it unseen.
    if (region) {
      const p0 = project(b.p[0][0], b.p[0][1]);
      const d0 = Math.hypot(p0.x - region.x, p0.z - region.z);
      if (d0 >= region.r1 + 300 * S || d0 < region.r0 - 300 * S) continue;
    }
    // i: the index in b.p, so the shop-front edges (b.s) survive the clean-up
    let pts = b.p.map((q, i) => ({ ...project(q[0], q[1]), i }));
    // drop a closing duplicate and zero-length edges
    pts = pts.filter((p, i) => {
      const n = pts[(i + 1) % pts.length];
      return Math.hypot(n.x - p.x, n.z - p.z) > 1e-4;
    });
    if (pts.length < 3) {
      if (wanted(pts[0]?.x ?? 0, pts[0]?.z ?? 0)) stats.degenerate++;
      continue;
    }
    let area2 = 0;
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const c = pts[(i + 1) % pts.length];
      area2 += a.x * c.z - c.x * a.z;
      cx += a.x;
      cz += a.z;
    }
    cx /= pts.length;
    cz /= pts.length;
    if (!wanted(cx, cz)) continue;
    if (Math.abs(area2) < 1e-6) {
      stats.degenerate++;
      continue;
    }
    if (outlineBoxes.some((o) => cx >= o.x0 && cx <= o.x1 && cz >= o.z0 && cz <= o.z1 && inPoly(cx, cz, o.poly))) {
      stats.skippedOutline++;
      continue;
    }
    // in the box of a landmark model: the model's when it stands over the
    // house (plan.cover, model-cover.js); a plan without cover masks whole
    const pm = planMask(masks.plans, cx, cz, pts);
    if (pm === 1) {
      stats.skippedPlan++;
      continue;
    }
    if (pm === 2) stats.keptInPlan++;
    if (area2 < 0) pts.reverse(); // positive area: (dz, -dx) is the outward normal
    const areaM2 = Math.abs(area2) / 2 / (S * S);
    const n = pts.length;
    const t = 2 * n + (n - 2);
    tris += t;
    let attrs = attrsOf(b, pts, area2 < 0);
    const roofSeen = roofSeenAt(bi);
    if (roofSeen) attrs = { ...(attrs || {}), roofSeen };
    // the courtyards (b.in), clockwise: their walls face into the court
    if (Array.isArray(b.in) && b.in.length) {
      const holes = [];
      for (const r of b.in) {
        const h = r.map((q) => project(q[0], q[1]));
        if (h.length < 3) continue;
        let a2 = 0;
        for (let i = 0; i < h.length; i++) a2 += h[i].x * h[(i + 1) % h.length].z - h[(i + 1) % h.length].x * h[i].z;
        if (Math.abs(a2) < 1e-6) continue;
        holes.push(a2 > 0 ? h.reverse() : h);
      }
      if (holes.length) attrs = { ...(attrs || {}), holes };
    }
    // passages (data/passages.json): a raised floor, or the openings and
    // vault of a street through the house
    if (plan) {
      const raisedM = raisedOf(plan, pts, cx, cz);
      if (raisedM > 0) {
        attrs = { ...(attrs || {}), raisedM };
        stats.raised++;
      } else {
        const cuts = cutsOf(plan, pts, attrs?.holes || []);
        if (cuts) {
          attrs = { ...(attrs || {}), cuts };
          stats.passageBuildings++;
          stats.openings += cuts.openings;
          stats.vaults += cuts.vaults.length;
          for (const c of cuts.corridors) corridors.push(c);
          for (const v of cuts.vaults) cutWays.add(v.way.id);
        }
      }
    }
    items.push({ pts, cx, cz, h: b.h, k: b.k, areaM2, far: Math.hypot(cx, cz) / S > FAR_M, tris: t, seed, attrs });
  }

  let keep = items;
  if (!region && tris > MAX_TRIS) {
    keep = items.filter((it) => !(it.far && it.areaM2 < SMALL_M2));
    stats.droppedSmall = items.length - keep.length;
    console.info(`[braga] buildings: ${tris} triangles > ${MAX_TRIS}; dropped ${stats.droppedSmall} buildings < ${SMALL_M2} m² beyond ${FAR_M} m`);
  }

  // --- pass 2: geometry per tile
  const tiles = new Map();
  const tileOf = (it) => {
    const key = `${Math.floor(it.cx / S / TILE_M)},${Math.floor(it.cz / S / TILE_M)}`;
    let t = tiles.get(key);
    if (!t) tiles.set(key, (t = { key, pos: [], nor: [], col: [], wall: [], idx: [], near: [], farCap: [], roofs: { pos: [], nor: [], col: [], wall: [], idx: [] } }));
    return t;
  };
  for (const it of keep) {
    const T = tileOf(it);
    extrudeBuilding(T, it.pts, it.h, it.k, it.areaM2, it.seed, heightAt, false, it.attrs);
    extrudeBuilding(T.roofs, it.pts, it.h, it.k, it.areaM2, it.seed, heightAt, true, it.attrs);
    stats.built++;
    if (stats.built % HOUSES_PER_STEP === 0) yield;
  }

  const material = into?.material ?? createBuildingMaterial();
  for (const T of tiles.values()) {
    yield;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(T.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(T.col, 3));
    g.setAttribute('aWall', new THREE.Float32BufferAttribute(T.wall, 4));
    // index blocks: [pitched roofs | walls and flat roofs | flat caps for
    // the pitched ones]; near draws the first two, the middle LOD the last two
    const nA = T.near.length;
    const nB = T.idx.length;
    const nC = T.farCap.length;
    const all = T.near.concat(T.idx, T.farCap);
    g.setIndex(all);
    g.userData.ranges = { near: [0, nA + nB], mid: [nA, nB + nC] };
    g.setDrawRange(0, nA + nB);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `buildings-${T.key}`;
    mesh.userData.full = g;
    if (T.roofs.idx.length) {
      const r = new THREE.BufferGeometry();
      r.setAttribute('position', new THREE.Float32BufferAttribute(T.roofs.pos, 3));
      r.setAttribute('normal', new THREE.Float32BufferAttribute(T.roofs.nor, 3));
      r.setAttribute('color', new THREE.Float32BufferAttribute(T.roofs.col, 3));
      r.setAttribute('aWall', new THREE.Float32BufferAttribute(T.roofs.wall, 4));
      r.setIndex(T.roofs.idx);
      r.boundingSphere = g.boundingSphere;
      r.boundingBox = g.boundingBox;
      mesh.userData.roofs = r;
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    stats.tiles++;
    stats.triangles += (nA + nB) / 3;
    stats.trianglesMid = (stats.trianglesMid || 0) + (nB + nC) / 3;
    stats.vertices += T.pos.length / 3;
  }
  tiles.clear(); // the per-tile build arrays are copied into the geometry
  // Very far tiles draw their roofs only: a tile wholly beyond 6 km from the
  // camera (`cam`) and 3 km from the focus. Called by src/tiles.js.
  // Tiles beyond MID from the camera draw flat caps instead of the pitched
  // roofs (the same buffers, another index range): as cheap as before.
  const VFAR = 6000 * S;
  const KEEP = 3000 * S;
  const MID = MID_M * S;
  // walk mode (main.js walkProfile, walk-lod.js): the roof-only tier from
  // vfarU, no focus keep (the focus sits by the walker), 20 % hysteresis;
  // null puts the map's 6 km / 3 km back
  if (!into) { // the second pass adds meshes to the first pass's group, which has these
  let farTier = null;
  group.userData.setFarTier = (p) => {
    farTier = p ? { vfarU: p.vfarU } : null;
  };
  group.userData.farTier = () => ({ walk: !!farTier, vfarM: Math.round((farTier ? farTier.vfarU : VFAR) / S), keepM: farTier ? 0 : Math.round(KEEP / S) });
  group.userData.updateLod = (cam, focus) => {
    const vfar = farTier ? farTier.vfarU : VFAR;
    const keep = farTier ? 0 : KEEP;
    const vfBack = farTier ? 0.8 : 0.9;
    for (const mesh of group.children) {
      const full = mesh.userData.full;
      const bs = full.boundingSphere;
      const dc = Math.hypot(bs.center.x - cam.x, bs.center.y - cam.y, bs.center.z - cam.z) - bs.radius;
      const r = full.userData.ranges;
      if (r) {
        const mid = full.drawRange.start > 0;
        const wantMid = dc > (mid ? MID * 0.9 : MID);
        if (wantMid !== mid) {
          const [s, c] = wantMid ? r.mid : r.near;
          full.setDrawRange(s, c);
        }
      }
      const roofs = mesh.userData.roofs;
      if (!roofs) continue;
      const df = Math.hypot(bs.center.x - focus.x, bs.center.z - focus.z) - bs.radius;
      const now = mesh.geometry === roofs;
      const want = df > keep && dc > (now ? vfar * vfBack : vfar);
      if (want !== now) mesh.geometry = want ? roofs : full;
    }
  };
  }
  // projected footprints, for the nature layer's masks
  // (a canopy on posts is no obstacle: the walker and the crowd pass under it)
  // solids: the walk and crowd obstacles, without the raised buildings (the
  // street runs under them); corridors: the passages the collider keeps open
  stats.passageWays = cutWays.size;
  const footprints = keep.filter((it) => it.k !== 'roof').map((it) => it.pts);
  const solids = keep.filter((it) => it.k !== 'roof' && !(it.attrs?.raisedM > 0)).map((it) => it.pts);
  if (into) {
    // the arrays are the ones the walker, the crowd and the nature masks hold
    for (const p of footprints) into.footprints.push(p);
    for (const p of solids) into.solids.push(p);
    stats.rawTris = (stats.rawTris || 0) + tris;
    return into;
  }
  stats.rawTris = tris;
  return { group, stats, material, footprints, solids, corridors, cutWays };
}
