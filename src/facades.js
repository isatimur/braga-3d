// Ordinary buildings up close: pitched roofs and facades by district.
// DOM-free (the tile worker imports it through buildings.js).
//
// Zones, by distance from the city's historic centre (data/buildings.json
// `hist`, set by buildings.js before the first extrusion):
//   historic  <= 900 m   granite ground floor, plaster or azulejo above,
//                        tall narrow windows with wooden shutters, iron
//                        balconies, shop fronts on the main streets;
//   ring      <= 2200 m  19th-20th c. plaster in Braga's palette, regular
//                        windows, a granite plinth;
//   outer                houses (<= 300 m2, low): plaster, sparse windows;
//                        apartment blocks and anything tall: concrete and
//                        glass bands; sheds: metal with a high window strip.
// The style and a seed ride in the wall attribute aWall.w (style * 2 +
// seed), a shop-front edge in aWall.z (+1000); the fragment shader below
// draws everything from those, no textures.
//
// Roofs: OSM roof:shape when tagged; otherwise houses and small buildings
// get gabled or hipped roofs on their oriented minimum-area rectangle
// (clipped to the footprint when it is not a rectangle), about 30 degrees,
// ridge at most 3.5 m; large, complex, commercial and industrial buildings
// stay flat, with a parapet and some rooftop boxes. The roof is the lower
// envelope of a few planes, one per rectangle side (plus a flat cap), so a
// facet is the footprint clipped to the convex region where its plane is
// lowest, and a wall's top follows the same envelope (gable triangles).
// A building round courtyards (OSM inner rings) gets walls round each court
// and, where it would pitch, a roof over its wings (courtRoof), else flat.
import { ShapeUtils, Vector2 } from 'three';
import { S } from './geo.js';
import { archY } from './passages.js';

// ------------------------------------------------------------ config
// ?facades=0: flat roofs and the old window grid everywhere (A/B, escape hatch)
const CFG = { cx: 0, cz: 0, has: false, lite: false, off: new URLSearchParams(globalThis.location?.search || '').get('facades') === '0' };
// centre: world {x, z} of the historic centre (null: no historic zone)
export function setFacadeConfig({ centre = undefined, lite = undefined, off = undefined } = {}) {
  if (centre !== undefined) {
    CFG.has = !!centre;
    CFG.cx = centre ? centre.x : 0;
    CFG.cz = centre ? centre.z : 0;
  }
  if (lite !== undefined) CFG.lite = !!lite;
  if (off !== undefined) CFG.off = !!off;
}
export const getFacadeConfig = () => ({ centre: CFG.has ? { x: CFG.cx, z: CFG.cz } : null, lite: CFG.lite, off: CFG.off });

export const HIST_M = 900;
export const SCHOOL_HIP_M2 = 700; // a school this small (and regular, low) gets a tiled hip roof
export const RING_M = 2200;
export const STYLE = { LEGACY: 0, HIST: 1, AZUL: 2, RING: 3, MODERN: 4, HOUSE: 5, IND: 6, SCHOOL: 7, CHURCH: 8, CIVIC: 9 };
// Churches and bell towers (kind 'church' | 'tower') carry aWall.w =
// CHURCH_W + seed (+ 1 for a tower), above every style * 2 + seed, and their
// own wall coordinates (extrudeRoofed): x metres from the wall's start, z =
// 2000 * round(wall length * 4) + 1000 * (entrance front) + eave height.
export const CHURCH_W = 64;

// metres from the historic centre (Infinity without one)
export function centreDist(x, z) {
  return CFG.has ? Math.hypot(x - CFG.cx, z - CFG.cz) / S : Infinity;
}

// ------------------------------------------------------------ colours
// sRGB hex -> linear rgb [r, g, b]
const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function hexLinear(hex) {
  const n = typeof hex === 'number' ? hex : parseInt(String(hex).replace('#', ''), 16);
  if (!Number.isFinite(n)) return null;
  return [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)];
}
const L = (list) => list.map(hexLinear);
// Braga's plaster: white and cream most, then ochre, pale pink, pale blue;
// a few granite fronts in the centre
const PAL = {
  [STYLE.HIST]: L([0xece7dc, 0xe8dfcc, 0xe4d4b2, 0xd9b26a, 0xdcb5a9, 0xbccad3, 0xb3aa9b, 0xe9e4da]),
  [STYLE.AZUL]: L([0xe9e6de]),
  [STYLE.RING]: L([0xe9e3d6, 0xe4d6b9, 0xdbb577, 0xdcbaab, 0xc2ced4, 0xe6dfcf, 0xcfd2bd]),
  [STYLE.MODERN]: L([0xd8d5ce, 0xcac6bd, 0xe2ded4, 0xbab5ab, 0xd3cab9]),
  [STYLE.HOUSE]: L([0xefe9de, 0xece4d2, 0xe6d6b4, 0xe2c99e, 0xdfc4b8, 0xd5d5cc]),
  [STYLE.IND]: L([0xaaa9a4, 0xa0a6aa, 0xb7b0a0, 0x929a9e]),
  [STYLE.LEGACY]: L([0xcfc2aa, 0xd8d0c0, 0xb9ad99, 0xc9ae86, 0xcdb7a6, 0xa89f92]),
  // the schools (buildings on an OSM school site, scripts/fetch-schools.mjs):
  // white and cream render, pale yellow, salmon, light concrete
  [STYLE.SCHOOL]: L([0xeeeae0, 0xe9dfc6, 0xe8d49c, 0xe3c1a6, 0xd6d3cb, 0xe6e2d6]),
  // churches and chapels of the Minho: whitewash with granite trim, some
  // all-granite fronts
  [STYLE.CHURCH]: L([0xf1eee6, 0xeeebe2, 0xebe5d6, 0xe7ddc6, 0xc6beac, 0xb9b09e]),
  // museums, theatres, libraries, town halls, convents: render in white,
  // cream and pale ochre, dressed granite
  [STYLE.CIVIC]: L([0xebe6da, 0xe7dcc2, 0xdccaa2, 0xcfc6b3, 0xbfb7a6, 0xe2d2c6]),
};
// the granite of crosses, bell-cotes and trim (linear), the bells' bronze
const CHURCH_STONE = hexLinear(0xa39b8a);
const BELL = hexLinear(0x5a4630);
const MATERIAL = { stone: 0xb0a898, brick: 0xa45c42, concrete: 0xbcb9b1, glass: 0x71889a, wood: 0x8c6c4c, metal: 0x9ca2a6 };
// terracotta, new and weathered
const TERRACOTTA = L([0xb4623f, 0xa85a3c, 0x9e5238, 0xbc6c48, 0x914d37, 0xab6649, 0xc1734e, 0x9a5a44]);
const FLAT_ROOF = L([0x7d786f, 0x8f8a80, 0x6f6c66]);
const CLUTTER = hexLinear(0xa5a39d);

// ------------------------------------------------------------ style
// k: OSM kind (or 'ms'); hM: wall height (m); a: attrs ({ m, wc, ... })
// hOwn (optional): the building's own height (m), without the extra wall a
// slope adds on its low side (a convent on a hillside is not a tower)
export function facadeStyle(x, z, k, areaM2, hM, a, h1, hOwn = hM) {
  if (CFG.off) return STYLE.LEGACY;
  const d = centreDist(x, z);
  const m = a?.m;
  if (k === 'church' || k === 'tower') return STYLE.CHURCH;
  // a museum, theatre, library or town hall (not a glass block or a tower)
  if (k === 'civic' && m !== 'glass' && m !== 'metal' && Math.min(hM, hOwn) <= 30) return STYLE.CIVIC;
  if (k === 'industrial' || m === 'metal') return STYLE.IND;
  // a school outside the historic centre (in it, an old house turned school
  // keeps the centre's facade); a building OSM tags building=school,
  // kindergarten, college or university outside a site (a.sc) everywhere
  if (k === 'school' && m !== 'glass' && (d > HIST_M || a?.sc)) return STYLE.SCHOOL;
  if (k === 'commercial' && areaM2 > 1500 && hM <= 14) return STYLE.IND;
  if (m === 'glass') return STYLE.MODERN;
  if (d <= HIST_M) {
    if (hM > 22) return STYLE.MODERN;
    if (m === 'concrete') return STYLE.RING;
    return h1 < 0.15 && m !== 'stone' && !a?.wc ? STYLE.AZUL : STYLE.HIST;
  }
  if (m === 'concrete') return STYLE.MODERN;
  if (d <= RING_M) {
    if (hM >= 17 || ((k === 'commercial' || k === 'public') && areaM2 > 1500)) return STYLE.MODERN;
    return STYLE.RING;
  }
  if (hM >= 14) return STYLE.MODERN;
  if (areaM2 <= 300) return STYLE.HOUSE;
  return k === 'commercial' || k === 'public' ? STYLE.MODERN : STYLE.RING;
}

// wall rgb (linear, before dimming) for a style, a seed and the tags
export function wallBase(style, h1, a) {
  if (a?.wc) {
    const c = hexLinear(a.wc);
    if (c) return c;
  }
  if (a?.m && MATERIAL[a.m]) return hexLinear(MATERIAL[a.m]);
  const p = PAL[style] || PAL[STYLE.LEGACY];
  return p[Math.floor(h1 * p.length) % p.length];
}
export function roofBase(flat, h2, a) {
  if (a?.rc) {
    const c = hexLinear(a.rc);
    // OSM roof colours are often loud (#E96B39): pull them toward the tile
    if (c) return [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8];
  }
  if (a?.roofSeen) return a.roofSeen;
  const p = flat ? FLAT_ROOF : TERRACOTTA;
  return p[Math.floor(h2 * p.length) % p.length];
}

// ------------------------------------------------------------ OSM tags
// The tags scripts/fetch-buildings.mjs and fetch-tiles.mjs keep, normalised:
// { r roof shape, rc roof colour '#rrggbb', wc wall colour, m material,
// ro 'across' }; only the keys a building has. Null when none.
const NAMED = {
  white: '#ffffff', black: '#202020', grey: '#808080', gray: '#808080', lightgrey: '#d3d3d3', lightgray: '#d3d3d3',
  darkgrey: '#5a5a5a', darkgray: '#5a5a5a', silver: '#c0c0c0', red: '#a8452f', darkred: '#7a2a20', maroon: '#7a3a2e',
  orange: '#c0643f', terracotta: '#c0643f', brown: '#8b5a3c', beige: '#e8dcc0', cream: '#f0e6cc', ivory: '#f6f2e4',
  yellow: '#e8c860', lightyellow: '#f4ebc0', coral: '#e9a58a', salmon: '#e8957a', pink: '#e8b4b0', lightpink: '#f0c4c8',
  moccasin: '#ffe4b5', wheat: '#f0dcb0', tan: '#d2b48c', blue: '#6a8caf', lightblue: '#b8cad8', green: '#5f8a5a',
};
export function colourHex(v) {
  if (v == null) return null;
  let s = String(v).trim().toLowerCase().replace(/\s+/g, '');
  if (NAMED[s]) return NAMED[s];
  if (/^#?[0-9a-f]{3}$/.test(s)) s = s.replace('#', '').replace(/(.)/g, '$1$1');
  else if (/^#?[0-9a-f]{6}$/.test(s)) s = s.replace('#', '');
  else return null;
  return '#' + s;
}
const MATS = { stone: 'stone', granite: 'stone', sandstone: 'stone', brick: 'brick', bricks: 'brick', concrete: 'concrete', glass: 'glass', mirror: 'glass', wood: 'wood', timber_framing: 'wood', metal: 'metal', steel: 'metal', metal_plates: 'metal', plaster: 'plaster', render: 'plaster', cement_block: 'concrete' };
export function osmExtras(tags = {}) {
  const out = {};
  const r = normShape(tags['roof:shape']);
  if (r) out.r = r;
  const rc = colourHex(tags['roof:colour']);
  if (rc) out.rc = rc;
  const wc = colourHex(tags['building:colour']);
  if (wc) out.wc = wc;
  const m = MATS[String(tags['building:material'] || tags['building:facade:material'] || '').toLowerCase()];
  if (m && m !== 'plaster') out.m = m;
  if (tags['roof:orientation'] === 'across') out.ro = 'across';
  return Object.keys(out).length ? out : null;
}

// ------------------------------------------------------------ roof plan
// Oriented minimum-area rectangle over the footprint's edge directions:
// { ux, uz, u0, u1, v0, v1, area } (u along the long side).
export function minRect(pts) {
  let best = null;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) continue;
    const ux = (b.x - a.x) / len;
    const uz = (b.z - a.z) / len;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of pts) {
      const u = p.x * ux + p.z * uz;
      const v = -p.x * uz + p.z * ux;
      if (u < u0) u0 = u;
      if (u > u1) u1 = u;
      if (v < v0) v0 = v;
      if (v > v1) v1 = v;
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area - 1e-9) best = { ux, uz, u0, u1, v0, v1, area };
  }
  if (!best) return null;
  if (best.v1 - best.v0 > best.u1 - best.u0) {
    // turn it so u runs along the long side
    const { ux, uz, u0, u1, v0, v1 } = best;
    best = { ux: -uz, uz: ux, u0: v0, u1: v1, v0: -u1, v1: -u0, area: best.area };
  }
  return best;
}

const RIDGE_MAX_M = 3.5;
const PARAPET_M = 0.8;
const EAVE_M = 0.35; // roof overhang past the walls (regular footprints)
const REGULAR_FILL = 0.85; // footprint area / its rectangle: roof on the rectangle
const MERGE_M = 0.12; // wall-top kinks smaller than this are dropped
const SHAPES = new Set(['flat', 'gabled', 'hipped', 'pyramidal', 'skillion']);
// tagged roof:shape (scripts keep the raw value) -> one of SHAPES
export function normShape(s) {
  if (!s) return null;
  s = String(s).toLowerCase();
  if (SHAPES.has(s)) return s;
  if (/gambrel|saltbox|round|gabled_row|double_saltbox/.test(s)) return 'gabled';
  if (/hip|mansard|dome|onion|cone/.test(s)) return 'hipped';
  if (/skillion|lean/.test(s)) return 'skillion';
  return null;
}

// A building round courtyards (OSM inner rings, a.holes): a tiled roof over
// its wings (courtRoof) when OSM tags a pitched roof or its style pitches
// one (the centre's houses, civic buildings, churches); otherwise flat.
export function courtPitched(style, a) {
  if (CFG.off || !a?.holes?.length) return false;
  const tagged = normShape(a.r);
  if (tagged) return tagged !== 'flat';
  return style === STYLE.HIST || style === STYLE.AZUL || style === STYLE.CIVIC || style === STYLE.CHURCH;
}
const COURT_RIDGE_M = 4.5; // a court roof's ridge cap: wings up to ~15 m deep meet in a ridge

// The roof of one footprint: { shape, planes, parapet, clutter }.
// planes: [{ ax, az, c }], roof y = ax * x + az * z + c (world units);
// empty for a flat roof. top: eave height (world y). shape 'court': the
// wings round courtyards (courtRoof; tan, cap: slope and ridge cap).
export function roofPlan(pts, areaM2, k, hM, style, top, a, h2, h3) {
  const flat = (parapet) => ({ shape: 'flat', planes: [], parapet: parapet && !CFG.lite, clutter: 0 });
  if (CFG.off) return flat(false);
  if (courtPitched(style, a)) return { shape: 'court', planes: [], parapet: false, clutter: 0, tan: Math.tan(((27 + 6 * h2) * Math.PI) / 180), cap: COURT_RIDGE_M * S };
  // round courtyards, not pitched: flat (a plane roof would cover the courts)
  const tagged = a?.holes?.length ? 'flat' : normShape(a?.r);
  const shed = k === 'industrial' || style === STYLE.IND;
  const big = areaM2 > 900;
  let shape = tagged;
  const n = pts.length;
  const R = n >= 3 ? minRect(pts) : null;
  if (!R) return flat(false);
  const fill = (areaM2 * S * S) / R.area;
  const hist = style === STYLE.HIST || style === STYLE.AZUL;
  // regular footprints: the roof on the rectangle (cheap, with eaves);
  // irregular ones: a hip clipped to the outline (centre only) or flat; a
  // church whose front a monument model draws (a.tw 2): clipped to the
  // outline, so no eave runs out past the model's front
  // (src/models/saovicente.js) or the rectangle past a narrower chancel
  const regular = fill >= REGULAR_FILL;
  const church = k === 'church' && style === STYLE.CHURCH;
  const tower = k === 'tower' && style === STYLE.CHURCH;
  if (!shape) {
    // a church: a gable along the nave (a square chapel: a hip); a bell
    // tower: a pyramid
    if (tower) shape = 'pyramidal';
    else if (church) shape = (R.u1 - R.u0) / Math.max(1e-6, R.v1 - R.v0) >= 1.15 ? 'gabled' : 'hipped';
    else if (shed || k === 'church' || k === 'tower') shape = 'flat';
    // a civic building: a tiled hip, clipped to the outline when irregular
    else if (style === STYLE.CIVIC) shape = areaM2 <= 3000 && (regular || (fill >= 0.5 && n <= 24)) ? 'hipped' : 'flat';
    else if (hist) shape = areaM2 <= 1600 && (regular || (fill >= 0.5 && n <= 24)) ? 'auto' : 'flat';
    else if (style === STYLE.RING) shape = areaM2 <= 700 && regular && hM <= 20 ? 'auto' : 'flat';
    else if (style === STYLE.MODERN) shape = areaM2 <= 300 && hM <= 14 && regular ? 'auto' : 'flat';
    // the small parish schools under a tiled hip roof; the blocks flat
    else if (style === STYLE.SCHOOL) shape = areaM2 <= SCHOOL_HIP_M2 && regular && hM <= 9 ? 'auto' : 'flat';
    else shape = areaM2 <= 300 && hM <= 14 && regular ? 'auto' : 'flat';
  }
  if (shape === 'flat') {
    // parapets and rooftop boxes only where the camera comes close (the
    // centre and the ring): elsewhere a flat roof costs what it did
    let cx = 0;
    let cz = 0;
    for (const p of pts) {
      cx += p.x;
      cz += p.z;
    }
    const close = centreDist(cx / n, cz / n) <= RING_M;
    const parapet = close && !shed && areaM2 >= 120 && hM >= 5;
    const p = flat(parapet);
    // rooftop clutter: machine rooms and vents on some larger flat roofs
    if (close && !CFG.lite && !shed && areaM2 >= 150 && h3 < 0.5) p.clutter = areaM2 > 600 ? 3 : areaM2 > 300 ? 2 : 1;
    if (close && !CFG.lite && shed && areaM2 >= 400 && h3 < 0.3) p.clutter = 2;
    if (a?.holes?.length) p.clutter = 0; // a box could land in a courtyard
    return p;
  }
  const len = R.u1 - R.u0;
  const wid = R.v1 - R.v0;
  const halfW = wid / 2;
  const halfL = len / 2;
  // churches: a steeper, higher roof than a house; a tower's spire steeper still
  const pitch = ((tower ? 52 : church ? 30 + 4 * h2 : 27 + 6 * h2) * Math.PI) / 180;
  const tanP = Math.tan(pitch);
  const capU = (church || tower ? 8 : RIDGE_MAX_M) * S;
  let H = Math.min(capU, tanP * halfW);
  if (H < 0.7 * S) return flat(false);
  if (shape === 'auto') {
    // gabled along the long axis for elongated, regular footprints; hipped
    // otherwise (a hip clips cleanly to an irregular outline)
    const hist = style === STYLE.HIST || style === STYLE.AZUL;
    const gabledShare = hist ? 0.35 : 0.55;
    shape = len / wid >= 1.3 && fill >= 0.85 && h2 < gabledShare ? 'gabled' : 'hipped';
  }
  // the four sides as planes: height = top + s * (distance inside the side)
  const { ux, uz } = R;
  // side lines: v = v0 (inward +v), v = v1 (inward -v), u = u0 (+u), u = u1 (-u)
  // a point's v = -x*uz + z*ux, u = x*ux + z*uz
  const side = (gu, gv, off, s) => ({ ax: s * (gu * ux - gv * uz), az: s * (gu * uz + gv * ux), c: top + s * off });
  const across = a?.ro === 'across';
  const planes = [];
  if (shape === 'skillion') {
    const Hs = Math.min(2 * S, Math.tan((15 * Math.PI) / 180) * wid);
    const s = Hs / wid;
    planes.push(across ? side(1, 0, -R.u0, Hs / len) : side(0, 1, -R.v0, s));
    return { shape, planes, parapet: false, clutter: 0, poly: regular && a?.tw !== 2 ? eaveRect(R) : null };
  }
  let sW = tanP; // slope off the long sides
  let sL = tanP; // off the short sides (hips)
  if (shape === 'pyramidal') {
    sW = H / halfW;
    sL = H / halfL;
  } else if (shape === 'gabled' && tanP * halfW > capU) sW = capU / halfW;
  if (shape === 'gabled' && across) {
    // ridge across the long axis: the gables on the long sides
    H = Math.min(capU, tanP * halfL);
    const s = H / halfL;
    planes.push(side(1, 0, -R.u0, s), side(-1, 0, R.u1, s));
  } else {
    planes.push(side(0, 1, -R.v0, sW), side(0, -1, R.v1, sW));
    if (shape !== 'gabled') planes.push(side(1, 0, -R.u0, sL), side(-1, 0, R.u1, sL));
  }
  // a flat cap where a wide hip would rise above the ridge limit
  if (shape === 'hipped' && tanP * halfW > capU + 1e-6) planes.push({ ax: 0, az: 0, c: top + capU });
  return { shape, planes, parapet: false, clutter: 0, poly: regular && a?.tw !== 2 ? eaveRect(R) : null };
}

// The rectangle grown by the eave overhang: the roof of a regular
// footprint. The planes pass through the eave line `top` on the walls and
// drop below it over the overhang.
function eaveRect(R) {
  const o = EAVE_M * S;
  const { ux, uz } = R;
  const at = (u, v) => ({ x: u * ux - v * uz, z: u * uz + v * ux });
  const p = [at(R.u0 - o, R.v0 - o), at(R.u1 + o, R.v0 - o), at(R.u1 + o, R.v1 + o), at(R.u0 - o, R.v1 + o)];
  return polyArea2(p) < 0 ? p.reverse() : p;
}

const planeY = (P, x, z) => P.ax * x + P.az * z + P.c;
function envelope(planes, x, z) {
  let y = Infinity;
  for (const P of planes) {
    const v = planeY(P, x, z);
    if (v < y) y = v;
  }
  return y;
}

// The top of a wall a -> b under the roof: [{ t, y }], t in 0..1, concave.
function wallTop(planes, a, b, top) {
  if (!planes.length) return [{ t: 0, y: top }, { t: 1, y: top }];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const ts = [0, 1];
  for (let i = 0; i < planes.length; i++) {
    for (let j = i + 1; j < planes.length; j++) {
      const P = planes[i];
      const Q = planes[j];
      // (P - Q)(a + t d) = 0
      const k0 = planeY(P, a.x, a.z) - planeY(Q, a.x, a.z);
      const k1 = (P.ax - Q.ax) * dx + (P.az - Q.az) * dz;
      if (Math.abs(k1) < 1e-12) continue;
      const t = -k0 / k1;
      if (t <= 1e-4 || t >= 1 - 1e-4) continue;
      // keep it only where both planes are the envelope
      const x = a.x + dx * t;
      const z = a.z + dz * t;
      const e = envelope(planes, x, z);
      if (planeY(P, x, z) - e < 1e-5) ts.push(t);
    }
  }
  ts.sort((p, q) => p - q);
  let out = [];
  for (const t of ts) {
    if (out.length && t - out.at(-1).t < 1e-4) continue;
    out.push({ t, y: Math.max(top, envelope(planes, a.x + dx * t, a.z + dz * t)) });
  }
  // drop kinks within MERGE_M of the straight line (near-rectangular
  // footprints under a rectangle roof): a triangle each, for nothing
  const tol = MERGE_M * S;
  for (let k = 1; k < out.length - 1 && out.length > 2; ) {
    const p = out[k - 1];
    const q = out[k + 1];
    const y = p.y + ((q.y - p.y) * (out[k].t - p.t)) / (q.t - p.t);
    if (Math.abs(out[k].y - y) < tol) out.splice(k, 1);
    else k++;
  }
  return out;
}

// Sutherland-Hodgman: polygon (any) clipped to f(p) <= 0, f linear
function clipHalf(poly, fx, fz, f0) {
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const A = poly[i];
    const B = poly[(i + 1) % n];
    const fa = fx * A.x + fz * A.z + f0;
    const fb = fx * B.x + fz * B.z + f0;
    if (fa <= 0) out.push(A);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
      const t = fa / (fa - fb);
      out.push({ x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t });
    }
  }
  return out;
}
// drop repeated and collinear points (the clips leave them on the cut lines)
function tidy(poly) {
  let p = poly;
  for (let pass = 0; pass < 2 && p.length >= 3; pass++) {
    const out = [];
    const n = p.length;
    for (let i = 0; i < n; i++) {
      const A = out.length ? out.at(-1) : p[(i + n - 1) % n];
      const B = p[i];
      const C = p[(i + 1) % n];
      if (Math.abs(B.x - A.x) + Math.abs(B.z - A.z) < 1e-6) continue;
      const cross = (B.x - A.x) * (C.z - B.z) - (B.z - A.z) * (C.x - B.x);
      const l = Math.hypot(B.x - A.x, B.z - A.z) * Math.hypot(C.x - B.x, C.z - B.z);
      if (Math.abs(cross) <= 1e-6 * l) continue;
      out.push(B);
    }
    p = out;
  }
  return p;
}
function polyArea2(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const A = p[i];
    const B = p[(i + 1) % p.length];
    a += A.x * B.z - B.x * A.z;
  }
  return a;
}

// ------------------------------------------------------------ geometry
// Pushes walls and roof of one building into T (see buildings.js
// extrudeBuilding for the layout). g: { base, gmin, top, footM, hM, wc,
// rc, w (aWall.w), shop(i) -> bool }.
const contour = [];
export function extrudeRoofed(T, pts, plan, g) {
  const { base, gmin, top, footM, hM, wc, rc, w } = g;
  const n = pts.length;
  // the pitched facets first: a clip that fails on an odd outline (the
  // facets do not cover it) falls back to a flat roof
  const facets = plan.planes.length ? roofFacets(plan, pts) : null;
  if (facets === null && plan.planes.length) plan = FLAT_FALLBACK;
  const planes = plan.planes;
  const wallTo = plan.parapet ? top + PARAPET_M * S : top;
  // the courtyards (g.holes, clockwise): their walls after the outer ones,
  // no shop fronts; a pitched roof never has planes with them (roofPlan)
  const holes = g.holes || [];
  let run = 0;
  for (let ri = 0, ring = pts; ri <= holes.length; ring = holes[ri++]) {
  const rn = ring.length;
  for (let i = 0; i < rn; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % rn];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const nx = dz / len;
    const nz = -dx / len;
    const LM = len / S;
    let zEnc = hM + (ri === 0 && g.shop && g.shop(i) ? 1000 : 0);
    let x0 = run;
    if (g.church && ri === 0) {
      // a church wall: its own x from 0, its length and the front flag in z
      zEnc = 2000 * Math.min(800, Math.round(LM * 4)) + (g.church.front === i ? 1000 : 0) + Math.min(hM, 999);
      x0 = 0;
    }
    const tops = planes.length ? wallTop(planes, a, b, top) : [{ t: 0, y: wallTo }, { t: 1, y: wallTo }];
    const cuts = g.cuts ? g.cuts.edge(ri, i) : null;
    if (cuts || g.floor != null) {
      // a passage through the wall (src/passages.js), or a raised floor
      wallWithCuts(T, a, b, tops, cuts, { base: g.floor ?? base, gmin, footM: g.floor != null ? (gmin - g.floor) / S : footM, x0, LM, zEnc, w, wc, nx, nz, top, ground: g.ground });
    } else {
    // polygon: a_base, b_base, then the top from b back to a; convex (the
    // envelope is concave along the wall), so a fan from a_base
    const v = T.pos.length / 3;
    const f = 0.62;
    T.pos.push(a.x, base, a.z, b.x, base, b.z);
    T.nor.push(nx, 0, nz, nx, 0, nz);
    T.col.push(wc[0] * f, wc[1] * f, wc[2] * f, wc[0] * f, wc[1] * f, wc[2] * f);
    T.wall.push(x0, -footM, zEnc, w, x0 + LM, -footM, zEnc, w);
    for (let k = tops.length - 1; k >= 0; k--) {
      const { t, y } = tops[k];
      T.pos.push(a.x + dx * t, y, a.z + dz * t);
      T.nor.push(nx, 0, nz);
      T.col.push(wc[0], wc[1], wc[2]);
      T.wall.push(x0 + LM * t, (y - gmin) / S, zEnc, w);
    }
    const m = 2 + tops.length;
    for (let j = 1; j < m - 1; j++) T.idx.push(v, v + j + 1, v + j);
    }
    if (plan.parapet) {
      // the parapet's inner face (no windows: aWall.y -1, as the roof)
      const u = T.pos.length / 3;
      const pf = 0.8;
      T.pos.push(a.x, top, a.z, b.x, top, b.z, b.x, wallTo, b.z, a.x, wallTo, a.z);
      for (let q = 0; q < 4; q++) {
        T.nor.push(-nx, 0, -nz);
        T.col.push(wc[0] * pf, wc[1] * pf, wc[2] * pf);
        T.wall.push(0, -1, 0, w);
      }
      T.idx.push(u, u + 1, u + 2, u, u + 2, u + 3);
    }
    run += LM;
  }
  }

  // roof
  if (plan.shape === 'court') {
    courtRoof(T, T.near || T.idx, pts, holes, top, plan, rc, w);
    if (T.farCap) flatCap(T, pts, top, rc, w, T.farCap, holes);
    return;
  }
  if (!planes.length) {
    flatCap(T, pts, top, rc, w, T.idx, holes);
    if (plan.clutter) clutter(T, pts, top, plan.clutter, w, g.seed);
    if (g.church?.extras) churchExtras(T, pts, planes, wallTo, g);
    return;
  }
  // T.near / T.farCap (optional): the pitched facets go to T.near, and a
  // flat cap at the eaves to T.farCap, so a mesh can draw either (the
  // middle LOD of buildings.js); without them, the facets go to T.idx
  const IDX = T.near || T.idx;
  if (T.farCap) flatCap(T, pts, top, rc, w, T.farCap);
  for (const { P, poly, faces } of facets) {
    let nx = -P.ax;
    let ny = 1;
    let nz = -P.az;
    const nl = Math.hypot(nx, ny, nz);
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const v0 = T.pos.length / 3;
    for (const p of poly) {
      const y = planeY(P, p.x, p.z);
      T.pos.push(p.x, plan.poly ? y : Math.max(top, y), p.z);
      T.nor.push(nx, ny, nz);
      T.col.push(rc[0], rc[1], rc[2]);
      T.wall.push(0, -1, 0, w);
    }
    for (const [ia, ib, ic] of faces) {
      const A = poly[ia];
      const B = poly[ib];
      const C = poly[ic];
      const up = (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z);
      if (up >= 0) IDX.push(v0 + ia, v0 + ib, v0 + ic);
      else IDX.push(v0 + ia, v0 + ic, v0 + ib);
    }
  }
  if (g.church?.extras) churchExtras(T, pts, planes, top, g);
}

// A wall a-b as columns of quads from a bottom line to its top (tops, as
// wallTop returns it): the bottom is o.base, except over each opening of
// `cuts` (src/passages.js cutsOf), where it is the arch over the street, so
// the wall above the passage stays and the street shows through.
function topAt(tops, t) {
  for (let k = 0; k < tops.length - 1; k++) {
    const p = tops[k];
    const q = tops[k + 1];
    if (t <= q.t || k === tops.length - 2) return q.t - p.t > 1e-9 ? p.y + ((q.y - p.y) * (t - p.t)) / (q.t - p.t) : q.y;
  }
  return tops[0].y;
}
function wallWithCuts(T, a, b, tops, cuts, o) {
  const { base, gmin, footM, x0, LM, zEnc, w, wc, nx, nz, top, ground } = o;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  // regions along the wall: [t0, t1, bottom(t) | null for the base]
  const regions = [];
  let t = 0;
  for (const c of cuts || []) {
    const f = ground ? ground(c.at.x, c.at.z) : gmin;
    const clear = Math.min(c.way.clear, top - f - 0.5 * S);
    if (clear < 2.2 * S || c.t0 < t) continue;
    const rise = Math.min(c.way.rise, clear * 0.35);
    const spring = clear - rise;
    if (c.t0 > t) regions.push([t, c.t0, null]);
    const t0 = c.t0;
    const t1 = c.t1;
    regions.push([t0, t1, (s) => f + archY((s - t0) / (t1 - t0), spring, rise), true]);
    t = t1;
    c.drawn = true;
  }
  if (t < 1) regions.push([t, 1, null]);
  const f0 = 0.62;
  const f1 = 0.85;
  for (const [r0, r1, bottom, arch] of regions) {
    const ts = [r0];
    for (const p of tops) if (p.t > r0 + 1e-6 && p.t < r1 - 1e-6) ts.push(p.t);
    if (arch) for (let k = 1; k < 8; k++) ts.push(r0 + ((r1 - r0) * (1 - Math.cos((Math.PI * k) / 8))) / 2);
    ts.push(r1);
    ts.sort((p, q) => p - q);
    const v0 = T.pos.length / 3;
    for (const s of ts) {
      const yb = bottom ? bottom(s) : base;
      const yt = Math.max(yb, topAt(tops, s));
      const x = a.x + dx * s;
      const z = a.z + dz * s;
      const fb = bottom ? f1 : f0;
      T.pos.push(x, yb, z, x, yt, z);
      T.nor.push(nx, 0, nz, nx, 0, nz);
      T.col.push(wc[0] * fb, wc[1] * fb, wc[2] * fb, wc[0], wc[1], wc[2]);
      T.wall.push(x0 + LM * s, bottom ? (yb - gmin) / S : -footM, zEnc, w, x0 + LM * s, (yt - gmin) / S, zEnc, w);
    }
    for (let k = 0; k < ts.length - 1; k++) {
      const A = v0 + 2 * k;
      const B = A + 2;
      // bottom A, top A + 1; the fan's winding (outward front face)
      T.idx.push(A, B + 1, B, A, A + 1, B + 1);
    }
  }
}

// ------------------------------------------------------------ church extras
// A box in T: centre (cx, cz) world, its width w along (ux, uz), depth d
// across, from y0 up h (world units); five faces (no bottom), roof-coded
// (aWall.y -1: no window grid).
function pushBox(T, IDX, cx, cz, ux, uz, w, d, y0, h, col, wv) {
  const vx = -uz;
  const vz = ux;
  const hw = w / 2;
  const hd = d / 2;
  const c = [
    [cx - ux * hw - vx * hd, cz - uz * hw - vz * hd],
    [cx + ux * hw - vx * hd, cz + uz * hw - vz * hd],
    [cx + ux * hw + vx * hd, cz + uz * hw + vz * hd],
    [cx - ux * hw + vx * hd, cz - uz * hw + vz * hd],
  ];
  const y1 = y0 + h;
  // the four sides: normals -v, +u, +v, -u
  const ns = [
    [-vx, -vz],
    [ux, uz],
    [vx, vz],
    [-ux, -uz],
  ];
  for (let i = 0; i < 4; i++) {
    const A = c[i];
    const B = c[(i + 1) % 4];
    const v0 = T.pos.length / 3;
    T.pos.push(A[0], y0, A[1], B[0], y0, B[1], B[0], y1, B[1], A[0], y1, A[1]);
    for (let q = 0; q < 4; q++) {
      T.nor.push(ns[i][0], 0, ns[i][1]);
      const f = q < 2 ? 0.8 : 1;
      T.col.push(col[0] * f, col[1] * f, col[2] * f);
      T.wall.push(0, -1, 0, wv);
    }
    // outward faces counter-clockwise seen from outside: (A, B, B top) faces
    // (-dz, dx); keep that order when it is the outward normal
    const cr = (B[0] - A[0]) * ns[i][1] - (B[1] - A[1]) * ns[i][0];
    if (cr > 0) IDX.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
    else IDX.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
  }
  const v0 = T.pos.length / 3;
  for (const p of c) {
    T.pos.push(p[0], y1, p[1]);
    T.nor.push(0, 1, 0);
    T.col.push(col[0], col[1], col[2]);
    T.wall.push(0, -1, 0, wv);
  }
  const up = (c[1][1] - c[0][1]) * (c[2][0] - c[0][0]) - (c[1][0] - c[0][0]) * (c[2][1] - c[0][1]);
  if (up >= 0) IDX.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
  else IDX.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
}

// a Latin cross standing at (x, y0, z), its arms along (ux, uz); s: metres scale
function pushCross(T, IDX, x, z, ux, uz, y0, s, col, wv) {
  const t = 0.2 * s * S;
  pushBox(T, IDX, x, z, ux, uz, t, t, y0, 1.7 * s * S, col, wv);
  pushBox(T, IDX, x, z, ux, uz, 0.95 * s * S, t, y0 + 1.05 * s * S, t, col, wv);
}

// The 3D parts of a church or bell tower over its roof (g.church: { front:
// edge index or -1, tower: bool, tw: a tower stands against it }):
//   church: on the entrance gable a bell-cote (a granite wall with one or two
//     arched openings and their bells; Minho chapels) unless a tower stands
//     against it, and a cross on top;
//   tower: a cross on the spire.
// Into T.near when the tile has one (they go with the pitched roofs).
export function churchExtras(T, pts, planes, top, g) {
  if (CFG.lite) return;
  const IDX = T.near || T.idx;
  const ch = g.church;
  const wv = g.w;
  const dim = 0.74;
  const stone = [CHURCH_STONE[0] * dim, CHURCH_STONE[1] * dim, CHURCH_STONE[2] * dim];
  const yAt = (x, z) => (planes.length ? Math.max(top, envelope(planes, x, z)) : top);
  if (ch.tower) {
    let cx = 0;
    let cz = 0;
    for (const p of pts) {
      cx += p.x;
      cz += p.z;
    }
    cx /= pts.length;
    cz /= pts.length;
    const R = minRect(pts);
    const s = Math.max(0.7, Math.min(1.3, (R ? (R.v1 - R.v0) / S : 5) / 5));
    pushCross(T, IDX, cx, cz, R ? R.ux : 1, R ? R.uz : 0, yAt(cx, cz) - 0.1 * S, s, stone, wv);
    return;
  }
  const n = pts.length;
  const i = ch.front;
  if (!(i >= 0 && i < n)) return;
  const a = pts[i];
  const b = pts[(i + 1) % n];
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 2 * S) return;
  const ux = (b.x - a.x) / len;
  const uz = (b.z - a.z) / len;
  // inward normal (pts counter-clockwise: outward is (dz, -dx))
  const ix = -uz;
  const iz = ux;
  const LM = len / S;
  // the gable's apex: the highest point of the wall top
  let apexT = 0.5;
  let apexY = -Infinity;
  for (const q of wallTop(planes, a, b, top)) {
    if (q.y > apexY + 1e-6) {
      apexY = q.y;
      apexT = q.t;
    }
  }
  if (!planes.length) apexT = 0.5;
  const s = Math.max(0.75, Math.min(1.5, LM / 10));
  const inset = 0.3 * s * S;
  const px = a.x + (b.x - a.x) * apexT + ix * inset;
  const pz = a.z + (b.z - a.z) * apexT + iz * inset;
  if (ch.tw) {
    pushCross(T, IDX, px, pz, ux, uz, apexY - 0.15 * S, s, stone, wv);
    return;
  }
  // the bell-cote: piers, sill, lintel, a small pediment, the bells
  const two = LM >= 13;
  const bw = Math.min(two ? 4.2 : 2.6, Math.max(1.7, LM * (two ? 0.3 : 0.24))) * S;
  const hb = (two ? 2.6 : 2.2) * s * S; // above the apex
  const d = 0.55 * s * S;
  const pier = 0.42 * s * S;
  const yEdge = Math.min(yAt(px - (ux * bw) / 2, pz - (uz * bw) / 2), yAt(px + (ux * bw) / 2, pz + (uz * bw) / 2));
  const yb = Math.min(yEdge, apexY) - 0.25 * S;
  const sill = apexY + 0.25 * S;
  const lintel = 0.4 * s * S;
  const yTop = apexY + hb;
  // the sill wall up to the openings
  pushBox(T, IDX, px, pz, ux, uz, bw, d, yb, sill - yb, stone, wv);
  const piers = two ? [-0.5, 0, 0.5] : [-0.5, 0.5];
  for (const f of piers) {
    const o = f * (bw - pier);
    pushBox(T, IDX, px + ux * o, pz + uz * o, ux, uz, pier, d, sill, yTop - lintel - sill, stone, wv);
  }
  pushBox(T, IDX, px, pz, ux, uz, bw + 0.2 * S, d + 0.1 * S, yTop - lintel, lintel, stone, wv);
  // pediment: two stepped blocks
  pushBox(T, IDX, px, pz, ux, uz, bw * 0.62, d, yTop, 0.35 * s * S, stone, wv);
  pushBox(T, IDX, px, pz, ux, uz, bw * 0.3, d, yTop + 0.35 * s * S, 0.3 * s * S, stone, wv);
  // the bells, hanging in the openings
  const bell = [BELL[0] * dim, BELL[1] * dim, BELL[2] * dim];
  const op = two ? [-0.25, 0.25] : [0];
  for (const f of op) {
    const o = f * (bw - pier);
    const bs = 0.55 * s * S;
    pushBox(T, IDX, px + ux * o, pz + uz * o, ux, uz, bs, bs, yTop - lintel - 0.2 * S - bs * 1.1, bs * 1.1, bell, wv);
  }
  pushCross(T, IDX, px, pz, ux, uz, yTop + 0.65 * s * S, s * 0.8, stone, wv);
}

const FLAT_FALLBACK = { shape: 'flat', planes: [], parapet: false, clutter: 0 };
// [{ P, poly, faces }] per plane: its region of the roof outline (the eave
// rectangle, or the footprint), triangulated; null when the facets do not
// cover the outline (within 2 %)
function roofFacets(plan, pts) {
  const planes = plan.planes;
  const roofPoly = plan.poly || pts;
  const out = [];
  let covered = 0;
  for (let i = 0; i < planes.length; i++) {
    const P = planes[i];
    let poly = roofPoly;
    for (let j = 0; j < planes.length && poly.length >= 3; j++) {
      if (j === i) continue;
      const Q = planes[j];
      // P <= Q
      poly = clipHalf(poly, P.ax - Q.ax, P.az - Q.az, P.c - Q.c - 1e-7);
    }
    poly = tidy(poly);
    if (poly.length < 3 || Math.abs(polyArea2(poly)) < 1e-6) continue;
    const contour = poly.map((p) => new Vector2(p.x, p.z));
    const faces = ShapeUtils.triangulateShape(contour, []);
    if (!faces.length) continue;
    for (const [a, b, c] of faces) {
      const A = poly[a];
      const B = poly[b];
      const C = poly[c];
      covered += Math.abs((B.x - A.x) * (C.z - A.z) - (B.z - A.z) * (C.x - A.x)) / 2;
    }
    out.push({ P, poly, faces });
  }
  const want = Math.abs(polyArea2(roofPoly)) / 2;
  return Math.abs(covered - want) <= 0.02 * want ? out : null;
}

function flatCap(T, pts, y, rc, w, IDX, holes = null) {
  contour.length = 0;
  for (const p of pts) contour.push(new Vector2(p.x, p.z));
  const hs = holes?.length ? holes.map((h) => h.map((p) => new Vector2(p.x, p.z))) : [];
  const faces = ShapeUtils.triangulateShape(contour, hs);
  const all = hs.length ? pts.concat(...holes) : pts;
  const v0 = T.pos.length / 3;
  for (const p of all) {
    T.pos.push(p.x, y, p.z);
    T.nor.push(0, 1, 0);
    T.col.push(rc[0], rc[1], rc[2]);
    T.wall.push(0, -1, 0, w);
  }
  for (const [a, b, c] of faces) {
    const A = all[a];
    const B = all[b];
    const C = all[c];
    const up = (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z);
    if (up >= 0) IDX.push(v0 + a, v0 + b, v0 + c);
    else IDX.push(v0 + a, v0 + c, v0 + b);
  }
}

// The roof over the wings round courtyards: its height at a point is
// plan.tan x the distance to the nearest wall (outer or courtyard), up to
// plan.cap over the eaves, so each wing slopes up from both its walls to a
// ridge down its middle, with hips at its ends. Drawn on a Delaunay
// triangulation (delaunay) of: the walls' points every COURT_STEP_M; from
// each, a point straight in, halfway to the wall across (on the ridge) or
// where the slope meets the ridge cap, whichever is nearer (so the ridges
// are triangle edges); a COURT_GRID_M grid between them. The wall points
// sit closer together than the inner points come to a wall, so the walls
// are triangle edges; triangles outside the outline or in a court go.
// Each triangle takes the normal of the slope its centre lies on.
const COURT_STEP_M = 2.2;
const COURT_GRID_M = 3.2;
const COURT_CLEAR_M = 1.3;
function courtRoof(T, IDX, pts, holes, top, plan, rc, w) {
  // phones (lite): a coarser net, about half the points
  const coarse = CFG.lite ? 1.45 : 1;
  const step = COURT_STEP_M * S * coarse;
  const rings = [pts, ...holes];
  // the walls as [ax, az, ex, ez] (start, direction) runs, flat
  const SG = [];
  for (const r of rings) for (let i = 0; i < r.length; i++) SG.push(r[i].x, r[i].z, r[(i + 1) % r.length].x - r[i].x, r[(i + 1) % r.length].z - r[i].z);
  const segs = Float64Array.from(SG);
  const NS = segs.length;
  const dense = (r) => {
    const out = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i];
      const b = r[(i + 1) % r.length];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      // the inward normal (outline: positive area, courts negative: (-dz, dx) both)
      const nx = -(b.z - a.z) / L;
      const nz = (b.x - a.x) / L;
      const m = Math.max(1, Math.ceil(L / step));
      for (let k = 0; k < m; k++) out.push({ x: a.x + ((b.x - a.x) * k) / m, z: a.z + ((b.z - a.z) * k) / m, nx, nz, corner: k === 0 });
    }
    return out;
  };
  const dr = rings.map(dense);
  const V = [].concat(...dr).map((p) => ({ x: p.x, z: p.z }));
  // the Steiner points: straight in from each wall point (from a corner,
  // along the bisector of its two walls)
  const run = plan.cap / plan.tan; // the slope's width under the cap
  const cell = new Set();
  const steiner = [];
  const cellOf = (x, z) => Math.floor(x / (0.9 * S)) * 1e6 + Math.floor(z / (0.9 * S));
  for (const r of dr) {
    for (let i = 0; i < r.length; i++) {
      const p = r[i];
      let nx = p.nx;
      let nz = p.nz;
      if (p.corner) {
        const q = r[(i + r.length - 1) % r.length];
        nx += q.nx;
        nz += q.nz;
        const l = Math.hypot(nx, nz);
        if (l < 1e-6) continue;
        nx /= l;
        nz /= l;
      }
      // the nearest wall straight ahead
      let t = Infinity;
      for (let s4 = 0; s4 < NS; s4 += 4) {
        const ex = segs[s4 + 2];
        const ez = segs[s4 + 3];
        const den = nx * ez - nz * ex;
        if (Math.abs(den) < 1e-12) continue;
        const wx = segs[s4] - p.x;
        const wz = segs[s4 + 1] - p.z;
        const tt = (wx * ez - wz * ex) / den;
        const s = (wx * nz - wz * nx) / den;
        if (tt > 0.05 * S && s >= -1e-9 && s <= 1 + 1e-9 && tt < t) t = tt;
      }
      if (!Number.isFinite(t)) continue;
      const along = Math.min(t / 2, run * (p.corner ? Math.SQRT2 : 1));
      if (along < 0.5 * S) continue;
      const x = p.x + nx * along;
      const z = p.z + nz * along;
      const c = cellOf(x, z);
      if (cell.has(c)) continue;
      cell.add(c);
      steiner.push({ x, z });
    }
  }
  const inFoot = (x, z) => inPoly(x, z, pts) && !holes.some((h) => inPoly(x, z, h));
  const wallDist = (x, z) => {
    let d2 = Infinity;
    for (let s4 = 0; s4 < NS; s4 += 4) {
      const ax = segs[s4];
      const az = segs[s4 + 1];
      const ex = segs[s4 + 2];
      const ez = segs[s4 + 3];
      const L2 = ex * ex + ez * ez || 1e-12;
      const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
      const qx = ax + ex * u - x;
      const qz = az + ez * u - z;
      const q = qx * qx + qz * qz;
      if (q < d2) d2 = q;
    }
    return Math.sqrt(d2);
  };
  const clear = COURT_CLEAR_M * S * coarse;
  // the inner points: the ridge points, then the grid where no ridge point is near
  for (const p of steiner) if (inFoot(p.x, p.z) && wallDist(p.x, p.z) >= clear) V.push(p);
  const g = COURT_GRID_M * S * coarse;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z);
    z1 = Math.max(z1, p.z);
  }
  const taken = new Set(V.slice(dr.reduce((n, r) => n + r.length, 0)).map((p) => cellOf(p.x, p.z)));
  const near = (x, z) => {
    const cx = Math.floor(x / (0.9 * S));
    const cz = Math.floor(z / (0.9 * S));
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (taken.has((cx + i) * 1e6 + cz + j)) return true;
    return false;
  };
  for (let i = 0, x = x0 + g / 2; x < x1; x += g, i++) {
    for (let j = 0, z = z0 + g / 2; z < z1; z += g, j++) {
      if (!inFoot(x, z) || wallDist(x, z) < clear || near(x, z)) continue;
      // a small fixed jitter: no four grid points on one circle
      V.push({ x: x + (((i * 7 + j * 13) % 11) - 5) * 0.004 * g, z: z + (((i * 5 + j * 3) % 7) - 3) * 0.006 * g });
    }
  }
  const F = delaunay(V).filter(([a, b, c]) => inFoot((V[a].x + V[b].x + V[c].x) / 3, (V[a].z + V[b].z + V[c].z) / 3));
  if (!F.length) {
    flatCap(T, pts, top, rc, w, IDX, holes);
    return;
  }
  // the nearest wall point of p: { d, fx, fz } (distance, foot)
  const nearest = (p) => {
    let d2 = Infinity;
    let fx = 0;
    let fz = 0;
    for (let s4 = 0; s4 < NS; s4 += 4) {
      const ax = segs[s4];
      const az = segs[s4 + 1];
      const ex = segs[s4 + 2];
      const ez = segs[s4 + 3];
      const L2 = ex * ex + ez * ez || 1e-12;
      const t = Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.z - az) * ez) / L2));
      const qx = ax + ex * t;
      const qz = az + ez * t;
      const q = (qx - p.x) * (qx - p.x) + (qz - p.z) * (qz - p.z);
      if (q < d2) {
        d2 = q;
        fx = qx;
        fz = qz;
      }
    }
    return { d: Math.sqrt(d2), fx, fz };
  };
  // the heights: distance to the walls (the rings as they are)
  const Y = V.map((p) => top + Math.min(plan.tan * wallDist(p.x, p.z), plan.cap));
  for (const [ia, ib, ic] of F) {
    const A = V[ia];
    const B = V[ib];
    const C = V[ic];
    const ya = Y[ia];
    const yb = Y[ib];
    const yc = Y[ic];
    if (Math.abs((B.x - A.x) * (C.z - A.z) - (B.z - A.z) * (C.x - A.x)) < 1e-12) continue;
    // the normal of the slope the triangle lies on (from its centre's
    // nearest wall), not of the triangle: the slopes shade evenly where a
    // triangle crosses a ridge or a hip; the ridge cap faces up
    const g = { x: (A.x + B.x + C.x) / 3, z: (A.z + B.z + C.z) / 3 };
    const nw = nearest(g);
    let nx = 0;
    let ny = 1;
    let nz = 0;
    if (plan.tan * nw.d < plan.cap - 1e-6 && nw.d > 1e-9) {
      const ux = (g.x - nw.fx) / nw.d;
      const uz = (g.z - nw.fz) / nw.d;
      const l = Math.hypot(plan.tan, 1);
      nx = (-plan.tan * ux) / l;
      ny = 1 / l;
      nz = (-plan.tan * uz) / l;
    }
    const v0 = T.pos.length / 3;
    T.pos.push(A.x, ya, A.z, B.x, yb, B.z, C.x, yc, C.z);
    for (let q = 0; q < 3; q++) {
      T.nor.push(nx, ny, nz);
      T.col.push(rc[0], rc[1], rc[2]);
      T.wall.push(0, -1, 0, w);
    }
    const up = (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z);
    if (up >= 0) IDX.push(v0, v0 + 1, v0 + 2);
    else IDX.push(v0, v0 + 2, v0 + 1);
  }
}

// Bowyer-Watson: the Delaunay triangles of points [{ x, z }], as index
// triples (no point repeated; a few thousand points at most here)
function delaunay(P) {
  const n = P.length;
  if (n < 3) return [];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of P) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z);
    z1 = Math.max(z1, p.z);
  }
  const span = Math.max(x1 - x0, z1 - z0, 1e-6) * 20;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const X = new Float64Array(n + 3);
  const Z = new Float64Array(n + 3);
  for (let i = 0; i < n; i++) {
    X[i] = P[i].x;
    Z[i] = P[i].z;
  }
  X[n] = cx - span;
  Z[n] = cz - span;
  X[n + 1] = cx + span;
  Z[n + 1] = cz - span;
  X[n + 2] = cx;
  Z[n + 2] = cz + span;
  const tri = (a, b, c) => {
    const ax = X[a], az = Z[a], bx = X[b], bz = Z[b], qx = X[c], qz = Z[c];
    const d = 2 * (ax * (bz - qz) + bx * (qz - az) + qx * (az - bz));
    if (Math.abs(d) < 1e-18) return null;
    const a2 = ax * ax + az * az, b2 = bx * bx + bz * bz, c2 = qx * qx + qz * qz;
    const ox = (a2 * (bz - qz) + b2 * (qz - az) + c2 * (az - bz)) / d;
    const oz = (a2 * (qx - bx) + b2 * (ax - qx) + c2 * (bx - ax)) / d;
    return { a, b, c, ox, oz, r2: (ax - ox) * (ax - ox) + (az - oz) * (az - oz), alive: true };
  };
  // the triangles, counter-clockwise (x, z), each directed edge -> its
  // triangle (the one across edge u -> v holds v -> u); a new point finds
  // its triangle by walking from the last one made, then the cavity of
  // triangles whose circle holds it grows from there by the edges
  const N3 = n + 3;
  const T = [];
  const edge = new Map();
  const ek = (u, v) => u * N3 + v;
  const orient = (a, b, c) => (X[b] - X[a]) * (Z[c] - Z[a]) - (Z[b] - Z[a]) * (X[c] - X[a]);
  const add = (a, b, c) => {
    if (orient(a, b, c) < 0) [b, c] = [c, b];
    const t = tri(a, b, c);
    if (!t) return -1;
    const id = T.push(t) - 1;
    edge.set(ek(t.a, t.b), id);
    edge.set(ek(t.b, t.c), id);
    edge.set(ek(t.c, t.a), id);
    return id;
  };
  let last = add(n, n + 1, n + 2);
  // points in rows of cells, alternate rows reversed: each near the last
  const cellW = Math.max(x1 - x0, z1 - z0, 1e-6) / Math.max(1, Math.round(Math.sqrt(n / 2)));
  const order = [...Array(n).keys()].sort((p, q) => {
    const rp = Math.floor((Z[p] - z0) / cellW);
    const rq = Math.floor((Z[q] - z0) / cellW);
    if (rp !== rq) return rp - rq;
    return rp % 2 ? X[q] - X[p] : X[p] - X[q];
  });
  const inCircle = (t, px, pz) => (px - t.ox) * (px - t.ox) + (pz - t.oz) * (pz - t.oz) < t.r2 * (1 - 1e-12);
  for (const i of order) {
    const px = X[i];
    const pz = Z[i];
    // walk to the triangle that holds the point
    let cur = last;
    for (let guard = 0; guard < 4 * T.length + 10; guard++) {
      const t = T[cur];
      let moved = false;
      for (let e = 0; e < 3; e++) {
        const u = e === 0 ? t.a : e === 1 ? t.b : t.c;
        const v = e === 0 ? t.b : e === 1 ? t.c : t.a;
        if ((X[v] - X[u]) * (pz - Z[u]) - (Z[v] - Z[u]) * (px - X[u]) < 0) {
          const nb = edge.get(ek(v, u));
          if (nb !== undefined && T[nb].alive) {
            cur = nb;
            moved = true;
            break;
          }
        }
      }
      if (!moved) break;
    }
    if (!inCircle(T[cur], px, pz)) {
      // the walk ended off (degenerate): fall back to a search
      cur = T.findIndex((t) => t.alive && inCircle(t, px, pz));
      if (cur < 0) continue;
    }
    // the cavity
    const bad = [cur];
    T[cur].alive = false;
    const rim = [];
    for (let k = 0; k < bad.length; k++) {
      const t = T[bad[k]];
      for (let e = 0; e < 3; e++) {
        const u = e === 0 ? t.a : e === 1 ? t.b : t.c;
        const v = e === 0 ? t.b : e === 1 ? t.c : t.a;
        const nb = edge.get(ek(v, u));
        if (nb !== undefined && T[nb].alive && inCircle(T[nb], px, pz)) {
          T[nb].alive = false;
          bad.push(nb);
        } else if (nb === undefined || T[nb].alive) rim.push(u, v);
      }
    }
    for (const id of bad) {
      const t = T[id];
      if (edge.get(ek(t.a, t.b)) === id) edge.delete(ek(t.a, t.b));
      if (edge.get(ek(t.b, t.c)) === id) edge.delete(ek(t.b, t.c));
      if (edge.get(ek(t.c, t.a)) === id) edge.delete(ek(t.c, t.a));
    }
    for (let k = 0; k < rim.length; k += 2) {
      const id = add(rim[k], rim[k + 1], i);
      if (id >= 0) last = id;
    }
  }
  const out = [];
  for (const t of T) if (t.alive && t.a < n && t.b < n && t.c < n) out.push([t.a, t.b, t.c]);
  return out;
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
const frac = (v) => v - Math.floor(v);
// machine rooms and vents: small boxes (top and four sides) on a flat roof
function clutter(T, pts, y, count, w, seed) {
  const R = minRect(pts);
  if (!R) return;
  const { ux, uz } = R;
  const at = (u, v) => ({ x: u * ux - v * uz, z: u * uz + v * ux });
  let r = frac(Math.sin(seed * 12.9898 + 4.1) * 43758.5453);
  const rnd = () => (r = frac(r * 9301 + 0.4927 + Math.sin(r * 78.233) * 0.5));
  for (let c = 0, tries = 0; c < count && tries < count * 4; tries++) {
    const su = (1.4 + 2.2 * rnd()) * S;
    const sv = (1.2 + 1.6 * rnd()) * S;
    const hb = (1.0 + 1.4 * rnd()) * S;
    const u = R.u0 + su + (R.u1 - R.u0 - 2 * su) * rnd();
    const v = R.v0 + sv + (R.v1 - R.v0 - 2 * sv) * rnd();
    const cs = [at(u - su / 2, v - sv / 2), at(u + su / 2, v - sv / 2), at(u + su / 2, v + sv / 2), at(u - su / 2, v + sv / 2)];
    if (!cs.every((p) => inPoly(p.x, p.z, pts))) continue;
    c++;
    const k = 0.85 + 0.25 * rnd();
    const col = [CLUTTER[0] * k, CLUTTER[1] * k, CLUTTER[2] * k];
    const y1 = y + hb;
    // (cs is counter-clockwise like the footprint: outward normal (dz, -dx))
    for (let i = 0; i < 4; i++) {
      const A = cs[i];
      const B = cs[(i + 1) % 4];
      const L = Math.hypot(B.x - A.x, B.z - A.z);
      const nx = (B.z - A.z) / L;
      const nz = -(B.x - A.x) / L;
      const v0 = T.pos.length / 3;
      T.pos.push(A.x, y, A.z, B.x, y, B.z, B.x, y1, B.z, A.x, y1, A.z);
      for (let q = 0; q < 4; q++) {
        T.nor.push(nx, 0, nz);
        T.col.push(col[0] * 0.85, col[1] * 0.85, col[2] * 0.85);
        T.wall.push(0, -1, 0, w);
      }
      T.idx.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
    }
    const v0 = T.pos.length / 3;
    for (const p of cs) {
      T.pos.push(p.x, y1, p.z);
      T.nor.push(0, 1, 0);
      T.col.push(col[0], col[1], col[2]);
      T.wall.push(0, -1, 0, w);
    }
    // same orientation test as the roofs
    const up = (cs[1].z - cs[0].z) * (cs[2].x - cs[0].x) - (cs[1].x - cs[0].x) * (cs[2].z - cs[0].z);
    if (up >= 0) T.idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
    else T.idx.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
  }
}

// ------------------------------------------------------------ shader
// Fragment declarations and the facade/roof code that replaces three's
// <emissivemap_fragment> in the building material (buildings.js). Light
// mode (BRG_WIN_LITE): no azulejo pattern, shutters, balconies, cornices
// or roof tiles; the window grids, granite bands and shop fronts stay.
export const FACADE_VERT_PARS = /* glsl */ `
attribute vec4 aWall;
varying vec4 vWall;
varying vec3 vBW;
`;
export const FACADE_VERT = /* glsl */ `
vWall = aWall;
vBW = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;
export const FACADE_FRAG_PARS = /* glsl */ `
uniform float uNight;
varying vec4 vWall;
varying vec3 vBW;
float bHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// smooth value noise, 0..1
float bNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x), mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// 1 inside the rectangle r = (x0, y0, x1, y1) of the unit cell
float bRect(vec2 f, vec4 r) {
  return step(r.x, f.x) * step(f.x, r.z) * step(r.y, f.y) * step(f.y, r.w);
}
// soft 1 inside [a, b] of u, edges w wide (w: about a pixel)
float bBand(float u, float a, float b, float w) {
  return smoothstep(a - w, a + w, u) - smoothstep(b - w, b + w, u);
}
`;

// linear colours used below
const G = /* glsl */ `
const vec3 B_GRANITE = vec3(0.30, 0.285, 0.25);
const vec3 B_STONE = vec3(0.44, 0.42, 0.37);
const vec3 B_GLASS = vec3(0.035, 0.042, 0.05);
const vec3 B_IRON = vec3(0.018, 0.018, 0.02);
const vec3 B_FRAME = vec3(0.52, 0.52, 0.5);
`;

export const FACADE_FRAG = /* glsl */ `
#include <emissivemap_fragment>
{
${G}
float bDist = length(vViewPosition);
#ifdef BRG_WIN_LITE
float bNear = 0.0;
#else
float bNear = 1.0 - smoothstep(75.0, 105.0, bDist); // ~300-420 m
#endif
if (vWall.y >= 0.0 && vWall.w >= 0.0 && vWall.w < ${CHURCH_W.toFixed(1)}) {
  float bSt = floor(vWall.w * 0.5);
  float bSd = vWall.w - 2.0 * bSt;
  float bShop = step(999.0, vWall.z);
  float bH = vWall.z - 1000.0 * bShop;
  float bY = vWall.y;
  float bX = vWall.x;
  // Depth without geometry: what lies d metres behind the wall's face is seen
  // at the face shifted by -d * bPar (metres along the wall, up). bPar comes
  // from the view direction in the wall's own axes, and those from how the
  // wall coordinates change across the screen, so no tangent is stored.
  vec2 bPar = vec2(0.0);
  #ifndef BRG_WIN_LITE
  if (bNear > 0.0) {
    vec3 pdx = -dFdx(vViewPosition), pdy = -dFdy(vViewPosition);
    vec2 udx = dFdx(vWall.xy), udy = dFdy(vWall.xy);
    float det = udx.x * udy.y - udy.x * udx.y;
    if (abs(det) > 1e-9) {
      vec3 wt = (pdx * udy.y - pdy * udx.y) / det;
      vec3 wb = (pdy * udx.x - pdx * udy.x) / det;
      vec3 wv = normalize(vViewPosition);
      vec3 wn = normalize(cross(pdx, pdy));
      float vz = max(abs(dot(wv, wn)), 0.3);
      bPar = vec2(dot(wv, normalize(wt)), dot(wv, normalize(wb))) / vz * bNear;
    }
  }
  #endif
  float bAo = 0.62 + 0.38 * clamp(bY / max(bH, 3.0), 0.0, 1.0);
  bool bHist = bSt > 0.5 && bSt < 2.5;
  // per style: cell width, floor height, first window floor, window rect, lit share
  float cw = 3.4;
  float fh = 3.1;
  float g0 = 0.6;
  vec4 wr = vec4(0.27, 0.28, 0.73, 0.8);
  float litK = 0.3;
  if (bHist) { cw = 2.5 + 0.7 * bSd; fh = 3.3; g0 = 4.0; wr = vec4(0.31, 0.1, 0.69, 0.84); litK = 0.34; }
  else if (bSt == 3.0) { cw = 3.0 + 0.5 * bSd; fh = 3.1; g0 = 3.6; wr = vec4(0.3, 0.22, 0.7, 0.8); }
  else if (bSt == 4.0) { cw = 1.6; fh = 3.0; g0 = 3.6; wr = vec4(0.0, 0.32, 1.0, 0.9); litK = 0.26; }
  else if (bSt == 5.0) { cw = 3.8 + 1.0 * bSd; fh = 2.9; g0 = 0.3; wr = vec4(0.35, 0.3, 0.65, 0.78); litK = 0.28; }
  else if (bSt == 6.0) { cw = 6.0; fh = 1.0; g0 = max(bH - 2.0, 0.4); wr = vec4(0.1, 0.0, 0.9, 0.75); litK = 0.1; }
  // school: wide classroom windows from the ground floor up, a sill 0.9 m high
  else if (bSt == 7.0) { cw = 3.4 + 0.6 * bSd; fh = 3.3; g0 = 0.9; wr = vec4(0.06, 0.0, 0.94, 0.56); litK = 0.22; }
  // civic: a tall ground floor on a stone base, tall windows above
  else if (bSt == 9.0) { cw = 3.6 + 0.6 * bSd; fh = 3.9; g0 = 4.8; wr = vec4(0.29, 0.12, 0.71, 0.84); litK = 0.2; }
  bool bCiv = bSt == 9.0;
  // The storeys fit the wall: a whole number of floors between the ground
  // floor and the eave, each as near the style's height as the wall allows.
  // A fixed floor height left a bare band under the roof (a 38 m tower under
  // 3.0 m floors) and put the top row of windows across the cornice.
  // (Only within 15 % of the style's height: a wall that fits no whole
  // number of floors keeps the style's own.)
  if (bSt != 6.0 && bH - g0 > 0.75 * fh) {
    float bFit = (bH - g0) / max(1.0, floor((bH - g0) / fh + 0.5));
    if (bFit > 0.85 * fh && bFit < 1.15 * fh) fh = bFit;
  }
  vec2 cell = vec2(bX / cw, (bY - g0) / fh);
  vec2 id = floor(cell);
  vec2 f = fract(cell);
  float inside = step(0.0, id.y) * step((id.y + wr.w) * fh + g0, bH + 0.05);
  if (bSt == 6.0) inside *= step(id.y, 0.5);
  float win = bRect(f, wr) * inside;
  float px = max(fwidth(cell.x), fwidth(cell.y));
  float aa = 1.0 - smoothstep(0.12, 0.35, px);
  // the far average of the window grid (as a darkening)
  float bFar = (wr.z - wr.x) * (wr.w - wr.y) * step(g0, bY) * step(bY, bH);
  vec3 col = diffuseColor.rgb;
  float bNearK = bNear * aa;
  float glassK = 0.0; // how much of this pixel is window glass (lit at night)
  float shopK = 0.0; // ... shop window
  float shopLum = 1.0; // how bright the room behind it is (near: dark ceiling, woodwork)

  // ---- the wall's surface up close: no wall is one flat colour
  #ifndef BRG_WIN_LITE
  if (bNear > 0.0 && bSt != 6.0) {
    float mw = fwidth(bY); // metres per pixel
    // weather: broad patches, and rain streaks that run down from the top
    // ("patch" is a reserved word in GLSL ES 3)
    float blot = bNoise(vec2(bX, bY) * 0.45 + bSd * 40.0);
    float streak = bNoise(vec2(bX * 2.6 + bSd * 9.0, bY * 0.22));
    float age = (0.12 * (blot - 0.5) + 0.1 * (streak - 0.5) * smoothstep(bH - 6.0, bH, bY)) * (1.0 - smoothstep(0.1, 0.4, mw));
    // dirt splashed up from the street
    float splash = (1.0 - smoothstep(0.5, 1.9, bY)) * (0.1 + 0.1 * bNoise(vec2(bX * 1.3, 3.0)));
    // the grain of the plaster, for the walker
    float grain = (bHash(floor(vec2(bX, bY) / 0.02)) - 0.5) * 0.07 * (1.0 - smoothstep(0.008, 0.025, mw));
    col *= 1.0 + (age - splash + grain) * bNear;
  }
  #endif

  // ---- azulejo: tiled upper floors
  if (bSt == 2.0 && bY > g0) {
    float az = bHash(vec2(bSd * 91.0, 7.0));
    vec3 ink = az < 0.55 ? vec3(0.03, 0.09, 0.36) : az < 0.8 ? vec3(0.03, 0.2, 0.12) : vec3(0.62, 0.38, 0.05);
    vec3 ground = vec3(0.62, 0.63, 0.62) * 0.78;
    vec3 mean = mix(ground, ink, 0.32);
    #ifdef BRG_WIN_LITE
    col = mean * bAo;
    #else
    vec2 t = vec2(bX, bY) / 0.14;
    vec2 tf = fract(t);
    vec2 ti = floor(t);
    float d = abs(tf.x - 0.5) + abs(tf.y - 0.5);
    float motif = step(d, 0.3) + step(0.62, d) * step(0.5, mod(ti.x + ti.y, 2.0));
    motif = clamp(motif, 0.0, 1.0);
    float tw = fwidth(t.x);
    float tk = (1.0 - smoothstep(0.18, 0.45, tw)) * bNear;
    float grout = 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.06, min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y)))) * tk;
    col = mix(mean, mix(ground, ink, motif) * grout, tk) * bAo;
    // glazed: a little glossier
    roughnessFactor = mix(roughnessFactor, 0.45, 0.6);
    #endif
  }

  // ---- ground floor and plinth
  // school: a painted plinth under the sills (grey or the wall a shade darker)
  if (bSt == 7.0 && bY < g0) col *= bSd < 0.5 ? 0.72 : 0.84;
  if (bY < g0 && bSt != 5.0 && bSt != 6.0 && bSt != 7.0) {
    if (bHist) col = B_GRANITE * (0.92 + 0.16 * bSd) * bAo;
    // civic: dressed granite, lighter than the old houses' base
    else if (bCiv) col = B_STONE * (0.95 + 0.12 * bSd) * bAo;
    else if (bSt == 3.0 && bY < 0.9) col = B_GRANITE * bAo;
    else if (bSt == 4.0) col *= 0.82;
    // shop fronts on the main streets, doors elsewhere
    float bay = bX / 3.3;
    float bi = floor(bay);
    float bf = fract(bay);
    float hb = bHash(vec2(bi, bSd * 53.0));
    float openTop = min(3.0, g0 - 0.55);
    // detail for the walker: only within some tens of metres
    float bFine = bNear * (1.0 - smoothstep(0.02, 0.06, fwidth(bY)));
    if (bShop > 0.5) {
      float o = bRect(vec2(bf, bY), vec4(0.09, 0.0, 0.91, openTop));
      float frame = o - bRect(vec2(bf, bY), vec4(0.12, 0.0, 0.88, openTop - 0.1));
      vec3 fc = hb < 0.4 ? vec3(0.02, 0.05, 0.03) : hb < 0.7 ? vec3(0.08, 0.035, 0.015) : vec3(0.015);
      float oa = 1.0 - smoothstep(0.2, 0.45, fwidth(bay));
      float kind = bHash(vec2(bi * 7.0 + 3.0, bSd * 29.0)); // what the shop sells
      vec3 shop = B_GLASS * 1.3; // far: a dark opening
      float glassPart = 1.0;
      #ifndef BRG_WIN_LITE
      if (bFine > 0.0 && o > 0.0) {
        // A shop front: a glazed door at one side, a display window with a
        // stall riser on the rest, a transom over both, and the room behind.
        float xm = bf * 3.3; // metres across the bay; the opening is 0.3..3.0
        float dl = hb < 0.5 ? 0.3 : 2.05; // the door's left edge
        float inDoor = step(dl, xm) * step(xm, dl + 0.95);
        float wl = hb < 0.5 ? dl + 0.95 : 0.3;
        float wr2 = hb < 0.5 ? 3.0 : dl;
        // the room: a lit floor, a dark ceiling
        // It has depth (bPar): the back wall stands 2.2 m behind the glass,
        // so it slides against the frame as the walker passes, and the
        // floor, the ceiling and a side wall come into view from an angle.
        vec2 rq = vec2(xm, bY) - 2.2 * bPar;
        vec3 room = mix(vec3(0.15, 0.125, 0.1), vec3(0.06, 0.055, 0.05), smoothstep(0.6, 2.6, rq.y));
        room *= 0.8 + 0.2 * step(0.5, fract(rq.x / 0.9 + hb * 3.0)); // shelving bays on the back wall
        room = mix(room, vec3(0.19, 0.16, 0.12), step(rq.y, 0.5)); // the floor, lit from the street
        room = mix(room, vec3(0.022, 0.022, 0.025), step(openTop - 0.1, rq.y)); // the ceiling
        room = mix(room, vec3(0.08, 0.068, 0.058), clamp(step(rq.x, 0.3) + step(3.0, rq.x), 0.0, 1.0)); // a side wall
        // goods on two shelves in the window, 0.3 m behind the glass
        // (the paving of the centre lies about 0.5 m above the wall's foot,
        // so the riser and the kick plate start higher than in a real shop)
        vec2 gq = vec2(xm, bY) - 0.3 * bPar;
        float sy = (gq.y - 0.95) / 0.62;
        float row = floor(sy);
        float item = floor(gq.x / 0.22);
        float ih = bHash(vec2(item + bi * 31.0, row + kind * 17.0));
        float shelves = step(0.95, gq.y) * step(row, 1.5) * (1.0 - inDoor);
        float goods = step(fract(sy), 0.25 + 0.6 * ih) * step(0.12, fract(gq.x / 0.22)) * step(0.3, ih) * shelves;
        vec3 gcol = 0.5 + 0.5 * cos(6.2832 * (ih * 3.0 + kind + vec3(0.0, 0.33, 0.67)));
        room = mix(room, mix(vec3(0.25), gcol, 0.55) * 0.22, goods);
        room = mix(room, vec3(0.12, 0.09, 0.06), bBand(fract(sy), 0.0, 0.07, fwidth(sy)) * shelves);
        // the sky in the glass, brighter toward the top
        room += vec3(0.05, 0.06, 0.075) * smoothstep(1.0, 3.0, bY);
        // woodwork: the riser, the door's kick plate, posts, mullion, transom
        float fw = 0.045;
        float posts = 1.0 - step(fw, abs(xm - dl)) * step(fw, abs(xm - dl - 0.95));
        float mull = (1.0 - step(fw * 0.8, abs(xm - 0.5 * (wl + wr2)))) * (1.0 - inDoor);
        float transom = 1.0 - step(fw, abs(bY - 2.5));
        float low = (1.0 - inDoor) * step(bY, 0.95) + inDoor * step(bY, 0.72);
        float woodK = clamp(posts + mull + transom + low, 0.0, 1.0);
        room = mix(room, fc * 1.5 + vec3(0.012), woodK);
        float handle = inDoor * bRect(vec2(xm - dl, bY), vec4(0.78, 0.95, 0.83, 1.3));
        room = mix(room, vec3(0.5, 0.42, 0.2), handle);
        shop = mix(shop, room, bFine);
        // at night the room's own light follows its shape (floor, shelves,
        // goods bright; ceiling and woodwork dark), not one flat glow
        shopLum = mix(1.0, clamp(dot(room, vec3(1.7)), 0.08, 1.0), bFine);
        glassPart = 1.0 - bFine * clamp(woodK + handle, 0.0, 1.0);
      }
      #endif
      col = mix(col, shop, o * oa);
      col = mix(col, fc, frame * oa * bNear);
      // glass mirrors the street
      roughnessFactor = mix(roughnessFactor, 0.14, o * oa * glassPart * bNear);
      // a fascia over the opening (near: the sign band)
      float fascia = bBand(bY, openTop + 0.08, openTop + 0.5, fwidth(bY)) * step(0.06, bf) * step(bf, 0.94);
      vec3 sign = kind < 0.35 ? vec3(0.42, 0.39, 0.3) : fc * 1.5 + vec3(0.02);
      col = mix(col, sign, fascia * bNear * 0.8);
      #ifndef BRG_WIN_LITE
      if (bFine > 0.0) {
        // the shop's name: a row of letter-sized marks
        float lx = bf * 3.3 / 0.11;
        float lh = bHash(vec2(floor(lx) + bi * 13.0, kind * 91.0));
        float span = 0.7 + 0.5 * kind; // half the name's length, metres
        float letters = step(0.22, fract(lx)) * step(lh, 0.8) * step(abs(bf * 3.3 - 1.65), span) * bBand(bY, openTop + 0.2, openTop + 0.38, fwidth(bY));
        col = mix(col, kind < 0.35 ? fc + vec3(0.01) : vec3(0.5, 0.44, 0.28), letters * fascia * bFine);
      }
      #endif
      shopK = o * step(hb, 0.72);
      glassK = max(glassK, o * oa);
    } else if (bSt != 4.0) {
      // civic: a tall portal in some bays, tall windows in the rest
      float dTop = bCiv ? 3.7 : 2.5;
      float dP = bCiv ? 0.16 : 0.4;
      float door = bRect(vec2(bf, bY), vec4(0.32, 0.0, 0.68, dTop)) * step(hb, dP);
      float gw = bRect(vec2(bf, bY), vec4(0.33, bCiv ? 0.9 : 1.0, 0.67, dTop)) * step(dP, hb) * step(2.9, g0);
      vec3 wood = mix(vec3(0.06, 0.03, 0.015), vec3(0.03, 0.06, 0.04), step(0.5, bSd));
      float oa = 1.0 - smoothstep(0.2, 0.45, fwidth(bay));
      #ifndef BRG_WIN_LITE
      if (bFine > 0.0 && door + gw > 0.0) {
        // the door: two leaves with sunk panels, a fanlight, a brass knob;
        // the window: a sash with glazing bars
        float dx = (bf - 0.32) / 0.36; // 0..1 across the opening
        float panel = bRect(vec2(fract(dx * 2.0), fract(bY / 1.02)), vec4(0.2, 0.12, 0.8, 0.88)) * step(bY, dTop - 0.46);
        float split = 1.0 - step(0.012, abs(dx - 0.5));
        float fan = bRect(vec2(dx, bY), vec4(0.08, dTop - 0.38, 0.92, dTop - 0.08));
        float knob = bRect(vec2(dx, bY), vec4(0.54, 1.0, 0.59, 1.08));
        vec3 leaf = wood * (1.0 - 0.4 * panel) * (1.0 - 0.7 * split);
        leaf = mix(leaf, B_GLASS + vec3(0.03, 0.035, 0.045), fan);
        leaf = mix(leaf, vec3(0.5, 0.42, 0.2), knob);
        wood = mix(wood, leaf, bFine);
        float bars = 1.0 - step(0.025, abs(dx - 0.5)) * step(0.03, abs(bY - 1.75));
        col = mix(col, B_FRAME, gw * bars * bFine * oa);
        gw *= 1.0 - bars * bFine;
      }
      #endif
      col = mix(col, wood, door * oa);
      col = mix(col, B_GLASS, gw * oa);
      roughnessFactor = mix(roughnessFactor, 0.2, gw * oa * bNear);
      // stone door frames up close
      float df = (bRect(vec2(bf, bY), vec4(0.28, 0.0, 0.72, dTop + 0.2)) - bRect(vec2(bf, bY), vec4(0.32, 0.0, 0.68, dTop))) * step(hb, dP);
      col = mix(col, bCiv ? B_GRANITE : B_STONE, df * (bCiv ? 1.0 : bNear) * oa);
      glassK = max(glassK, gw * oa);
    } else {
      // modern: a glazed ground floor
      float o = bRect(vec2(bf, bY), vec4(0.04, 0.0, 0.96, min(3.0, g0 - 0.4)));
      float oa = 1.0 - smoothstep(0.2, 0.45, fwidth(bay));
      col = mix(col, B_GLASS * 1.4, o * oa);
      shopK = o * step(hb, 0.5) * step(0.5, bShop + step(0.5, bSd));
      glassK = max(glassK, o * oa);
    }
    // granite courses up close
    #ifndef BRG_WIN_LITE
    if ((bHist || bCiv) && bNear > 0.0) {
      float cy = bY / 0.45;
      float cx = bX / 0.9 + 0.5 * mod(floor(cy), 2.0);
      float jw = fwidth(cy);
      float j = (1.0 - smoothstep(0.0, 0.06 + jw, fract(cy))) + (1.0 - smoothstep(0.0, 0.03 + fwidth(cx), fract(cx)));
      col *= 1.0 - 0.2 * clamp(j, 0.0, 1.0) * bNear * (1.0 - smoothstep(0.15, 0.4, jw)) * (1.0 - glassK);
    }
    #endif
  }

  // ---- upper windows
  if (inside > 0.0 && bY >= g0) {
    float hw = bHash(id + vec2(bSd * 211.0, bSd * 97.0));
    vec3 glass = bSt == 4.0 ? vec3(0.045, 0.06, 0.075) : B_GLASS;
    float gk = win * aa;
    vec3 wallCol = col;
    float roughK = 1.0;
    #ifndef BRG_WIN_LITE
    if (bHist && bNear > 0.0) {
      // shutters: open beside the window, or closed over it
      vec3 wood = bSd < 0.4 ? vec3(0.03, 0.075, 0.04) : bSd < 0.7 ? vec3(0.09, 0.04, 0.018) : vec3(0.55, 0.55, 0.52);
      float open = step(hw, 0.6);
      float closed = step(0.6, hw) * step(hw, 0.78);
      float sh = (bRect(f, vec4(wr.x - 0.17, wr.y, wr.x - 0.01, wr.w)) + bRect(f, vec4(wr.z + 0.01, wr.y, wr.z + 0.17, wr.w))) * open * inside;
      float slat = 0.75 + 0.25 * smoothstep(0.3, 0.7, fract(bY / 0.09));
      float sk = bNearK;
      col = mix(col, wood * mix(1.0, slat, bNear), sh * sk);
      gk *= 1.0 - closed * bNear;
      col = mix(col, wood * mix(1.0, slat, bNear), win * closed * sk);
      // stone surround
      float fr = bRect(f, vec4(wr.x - 0.05, wr.y - 0.03, wr.z + 0.05, wr.w + 0.04)) * inside - win;
      col = mix(col, B_STONE, fr * sk);
    } else if (bNear > 0.0 && bSt != 6.0) {
      // painted surround; a roller-shutter box over the window
      float fw2 = bCiv ? 0.07 : 0.04;
      float fr = bRect(f, vec4(wr.x - fw2, wr.y - 0.03, wr.z + fw2, wr.w + (bCiv ? 0.07 : 0.03))) * inside - win;
      col = mix(col, bSt == 4.0 ? col * 0.8 : bCiv ? B_STONE : B_FRAME, fr * bNearK);
      if (bSt != 4.0 && bSt != 7.0 && !bCiv) {
        float box = bRect(f, vec4(wr.x, wr.w - 0.12, wr.z, wr.w)) * inside;
        col = mix(col, vec3(0.22, 0.22, 0.21), box * bNearK);
        gk *= 1.0 - box * bNear;
      } else {
        // mullions (a school window: three lights and a transom)
        // (civic: a tall two-light sash with a transom)
        float mu = bSt == 7.0
          ? max(1.0 - smoothstep(0.0, 0.025 + fwidth(cell.x), abs(fract((f.x - wr.x) / (wr.z - wr.x) * 3.0 + 0.5) - 0.5) / 3.0),
                1.0 - smoothstep(0.0, 0.03 + fwidth(cell.y), abs(f.y - wr.w * 0.72)))
          : bCiv
          ? max(1.0 - smoothstep(0.0, 0.015 + fwidth(cell.x), abs(f.x - 0.5)),
                1.0 - smoothstep(0.0, 0.015 + fwidth(cell.y), abs(f.y - mix(wr.y, wr.w, 0.74))))
          : 1.0 - smoothstep(0.0, 0.04 + fwidth(cell.x), min(f.x, 1.0 - f.x));
        gk *= 1.0 - mu * bNear;
      }
    }
    #endif
    #ifndef BRG_WIN_LITE
    if (bNear > 0.0 && gk > 0.0 && bSt != 6.0) {
      // depth without geometry: the glass sits back in the wall, so the
      // lintel and one jamb shade it; some rooms have a curtain; the pane
      // shows a little sky toward its top
      // the pane lies 0.22 m back (0.32 m in a granite wall): from the side
      // the near jamb covers part of it, from below the sill does
      vec2 wsz = (wr.zw - wr.xy) * vec2(cw, fh); // the window, metres
      vec2 wf = (f - wr.xy) / (wr.zw - wr.xy) - (bHist ? 0.32 : 0.22) * bPar / wsz; // 0..1 on the pane
      vec2 wa = fwidth(wf) + 1e-4;
      float onPane = smoothstep(-wa.x, wa.x, wf.x) * smoothstep(-wa.x, wa.x, 1.0 - wf.x) * smoothstep(-wa.y, wa.y, wf.y) * smoothstep(-wa.y, wa.y, 1.0 - wf.y);
      float curtain = step(hw, 0.45) * step(0.12, hw);
      float fold = 0.8 + 0.2 * sin(wf.x * (30.0 + 20.0 * hw));
      float drawn = curtain * (hw < 0.3 ? step(abs(wf.x - 0.5), 0.5) * step(wf.y, 0.55 + 0.4 * hw) : step(0.28, abs(wf.x - 0.5)));
      glass = mix(glass, vec3(0.34, 0.32, 0.27) * fold, drawn * 0.7 * bNear);
      glass += vec3(0.02, 0.026, 0.034) * wf.y * bNear;
      // the lintel shades the top of the pane
      glass *= 1.0 - 0.45 * smoothstep(0.8, 1.0, wf.y) * bNear;
      // the reveal: the wall's own colour, in shade (the jambs more than the sill)
      vec3 jamb = (bHist ? B_STONE : wallCol) * (wf.y < 0.0 ? 0.8 : 0.5);
      glass = mix(jamb, glass, onPane);
      roughK = onPane;
    }
    #endif
    col = mix(col, glass, gk * 0.85);
    glassK = max(glassK, gk);
    roughnessFactor = mix(roughnessFactor, mix(0.35, 0.16, bNear), gk * roughK);
    #ifndef BRG_WIN_LITE
    // wrought-iron balconies: the first floor of most centre houses, some others
    if (bHist && bNear > 0.0) {
      float yb = bY - g0 - id.y * fh;
      float hasB = id.y < 0.5 ? step(bSd, 0.8) : step(bHash(vec2(id.y, bSd * 17.0)), 0.22);
      float span = step(wr.x - 0.12, f.x) * step(f.x, wr.z + 0.12) * inside * hasB;
      float bw = fwidth(yb);
      float slab = bBand(yb, 0.0, 0.14, bw);
      float rail = bBand(yb, 0.95, 1.03, bw);
      float bars = bBand(yb, 0.14, 0.95, bw) * (1.0 - smoothstep(0.12, 0.3, abs(fract(bX / 0.13) - 0.5) * 2.0 - 0.5));
      float bk = span * bNear * (1.0 - smoothstep(0.2, 0.5, fwidth(bX / 0.13)));
      col = mix(col, B_STONE * 0.9, slab * span * bNear);
      col = mix(col, B_IRON, clamp(rail + bars * 0.85, 0.0, 1.0) * bk);
    }
    #endif
  }

  // ---- cornice and string course (up close)
  #ifndef BRG_WIN_LITE
  if (bNear > 0.0 && (bHist || bSt == 3.0 || bCiv)) {
    float yw = fwidth(bY);
    float cor = bBand(bY, bH - (bCiv ? 0.6 : 0.38), bH + 0.01, yw);
    float shadow = bBand(bY, bH - (bCiv ? 0.8 : 0.55), bH - (bCiv ? 0.6 : 0.38), yw);
    float course = bHist || bCiv ? bBand(bY, g0 - 0.28, g0 - 0.04, yw) : 0.0;
    col = mix(col, B_STONE * 1.05, clamp(cor + course, 0.0, 1.0) * bNear);
    col *= 1.0 - 0.35 * shadow * bNear;
  }
  #endif

  // the far grid: darken by the window share, fading in as the grid fades out
  col *= 1.0 - 0.3 * bFar * (1.0 - aa) * (step(bSt, 5.5) + step(6.5, bSt));
  diffuseColor.rgb = col;

  // the lights only after dusk (a uniform branch: by day no hashes run)
  if (uNight > 0.0) {
    float lit = step(bHash(id + vec2(bSd * 311.0, bSd * 173.0)), litK);
    #ifdef BRG_WIN_LITE
    vec3 warm = vec3(1.0, 0.67, 0.36);
    #else
    float tone = bHash(id.yx + bSd * 57.0);
    vec3 warm = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.78, 0.5), tone);
    #endif
    float exact = win * lit * step(g0, bY);
    float average = 0.26 * litK * inside;
    // 2.6: a lit window (~1.6 in linear HDR) passes the 1.5 bloom threshold.
    // From the street (under ~40 m) a window fills many pixels: there it is
    // a warm room, not a white glow.
    float closeDim = mix(0.16, 1.0, smoothstep(3.0, 15.0, bDist));
    totalEmissiveRadiance += warm * mix(average, exact, aa) * uNight * 2.6 * closeDim;
    // a shop window: warm, and under the bloom threshold, so a close display
    // window shows its room and does not burn white
    totalEmissiveRadiance += vec3(1.0, 0.68, 0.36) * shopK * shopLum * uNight * 1.1 * mix(0.4, 1.0, closeDim);
  }
} else if (vWall.y >= 0.0 && vWall.w >= ${CHURCH_W.toFixed(1)}) {
  // churches and bell towers (STYLE.CHURCH): granite pilasters at the wall
  // ends, a plinth and a cornice; tall round-arched windows high on the
  // sides; on the entrance front an arched door in a granite frame and a
  // rose window over it; on a tower an arched belfry opening on each face
  float cSd = vWall.w - ${CHURCH_W.toFixed(1)};
  float cTower = step(1.0, cSd);
  float cQ = floor(vWall.z / 2000.0 + 1e-4);
  float cRem = vWall.z - 2000.0 * cQ;
  float cFront = step(999.0, cRem);
  float cH = cRem - 1000.0 * cFront; // eave height, m
  float cL = cQ * 0.25; // the wall's length, m
  float cX = vWall.x - 0.5 * cL; // m from the wall's middle
  float cY = vWall.y;
  float mw = max(fwidth(vWall.x), fwidth(cY)); // metres per pixel
  float cK = 1.0 - smoothstep(0.3, 0.9, mw); // openings fade into the wall far away
  float aw = 0.5 * mw + 0.01;
  vec3 col = diffuseColor.rgb;
  vec3 stone = B_STONE * (1.02 + 0.08 * fract(cSd * 7.0));
  // trim
  float pil = 1.0 - smoothstep(0.62 - aw, 0.62 + aw, 0.5 * cL - abs(cX));
  float plinth = 1.0 - smoothstep(0.7 - aw, 0.7 + aw, cY);
  float corn = bBand(cY, cH - 0.5, cH + 0.04, aw);
  col = mix(col, stone, clamp(pil + plinth + corn, 0.0, 1.0));
  col *= 1.0 - 0.3 * bBand(cY, cH - 0.75, cH - 0.5, aw) * (1.0 - pil); // the cornice's shadow
  float op = 0.0; // glass or a dark opening
  float wood = 0.0;
  float frame = 0.0;
  if (cTower > 0.5) {
    float bw = clamp(cL * 0.42, 0.8, 2.4);
    float yt = cH - 0.9;
    float yb = max(yt - 2.2 * bw, cH * 0.55);
    float ac = yt - 0.5 * bw;
    float inA = step(abs(cX), 0.5 * bw) * step(yb, cY) * step(cY, ac) + step(length(vec2(cX, cY - ac)), 0.5 * bw) * step(ac, cY);
    float inF = step(abs(cX), 0.5 * bw + 0.3) * step(yb - 0.25, cY) * step(cY, ac) + step(length(vec2(cX, cY - ac)), 0.5 * bw + 0.3) * step(ac, cY);
    op = clamp(inA, 0.0, 1.0);
    frame = clamp(inF, 0.0, 1.0) - op;
    // a slit window halfway up
    op = max(op, bRect(vec2(cX, cY), vec4(-0.14, cH * 0.32, 0.14, cH * 0.32 + 1.3)));
  } else if (cFront > 0.5) {
    float dw = clamp(cL * 0.16, 1.3, 2.8);
    float dh = clamp(cH * 0.36, 2.5, 4.8);
    float dc = dh - 0.5 * dw;
    float inD = step(abs(cX), 0.5 * dw) * step(cY, dc) + step(length(vec2(cX, cY - dc)), 0.5 * dw) * step(dc, cY);
    float inF = step(abs(cX), 0.5 * dw + 0.38) * step(cY, dc) + step(length(vec2(cX, cY - dc)), 0.5 * dw + 0.38) * step(dc, cY);
    wood = clamp(inD, 0.0, 1.0);
    frame = clamp(inF, 0.0, 1.0) - wood;
    // the rose window: under the cornice, or up in the gable on a low front
    float rr = clamp(cL * 0.075, 0.45, 1.5);
    float ry = cH - 0.9 - rr;
    if (ry - rr < dh + 0.7) ry = cH + 0.35 + rr;
    vec2 rp = vec2(cX, cY - ry);
    float dr = length(rp);
    float inR = step(dr, rr);
    float ang = atan(rp.y, rp.x);
    // tracery: a ring and eight spokes, in stone
    float tr = max(bBand(dr, 0.42 * rr - 0.05, 0.42 * rr + 0.05, aw), (1.0 - smoothstep(0.04, 0.04 + aw, abs(sin(ang * 4.0)) * dr)) * step(0.42 * rr, dr));
    op = max(op, inR * (1.0 - tr * cK));
    frame = max(frame, step(dr, rr + 0.28) - inR + inR * tr);
    // a wide front: two tall windows over the side doors' line
    if (cL > 11.0) {
      float wx = abs(abs(cX) - 0.3 * cL);
      float yb = dh * 0.55;
      float yt = min(dh + 1.6, cH - 1.0);
      float ac = yt - 0.55;
      float inW = step(wx, 0.55) * step(yb, cY) * step(cY, ac) + step(length(vec2(wx, cY - ac)), 0.55) * step(ac, cY);
      float inWF = step(wx, 0.8) * step(yb - 0.22, cY) * step(cY, ac) + step(length(vec2(wx, cY - ac)), 0.8) * step(ac, cY);
      op = max(op, clamp(inW, 0.0, 1.0) * step(yb + 1.0, yt));
      frame = max(frame, (clamp(inWF, 0.0, 1.0) - clamp(inW, 0.0, 1.0)) * step(yb + 1.0, yt));
    }
  } else {
    // the sides and the apse end: tall arched windows high up, every 5.5 m
    bool low = cH < 7.0;
    float ww = low ? 0.75 : 1.15;
    float yb = low ? max(1.5, cH * 0.33) : cH * 0.42;
    float yt = cH - (low ? 0.9 : 1.2);
    float sp = 5.5;
    float nW = floor((cL - 2.6) / sp) + 1.0;
    if (cL >= 3.4 && yt - yb > 1.1) {
      float span = (nW - 1.0) * sp;
      float u = (cX + 0.5 * span) / sp;
      float ui = floor(u + 0.5);
      float inRange = step(-0.5, ui) * step(ui, nW - 0.5);
      float lx = (u - ui) * sp;
      float ac = yt - 0.5 * ww;
      float inW = step(abs(lx), 0.5 * ww) * step(yb, cY) * step(cY, ac) + step(length(vec2(lx, cY - ac)), 0.5 * ww) * step(ac, cY);
      float inWF = step(abs(lx), 0.5 * ww + 0.25) * step(yb - 0.2, cY) * step(cY, ac) + step(length(vec2(lx, cY - ac)), 0.5 * ww + 0.25) * step(ac, cY);
      op = clamp(inW, 0.0, 1.0) * inRange;
      frame = (clamp(inWF, 0.0, 1.0) - clamp(inW, 0.0, 1.0)) * inRange;
    }
  }
  col = mix(col, stone, frame * cK);
  // the door: dark wood, two leaves, studs of shadow
  vec3 dwood = vec3(0.05, 0.03, 0.017) * (1.0 - 0.5 * (1.0 - smoothstep(0.02, 0.02 + aw, abs(cX))));
  col = mix(col, dwood, wood * cK);
  // leaded glass: dark, a little colour, the sky toward the top
  vec3 lead = vec3(0.04, 0.045, 0.06) + vec3(0.03, 0.02, 0.012) * bHash(floor(vec2(cX, cY) / 0.35));
  col = mix(col, lead, op * cK);
  // far: the openings as a faint darkening
  roughnessFactor = mix(roughnessFactor, 0.22, op * cK);
  diffuseColor.rgb = col;
  // floodlit stone at night; the windows glow faintly
  totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.22 * (1.0 - op * cK) + vec3(1.0, 0.66, 0.34) * op * cK * uNight * 0.5;
} else if (vWall.y >= 0.0) {
  // churches (?facades=0): floodlit stone at night
  totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.22;
}
#ifndef BRG_WIN_LITE
else if (bNear > 0.0) {
  // roofs: terracotta courses and channels on the pitched ones
  vec3 nW = (vec4(normal, 0.0) * viewMatrix).xyz;
  if (nW.y > 0.3 && nW.y < 0.985) {
    vec2 dir = normalize(nW.xz);
    float u = dot(vBW.xz, dir) * 4.0 / 0.33;
    float v = dot(vBW.xz, vec2(-dir.y, dir.x)) * 4.0 / 0.22;
    float k = (1.0 - smoothstep(0.2, 0.5, max(fwidth(u), fwidth(v)))) * bNear;
    float course = 1.0 - smoothstep(0.0, 0.2, fract(u));
    float ch = abs(fract(v) - 0.5) * 2.0;
    float sd = vWall.w - 2.0 * floor(vWall.w * 0.5);
    float mott = 0.9 + 0.2 * bHash(floor(vec2(u, v)) + sd * 31.0);
    diffuseColor.rgb *= mix(1.0, (1.0 - 0.3 * course - 0.14 * ch * ch) * mott, k);
  }
}
#endif
}
`;
