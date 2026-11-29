// Colégio Leonardo da Vinci (private school, licence n.º 259 of 1990), metric
// builder (1:1 metres).
//
// Two sites, about 110 m apart (colegioldvinci.com home and contactos,
// checked 2026-11-29: "Dois edifícios no centro de Braga, a poucos passos um
// do outro, junto à Escola Secundária Sá de Miranda"):
//   - the sede, Rua Conselheiro Bento Miguel 10 (pre-school), at the south-
//     east corner of the Largo de Infías roundabout (OSM node n2806164031,
//     roundabout ways w239598122, w1465795018 and others);
//   - the polo, Rua de Santa Margarida 75 (1st to 3rd cycle), on the east
//     side of the street, across from Escola Secundária Sá de Miranda (OSM
//     w108315658, buildings w276002401 and w384335094). It is the former
//     Colégio de S. Geraldo of the Irmãs Adoradoras (their house is next
//     door at no. 77, Anuário Católico), opened as the polo in September
//     2016 (Correio do Minho 2016-09-16, "Novo edifício permite triplicar
//     número de alunos no Colégio Leonardo Da Vinci").
// braga-048 had put the polo 50 m behind the sede, on a footprint that is
// not the school's, with one yard joining the two; braga-053 moved it.
//
// Frame (fit.js): +z = the street front of the sede on Rua Conselheiro Bento
// Miguel (347 deg, the north edge of the outline), +x about west, origin at
// the centre of the sede outline. OSM maps only the school node, so the sede
// outline and its annex are Microsoft ML footprints (ODbL); the sede yard and
// every part of the polo site are traced from aerial imagery (ESRI World
// Imagery z19, reference only; scripts/leonardo-parts.mjs): the polo house
// (19 x 25 m under a hip roof), its box garden between the house and the
// street, the synthetic-turf pitch north of the house, the white block east
// of the pitch and a small wing south of the house. The polo site stands
// about 110 m south of the sede (local -z), across the Microsoft and OSM
// buildings of Rua de Santa Margarida, which stay as they are.
// No free photos exist. From the school's own photos (reference only:
// colegioldvinci.com, "Fachada da Sede", "Fachada do Polo", "polo-lateral",
// "Recreio com relvado sintético, campo de jogos azul e escorrega",
// "campus-campo-vista") and aerial imagery. The sede: on the street the
// school's own front, a narrow tall block faced in cream square tiles
// (tallFront), beside an older rendered house with tiled hip roofs; lower
// school wings behind (white flat roofs) and a hall under long white roofs;
// its yard (the blue patch on the imagery, south-west of the sede) is in
// synthetic turf, with a blue court under nets and a covered half with a
// red slide. The polo house has three tall storeys of five bays (the
// school's text says "dois pisos"; its photo shows a third row of windows),
// faced in small pale mauve-and-white tiles between warm granite pilasters,
// string courses and a deep eave cornice, white sash windows, iron
// balconettes, a hip roof; its front faces west, to the street and Sá de
// Miranda, over a walled garden of clipped box balls and cones, with a lamp
// post, a big broadleaf tree and a conifer (the parterre shows on the
// imagery). North of the house the turf pitch with futsal goals, seen from
// the roof of the white block in "campus-campo-vista".
// Heights (data/dimensions.json, estimates): street front 14.5 m, house and
// wings 10.5 m, polo eaves 12 m, ridge 14.5 m (the 'height' group), polo
// block 9.5 m, polo wing 6 m.
// Registry: the type 'school-ldv' is wired in src/models.js at merge time.
import * as THREE from 'three';
import { corniceProfile, MAT } from './kit.js';
import { win } from './parts.js';
import { edges, offset, bbox, inside, clean, centroid, area } from './geom.js';
import { polyCornice, roofOver } from './metric.js';
import { drapePoly, clipRect, lowTree, lowConifer } from './drape.js';

const RENDER = 'plaster'; // white render of the sede
const TRIM = 'ochre'; // ochre plinth band and cornice of the sede
const COURT_BLUE = 0x2e62a6; // the blue court of the yard
const FRAME = 0x3a3d42; // dark window frames of the school wings
// pale mauve-pink face of the polo house (school photo): small pink-and-white
// tiles that read as one colour from a few metres; the azulejo detail map
// (landmarks.js, MAT.azulejo) is blue and white, so the face is drawn smooth
const AZUL = 0xc9aaa8;
const TURF = 0x4a7a3a; // synthetic turf
const SLIDE = 0xc23a2e; // the red slide
const STOREY = 3.2;

// Flat pane on a wall face (2 triangles), facing +z of the current push.
function pane(k, x, y, w, h, z, color, emit = 0) {
  k.add(new THREE.PlaneGeometry(w, h), color, { x, y: y + h / 2, z, emit, mat: MAT.flat });
}

// The polygon's box turned onto its edge whose outward normal is nearest
// (dx, dz): centre, yaw (Kit ry), width along that edge, depth across it.
function rectFrame(pts, dx, dz) {
  let best = null;
  for (const e of edges(pts)) {
    const s = (e.nx * dx + e.nz * dz) * Math.min(1, e.len / 4);
    if (!best || s > best.s) best = { e, s };
  }
  const { nx, nz, ry } = best.e;
  const ux = nz;
  const uz = -nx; // local x of the push, in plan
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const [x, z] of pts) {
    const u = x * ux + z * uz;
    const v = x * nx + z * nz;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2;
  return { cx: um * ux + vm * nx, cz: um * uz + vm * nz, ry, W: u1 - u0, D: v1 - v0 };
}

// Punched windows on every edge of a polygon, one row per storey: a dark
// frame, the glass and a white sill. o.skip(e) leaves an edge blank,
// o.gap(e, u, s) one bay.
function gridWindows(k, pts, storeys, o = {}) {
  const rnd = k.rnd;
  const bay = o.bay ?? 3.2;
  const w = o.w ?? 1.4;
  const h = o.h ?? 1.6;
  for (const e of edges(pts)) {
    if (e.len < bay || (o.skip && o.skip(e))) continue;
    const n = Math.max(1, Math.floor((e.len - 1.4) / bay));
    const pitch = (e.len - 1.4) / n;
    k.push({ x: e.mx + e.nx * 0.03, y: o.y0 ?? 0, z: e.mz + e.nz * 0.03, ry: e.ry });
    for (let i = 0; i < n; i++) {
      const u = -((n - 1) * pitch) / 2 + i * pitch;
      storeys.forEach((y, s) => {
        if (o.gap && o.gap(e, u, s)) return;
        pane(k, u, y - 0.06, w + 0.16, h + 0.12, 0.02, o.frame ?? FRAME);
        pane(k, u, y, w, h, 0.05, 'glass', rnd() > 0.7 ? 0.35 : 0.1);
        k.box(w + 0.3, 0.1, 0.22, 'white', u, y - 0.12, 0.08);
      });
    }
    k.pop();
  }
}

// Vertical cladding ribs on every edge of a polygon (the white hall).
function ribs(k, pts, y0, y1, pitch = 0.9) {
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const e of edges(pts)) {
    const n = Math.floor(e.len / pitch);
    const ex = -e.nz; // along the edge, counter-clockwise seen from the outside
    const ez = e.nx;
    for (let i = 1; i < n; i++) {
      const t = -e.len / 2 + i * pitch;
      const px = e.mx + ex * t + e.nx * 0.02;
      const pz = e.mz + ez * t + e.nz * 0.02;
      const d = 0.07;
      const hw = 0.05;
      const a = [px - ex * hw, pz - ez * hw];
      const b = [px + ex * hw, pz + ez * hw];
      const ao = [a[0] + e.nx * d, a[1] + e.nz * d];
      const bo = [b[0] + e.nx * d, b[1] + e.nz * d];
      quad([ao[0], y0, ao[1]], [bo[0], y0, bo[1]], [bo[0], y1, bo[1]], [ao[0], y1, ao[1]]);
      quad([a[0], y0, a[1]], [ao[0], y0, ao[1]], [ao[0], y1, ao[1]], [a[0], y1, a[1]]);
      quad([bo[0], y0, bo[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [bo[0], y1, bo[1]]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  // wind outward whatever the polygon's orientation
  const ccw = area(pts) > 0;
  if (!ccw) {
    const a = g.attributes.position.array;
    for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) [a[i + 3 + j], a[i + 6 + j]] = [a[i + 6 + j], a[i + 3 + j]];
  }
  k.add(g, 'white', { flat: true, mat: MAT.smooth });
}

// ------------------------------------------------------------ the sede
// The school's front on the street (photo "Fachada da Sede", colegioldvinci.com
// sobre-nos): a narrow block about 8.5 m wide and 14.5 m high, faced in small
// cream square tiles; a framed door and a framed window on the ground floor;
// a balcony on three stone corbels with an iron railing on the first floor;
// the black "CLV" banner hung across the second; a four-light window band;
// the raised letters LEONARDO DA VINCI; a glazed top storey with white
// mullions under a thin flat roof. Its tall shadow falls north-west on the
// aerial imagery, so it stands at the west end of the street edge.
const TALL_W = 8.5;
const TALL_D = 12;
const TALL_H = 14.5;
const TILE = 0xe4dccb; // cream square tiles
const CLV = 0x1d2128; // the black banner

function tallFront(k, P) {
  const ATTIC = 12.6;
  k.prism(P, -1.5, ATTIC + 1.5, TILE, { mat: MAT.smooth });
  k.prism(offset(P, -0.08), ATTIC, TALL_H - 0.3 - ATTIC, 0x55636e, { emit: 0.12, mat: MAT.metal }); // the glazed storey
  k.prism(offset(P, 0.1), TALL_H - 0.3, 0.3, 'white'); // the flat roof's edge
  k.prism(offset(P, 0.06), -1.5, 1.85, 'graniteLight', { mat: MAT.smooth }); // a low granite plinth
  const fe = edges(P).reduce((b, e) => (!b || e.nz * Math.min(1, e.len / 4) > b.nz * Math.min(1, b.len / 4) ? e : b), null);
  if (!fe) return;
  const W = fe.len;
  k.push({ x: fe.mx + fe.nx * 0.03, z: fe.mz + fe.nz * 0.03, ry: fe.ry });
  const s = Math.min(1, W / TALL_W); // narrower plans scale the openings
  // glazed storey: white mullions every 1.5 m
  for (let u = -W / 2 + 0.2; u <= W / 2 - 0.1; u += W / Math.round(W / 1.5)) k.box(0.1, TALL_H - 0.3 - ATTIC, 0.08, 'white', u, ATTIC, 0.04);
  k.box(W, 0.1, 0.1, 'white', 0, ATTIC + 0.9, 0.04);
  // the letters: one small raised block per letter of LEONARDO DA VINCI
  const word = 'LEONARDO DA VINCI';
  const step = (W - 1.2) / word.length;
  [...word].forEach((ch, i) => {
    if (ch === ' ') return;
    k.box(step * 0.62, 0.62, 0.06, 'white', -W / 2 + 0.6 + (i + 0.5) * step, 11.5, 0.06);
  });
  // the four-light window band of the third storey
  pane(k, 0, 9.5, 6.6 * s, 1.6, 0.02, FRAME);
  pane(k, 0, 9.58, 6.4 * s, 1.44, 0.05, 'glass', 0.35);
  for (let i = 1; i < 4; i++) k.box(0.08, 1.44, 0.06, FRAME, -3.2 * s + i * 1.6 * s, 9.58, 0.06);
  // the black CLV banner on its frame, across the second storey
  k.box(7.6 * s, 2.5, 0.08, CLV, 0, 6.7, 0.35);
  // the letters C, L, V, about 1.1 m high
  const lt = 0.2;
  const ly = 7.6;
  const lh = 1.1;
  const L3 = (x) => x * s;
  k.box(lt, lh, 0.04, 'white', L3(-1.75), ly, 0.41); // C
  k.box(0.8 * s, lt, 0.04, 'white', L3(-1.35), ly + lh - lt, 0.41);
  k.box(0.8 * s, lt, 0.04, 'white', L3(-1.35), ly, 0.41);
  k.box(lt, lh, 0.04, 'white', L3(-0.35), ly, 0.41); // L
  k.box(0.75 * s, lt, 0.04, 'white', L3(0.0), ly, 0.41);
  k.segment([L3(0.85), ly + lh, 0.41], [L3(1.3), ly, 0.41], lt, 0.04, 'white'); // V
  k.segment([L3(1.75), ly + lh, 0.41], [L3(1.3), ly, 0.41], lt, 0.04, 'white');
  k.box(5.2 * s, 0.22, 0.04, 'white', 0, 7.2, 0.41); // COLÉGIO LEONARDO DA VINCI
  k.box(3.2 * s, 0.14, 0.04, 'white', 0, 6.92, 0.41);
  for (const sx of [-1, 1]) k.segment([sx * 3.9 * s, 9.3, 0.05], [sx * 3.9 * s, 6.6, 0.4], 0.05, 0.05, 'steel');
  // the first floor: a window behind the balcony on three corbels
  const bx = -W / 2 + 2.3 * s;
  pane(k, bx, 4.0, 3.0 * s, 2.0, 0.02, FRAME);
  pane(k, bx, 4.08, 2.8 * s, 1.84, 0.05, 'glass', 0.3);
  k.box(3.7 * s, 0.24, 0.95, 'graniteLight', bx, 3.6, 0.47, { mat: MAT.smooth });
  for (const c of [-1, 0, 1]) k.box(0.32, 0.55, 0.6, 'graniteLight', bx + c * 1.4 * s, 3.05, 0.3, { mat: MAT.smooth });
  k.box(3.6 * s, 0.05, 0.05, 'iron', bx, 4.85, 0.92);
  for (let i = 0; i <= 9; i++) k.box(0.04, 1.0, 0.04, 'iron', bx - 1.75 * s + (i * 3.5 * s) / 9, 3.84, 0.92);
  pane(k, W / 2 - 2.3 * s, 4.0, 2.6 * s, 1.8, 0.02, FRAME); // the window on the right, behind the street tree
  pane(k, W / 2 - 2.3 * s, 4.08, 2.4 * s, 1.64, 0.05, 'glass', 0.25);
  // ground floor: the door and the window, each in a stone frame
  k.surround({ x: bx, y: 0.1, w: 2.8 * s, h: 2.6 }, 0.28, 0.12, 'graniteLight', 0);
  pane(k, bx, 0.1, 2.8 * s, 2.6, 0.04, 'glass', 0.3);
  for (let i = 1; i < 3; i++) k.box(0.07, 2.6, 0.05, FRAME, bx - 1.4 * s + i * 0.93 * s, 0.1, 0.07);
  k.surround({ x: W / 2 - 2.3 * s, y: 0.9, w: 2.4 * s, h: 1.3 }, 0.24, 0.12, 'graniteLight', 0);
  pane(k, W / 2 - 2.3 * s, 0.9, 2.4 * s, 1.3, 0.04, 'glass', 0.2);
  k.box(2.8 * s, 0.14, 0.3, 'graniteLight', W / 2 - 2.3 * s, 0.76, 0.12);
  k.pop();
}

function sede(k, O) {
  const b = bbox(O);
  const zc = b.z1 - 15; // the old house on the street is about 15 m deep
  const front = clean(clipRect(O, b.x0 - 1, zc, b.x1 + 1, b.z1 + 1), 0.3);
  const rear = clean(clipRect(O, b.x0 - 1, b.z0 - 1, b.x1 + 1, zc), 0.3);
  const cut = (e) => Math.abs(e.mz - zc) < 0.3 && e.nz < -0.9; // edge against the wings
  // the street front splits in two: the school's own narrow, tall front at
  // the west end (local +x) and the older house under the tiled hip roof
  const fb0 = bbox(front);
  const xt = fb0.x1 - TALL_W;
  const tall = clean(clipRect(front, xt, fb0.z1 - TALL_D, fb0.x1 + 1, fb0.z1 + 1), 0.3);
  const link = clean(clipRect(front, xt, zc, fb0.x1 + 1, fb0.z1 - TALL_D), 0.3);
  const house = clean(clipRect(front, fb0.x0 - 1, zc, xt, fb0.z1 + 1), 0.3);
  if (tall.length >= 3) tallFront(k, tall);
  if (link.length >= 3) {
    k.prism(link, -1.5, 8.4 + 1.5, RENDER);
    k.prism(offset(link, -0.3), 8.3, 0.3, 'white');
  }
  // --- the house: three storeys, ochre plinth and eave cornice, tiled hip roof
  const EAVE = 8.4;
  const hb = house.length >= 3 ? house : front;
  const atWest = (e) => Math.abs(e.mx - xt) < 0.3 && e.nx > 0.9; // the wall against the tall front
  k.prism(hb, -1.5, EAVE + 1.5, RENDER);
  k.prism(offset(hb, 0.12), -1.5, 2.2, TRIM);
  polyCornice(k, hb, EAVE - 0.5, corniceProfile('eave', 0.5), TRIM);
  roofOver(k, hb, EAVE, 2.1, 'terracotta', 'hip', { over: 0.55 });
  const fb = bbox(hb);
  for (const [x, z] of [[fb.cx - fb.w * 0.28, fb.cz + 1], [fb.cx + fb.w * 0.3, fb.cz - 2]]) k.box(0.8, 2.2, 0.8, RENDER, x, EAVE + 0.2, z);
  gridWindows(k, hb, [1.2, 4.1, 6.8], {
    bay: 3.1,
    w: 1.25,
    h: 1.75,
    skip: (e) => cut(e) || atWest(e),
  });

  // --- the wings behind: the hall under long white roofs on the east side
  // (local -x), two-storey classroom wings with flat white roofs on the west
  const rb = bbox(rear);
  const xs = rb.x0 + rb.w * 0.55;
  const hall = clean(clipRect(rear, rb.x0 - 1, rb.z0 - 1, xs, zc), 0.3);
  const wing = clean(clipRect(rear, xs, rb.z0 - 1, rb.x1 + 1, zc), 0.3);
  if (hall.length >= 3) {
    k.prism(hall, -1.5, 9.5 + 1.5, 'white');
    k.prism(offset(hall, 0.1), -1.5, 2.3, 'graniteGrey');
    ribs(k, hall, 0.8, 9.4);
    roofOver(k, hall, 9.5, 1.0, 'white', 'gable', { over: 0.4 });
    // high window band on the long sides
    for (const e of edges(hall)) {
      if (e.len < 10 || cut(e)) continue;
      k.push({ x: e.mx + e.nx * 0.1, z: e.mz + e.nz * 0.1, ry: e.ry });
      pane(k, 0, 6.3, e.len - 3, 1.2, 0, 'glass', 0.25);
      k.pop();
    }
  }
  if (wing.length >= 3) {
    const H = 7.2;
    k.prism(wing, -1.5, H + 1.5, RENDER);
    k.prism(offset(wing, 0.12), -1.5, 2.2, TRIM);
    gridWindows(k, wing, [1.1, 1.1 + STOREY], { bay: 3.0, skip: cut });
    k.prism(offset(wing, -0.3), H - 0.1, 0.3, 'white'); // the white roof membrane
    k.prism(wing, H, 0.7, RENDER, { holes: [offset(wing, -0.3)] }); // parapet
    const wc = centroid(wing);
    k.box(3, 1.6, 2, 'steel', wc[0], H, wc[1]); // plant on the roof
  }
}

// ------------------------------------------------------------ the yard
function yard(k, P, ground) {
  const y = ground(...centroid(P));
  const b = bbox(P);
  // (school photo "Recreio com relvado sintético, campo de jogos azul e
  // escorrega", and the blue court on the aerial imagery): the whole yard in
  // synthetic turf; west half (+x): the blue court under nets; east half
  // (-x): the covered turf on steel trusses, the climbing frame and the slide
  const west = clean(clipRect(P, b.cx, b.z0 - 1, b.x1 + 1, b.z1 + 1), 0.2);
  const east = clean(clipRect(P, b.x0 - 1, b.z0 - 1, b.cx, b.z1 + 1), 0.2);
  k.prism(P, y - 0.3, 0.36, TURF, { mat: MAT.leaf });
  if (west.length >= 3) {
    const t = offset(west, -0.6);
    k.prism(t, y + 0.06, 0.03, COURT_BLUE, { mat: MAT.smooth });
    const tb = bbox(t);
    // lines and the two small goals at the ends (along z)
    k.box(tb.w - 1.2, 0.02, 0.1, 'white', tb.cx, y + 0.1, tb.cz);
    for (const s of [-1, 1]) {
      const gz = tb.cz + s * (tb.d / 2 - 1.2);
      const gx = tb.cx;
      for (const d of [-1, 1]) k.box(0.08, 1.2, 0.08, 'white', gx + d * 0.9, y + 0.09, gz);
      k.box(1.9, 0.08, 0.08, 'white', gx, y + 1.29, gz);
      k.box(1.9, 0.02, 0.1, 'white', gx, y + 0.1, gz - s * 1.2);
    }
    // net posts and the cable ring over the court
    const tops = [];
    for (const [x, z] of offset(west, -0.3)) {
      k.cyl(0.06, 0.07, 5, 4, 'lampGreen', x, y, z);
      tops.push([x, y + 5, z]);
    }
    for (let i = 0; i < tops.length; i++) k.segment(tops[i], tops[(i + 1) % tops.length], 0.04, 0.04, 'lampGreen');
  }
  if (east.length >= 3) {
    const wb = bbox(east);
    // the covered half: a light roof on steel trusses (the photo's shade)
    const R = offset(east, -0.4);
    const roofY = y + 3.6;
    k.prism(R, roofY, 0.18, 'white', { mat: MAT.metal });
    for (const [x, z] of R) k.cyl(0.08, 0.08, 3.6, 5, 'steel', x, y, z);
    for (let x = wb.x0 + 2; x < wb.x1 - 1; x += 3) {
      if (!inside(R, x, wb.cz)) continue;
      k.box(0.12, 0.35, wb.d - 1, 'steel', x, roofY - 0.35, wb.cz);
    }
    // climbing frame: a small tower with a roof and the red slide
    const [fx, fz] = [wb.cx - 0.6, wb.cz];
    k.box(1.6, 0.12, 1.6, 'wood', fx, y + 1.2, fz);
    for (const [dx, dz] of [[-0.75, -0.75], [0.75, -0.75], [0.75, 0.75], [-0.75, 0.75]]) k.box(0.1, 2.4, 0.1, 'wood', fx + dx, y, fz + dz);
    k.frustum(1.9, 1.9, 0.1, 0.1, 0.8, SLIDE, fx, y + 2.4, fz);
    k.segment([fx, y + 1.3, fz - 0.8], [fx, y + 0.3, fz - 3.2], 0.6, 0.08, SLIDE);
  }
}

// ------------------------------------------------------------ the polo house
function poloHouse(k, P, ground) {
  // the front (with the garden) faces west, to the street: local +x of the site
  const F = rectFrame(clean(P, 0.5), 1, 0);
  const W = F.W;
  const D = F.D;
  const y0 = ground(F.cx, F.cz);
  const EAVE = 12;
  const G = 'graniteWarm'; // the warm granite of the school photo
  k.push({ x: F.cx, y: y0, z: F.cz, ry: F.ry });
  // body: azulejo faces, granite plinth, corner pilasters, string courses
  // sunk 0.6 m below the floor (the site is padded flat): a deeper skirt would
  // add to the measured height of the house group (ridge 14.5 m above the floor)
  k.box(W, EAVE + 0.6, D, AZUL, 0, -0.6, 0, { mat: MAT.smooth });
  k.box(W + 0.2, 1.5, D + 0.2, G, 0, -0.6, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.85, EAVE - 0.9, 0.85, G, sx * (W / 2 - 0.35), 0.9, sz * (D / 2 - 0.35));
  k.corniceRing(W, D, corniceProfile('band', 0.4), G, 0, 4.3, 0);
  k.corniceRing(W, D, corniceProfile('band', 0.4), G, 0, 8.3, 0);
  k.corniceRing(W, D, corniceProfile('eave', 0.75), G, 0, EAVE - 0.75, 0);
  k.hipRoof(W, D, 2.5, 'terracotta', 0, EAVE, 0, { over: 0.7, mat: MAT.tile });
  k.box(0.9, 1.6, 0.9, G, W * 0.25, EAVE + 1.1, -D * 0.2); // chimney
  // the five-bay front: pilasters framing the middle bay
  const zf = D / 2;
  const p = (W - 2) / 5;
  for (const s of [-1, 1]) k.box(0.7, EAVE - 0.9, 0.2, G, s * (p / 2 + 0.2), 0.9, zf + 0.08);
  const rows = [
    { y: 1.5, h: 2.1 },
    { y: 5.0, h: 2.6, balcony: true },
    { y: 9.0, h: 2.2, balcony: true },
  ];
  const sash = (u, y, w, h, z) => {
    k.box(0.08, h, 0.06, 'white', u, y, z);
    k.box(w, 0.08, 0.06, 'white', u, y + h * 0.62, z);
  };
  const railing = (u, y, w, z) => {
    k.box(w + 0.5, 0.16, 0.7, G, u, y - 0.16, z + 0.3);
    k.box(w + 0.4, 0.06, 0.06, 'iron', u, y + 0.95, z + 0.62);
    for (let i = 0; i <= 4; i++) k.box(0.05, 0.95, 0.05, 'iron', u - (w + 0.3) / 2 + (i * (w + 0.3)) / 4, y, z + 0.62);
  };
  for (let i = 0; i < 5; i++) {
    const u = (i - 2) * p;
    rows.forEach((r, s) => {
      const mid = i === 2;
      if (mid && s === 0) return; // the door
      const w = mid ? 1.3 : 1.2;
      win(k, u, r.y, w, r.h, zf, { bw: 0.22, depth: 0.16, trim: G, pane: 'glass', emit: k.rnd() > 0.6 ? 0.3 : 0.1, arch: mid ? 'round' : undefined });
      sash(u, r.y, w, r.h, zf + 0.1);
      if (r.balcony && (mid || s === 1)) railing(u, r.y, w, zf);
    });
  }
  // round-headed arch over the middle window of the first floor
  k.surround({ x: 0, y: 4.75, w: 2.3, h: 3.3, arch: 'round' }, 0.22, 0.12, G, zf + 0.02);
  // the door with its granite frame, the landing, steps and iron railing
  k.surround({ x: 0, y: 0.9, w: 1.7, h: 3.1 }, 0.3, 0.2, G, zf);
  pane(k, 0, 0.9, 1.7, 3.1, zf + 0.05, 'wood');
  pane(k, 0, 3.0, 1.5, 0.9, zf + 0.07, 'glass', 0.35);
  k.box(4.6, 0.9, 1.9, G, 0, 0, zf + 0.95);
  for (let i = 0; i < 3; i++) k.box(2.2, 0.3, 0.45, G, 0, i * 0.3, zf + 2.1 + (2 - i) * 0.45);
  for (const s of [-1, 1]) {
    k.box(0.06, 0.9, 1.8, 'iron', s * 2.25, 0.9, zf + 0.95);
    k.box(1.2, 0.9, 0.06, 'iron', s * 1.65, 0.9, zf + 1.87);
  }
  // sides and back: bays about 4.5 m apart, the same storeys
  for (const [ry, len, off] of [[Math.PI / 2, D, W / 2], [-Math.PI / 2, D, W / 2], [Math.PI, W, D / 2]]) {
    k.push({ x: Math.sin(ry) * off, z: Math.cos(ry) * off, ry });
    const n = ry === Math.PI ? 5 : Math.max(3, Math.round(len / 4.5));
    const q = (len - 2) / n;
    for (let i = 0; i < n; i++) {
      const u = -((n - 1) * q) / 2 + i * q;
      rows.forEach((r) => {
        win(k, u, r.y, 1.1, r.h - 0.2, 0, { bw: 0.2, depth: 0.14, trim: G, pane: 'glass', emit: k.rnd() > 0.7 ? 0.3 : 0.08 });
        sash(u, r.y, 1.1, r.h - 0.2, 0.1);
      });
    }
    k.pop();
  }
  k.pop();
  return { F, y0, zf };
}

// ------------------------------------------------------------ the polo garden
// Between the house front and Rua de Santa Margarida: a lawn, and the walled
// box garden on the door's axis, as wide as the plot allows on both sides.
function poloGarden(k, Gp, house, ground) {
  const { F, y0, zf } = house;
  const g = clean(Gp, 0.4);
  drapePoly(k, g, ground, 0.06, 'grass', { cell: 8, mat: MAT.leaf });
  // the plot in the house frame: u across the front, v out of it
  const c = Math.cos(F.ry);
  const s0 = Math.sin(F.ry);
  const uv = g.map(([x, z]) => [(x - F.cx) * c - (z - F.cz) * s0, (x - F.cx) * s0 + (z - F.cz) * c]);
  const half = Math.min(Math.max(...uv.map(([u]) => u)), -Math.min(...uv.map(([u]) => u)), 8.5);
  const L = 11; // the walls stop short of the street-side corner of the plot
  const Wg = Math.max(6, Math.min(F.W + 1.5, 2 * half - 0.6));
  k.push({ x: F.cx, y: y0, z: F.cz, ry: F.ry });
  k.box(2.2, 0.1, L, 'graniteLight', 0, 0.02, zf + 2.6 + L / 2, { mat: MAT.smooth });
  for (const s of [-1, 1]) {
    k.box(0.6, 2.4, L + 2.6, 'graniteGrey', s * (Wg / 2), 0, zf + (L + 2.6) / 2); // side walls
    k.box(0.8, 0.12, L + 2.6, 'graniteLight', s * (Wg / 2), 2.4, zf + (L + 2.6) / 2);
    // clipped box: low hedges, balls on square bases, cones by the steps
    const hx = s * 2.4;
    k.box(Wg / 2 - 3.2, 0.5, L - 1, 'hedge', s * (Wg / 4 + 1.1), 0, zf + 3 + (L - 1) / 2, { mat: MAT.leaf });
    for (let i = 0; i < 2; i++) {
      const z = zf + 5 + i * 5.5;
      k.box(2.2, 0.7, 2.2, 'hedge', hx + s * 1.4, 0.4, z, { mat: MAT.leaf });
      k.ico(1.25, 1, 'hedge', hx + s * 1.4, 2.25, z, { soft: true, sy: 0.85 });
    }
    k.tree(s * 1.6, 0, zf + 3.4, 2.4, { kind: 'topiary', color: 'hedge' });
    k.lamp(4, s * 1.4, 0, zf + 9, { globe: true, color: 'iron' });
  }
  // the big broadleaf on the left of the path, a conifer on the right
  lowTree(k, Wg / 2 - 2.2, 0.4, zf + 12, 13, { spread: 0.34 });
  lowConifer(k, -Wg / 2 + 2, 0.4, zf + 10.5, 12, { spread: 0.22 });
  k.pop();
}

// ------------------------------------------------------------ the polo pitch
// North of the house: synthetic turf with white lines, a futsal goal at each
// short end and a mesh fence on posts round it (school photo
// "campus-campo-vista").
function poloPitch(k, P, ground) {
  const g = clean(P, 0.3);
  const y = ground(...centroid(g));
  k.prism(g, y - 0.3, 0.36, TURF, { mat: MAT.leaf });
  const F = rectFrame(g, 1, 0); // local x: along the pitch (west-east)
  k.push({ x: F.cx, y: y + 0.07, z: F.cz, ry: F.ry });
  // in this frame +z points west: the pitch runs along z (F.D), across x (F.W)
  const W = F.W - 1.2;
  const D = F.D - 1.2;
  for (const s of [-1, 1]) {
    k.box(W, 0.02, 0.1, 'white', 0, 0, s * (D / 2)); // the end lines
    k.box(0.1, 0.02, D, 'white', s * (W / 2), 0, 0); // the side lines
    // the goal: two posts, the bar and the frame of its net behind
    const gz = s * (D / 2);
    for (const d of [-1, 1]) {
      k.box(0.08, 2, 0.08, 'white', d * 1.5, 0, gz);
      k.segment([d * 1.5, 2, gz], [d * 1.5, 0, gz + s * 1], 0.05, 0.05, 'white');
    }
    k.box(3.1, 0.08, 0.08, 'white', 0, 2, gz);
  }
  k.box(W, 0.02, 0.1, 'white', 0, 0, 0); // the half-way line
  k.pop();
  // the mesh fence: green posts every 3 m and two rails
  for (const e of edges(offset(g, -0.15))) {
    const np = Math.max(1, Math.floor(e.len / 3));
    for (let i = 0; i <= np; i++) {
      const t = i / np;
      k.box(0.07, 3.5, 0.07, 'lampGreen', e.a[0] + (e.b[0] - e.a[0]) * t, y, e.a[1] + (e.b[1] - e.a[1]) * t);
    }
    for (const h of [1.1, 3.5]) k.segment([e.a[0], y + h, e.a[1]], [e.b[0], y + h, e.b[1]], 0.05, 0.05, 'lampGreen');
  }
}

// A plain flat-roofed block on its footprint: white render, a lead roof
// behind a parapet, one row of windows per storey.
function annex(k, P, ground, h, rows = [1.0]) {
  const pts = clean(P.pts, 0.4);
  const y0 = ground(...centroid(pts));
  k.prism(pts, y0 - 1.2, h + 1.2, RENDER);
  k.prism(offset(pts, -0.2), y0 + h, 0.15, 'lead');
  k.prism(pts, y0 + h, 0.45, RENDER, { holes: [offset(pts, -0.2)] });
  gridWindows(k, pts, rows, { bay: 3.2, w: 1.2, h: 1.3, y0 });
}

export function buildLeonardo(k, { footprint }) {
  const ground = footprint.ground;
  const O = footprint.outline;
  k.groundLine = (x, z) => ground(x, z);

  k.begin('mask');
  k.begin('main');
  sede(k, O);
  k.end('main');
  k.end('mask');

  const an = footprint.part(/Anexo do recreio/);
  if (an) annex(k, an, ground, 4);
  const yd = footprint.part(/Recreio/);
  if (yd) yard(k, yd.pts, ground);

  // the polo, Rua de Santa Margarida 75, across from Sá de Miranda
  const polo = footprint.part(/^Polo/);
  if (polo) {
    k.begin('height');
    const house = poloHouse(k, polo.pts, ground);
    k.end('height');
    const gd = footprint.part(/^Jardim do polo$/);
    if (gd) poloGarden(k, gd.pts, house, ground);
  }
  const pc = footprint.part(/^Campo do polo$/);
  if (pc) poloPitch(k, pc.pts, ground);
  const pb = footprint.part(/^Bloco nascente do polo$/);
  if (pb) annex(k, pb, ground, 9.5, [1.0, 4.2, 7.2]);
  const pw = footprint.part(/^Ala sul do polo$/);
  if (pw) annex(k, pw, ground, 6, [1.0, 3.9]);
}
buildLeonardo.metric = true;
buildLeonardo.rule = {
  extent: ['building', 'other', 'garden', 'pitch'],
  view: 0.6,
  heightRel: true, // the polo house stands on a slope: measure its ridge above its own floor
  // level ground under the sede site only: the polo stands 110 m south on
  // its own ground, with the street and its houses in between
  pad: { parts: [/^Sede /, /^Recreio$/, /^Anexo do recreio$/] },
  // the label, the pin and the card's camera point at the main building
  frame: { parts: [/^Sede /, /^Recreio$/, /^Anexo do recreio$/], margin: 6 },
  note: 'two sites: the sede (main, Microsoft footprint) on Rua Conselheiro Bento Miguel by the Largo de Infías roundabout, padded with its yard; the polo on Rua de Santa Margarida 75 across from Sá de Miranda, 110 m south, draped on its own ground: the house is the height group (ridge 14.5 m); polo parts traced from aerial imagery',
};

export default { 'leonardo-da-vinci': buildLeonardo };
