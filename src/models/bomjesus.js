import * as THREE from 'three';
import { MAT } from './kit.js';
import { farStatue, farUrn } from './far-shapes.js';
import { bbox, centroid, edges, offset, clean } from './geom.js';
import { roofOver } from './metric.js';
import { basilica } from './bomjesus-basilica.js';
import { portico } from './bomjesus-portico.js';
import { adroParapet, fountainLanding, panel, slopeGarden } from './bomjesus-terrace.js';
import { boxGarden, globeFountain, pelicanFountain, serpentFountain, stairFountain } from './bomjesus-fountains.js';
import { funicular, isLowerStation } from './bomjesus-funicular.js';

const G = 'granite';
const GG = 'graniteGrey';
const TAU = Math.PI * 2;

const STOREY = 3.2;
const WINDOW_BAY = 3.4;
const T_LEVEL = -6; // Terreiro de Moisés below the Adro

export const VIA_SACRA = [[0, 217], [11, 219.3], [41, 229.6], [61.6, 236.7], [94, 248], [89.9, 258.5], [53.3, 254.5], [22, 262], [26.4, 276.5], [41, 283.9], [54.6, 290.4], [67.5, 296.5], [82, 302], [92, 309], [60, 318], [20, 325], [16, 345], [28.4, 368], [29.3, 383.5]];
const mirrored = (points) => [points, points.map(([x, z]) => [-x, z])];
const SOLID_SIDES = [
  ...mirrored([[10.4, 80], [10.4, 106.5], [2.6, 106.5], [2.6, 115.2]]),
  ...mirrored([[10.4, 115.2], [10.4, 171], [3, 171], [3, 177.6]]),
  ...mirrored([[3, 187.5], [3, 207.6]]),
];

const CHURCH_SQUARE = [
  [[-36, -0.8], [-12.5, -0.8], [-12.6, 23.8], [-19.2, 23.7], [-22.8, 24.3], [-32.6, 34.3], [-33.5, 40], [-36, 38]],
  [[12, -9], [31.5, -9], [33.5, 33], [32.7, 33], [24.1, 23.2], [13.1, 23.6], [12, 23.6]],
];
const STAIR_TREES = [
  [13.4, 94, 3.2, 'topiary'], [12.6, 112, 2.8, 'topiary'], [13, 121, 9, 'cypress'], [12.8, 128, 3, 'topiary'], [13.2, 135, 10, 'cypress'],
  [12.8, 142, 3, 'topiary'], [13.2, 149, 9.5, 'cypress'], [7.4, 176, 3, 'topiary'], [7.2, 192, 8.5, 'cypress'], [7, 199, 2.8, 'topiary'], [7.4, 206, 9, 'cypress'],
];
const PASSION_FIGURES = {
  [-1]: [{ pose: 'hold' }, { pose: 'down' }, { pose: 'raise', holds: null }, { pose: 'hold', holds: 'sceptre' }],
  1: [{ pose: 'raise', holds: null }, { pose: 'hold', holds: 'chalice' }, { pose: 'hold', holds: 'sceptre' }, { pose: 'hold' }],
};
const SIDE_FIGURES = {
  sight: [{ pose: 'hold', holds: 'tablets' }, { pose: 'hold', holds: 'book' }],
  hearing: [{ pose: 'hold', holds: 'harp' }, { pose: 'raise', holds: 'harp' }],
  smell: [{ pose: 'hold', holds: 'lamb' }, { pose: 'raise', holds: 'palm' }],
  taste: [{ pose: 'hold', holds: 'book' }, { pose: 'hold', holds: 'chalice' }],
  touch: [{ pose: 'raise', holds: null }, { pose: 'pray' }],
  faith: [{ pose: 'pray' }, { pose: 'hold', holds: 'book' }],
  hope: [{ pose: 'raise', holds: null }, { pose: 'raise', holds: 'palm' }],
  charity: [{ pose: 'hold', holds: 'book' }, { pose: 'raise', holds: 'palm' }],
};

// Pad profile (local metres -> level rel. the Adro): the Adro and the
// basilica level at 0, easing down under the Adro's front wall to 1.5 m
// below the Terreiro floor (so the coarse terrain mesh never shows through
// the paving).
function padLevel(x, z) {
  if (z <= 30) return 0;
  if (z >= 47) return T_LEVEL - 1.5;
  return ((z - 30) / 17) * (T_LEVEL - 1.5);
}

// Wall in a vertical plane along z at x: top from (zA, yA) to (zB, yB),
// solid down to yBot, thickness t; optional coping.
function sideWall(k, x, zA, zB, yA, yB, yBot, t, color, coping = G) {
  const s = new THREE.Shape([new THREE.Vector2(zA, yBot), new THREE.Vector2(zB, yBot), new THREE.Vector2(zB, yB), new THREE.Vector2(zA, yA)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  g.translate(0, 0, -t / 2);
  g.rotateY(-Math.PI / 2); // shape x -> z, extrusion -> x
  k.add(g, color, { flat: true, x });
  if (coping) k.segment([x, yA + 0.12, zA], [x, yB + 0.12, zB], t + 0.3, 0.3, coping);
}

// Wall in a vertical plane across x at z: top from (xA, yA) to (xB, yB).
function crossWall(k, z, xA, xB, yA, yB, yBot, t, color, coping = G) {
  const s = new THREE.Shape([new THREE.Vector2(xA, yBot), new THREE.Vector2(xB, yBot), new THREE.Vector2(xB, yB), new THREE.Vector2(xA, yA)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  g.translate(0, 0, -t / 2);
  k.add(g, color, { flat: true, z });
  if (coping) k.segment([xA, yA + 0.12, z], [xB, yB + 0.12, z], t + 0.3, 0.3, coping);
}

// Flight climbing along -x (dir = -1) or +x (dir = +1): run from x0 to x1,
// strip centred on z with depth w, from y0 up by rise, solid down to yBot.
function flightX(k, x0, x1, z, w, y0, rise, yBot) {
  const run = Math.abs(x1 - x0);
  const n = Math.max(4, Math.round(rise / 0.24));
  const dir = Math.sign(x1 - x0);
  k.push({ x: (x0 + x1) / 2, y: y0, z, ry: dir > 0 ? -Math.PI / 2 : Math.PI / 2 });
  k.stairs(w, run, rise, n, 'graniteLight', 0, 0, 0, { below: y0 - yBot });
  k.pop();
}

// Flight climbing toward -z from zB (bottom) to zA (top), width w at x.
function flightZ(k, x, zA, zB, w, yB, rise, yBot) {
  const run = zB - zA;
  const n = Math.max(4, Math.round(rise / 0.24)); // long flights: coarser treads
  k.stairs(w, run, rise, n, 'graniteLight', x, yB, (zA + zB) / 2, { below: yB - yBot });
}

// Obelisk pinnacle (the stair's granite finials, photo bom-jesus.jpg): a
// pedestal with its cap moulding, a tapering four-sided shaft, a ball and
// a spike on top.
function obelisk(k, h, color, x, y, z) {
  const pw = h * 0.26;
  k.frustum(pw, pw, pw * 1.18, pw * 1.18, h * 0.25, color, x, y, z, { noBottom: true }); // pedestal flaring to its cap
  k.frustum(pw * 0.62, pw * 0.62, pw * 0.2, pw * 0.2, h * 0.55, color, x, y + h * 0.25, z, { noBottom: true });
  k.sphere(h * 0.065, color, x, y + h * 0.86, z, { seg: 5, rings: 3, flat: true });
  k.cone(h * 0.025, h * 0.08, 4, color, x, y + h * 0.92, z);
}

function finial(k, kind, color, x, y, z) {
  if (kind === 'urn') {
    k.box(0.62, 0.55, 0.62, color, x, y, z);
    farUrn(k, { r: 1.5, h: 1.5 }, color, x, y + 0.55, z);
  } else obelisk(k, kind === 'tall' ? 2.6 : 2.3, color, x, y, z);
}

function stonePyramid(k, points, y, rise, color) {
  const [cx, cz] = centroid(points);
  const positions = [];
  points.forEach(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length];
    const outward = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0;
    const [first, second] = outward ? [[bx, bz], [ax, az]] : [[ax, az], [bx, bz]];
    positions.push(first[0], y, first[1], second[0], y, second[1], cx, y + rise, cz);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  k.add(geometry, color, { flat: true, mat: MAT.ashlar });
}

function chapel(k, poly, ground, tx, tz) {
  const pts = clean(poly, 1.1); // round chapels: drop every other OSM vertex
  const gs = pts.map(([x, z]) => ground(x, z));
  const y0 = Math.max(...gs) + 0.3;
  const yb = Math.min(...gs) - 1.5;
  const [cx, cz] = centroid(pts);
  const b = bbox(pts);
  const r = Math.min(b.w, b.d) / 2;
  const h = 5.5;
  const roof = Math.min(4.5, r * 1.25);
  k.prism(pts, yb, y0 - yb + h, 'plaster');
  for (const e of edges(pts)) {
    k.push({ x: e.mx, y: yb, z: e.mz, ry: e.ry });
    for (const side of [-1, 1]) panel(k, 0.4, y0 - yb + h, GG, side * (e.len / 2 - 0.2), 0, 0.03);
    k.pop();
  }
  k.prism(offset(pts, 0.12), y0 + h - 0.35, 0.55, GG);
  k.prism(offset(pts, 0.45), y0 + h + 0.2, 0.4, GG);
  stonePyramid(k, offset(pts, 0.3), y0 + h + 0.6, roof, GG);
  farUrn(k, { r: 1.3, h: 1.3 }, G, cx, y0 + h + 0.4 + roof, cz);
  // door on the edge facing the path
  let best = null;
  for (const e of edges(pts)) {
    const d = Math.hypot(e.mx - tx, e.mz - tz);
    if (e.len > 1.6 && (!best || d < best.d)) best = { e, d };
  }
  if (best) {
    const e = best.e;
    k.push({ x: e.mx, y: y0, z: e.mz, ry: e.ry });
    k.box(1.3, 2.7, 0.1, 'lampGreen', 0, 0, 0.02);
    for (const side of [-1, 1]) k.box(0.28, 2.95, 0.3, GG, side * 0.8, 0, 0.16);
    k.box(2.1, 0.5, 0.42, GG, 0, 2.95, 0.2);
    k.carving('portal', { w: 1.3, h: 2.75 });
    k.pop();
  }
}

// Plain context building (hotel, house) on an OSM polygon on the slope.
function house(k, poly, ground, h, color = 'plaster') {
  const pts = clean(poly, 0.6);
  if (pts.length < 3) return;
  const gs = pts.map(([x, z]) => ground(x, z));
  const y0 = gs.reduce((a, v) => a + v, 0) / gs.length;
  const yb = Math.min(...gs) - 1;
  k.prism(pts, yb, y0 - yb + h, color);
  k.prism(offset(pts, 0.3), y0 + h - 0.45, 0.45, G); // eaves band
  for (const e of edges(pts)) {
    const across = Math.floor((e.len - 1.5) / WINDOW_BAY);
    const earth = Math.max(ground(e.mx + e.nx, e.mz + e.nz), yb);
    k.push({ x: e.mx, y: 0, z: e.mz, ry: e.ry });
    for (let sill = y0 + h - 3.1; sill > earth + 0.4; sill -= STOREY) {
      for (let i = 0; i < across; i++) {
        const along = (i - (across - 1) / 2) * WINDOW_BAY;
        panel(k, 1.6, 2.2, G, along, sill - 0.25, 0.04);
        panel(k, 1.1, 1.7, 'glass', along, sill, 0.07);
      }
    }
    k.pop();
  }
  const b = bbox(pts);
  roofOver(k, pts, y0 + h, Math.min(3.2, Math.min(b.w, b.d) * 0.22), 'terracotta', 'hip');
  return y0 + h;
}

// ------------------------------------------------------------ the builder
function bomJesus(k, { footprint: fp, dims }) {
  const ground = fp.drawn;
  k.groundLine = (x, z) => ground(x, z);
  const gAxis = (z, half = 11) => Math.max(ground(-half, z), ground(0, z), ground(half, z));

  // --- designed stair levels: the DEM on the axis plus a lift that fades
  // from the raised Terreiro (z 80) to the foot (z 214)
  const Z_TOP = 82.3;
  const Z_FOOT = 214;
  const liftTop = T_LEVEL - fp.rawGround(0, Z_TOP);
  const lev = (z) => {
    const t = THREE.MathUtils.clamp((z - Z_TOP) / (Z_FOOT - Z_TOP), 0, 1);
    const want = fp.rawGround(0, z) + liftTop + (0.4 - liftTop) * t;
    return Math.min(T_LEVEL, Math.max(want, gAxis(z) + 0.4));
  };

  k.begin('main');
  basilica(k, fp, dims);
  k.end('main');

  // --- Adro: the paved terrace in front of the church, balustrade, statues
  const adro = fp.part(/Adro do Bom Jesus/);
  if (adro) {
    const pts = clean(adro.pts);
    k.prism(pts, -9, 9, G);
    k.prism(pts, -0.05, 0.1, 'graniteLight', { mat: MAT.smooth });
    for (const side of CHURCH_SQUARE) k.prism(side, -0.5, 0.53, 'graniteLight', { mat: MAT.smooth });
    adroParapet(k, pts,(side, from, length) => {
      obelisk(k, 5.6, G, side * from, 1.15, 0);
      for (let i = 0; i < 4; i++) {
        const along = side * (from + 2.8 + (i * (length / 2 - from - 3.5)) / 3);
        k.box(0.9, 1.15, 0.8, G, along, 0, 0);
        k.frustum(1.15, 1.15, 0.85, 0.85, 1.7, G, along, 1.15, 0, { noBottom: true });
        farStatue(k, 2.1, 'graniteLight', along, 2.85, 0, PASSION_FIGURES[side][i]);
      }
    });
    for (const sx of [-1, 1]) for (const z of [30, 40]) k.lamp(4.5, sx * 20, 0, z, { color: 'iron' });
  }

  // --- Terreiro de Moisés, with the Moses fountain and two stairs up
  const tm = fp.part(/Terreiro de Moisés/);
  if (tm) {
    const pts = clean(tm.pts);
    const yb = Math.min(...pts.map(([x, z]) => ground(x, z))) - 2;
    k.prism(pts, yb, T_LEVEL - yb, 'plaster');
    k.prism(pts, T_LEVEL - 0.05, 0.1, 'graniteLight', { mat: MAT.smooth });
    for (const e of edges(pts)) {
      if (e.nz < 0.5 && Math.abs(e.nx) < 0.8) continue;
      if (e.len < 2 || e.mz < 60) continue;
      k.push({ x: e.mx, y: T_LEVEL, z: e.mz, ry: e.ry });
      k.box(e.len + 0.3, 1.1, 0.45, 'plaster', 0, 0, -0.2);
      k.box(e.len + 0.5, 0.25, 0.7, G, 0, 1.1, -0.2);
      k.pop();
    }
    k.box(24.6, 3, 9, 'graniteLight', 0, T_LEVEL - 2.96, 55.2);
    fountainLanding(k, T_LEVEL);
    pelicanFountain(k, T_LEVEL, 51);
    boxGarden(k, T_LEVEL, 67);
    for (const side of [-1, 1]) slopeGarden(k, side, T_LEVEL);
    for (const side of [-1, 1]) {
      obelisk(k, 5.6, G, side * 4.3, T_LEVEL + 0.05, 78);
      for (const z of [61, 68]) {
        k.box(0.95, 1.7, 0.95, G, side * 14.8, T_LEVEL, z);
        farUrn(k, { r: 1.5, h: 1.5 }, G, side * 14.8, T_LEVEL + 1.7, z);
      }
    }
  }
  // chapels of São Pedro and Maria Madalena flank the top of the stair
  for (const re of [/Capela de São Pedro/, /Capela de Maria Madalena/]) {
    const p = fp.part(re);
    if (p) chapel(k, p.pts, ground, 0, 84);
  }

  // --- zigzag: bands of two flights per side, a fountain on each riser
  // of the central spine, white walls with granite copings, pinnacles
  const XI = 1.8;
  const XO = 8.4;
  const XS = 10.6;
  // topExtra / bottomExtra: landings beyond the first / last band (m)
  // senses: the fountain of each band, top band first
  const zigzag = (bounds, topExtra, bottomExtra, themes, top) => {
    {
      // top landing: the upper half of the first band and above
      const z0 = bounds[0] - topExtra;
      const z1 = (bounds[0] + bounds[1]) / 2;
      const L = lev(bounds[0]);
      const yb = gAxis(z1) - 2;
      k.box(XO * 2, L - yb, z1 - z0, 'graniteLight', 0, yb, (z0 + z1) / 2);
      // bottom landing below the last band, full width
      const zb = bounds[bounds.length - 1];
      const Lb = lev(zb);
      const yb2 = gAxis(zb + bottomExtra) - 2;
      k.box(XS * 2 - 0.6, Lb - yb2, bottomExtra, 'graniteLight', 0, yb2, zb + bottomExtra / 2);
      const face = zb + bottomExtra + 0.03;
      for (const side of [-1, 1]) {
        panel(k, 7.4, Lb - yb2 - 0.35, 'white', side * 6.5, yb2, face);
        for (const x of [3, 6.5, 9.9]) panel(k, 0.6, Lb - yb2, GG, side * x, yb2, face + 0.03);
      }
    }
    for (let i = 0; i < bounds.length - 1; i++) {
      const zHi = bounds[i]; // upper edge (uphill)
      const zLo = bounds[i + 1];
      const D = zLo - zHi;
      const zMid = (zHi + zLo) / 2;
      const Lt = lev(zHi);
      const Lb = lev(zLo);
      const R = Lt - Lb;
      const Lm = Lb + R / 2;
      const yBot = Math.min(ground(-XS, zLo), ground(XS, zLo), ground(0, zLo)) - 2;
      // central landings: at Lb spanning the lower half of this band
      k.box(XI * 2, Lb - yBot, D / 2, 'graniteLight', 0, yBot, zMid + D / 4);
      if (i) k.box(XI * 2, Lt - yBot, D / 2, 'graniteLight', 0, yBot, zMid - D / 4);
      // the riser under the Lt landing, with the fountain of the sense/virtue
      stairFountain(k, Lb, zMid, Math.min(3.4, R + 0.4), themes[i]);
      for (const sx of [-1, 1]) {
        // lower flight outward (strip zMid..zLo), upper flight inward (zHi..zMid)
        flightX(k, sx * XI, sx * XO, zMid + D / 4, D / 2, Lb, R / 2, yBot);
        flightX(k, sx * XO, sx * XI, zHi + D / 4, D / 2, Lm, R / 2, yBot);
        // side landing, white on its faces
        k.box(XS - XO, Lm - yBot, D, 'white', (sx * (XO + XS)) / 2, yBot, zMid);
        k.box(XS - XO + 0.3, 0.25, D + 0.1, GG, (sx * (XO + XS)) / 2, Lm - 0.2, zMid);
        // walls: front of the lower flight "/", divider under the upper "\"
        crossWall(k, zLo - 0.2, sx * XI, sx * XO, Lb + 1.1, Lm + 1.1, yBot, 0.5, 'white', GG);
        crossWall(k, zMid, sx * XI, sx * XO, Lt + 1.1, Lm + 1.1, Lb, 0.5, 'white', GG);
        for (const [x, top] of [[XI + 0.35, Lb], [XO - 0.35, Lm]]) panel(k, 0.7, top + 1.05 - yBot, GG, sx * x, yBot, zLo + 0.08);
        panel(k, 0.7, Lt + 0.9 - Lb, GG, sx * (XI + 0.35), Lb, zMid + 0.28);
        // outer wall of the side landing
        sideWall(k, sx * (XS - 0.25), zHi, zLo, Lm + 1.1, Lm + 1.1, yBot, 0.5, 'white', GG);
        // pinnacles at the corners, a statue on the side landing
        finial(k, top, GG, sx * XO, Lm + 1.35, zLo - 0.2);
        finial(k, top, GG, sx * (XI + 0.2), Lb + 1.35, zLo - 0.2);
        k.frustum(1.05, 1.05, 0.75, 0.75, 1.1, GG, sx * (XS - 0.5), Lm + 1.35, zMid, { noBottom: true });
        farStatue(k, 1.9, GG, sx * (XS - 0.5), Lm + 2.45, zMid, { ry: sx * -0.35, ...SIDE_FIGURES[themes[i]][sx < 0 ? 0 : 1] });
      }
    }
  };
  // Três Virtudes: 3 bands, fountains at the OSM points z 85.8, 92.8, 99.7
  const V = [82.3, 89.3, 96.25, 103.2];
  // (pilgrims climb Faith, Hope, Charity)
  zigzag(V, 2.6, 3.45, ['charity', 'hope', 'faith'], 'urn');
  // straight central flight (OSM z 101.9 - 115.4) between the two zigzags
  const zC0 = 103.2 + 3.45;
  const zC1 = 115.1;
  flightZ(k, 0, zC0, zC1, 4.4, lev(118.5), lev(103.2) - lev(118.5), gAxis(zC1) - 2);
  sideWall(k, -2.45, zC0, zC1, lev(103.2) + 1.1, lev(118.5) + 1.1, gAxis(zC1) - 2, 0.5, 'white', GG);
  sideWall(k, 2.45, zC0, zC1, lev(103.2) + 1.1, lev(118.5) + 1.1, gAxis(zC1) - 2, 0.5, 'white', GG);
  // Cinco Sentidos: 5 bands, fountains at z 121.8 .. 148.7
  const Sn = [118.5, 125.2, 131.9, 138.6, 145.3, 152];
  // (climbing: Sight, Hearing, Smell, Taste, Touch)
  zigzag(Sn, 3.4, 3.35, ['touch', 'taste', 'smell', 'hearing', 'sight'], 'tall');
  const woundsYard = Math.max(lev(170.8), gAxis(155.8, 6) + 0.1);
  // Cinco Chagas: the loop of side flights round the fountain wall
  {
    const zTop = 155.35;
    const zBot = 167.8;
    const Ltop = lev(152);
    const Lbot = woundsYard;
    const yBot = gAxis(zBot + 3) - 2;
    k.box(XS * 2 - 1, Lbot - yBot, zBot + 3.2 - zTop, 'graniteLight', 0, yBot, (zTop + zBot + 3.2) / 2);
    crossWall(k, zTop, -6.2, 6.2, Ltop + 1.1, Ltop + 1.1, Lbot, 0.8, 'white', GG);
    stairFountain(k, Lbot, zTop + 0.4, 4.2, 'chagas');
    for (const sx of [-1, 1]) {
      flightZ(k, sx * 7.6, zTop, zBot, 2.6, Lbot, Ltop - Lbot, yBot);
      sideWall(k, sx * 9.1, zTop, zBot, Ltop + 1.1, Lbot + 1.1, yBot, 0.4, 'white', GG);
      sideWall(k, sx * 6.1, zTop, zBot, Ltop + 1.1, Lbot + 1.1, Lbot, 0.4, 'white', GG);
      obelisk(k, 2.4, GG, sx * 9.1, Lbot + 1.3, zBot);
      obelisk(k, 2.4, GG, sx * 9.1, Ltop + 1.3, zTop);
    }
    // basin of the Cinco Chagas (OSM water part)
    const wat = fp.parts.find((p) => p.tag === 'water' && p.pts.length > 5 && Math.abs(centroid(p.pts)[1] - 157) < 4);
    if (wat) {
      k.prism(clean(offset(wat.pts, 0.5)), Lbot, 0.7, G);
      k.prism(clean(wat.pts), Lbot + 0.45, 0.2, 'water');
    }
  }
  {
    const kerb = (z) => gAxis(z, 3) + 0.12;
    const road = { near: 177.8, far: 187.3, middle: 182.5, clear: 4.5 };
    const deck = Math.min(kerb(road.middle) + road.clear + 0.8, lev(171) - 0.6);
    const flights = [
      { top: 171, foot: road.near, high: woundsYard, low: deck },
      { top: road.far, foot: 207.6, high: deck, low: kerb(209) },
    ];
    const span = road.far - road.near;
    const roadLow = Math.min(ground(-3.3, road.middle), ground(3.3, road.middle)) - 0.4;
    k.push({ x: 0, y: roadLow, z: road.middle, ry: Math.PI / 2 });
    k.gate(span, deck - roadLow, 6.6, [{ x: 0, w: span - 1.6, h: deck - roadLow - 0.8 }], G);
    k.pop();
    k.box(6.6, 0.08, span, 'graniteLight', 0, deck, road.middle, { mat: MAT.smooth });
    for (const sx of [-1, 1]) {
      k.box(0.6, 1.1, span, 'white', sx * 3, deck, road.middle);
      k.box(0.9, 0.25, span, G, sx * 3, deck + 1.1, road.middle);
    }
    for (const { top, foot, high, low } of flights) {
      const yBot = Math.min(ground(-3, foot), ground(3, foot), ground(0, foot)) - 1.5;
      flightZ(k, 0, top, foot, 5.4, low, high - low, yBot);
      for (const sx of [-1, 1]) {
        sideWall(k, sx * 3, top, foot, high + 1.1, low + 1.1, yBot, 0.6, 'white', G);
        obelisk(k, 2.4, G, sx * 3, high + 1.3, top + 0.4);
        obelisk(k, 2.4, G, sx * 3, low + 1.3, foot - 0.4);
      }
    }
    const square = kerb(209);
    const below = Math.min(ground(-6, 216), ground(6, 216), ground(0, 216));
    k.box(12, square - below + 1, 5.4, 'graniteLight', 0, below - 1, 210.3);
    flightZ(k, 0, 213, 216, 6, below + 0.1, square - below - 0.1, below - 1);
    for (const sx of [-1, 1]) serpentFountain(k, sx * 4.7, square, 210.6);
  }
  // chapels beside the stair and along the Via Sacra, on their polygons
  for (const p of fp.partsOf('church')) {
    // (the two drawn above; the Via Sacra's «Aparição de Jesus a Maria
    // Madalena» chapel is a different one and stays)
    if (/Basílica|Capela de São Pedro|Capela de Maria Madalena/.test(p.name || '')) continue;
    const [cx, cz] = centroid(p.pts);
    chapel(k, p.pts, ground, cx > 0 ? cx - 6 : cx + 6, cz);
  }

  // --- Via Sacra: the zigzag path from the foot down to the Pórtico,
  // through the OSM stair points in the woods
  const path = VIA_SACRA;
  for (let i = 1; i < path.length; i++) {
    const [x0, z0] = path[i - 1];
    const [x1, z1] = path[i];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 16));
    for (let j = 0; j < n; j++) {
      const a = [x0 + ((x1 - x0) * j) / n, z0 + ((z1 - z0) * j) / n];
      const b = [x0 + ((x1 - x0) * (j + 1)) / n, z0 + ((z1 - z0) * (j + 1)) / n];
      k.segment([a[0], ground(a[0], a[1]) - 0.15, a[1]], [b[0], ground(b[0], b[1]) - 0.15, b[1]], 3, 0.5, 'sand', { mat: MAT.smooth, ext: 0.4 });
    }
  }
  // the Pórtico (1723): gate with pinnacled piers on its OSM polygon
  const po = fp.part(/Pórtico/);
  if (po) {
    const pts = clean(po.pts);
    const [cx, cz] = centroid(pts);
    const e = edges(pts).reduce((a, b) => (b.len > a.len ? b : a));
    const y = Math.max(...pts.map(([x, z]) => ground(x, z)));
    const turn = e.nz > 0 ? e.ry : e.ry + Math.PI;
    k.push({ x: cx, y, z: cz, ry: turn });
    portico(k, (side) => ground(cx + side * 14.5 * Math.cos(turn) + 3.5 * Math.sin(turn), cz - side * 14.5 * Math.sin(turn) + 3.5 * Math.cos(turn)) - y);
    k.pop();
  }

  const lowerStation = fp.parts.find(isLowerStation);
  funicular(k, { ground, house: (pts, height, color) => house(k, pts, ground, height, color), lowerStation });

  // --- hotels and houses of the sanctuary on their OSM polygons
  for (const p of fp.partsOf('building')) {
    if (/Pórtico/.test(p.name || '') || p === lowerStation) continue;
    // the far hotels (beyond the chapels and stairs) are left out
    const [bx, bz] = centroid(p.pts);
    if (bx > 100 || bx < -120 || bz < -120) continue;
    house(k, p.pts, ground, /Colunata/.test(p.name || '') ? 6 : 9);
    if (Math.abs(bx + 25) < 6 && Math.abs(bz + 15) < 8) {
      const front = edges(clean(p.pts, 0.6)).filter((e) => e.nz > 0.8).reduce((a, b) => (b.mz > a.mz ? b : a));
      k.push({ x: front.mx, z: front.mz, ry: front.ry });
      k.carving('printsHouse', {});
      k.pop();
    }
  }
  // Terreiro dos Evangelistas (paved, with its fountain)
  const ev = fp.part(/Terreiro dos Evangelistas/);
  // (the square itself is level in reality but lies on a 30 % slope of the
  // coarse DEM: only its fountain is drawn, the chapels stand round it)
  if (ev) {
    const [cx, cz] = centroid(clean(ev.pts));
    // the basin stands level on the slope: its rim clears the drawn ground
    // all round (the centre's level sank its uphill half under it), and it
    // is a ring round the water (a solid drum hid the water)
    const ring = (r) => Array.from({ length: 28 }, (_, i) => [cx + Math.cos((i / 28) * TAU) * r, cz + Math.sin((i / 28) * TAU) * r]);
    const rim = ring(3.6).map(([x, z]) => fp.drawn(x, z));
    const y = Math.max(...rim) - 0.35;
    const yBot = Math.min(...rim) - 1.5;
    k.prism(ring(3.6), yBot, y + 0.8 - yBot, G, { holes: [ring(3.1)] });
    k.prism(ring(3.1), yBot, y + 0.6 - yBot, 'water', { emit: 0.12, mat: MAT.water });
    globeFountain(k, cx, y + 0.3, cz);
    k.marker('fountain', cx, y + 0.7, cz, { kind: 'basin', name: 'Terreiro dos Evangelistas', r: 3.1 });
  }
  // Fonte do Lago (OSM node 5489902834, north of the lake): only a point
  // and a name in OSM, so a plain round granite basin with one jet
  // (estimate), level, its rim clear of the DEM
  const fl = fp.part(/Fonte do Lago/);
  if (fl) {
    const [lx, lz] = fl.pts[0];
    const gs = Array.from({ length: 8 }, (_, i) => fp.drawn(lx + Math.cos((i / 8) * TAU) * 1.7, lz + Math.sin((i / 8) * TAU) * 1.7));
    const yr = Math.max(...gs) + 0.5; // rim top
    const ring = (r) => Array.from({ length: 20 }, (_, i) => [lx + Math.cos((i / 20) * TAU) * r, lz + Math.sin((i / 20) * TAU) * r]);
    k.prism(ring(1.7), Math.min(...gs) - 0.8, yr - Math.min(...gs) + 0.8, G, { holes: [ring(1.4)] });
    k.prism(ring(1.4), Math.min(...gs) - 0.8, yr - 0.15 - Math.min(...gs) + 0.8, 'water', { emit: 0.12, mat: MAT.water });
    k.cyl(0.12, 0.16, 0.3, 8, G, lx, yr - 0.2, lz);
    k.marker('fountain', lx, yr - 0.15, lz, { kind: 'jet', name: 'Fonte do Lago', r: 1.4, nozzle: 0.15 });
  }
  // ponds of the park (the large lake behind the basilica spans 23 m of
  // DEM slope and cannot lie level on it: left to the terrain layer)
  for (const p of fp.partsOf('water')) {
    if (p.pts.length < 6 || Math.abs(centroid(p.pts)[1] - 157) < 4) continue;
    const pts = clean(p.pts);
    const gs = pts.map(([x, z]) => ground(x, z));
    const [px, pz] = centroid(pts);
    if (Math.max(...gs) - Math.min(...gs) > 4 || px > 112 || px < -200 || pz < -140) continue;
    const y = Math.min(...gs);
    k.prism(offset(pts, 0.4), y - 4, 4.7, G);
    k.prism(pts, y - 0.4, 1.05, 'water');
  }

  for (const sx of [-1, 1]) {
    for (const [away, z, height, kind] of STAIR_TREES) {
      const x = sx * away;
      k.tree(x, ground(x, z) - 0.2, z, height, { kind });
    }
  }
}
bomJesus.metric = true;
bomJesus.rule = {
  ownGround: [
    { points: [[0, 78], [0, 168]], widthM: 23 },
    { points: [[0, 168], [0, 217]], widthM: 8 },
    { points: VIA_SACRA, widthM: 3.6 },
  ],
  solidSides: SOLID_SIDES.map((points) => ({ points, widthM: 0.5 })),
  base: { part: /Adro do Bom Jesus/, stat: 'mean' },
  view: -0.13,
  frame: { x0: -40, x1: 40, z0: -30, z1: 170, y0: -40 }, // basilica, Adro and the zigzags
  pad: { parts: [/Basílica/, /Adro do Bom Jesus/, /Terreiro de Moisés/], level: padLevel },
  // the sanctuary proper: basilica, terraces, stairs, chapels, funicular,
  // Pórtico (the far hotels and the park lake are left to the city layer)
  extent: [/Capela/, /Escadórios/, /Terreiro/, /Adro/, /Elevador/, /Pórtico/, /Colunata/, 'stairs', 'church', 'square', 'funicular'],
  note: 'whole sanctuary on its OSM parts; only the Adro, basilica and Terreiro are padded; the stair and the Via Sacra climb the DEM',
};

export default { 'bom-jesus': bomJesus };
