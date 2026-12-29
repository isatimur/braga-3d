import * as THREE from 'three';
import { LAMP_EMIT, MAT, corniceProfile } from './kit.js';
import { flameUrn, win } from './parts.js';
import { ARCADA, ATTIC, BELFRY, CENTRE, LAPA, STREET, gableOutline } from './praca-plan.js';

const TILES = 0x9d8f84;
const STONE = 'graniteLight';
const LAPA_STONE = 0xbcb093;
const LAPA_WALL = 0xa89b82;
const GREY = 'graniteGrey';
const GLOW = 0xd9954a;
const CLAY = 0x8b6a52;
const SMOOTH = { mat: MAT.smooth };
const MASONRY = { mat: MAT.ashlar };

function archivolt(k, { x, w, h }, z, { band = 0.24, color = STONE } = {}) {
  const r = w / 2;
  const ring = new THREE.Shape();
  ring.absarc(0, 0, r + band, 0, Math.PI, false);
  ring.absarc(0, 0, r, Math.PI, 0, true);
  ring.closePath();
  k.extrude(ring, 0.14, color, x, h - r, z + 0.07, { curve: 7, ...SMOOTH });
  k.frustum(0.26, 0.26, 0.38, 0.3, band + 0.24, color, x, h - 0.05, z + 0.1);
}

function pillar(k, x, z, h, color = STONE) {
  k.box(0.84, 0.42, 0.88, color, x, 0, z, SMOOTH);
  k.box(0.66, h - 0.66, 0.72, color, x, 0.42, z, SMOOTH);
  k.box(0.82, 0.24, 0.86, color, x, h - 0.24, z, SMOOTH);
}

function shopDoor(k, x, z, { fanlight }) {
  k.box(1.86, 3.9, 0.1, 'wood', x, 0, z);
  k.box(1.5, 2.5, 0.08, 'window', x, 0.25, z + 0.04, { emit: 0.7 });
  k.box(0.09, 2.6, 0.1, 'wood', x, 0.2, z + 0.07);
  if (fanlight) k.cyl(0.75, 0.75, 0.08, 10, 'window', x, 2.95, z + 0.04, { rx: Math.PI / 2, tl: Math.PI, t0: Math.PI / 2, emit: 0.6 });
  else k.box(1.5, 0.75, 0.08, 'window', x, 2.95, z + 0.04, { emit: 0.6 });
}

function railing(k, length, x, y, z) {
  for (const up of [0.08, 0.72, 0.98]) k.box(length, 0.05, 0.06, 'iron', x, y + up, z);
  const bars = Math.round(length / 0.5);
  for (let i = 0; i <= bars; i++) k.box(0.03, 1, 0.03, 'iron', x + (i / bars - 0.5) * length, y, z);
  k.carving('balconyIron', { length, x, y, z });
}

function wing(k, side) {
  const { wing: width, bays, pitch, gallery, arch, balcony, cornice, parapet, centres } = ARCADA;
  const bayX = Array.from({ length: bays }, (_, i) => (i + 0.5 - bays / 2) * pitch);
  k.push({ x: centres[side], z: ARCADA.front });
  k.gate(width, balcony - 0.1, 0.62, bayX.map((x) => ({ x, ...arch })), TILES, 0, 0, -0.31, { mat: MAT.stencil });
  bayX.forEach((x) => archivolt(k, { x, ...arch }, 0));
  for (let i = 0; i <= bays; i++) {
    const inset = i === 0 ? 0.27 : i === bays ? -0.27 : 0;
    pillar(k, (i - bays / 2) * pitch + inset, -0.28, arch.h - arch.w / 2 + 0.05);
  }
  k.box(width, 0.24, 1.25, GREY, 0, balcony - 0.12, 0.3, SMOOTH);
  bayX.forEach((x) => k.box(0.2, 0.34, 0.8, GREY, x + pitch / 2 - 0.02, balcony - 0.46, 0.35, SMOOTH));
  railing(k, width - 0.1, 0, balcony + 0.12, 0.86);

  const windows = bayX.map((x) => ({ x, y: 0.12, w: 1.12, h: 2.85, arch: 'seg', rise: 0.2, pane: 'glass', emit: 0.12 }));
  k.wall(width, cornice - balcony, 0.5, TILES, windows, 0, balcony, -0.25, { inset: 0.3, mat: MAT.stencil });
  for (const one of windows) {
    k.surround({ ...one, y: one.y + balcony }, 0.17, 0.12, STONE, 0);
    for (const rail of [0.95, 1.95]) k.box(1.12, 0.06, 0.05, 'white', one.x, balcony + 0.12 + rail, -0.26);
    k.box(0.07, 2.65, 0.05, 'white', one.x, balcony + 0.12, -0.26);
    for (const edge of [-0.52, 0.52]) k.box(0.08, 2.65, 0.05, 'white', one.x + edge, balcony + 0.12, -0.26);
  }
  k.cornice(width + 0.1, corniceProfile('classic', 0.42), GREY, 0, cornice, 0);
  k.box(width, parapet - cornice - 0.34, 0.34, GREY, 0, cornice + 0.36, 0.02, MASONRY);
  k.box(width, 0.14, 0.5, GREY, 0, parapet, 0.02, SMOOTH);
  k.carving('parapetRings', { xs: bayX, y: (cornice + parapet) / 2 + 0.18, z: 0.19, onPhones: true });

  k.box(width, 0.12, gallery, GREY, 0, -0.06, -gallery / 2, MASONRY);
  k.box(width, 0.3, gallery - 0.6, 'cream', 0, balcony - 0.4, -gallery / 2 - 0.3, { emit: 0.1 });
  k.box(width, balcony, 0.3, 'cream', 0, 0, -gallery - 0.1, { emit: 0.1 });
  bayX.forEach((x, i) => {
    shopDoor(k, x, -gallery + 0.1, { fanlight: side === 'south' });
    if (i % 2) k.sphere(0.15, GLOW, x, balcony - 0.75, -gallery * 0.55, { seg: 8, rings: 6, emit: LAMP_EMIT });
  });
  k.pop();
}

function southAttic(k) {
  const { from, to, depth, back, windows, eaves, ridge } = ATTIC;
  const width = to - from;
  k.push({ x: (from + to) / 2, z: ARCADA.front - back });
  const holes = Array.from({ length: windows }, (_, i) => ({ x: ((i + 0.5) / windows - 0.5) * width, y: 0.3, w: 1.05, h: 1.9, arch: 'seg', rise: 0.16, pane: 'glass', emit: 0.1 }));
  k.wall(width, eaves - ARCADA.parapet + 0.6, 0.4, 'white', holes, 0, ARCADA.parapet - 0.6, -0.2, { inset: 0.25 });
  for (const hole of holes) k.box(1.05, 0.06, 0.05, 'white', hole.x, ARCADA.parapet + 0.65, -0.2);
  k.box(width, eaves - ARCADA.parapet + 1.6, depth, 'white', 0, ARCADA.parapet - 1.6, -depth / 2 - 0.3);
  k.push({ y: eaves, z: -depth / 2, ry: Math.PI / 2 });
  k.gableRoof(depth + 0.4, width, ridge - eaves, CLAY, 0, 0, 0, { over: 0.35, overEnd: 0.2, mat: MAT.tile });
  k.pop();
  const rise = ridge - eaves;
  for (const end of [-1, 1]) {
    for (const way of [-1, 1]) k.segment([end * (width / 2 + 0.2), eaves, -depth / 2 + way * (depth / 2 + 0.5)], [end * (width / 2 + 0.2), ridge + 0.05, -depth / 2], 0.1, 0.3, 0x6b2b2c, SMOOTH);
  }
  k.box(width + 0.3, 0.16, 0.12, 0x6b2b2c, 0, eaves - 0.2, 0.42, SMOOTH);
  for (const x of [-3.5, 3.2]) k.box(0.8, 0.05, 1, 'glass', x, eaves + rise * 0.52, -depth * 0.24, { rx: Math.atan2(rise, depth / 2) });
  k.pop();
}

function rearRoofs(k, outline) {
  const { front, gallery, parapet, wing: width, centres } = ARCADA;
  const mass = outline.map(([x, z]) => [x, Math.min(z, front - gallery - 0.1)]);
  k.prism(mass, 0, parapet - 0.4, 'plaster');
  k.box(width, 0.12, gallery + 0.2, 'lead', centres.south, parapet - 0.9, front - gallery / 2);
  k.box(width, 0.12, gallery + 0.2, 'lead', centres.north, parapet - 0.9, front - gallery / 2);
  k.push({ x: centres.north - 1.6, y: parapet - 0.4, z: front - 8.6, ry: Math.PI / 2 });
  k.gableRoof(10, width - 4.4, 1.9, 'terracotta', 0, 0, 0, { over: 0.3 });
  k.pop();
}

function gableStone(k, half, rise, z) {
  const shape = new THREE.Shape(gableOutline(half, rise).map(([x, y]) => new THREE.Vector2(x, y)));
  shape.closePath();
  k.extrude(shape, 0.7, LAPA_WALL, 0, LAPA.eaves, z - 0.35, MASONRY);
  const coping = gableOutline(half + 0.15, rise + 0.12);
  coping.slice(1).forEach(([x, y], i) => {
    const [px, py] = coping[i];
    k.segment([px, LAPA.eaves + py, z - 0.2], [x, LAPA.eaves + y, z - 0.2], 1.3, 0.3, LAPA_STONE, { ...SMOOTH, ext: 0.06 });
    k.segment([px, LAPA.eaves + py - 0.26, z - 0.05], [x, LAPA.eaves + y - 0.26, z - 0.05], 0.5, 0.18, LAPA_STONE, { ...SMOOTH, ext: 0.04 });
  });
}

function lapaChurch(k) {
  const { width, eaves, gable, doors, windows } = LAPA;
  const face = 0.62;
  const upper = 6;
  k.push({ x: CENTRE, z: ARCADA.front });
  k.gate(width, upper, 0.9, doors, LAPA_WALL, 0, 0, face - 0.45, MASONRY);
  doors.forEach((door) => archivolt(k, door, face, { band: 0.26, color: LAPA_STONE }));
  const holes = windows.map((one) => ({ ...one, y: one.y - upper, arch: 'seg', rise: 0.24, pane: 'glass', emit: 0.35 }));
  k.wall(width, eaves - upper + 0.02, 0.7, LAPA_WALL, holes, 0, upper, face - 0.35, { inset: 0.4, ...MASONRY });
  for (const { x, y, w, h } of windows) {
    k.surround({ x, y, w, h, arch: 'seg', rise: 0.24 }, 0.26, 0.2, LAPA_STONE, face, SMOOTH);
    k.box(w + 0.8, 0.22, 0.5, LAPA_STONE, x, y - 0.3, face + 0.2, SMOOTH);
    k.box(w + 0.7, 0.16, 0.42, LAPA_STONE, x, y + h + 0.32, face + 0.16, SMOOTH);
    for (let i = 1; i < 4; i++) k.box(0.05, h - 0.1, 0.05, 'white', x - w / 2 + (w * i) / 4, y, face - 0.36);
    for (let i = 1; i < 6; i++) k.box(w, 0.05, 0.05, 'white', x, y + (h * i) / 6, face - 0.36);
  }
  for (const x of [-4.72, -1.78, 1.78, 4.72]) {
    const outer = Math.abs(x) > 4;
    const top = outer ? eaves : eaves + 1.5;
    k.box(0.82, 1, 0.5, LAPA_STONE, x, 0, face + 0.1, SMOOTH);
    k.box(0.62, top - 1, 0.32, LAPA_STONE, x, 1, face + 0.1, MASONRY);
    for (const y of [5.75, top - 0.35]) k.box(0.86, 0.34, 0.52, LAPA_STONE, x, y, face + 0.12, SMOOTH);
  }
  k.box(width, 0.26, 0.3, LAPA_STONE, 0, 5.5, face + 0.1, SMOOTH);
  gableStone(k, width / 2 + 0.1, gable, face);
  k.push({ y: eaves + 1.05, z: face + 0.02 });
  k.box(1, 1.3, 0.16, LAPA_STONE, 0, 0.1, 0.06, SMOOTH);
  k.carving('archbishopArms', { h: 2.5, color: LAPA_STONE });
  k.pop();
  for (const side of [-1, 1]) {
    for (const [x, y, h] of [[width / 2 - 0.25, eaves - 0.1, 3.4], [width / 4 + 0.1, eaves + gable * 0.42, 3.1]]) {
      k.box(0.72, 1.15, 0.72, LAPA_STONE, side * x, y, face - 0.3, SMOOTH);
      flameUrn(k, h - 1.15, LAPA_STONE, side * x, y + 1.15, face - 0.3, { seg: 9 });
    }
  }
  const peak = eaves + gable;
  k.box(0.8, 1.2, 0.8, LAPA_STONE, 0, peak - 0.1, face - 0.3, SMOOTH);
  k.frustum(0.5, 0.5, 0.24, 0.24, 0.5, LAPA_STONE, 0, peak + 1.1, face - 0.3, SMOOTH);
  k.box(0.2, 2.1, 0.2, LAPA_STONE, 0, peak + 1.5, face - 0.3, SMOOTH);
  k.box(1.15, 0.2, 0.2, LAPA_STONE, 0, peak + 2.75, face - 0.3, SMOOTH);
  k.box(0.75, 0.18, 0.2, LAPA_STONE, 0, peak + 3.15, face - 0.3, SMOOTH);

  const porch = 3.6;
  k.box(width, 0.12, porch, GREY, 0, -0.05, -porch / 2 + 0.3, MASONRY);
  k.box(width - 0.6, upper, 0.4, LAPA_STONE, 0, 0, -porch, { ...MASONRY, emit: 0.06 });
  k.box(width - 0.6, 0.3, porch, LAPA_WALL, 0, upper - 0.35, -porch / 2 + 0.2, { ...SMOOTH, emit: 0.06 });
  k.box(1.9, 3.3, 0.16, 'wood', 0, 0, -porch + 0.24);
  k.box(2.4, 0.3, 0.3, LAPA_STONE, 0, 3.3, -porch + 0.3, SMOOTH);
  for (const x of [-3.2, 3.2]) {
    k.box(1.1, 2.4, 0.06, 0x6e6555, x, 1, -porch + 0.22, SMOOTH);
    k.box(1, 0.6, 0.6, LAPA_STONE, x, 0.4, -porch + 0.4, SMOOTH);
    k.statue(1.75, 0xbdb196, x, 1, -porch + 0.45, { pose: x < 0 ? 'hold' : 'pray' });
  }
  k.push({ z: -10 });
  k.gableRoof(width - 0.4, 18.6, gable - 0.75, 'terracotta', 0, eaves - 0.1, 0.1, { over: 0.1, overEnd: 0 });
  k.pop();
  k.box(width - 0.6, eaves, 1.2, 'plaster', 0, 0, -porch - 0.7);
  k.pop();
}

function belfryArch(k, w, y, h) {
  const opening = { x: 0, y: 0.35, w: 1.7, h: h - 0.75, arch: 'round', pane: null };
  for (let i = 0; i < 4; i++) {
    k.push({ y, ry: (i * Math.PI) / 2 });
    k.wall(i % 2 ? w - 1 : w, h, 0.5, 'white', [opening], 0, 0, w / 2 - 0.25);
    k.surround(opening, 0.22, 0.14, 'granite', w / 2, SMOOTH);
    k.pop();
  }
}

function bellTower(k) {
  const { x, z, w, top } = BELFRY;
  const lower = 11.2;
  const belfry = { y: 15.7, h: 3.6 };
  const rail = belfry.y + belfry.h + 0.65;
  const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  k.push({ x, z });
  k.box(w + 0.5, lower, w + 0.5, 'graniteDark', 0, 0, 0);
  k.box(w, belfry.y - lower + 0.1, w, 'granite', 0, lower - 0.1, 0);
  k.corniceRing(w, w, corniceProfile('classic', 0.35), 'granite', 0, belfry.y - 0.35, 0);
  belfryArch(k, w, belfry.y, belfry.h);
  for (const [sx, sz] of corners) k.box(0.85, belfry.h, 0.85, 'granite', sx * (w / 2 - 0.36), belfry.y, sz * (w / 2 - 0.36), SMOOTH);
  k.box(w - 0.4, 0.2, w - 0.4, 'dark', 0, belfry.y + 0.05, 0);
  for (const at of [-1, 1]) k.lathe([[0, 0.9], [0.24, 0.82], [0.32, 0.4], [0.5, 0.05], [0.52, 0]], 12, 'bronze', 0, belfry.y + 1.2, at * 1.5, { sr: 1, sh: 1 });
  k.corniceRing(w, w, corniceProfile('classic', 0.6), 'granite', 0, belfry.y + belfry.h, 0);
  for (let i = 0; i < 4; i++) {
    k.push({ y: rail, ry: (i * Math.PI) / 2 });
    k.balustrade(w - 0.9, 0.85, 'granite', 0, 0, w / 2 + 0.05, { cheap: true, d: 0.2, sp: 0.42 });
    k.pop();
  }
  for (const [sx, sz] of corners) {
    const at = w / 2 + 0.05;
    k.box(0.52, 1.05, 0.52, 'granite', sx * at, rail, sz * at, SMOOTH);
    flameUrn(k, 1.6, 'granite', sx * at, rail + 1.05, sz * at, { seg: 8 });
  }
  const drum = { r: 1.35, h: 2.1 };
  k.cyl(drum.r, drum.r, drum.h, 8, 'white', 0, rail, 0, { ry: Math.PI / 8 });
  for (let i = 0; i < 8; i++) {
    k.push({ ry: (i * Math.PI) / 4 });
    k.box(0.24, drum.h, 0.24, 'granite', Math.sin(Math.PI / 8) * drum.r, rail, Math.cos(Math.PI / 8) * drum.r, SMOOTH);
    if (i % 2 === 0) win(k, 0, rail + 0.45, 0.42, 1.05, drum.r * 0.93, { arch: 'round', bw: 0.09, depth: 0.08, pane: 'dark' });
    k.pop();
  }
  const cap = rail + drum.h;
  k.cyl(drum.r + 0.32, drum.r + 0.14, 0.3, 8, 'granite', 0, cap, 0, { ry: Math.PI / 8 });
  k.lathe([[1.42, 0], [1.36, 0.4], [1.12, 0.9], [0.72, 1.25], [0.42, 1.4], [0.36, 1.6], [0, 1.6]], 16, 'granite', 0, cap + 0.3, 0, SMOOTH);
  const finial = cap + 1.85;
  flameUrn(k, top - finial, 'granite', 0, finial, 0, { seg: 8 });
  k.box(0.05, 1.5, 0.05, 'iron', 0, top - 0.1, 0);
  k.pop();
}

export function arcada(k, outline) {
  k.push({ y: STREET });
  wing(k, 'south');
  wing(k, 'north');
  rearRoofs(k, outline);
  southAttic(k);
  lapaChurch(k);
  bellTower(k);
  k.pop();
}
