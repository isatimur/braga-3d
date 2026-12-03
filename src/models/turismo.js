// The Turismo building of Braga (Avenida da Liberdade 1), the white art-deco
// corner of the Praça da República: a monument (cities/braga.json monuments,
// src/monuments.js) drawn over the generic block of the city fabric. It adds
// the corner and its two wings 0.35 m proud of the generic walls; the generic
// building under it stays as the body and the roof.
//
// Sources (cities/braga.json monuments[].sources): the owner's photos of
// 2026-12-02 (37, 38, 47, 48) and OSM node n1446982097 for the place. Read
// from them (estimates): a white corner of three storeys over a granite
// ground floor; the corner is a round bay of two tiers of three arched
// windows, grey stone piers between them, a curved iron frame with the blue
// letters of the word TURISMO between the tiers, a curved canopy over the
// entrance, a recessed entrance with two blue doors, shop windows in blue
// frames along both wings, a square clock tower with a flagpole on top; the
// long wing is white with vertical fins; the wing that turns the corner is
// white for a bay and then a darker brown house with balconies.
//
// Frame: metres, origin = the outer corner of the block at the local ground,
// world axes (+x east, +z south) turned TURN to the block's own edges; the
// block lies on +x and +z, the facades look -z (north wing) and -x (west wing).
import { MAT } from './kit.js';
import { win } from './parts.js';

const TURN = 0.3; // the block is turned 17 deg off the compass (its OSM edges, building 7788 of buildings.json)
const C = 2.6, R = 3.9; // the round bay: centre and radius
const BLUE = 'doorBlue';
const BROWN = 0x6b3f38;
const FACE = 0.2; // the facade plane of a wing in its own frame (+z out of the face); the body is 0.9 m deep behind it, so the face stands 0.2 m outside the generic wall
const OUT = (225 * Math.PI) / 180; // the corner looks to -x -z

// one glyph of the word, in a 0.6 x 1.0 m cell, centred on x = 0, front +z
const GLYPH = {
  T: (b) => { b(0.6, 0.13, 0, 0.87); b(0.13, 1, 0, 0); },
  U: (b) => { b(0.13, 1, -0.235, 0); b(0.13, 1, 0.235, 0); b(0.6, 0.13, 0, 0); },
  R: (b, s) => { b(0.13, 1, -0.235, 0); b(0.6, 0.13, 0, 0.87); b(0.6, 0.13, 0, 0.45); b(0.13, 0.55, 0.235, 0.45); s(0, 0.45, 0.25, 0); },
  I: (b) => { b(0.13, 1, 0, 0); },
  S: (b) => { b(0.6, 0.13, 0, 0.87); b(0.6, 0.13, 0, 0.44); b(0.6, 0.13, 0, 0); b(0.13, 0.5, -0.235, 0.5); b(0.13, 0.5, 0.235, 0); },
  M: (b, s) => { b(0.13, 1, -0.235, 0); b(0.13, 1, 0.235, 0); s(-0.235, 1, 0, 0.5); s(0, 0.5, 0.235, 1); },
  O: (b) => { b(0.13, 1, -0.235, 0); b(0.13, 1, 0.235, 0); b(0.6, 0.13, 0, 0.87); b(0.6, 0.13, 0, 0); },
};

function letter(k, ch, y, lit) {
  const o = { emit: lit };
  GLYPH[ch]((w, h, x, y0) => k.box(w, h, 0.12, BLUE, x, y + y0, 0, o), (x0, y0, x1, y1) => k.segment([x0, y + y0, 0], [x1, y + y1, 0], 0.13, 0.12, BLUE, o));
}

// most windows are lit, about one in four is dark (a room with the light off)
const lit = (c, y) => ((c * 5 + Math.round(y)) % 4 === 0 ? 0.12 : 0.6);

// a wing along local +x from u0 to u1 on a face looking +z (the caller turns it); h: its height, white or brown
function wing(k, u0, u1, h, color, shops) {
  const L = u1 - u0, mid = (u0 + u1) / 2;
  const brown = color === BROWN;
  // the granite ground floor, the storeys above, the cornice
  k.box(L, 4.6 + 0.6, 0.9, 'graniteLight', mid, -0.6, FACE - 0.45);
  k.box(L, h - 4.9, 0.9, color, mid, 4.9, FACE - 0.45, { mat: MAT.render });
  k.box(L + 0.2, 0.35, 1.3, 'plaster', mid, h, FACE - 0.3, { mat: MAT.render });
  // the canopy over the ground floor, a dark slab
  k.box(L, 0.4, 1.5, 'slate', mid, 4.55, FACE + 0.55);
  // blue-framed shop windows on the ground floor
  const n = Math.max(1, Math.floor(L / 3.4));
  for (let i = 0; i < n; i++) {
    const x = u0 + (L * (i + 0.5)) / n;
    if (shops) win(k, x, 0.7, Math.min(2.2, (L / n) * 0.62), 2.5, FACE, { trim: BLUE, bw: 0.13, depth: 0.12, pane: 'glass', emit: 0.7, bars: true });
  }
  // the storeys: two rows of upright windows, fins between them on the white
  const cols = Math.max(1, Math.round(L / 2.5));
  for (let c = 0; c < cols; c++) {
    const x = u0 + (L * (c + 0.5)) / cols;
    for (const y of brown ? [5.7, 8.7] : [5.7, 9.0]) {
      // grey stone surrounds, a sill and glazing bars so a window reads as a window; a few stay dark
      win(k, x, y, 0.95, 1.7, FACE, { trim: brown ? 'plaster' : 'graniteGrey', bw: 0.14, depth: 0.14, pane: 'glass', emit: lit(c, y), bars: true, sill: true });
      if (brown) k.box(1.5, 0.9, 0.5, 'iron', x, y - 0.1, FACE + 0.3, { mat: MAT.metal }); // the balcony
    }
    if (!brown && c < cols - 1) k.box(0.22, 7.2, 0.2, 'white', u0 + (L * (c + 1)) / cols, 5.0, FACE + 0.05, { mat: MAT.render });
  }
}

function turismo(k) {
  k.push({ ry: TURN });
  // ---- the round bay: granite below, white above, a half cylinder facing the corner
  // CylinderGeometry: x = r sin t, z = r cos t. The half turn is centred on the direction (-x, -z), t = -3 pi / 4, so it starts at -5 pi / 4.
  const half = (r, h, y, color, o = {}) => k.cyl(r, r, h, 20, color, C, y, C, { t0: (-5 * Math.PI) / 4, tl: Math.PI, smooth: true, ...o });
  half(R + 0.05, 5.2, -0.6, 'graniteLight'); // ground floor, 4.6 m over the street
  half(R, 7.9, 4.7, 'white', { mat: MAT.render }); // the two storeys, to 12.6 m
  half(R + 0.3, 0.4, 12.6, 'plaster', { mat: MAT.render }); // the cornice
  half(R + 1.4, 0.4, 4.55, 'slate'); // the curved canopy
  half(R + 0.15, 0.4, 13.0, 'iron', { open: true }); // the parapet rail
  // the entrance: a dark recess with two blue doors, steps, two potted plants
  k.push({ x: C + Math.cos(OUT) * R, z: C + Math.sin(OUT) * R, ry: Math.PI / 2 - OUT });
  k.box(2.6, 3.0, 0.3, 'dark', 0, 0, 0.05, { emit: 0.55 });
  for (const s of [-1, 1]) k.box(1.1, 2.9, 0.12, BLUE, s * 0.62, 0, 0.3);
  k.box(0.1, 2.9, 0.1, 'iron', 0, 0, 0.36);
  k.box(4.2, 0.2, 1.6, 'graniteGrey', 0, -0.4, 0.8);
  for (const s of [-1, 1]) {
    k.box(0.7, 0.6, 0.7, 'graniteGrey', s * 2.6, 0, 0.9);
    k.ico(0.6, 1, 'foliageDark', s * 2.6, 1.3, 0.9);
  }
  k.pop();
  // ---- the windows of the bay: three arched windows in two tiers, grey stone piers between
  for (const y of [5.7, 9.4]) {
    for (let i = -1; i <= 1; i++) {
      const a = OUT + i * 0.62;
      k.push({ x: C + Math.cos(a) * R, z: C + Math.sin(a) * R, ry: Math.PI / 2 - a });
      win(k, 0, y, 0.95, 1.9, 0, { arch: 'round', trim: 'graniteGrey', bw: 0.14, depth: 0.14, pane: 'glass', emit: lit(i + 1, y), bars: true });
      k.pop();
    }
    for (const i of [-0.5, 0.5]) {
      const a = OUT + i * 0.62;
      k.push({ x: C + Math.cos(a) * R, z: C + Math.sin(a) * R, ry: Math.PI / 2 - a });
      k.box(0.5, 2.6, 0.25, 'graniteGrey', 0, y - 0.2, 0);
      k.pop();
    }
  }
  // ---- the curved iron frame and the word between the tiers
  const RS = R + 0.9, word = 'TURISMO';
  for (let i = 0; i < 12; i++) {
    const a0 = OUT + (i / 12 - 0.5) * 1.6, a1 = OUT + ((i + 1) / 12 - 0.5) * 1.6;
    k.segment([C + Math.cos(a0) * RS, 7.7, C + Math.sin(a0) * RS], [C + Math.cos(a1) * RS, 7.7, C + Math.sin(a1) * RS], 0.07, 0.07, 'iron');
  }
  for (let i = 0; i < word.length; i++) {
    const a = OUT + (3 - i) * 0.135;
    k.push({ x: C + Math.cos(a) * RS, z: C + Math.sin(a) * RS, ry: Math.PI / 2 - a });
    letter(k, word[i], 7.8, 0.5);
    k.pop();
  }
  // ---- the clock tower on the bay, its face to the corner, and the flagpole
  k.push({ x: C, z: C, ry: Math.PI / 2 - OUT });
  k.box(4.0, 3.8, 4.0, 'white', 0, 12.6, 0, { mat: MAT.render });
  k.box(4.4, 0.3, 4.4, 'plaster', 0, 16.4, 0, { mat: MAT.render });
  // the round clock (photo 38): a blue rim and a pale face
  k.cyl(0.9, 0.9, 0.1, 16, BLUE, 0, 14.3, 2.04, { rx: Math.PI / 2 });
  k.cyl(0.75, 0.75, 0.1, 16, 'white', 0, 14.3, 2.1, { rx: Math.PI / 2 });
  k.box(0.07, 0.6, 0.06, 'dark', 0, 14.35, 2.17);
  k.box(0.45, 0.07, 0.06, 'dark', 0.2, 14.35, 2.17);
  k.cyl(0.04, 0.04, 4.2, 4, 'iron', 0, 16.7, 0);
  k.box(0.7, 0.4, 0.04, 'plaster', 0.4, 20.4, 0);
  k.pop();
  // ---- the wings: the long white one to the east (north face), the one that
  // turns the corner to the south: one white bay, then the brown house
  k.push({ x: 0, z: 0, ry: Math.PI });
  wing(k, -17, -5.2, 12.6, 'white', true);
  k.pop();
  k.push({ x: 0, z: 0, ry: -Math.PI / 2 });
  wing(k, 5.2, 8.4, 12.6, 'white', true);
  wing(k, 8.4, 17.4, 11.6, BROWN, true);
  k.pop();
  k.pop();
}
turismo.outline = () => [];

export default { 'turismo-braga': turismo };
