import { MAT } from './kit.js';
import { carvedSigns, rockSurface, robedFigure } from './idolo-rock.js';

const SMOOTH = { mat: MAT.smooth };
const CORTEN = 0x9f6448;
const CORTEN_DARK = 0x935a40;
const CORTEN_ROOF = 0x7d5140;
const ZINC = 0x8f9594;
const ZINC_SEAM = 0x7c8383;
const OAK = 0x8b673d;
const PIT_STONE = 0x776d56;
const PLASTER = 0xe9e6de;
const CUT = 0x3d2820;

const FLOOR = 1.6;
const STREET = 1.4;
const PIT = { x0: -5.2, x1: 1.6, y: -0.3 };
const ROCK_X = -2.6;
const WEST = -3.3;
const EAST = 3.4;
const SOUTH = -16;
const CORNERS = { west: [14.3, WEST], east: [17.2, EAST] };
const DOOR = { from: 0.34, to: 0.62, top: 4 };
const HEIGHTS = [
  { x0: SOUTH, x1: -5.6, y: 5.1 },
  { x0: -5.6, x1: 2.2, y: 6.3 },
  { x0: 2.2, x1: 9, y: 5.4 },
  { x0: 9, x1: CORNERS.west[0], y: 4.9 },
];
const LOBBY = HEIGHTS[3];

const onStreetFront = (share) => CORNERS.west.map((from, axis) => from + (CORNERS.east[axis] - from) * share);

function levelUnder(x) {
  const lobby = Math.min(1, Math.max(0, (x - 6) / 7));
  return PIT.y - 0.12 + (STREET - PIT.y + 0.12) * lobby * lobby * (3 - 2 * lobby);
}

function longWall(k, { x0, x1, y }, z) {
  const face = Math.sign(z);
  const thick = z === EAST ? 0.6 : 0.3;
  k.box(x1 - x0, y + 0.8, thick, PLASTER, (x0 + x1) / 2, -0.8, z - face * thick / 2, { mat: MAT.render });
  const panels = Math.max(1, Math.round((x1 - x0) / 1.25));
  const wide = (x1 - x0) / panels;
  for (let i = 0; i < panels; i++) k.box(wide - 0.04, y + 0.8, 0.05, i % 3 === 1 ? CORTEN_DARK : CORTEN, x0 + (i + 0.5) * wide, -0.8, z + face * 0.02, SMOOTH);
}

function streetFront(k) {
  const piece = (from, to, bottom, top, color = CORTEN) => k.wallLine(onStreetFront(from), onStreetFront(to), top - bottom, 0.24, color, bottom, SMOOTH);
  piece(0, DOOR.from, -0.4, LOBBY.y, CORTEN_DARK);
  piece(DOOR.to, 1, -0.4, LOBBY.y);
  piece(DOOR.from, DOOR.to, DOOR.top, LOBBY.y);
  k.wallLine(onStreetFront(DOOR.from), onStreetFront(DOOR.to), FLOOR + 0.38, 0.5, 'graniteGrey', -0.4);
  k.box(CORNERS.east[0] - LOBBY.x1, LOBBY.y + 0.4, 0.3, CORTEN, (CORNERS.east[0] + LOBBY.x1) / 2, -0.4, EAST - 0.15, SMOOTH);
}

function cityMapOnTheFront(k) {
  const [x, z] = onStreetFront(0.81);
  const [dx, dz] = [CORNERS.east[0] - CORNERS.west[0], CORNERS.east[1] - CORNERS.west[1]];
  k.push({ x, y: 2.9, z, ry: Math.atan2(dz, -dx) });
  k.push({ z: 0.13, rz: 0.24 });
  const lanes = 5;
  const step = 0.13;
  for (let i = -lanes; i <= lanes; i++) {
    const half = 0.78 * Math.sqrt(1 - (i / (lanes + 1)) ** 2);
    k.box(half * 2, 0.016, 0.02, CUT, 0, i * step - 0.008, 0, SMOOTH);
    k.box(0.016, half * 2, 0.02, CUT, i * step, -half, 0, SMOOTH);
  }
  k.pop();
  k.pop();
}

function rooms(k) {
  const [w, e] = [WEST + 0.3, EAST - 0.3];
  k.prism([[SOUTH + 0.2, w], [PIT.x0 - 0.02, w], [PIT.x0 - 0.02, e], [SOUTH + 0.2, e]], FLOOR - 0.12, 0.12, OAK, SMOOTH);
  const [doorWest, doorEast] = [onStreetFront(0.04), onStreetFront(0.95)];
  k.prism([[PIT.x1, w], [doorWest[0] - 0.12, w], [doorEast[0] - 0.12, e], [PIT.x1, e]], FLOOR - 0.12, 0.12, OAK, SMOOTH);
  k.box(1.8, 1.05, 0.6, OAK, 9.4, FLOOR, -2.4, SMOOTH);
  k.box(3.4, 0.45, 0.6, OAK, -11, FLOOR, 0, SMOOTH);
  for (let i = 0; i < 8; i++) k.box(0.42, 0.8, 0.42, 0x6e2a2a, -14.6 + i * 0.7, FLOOR, -2.4, SMOOTH);
  k.box(1.5, 0.9, 0.06, 'dark', -8.4, FLOOR + 1.2, e - 0.05, SMOOTH);
}

function stoneWall(k, { x, z, ry, w, top, seed }) {
  const h = top - PIT.y;
  k.push({ x, y: PIT.y, z, ry });
  k.box(w, h, 0.3, PIT_STONE, 0, 0, -0.15, { mat: MAT.ashlar });
  k.carving('pitMasonry', { w, h, seed });
  k.pop();
}

function pit(k) {
  const length = PIT.x1 - PIT.x0;
  const middle = (PIT.x0 + PIT.x1) / 2;
  k.box(length + 0.6, 0.1, 6.5, 0x6f6552, middle, PIT.y - 0.1, 0.05, SMOOTH);
  stoneWall(k, { x: PIT.x0, z: 0.05, ry: Math.PI / 2, w: 6.1, top: 6.25, seed: 71 });
  stoneWall(k, { x: middle, z: WEST + 0.45, ry: 0, w: length, top: 6.25, seed: 233 });
  stoneWall(k, { x: middle, z: EAST - 0.75, ry: Math.PI, w: length, top: FLOOR + 0.2, seed: 512 });
  k.box(0.3, FLOOR - 0.12 - PIT.y, 6.2, PIT_STONE, PIT.x1 + 0.15, PIT.y, 0.05, { mat: MAT.ashlar });
  k.box(1.1, 0.05, 1.9, 'water', 0.75, PIT.y + 0.05, -0.8);
  k.marker('fountain', 0.6, PIT.y + 0.1, -0.8, { kind: 'spring', r: 0.8 });

  k.push({ x: ROCK_X, y: PIT.y, ry: Math.PI / 2 });
  rockSurface(k, { across: 30, up: 34, raise: -0.05 });
  robedFigure(k, { sides: 16, rows: 12 });
  carvedSigns(k);
  k.carving('idolRock', {});
  k.pop();
}

function rails(k) {
  const x = PIT.x1 + 0.12;
  k.box(0.03, 0.8, 5.9, 'glass', x, FLOOR + 0.12, 0.05, { glass: true });
  k.box(0.05, 0.05, 5.9, 'steel', x, FLOOR + 1, 0.05);
  k.push({ x, y: FLOOR, z: 0.05, ry: Math.PI / 2 });
  k.carving('railing', { w: 5.9 });
  k.pop();
  const z = EAST - 0.6;
  k.segment([PIT.x1, FLOOR + 0.1, z], [PIT.x0, FLOOR + 0.9, z], 0.5, 0.12, OAK, SMOOTH);
  k.segment([PIT.x1, FLOOR + 1.1, z - 0.22], [PIT.x0, FLOOR + 1.9, z - 0.22], 0.05, 0.05, 'steel', { round: true });
}

function lamps(k) {
  k.box(0.12, 0.1, 5.6, 'window', PIT.x0 + 0.25, 6.05, 0.05, { emit: 0.95 });
  for (const z of [-2, 2]) k.box(0.25, 0.14, 0.2, 'window', PIT.x1 - 0.3, 5.7, z, { emit: 0.95 });
  for (const [x, ceiling] of [[-13, 5.1], [-9, 5.1], [4.2, 5.4], [7, 5.4], [11, 4.9], [13.2, 4.9]]) k.box(1.4, 0.06, 0.12, 'window', x, ceiling - 0.1, WEST + 0.55, { emit: 0.8 });
}

function roof(k) {
  k.piece('roof-fonte-idolo', { shutter: { from: SOUTH - 0.2 } });
  const [z0, z1] = [WEST - 0.15, EAST + 0.15];
  for (const { x0, x1, y } of HEIGHTS.slice(0, 3)) {
    k.box(x1 - x0 + 0.1, 0.18, z1 - z0, ZINC, (x0 + x1) / 2, y, (z0 + z1) / 2, SMOOTH);
    for (let x = x0 + 0.6; x < x1; x += 1.2) k.box(0.05, 0.08, z1 - z0, ZINC_SEAM, x, y + 0.18, (z0 + z1) / 2, SMOOTH);
  }
  k.prism([[LOBBY.x0, z0], [CORNERS.west[0], z0], [CORNERS.east[0] + 0.1, z1], [LOBBY.x0, z1]], LOBBY.y, 0.18, CORTEN_ROOF, SMOOTH);
  k.endPiece();
}

function fonteIdolo(k) {
  k.begin('main');
  for (const span of HEIGHTS) for (const z of [WEST, EAST]) longWall(k, span, z);
  k.box(0.3, HEIGHTS[0].y + 0.8, EAST - WEST, CORTEN, SOUTH + 0.1, -0.8, 0.05, SMOOTH);
  streetFront(k);
  cityMapOnTheFront(k);
  rooms(k);
  pit(k);
  rails(k);
  lamps(k);
  k.end('main');
  roof(k);
}
fonteIdolo.metric = true;
fonteIdolo.rule = {
  view: Math.PI / 2 - 0.25,
  elevation: 1.15,
  frame: { x0: -7, x1: 3, z0: -4, z1: 4, y0: 0 },
  pad: { box: { x0: -18, x1: 19, z0: -5.4, z1: 5.4 }, margin: 0, fall: 14, level: levelUnder },
  solidSides: [
    { points: [[PIT.x1 + 0.1, WEST], [PIT.x1 + 0.1, EAST]], widthM: 0.2 },
    { points: [[SOUTH, WEST + 0.2], [CORNERS.west[0], WEST + 0.2]], widthM: 0.4 },
    { points: [[SOUTH, EAST - 0.3], [CORNERS.east[0] - 0.3, EAST - 0.3]], widthM: 0.8 },
    { points: [[SOUTH, WEST], CORNERS.west, onStreetFront(DOOR.from)], widthM: 0.4 },
    { points: [onStreetFront(DOOR.to), CORNERS.east, [SOUTH, EAST], [SOUTH, WEST]], widthM: 0.4 },
  ],
  note: 'building over the fountain on the OSM outline; the carved rock lies in a stone pit below the oak floor; the roof is a piece that rolls back for the map camera',
};

export default { 'fonte-idolo': fonteIdolo };
