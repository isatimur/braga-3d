import { MAT } from './kit.js';
import { drapePoly } from './drape.js';
import { CYPRESSES, DECK, DIG, HALL, LAWN_LIFT, PILAE, PIT, PORTAL, ROMAN_WALLS, ROOF, SHAFTS, STREET_WALL, THEATRE_WALLS, lawnAt, siteLevel } from './termas-plan.js';

const TURF = 0x747f4c;
const RED = 0x6a383d;
const RED_ROOF = 0x7a3f43;
const RUSTED_ROOF = 0x8d5a42;
const PORTAL_RUST = 0x85554c;
const CEILING = 0x1d191a;
const BOARDS = 0x8a837b;
const FRESH_TIMBER = 0xc9a877;
const OLD_STONE = 0xa8977c;
const BRICK = 0xb98468;
const EARTH = 0x9c8a70;
const LYDION = 0xa98a72;
const SMOOTH = { mat: MAT.smooth };

const COLUMNS_X = [HALL.south, -7.6, 0.2, 7.8, HALL.north];
const LAWN_BESIDE_DECKS = [[PIT.x0, 12.8], [16, 12.8], [16, 9.6], [18.3, 9.6], [18.3, PIT.z1 + 0.5]];

const rectangle = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

function brokenWall(k, [a, b], h, base) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const pieces = Math.max(1, Math.round(length / 1.9));
  const at = (share) => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
  for (let i = 0; i < pieces; i++) {
    const [from, to] = [at(i / pieces), at((i + 1) / pieces)];
    const y = base(...from);
    k.wallLine(from, to, h * (0.68 + k.rnd() * 0.32) + 0.4, 0.55, OLD_STONE, y - 0.4, { ext: 0.04, mat: MAT.ashlar });
  }
  k.carving('rubble', { a, b, h, base: [base(...a), base(...b)], seed: Math.round(length * 100) });
}

function pitFloor(k) {
  k.box(PIT.x1 - PIT.x0, 0.3, PIT.z1 - PIT.z0, EARTH, (PIT.x0 + PIT.x1) / 2, -0.3, (PIT.z0 + PIT.z1) / 2, SMOOTH);
  k.box(9, 0.06, 6.8, 0xc9c3b6, -8, 0, 3.4, SMOOTH);
  k.box(12.6, 0.05, 7.6, 0xb5a58c, 3.2, 0, 3.1, SMOOTH);
  for (const { x, z, across, along, step } of PILAE) {
    k.box(across * step, 0.07, along * step, LYDION, x + ((across - 1) * step) / 2, 0, z + ((along - 1) * step) / 2, SMOOTH);
  }
  k.box(4.6, 0.09, 5.2, 0xa39a8b, -8.1, 0, -7.9, SMOOTH);
  for (let step = 0; step < 3; step++) k.box(4.4, 0.2 + step * 0.2, 0.32, 'graniteLight', -8.1, 0, -5.9 + step * 0.32);
  for (const x of [-9.2, -7]) {
    k.box(0.6, 0.25, 0.6, 'graniteLight', x, 0.7, -4.7);
    k.cyl(0.21, 0.23, 1.2, 10, 'graniteLight', x, 0.95, -4.7, { smooth: true });
  }
}

function hypocausts(k) {
  for (const floor of PILAE) {
    for (let i = 0; i < floor.across; i++) {
      for (let j = 0; j < floor.along; j++) {
        const lost = k.rnd() < 0.12;
        const h = lost ? 0.13 : floor.h * (0.45 + k.rnd() * 0.55);
        const [x, z, ry] = [floor.x + i * floor.step, floor.z + j * floor.step, (k.rnd() - 0.5) * 0.25];
        k.box(0.17, h, 0.17, BRICK, x, 0.07, z, { ry, mat: MAT.smooth });
        k.carving('pila', { x, z, ry, h });
      }
    }
  }
  k.box(1.9, 0.12, 1.3, LYDION, 6.7, 0.7, -2.1, SMOOTH);
  for (const [x, z, h, r] of SHAFTS) k.cyl(r * 0.94, r, h, 9, 'graniteLight', x, 0, z, { smooth: true, mat: MAT.smooth, rz: (k.rnd() - 0.5) * 0.1 });
  for (const [x, z, ry] of [[-1.5, -1.9, 0.4], [3.4, -6.4, 1.2], [-3, 5.6, 0.2], [13, 4.4, 0.7]]) k.box(1.3, 0.34, 0.5, 'graniteLight', x, 0, z, { ry });
  for (const x of [1.5, 2.95]) k.box(1.46, 0.2, 0.45, 'graniteLight', x - 0.4, 1.02, -1);
}

function furnace(k) {
  k.box(0.5, 0.75, 2.6, BRICK, 3, 0, -9.6);
  k.box(0.5, 0.75, 2.6, BRICK, 4.5, 0, -9.6);
  k.box(1, 0.12, 2.4, 0x2b211c, 3.75, 0.01, -9.6, SMOOTH);
  k.box(1.9, 0.2, 0.7, BRICK, 3.75, 0.75, -8.7);
}

function palaestraPillars(k) {
  for (const x of [12.2, 14.2, 16.2, 18.2, 20.2, 22.2]) k.box(0.55, 0.55, 0.55, 'graniteLight', x, 0, -2.4);
  for (const z of [-2.4, -0.3, 1.8, 3.9, 5.6]) k.box(0.55, 0.6, 0.55, 'graniteLight', 24.6, 0, z);
}

function pitSides(k) {
  const concrete = 0x9a958a;
  const side = (a, b, deckAbove = Infinity) => {
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5);
    for (let i = 0; i < steps; i++) {
      const at = (s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
      const [p, q] = [at(i / steps), at((i + 1) / steps)];
      const top = Math.min(lawnAt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) + 0.12, deckAbove - 0.14);
      if (top > 0.2) k.wallLine(p, q, top + 0.5, 0.35, concrete, -0.5, { ext: 0.02, mat: MAT.render });
    }
  };
  side([PIT.x0 - 0.2, PIT.z0], [PIT.x0 - 0.2, PIT.z1 + 0.6]);
  side([PIT.x0, PIT.z1 + 0.5], [HALL.north, PIT.z1 + 0.5], DECK.east);
  side([HALL.north, PIT.z1 + 0.5], [18.2, PIT.z1 + 0.5], DECK.north);
  side([18.2, PIT.z1 + 0.5], [PIT.x1, PIT.z1 + 0.5]);
  LAWN_BESIDE_DECKS.slice(1).forEach((to, i) => side(LAWN_BESIDE_DECKS[i], to));
  side([PIT.x1, PIT.z1], [PIT.x1, PIT.z0]);
  side([PIT.x0, PIT.z0 - 0.1], [PIT.x1, PIT.z0 - 0.1]);
}

function lawn(k) {
  const grass = (piece) => drapePoly(k, piece, lawnAt, LAWN_LIFT, TURF, { cell: 60, mat: MAT.leaf });
  k.box(30.4, 0.1, 4, EARTH, 0.2, 0.85, 10.7, SMOOTH);
  grass([...LAWN_BESIDE_DECKS, [38, PIT.z1 + 0.5], [34, 20], ...STREET_WALL.slice(0, 3), [PIT.x0, 26]]);
  grass(rectangle(-31, -20, PIT.x0, 26));
  grass(rectangle(PIT.x0, -26, 6, PIT.z0));
  drapePoly(k, DIG, lawnAt, LAWN_LIFT, EARTH, { cell: 60, mat: MAT.smooth });
  STREET_WALL.slice(1).forEach(([x, z], i) => k.wallLine(STREET_WALL[i], [x, z], 1.5, 0.4, 'graniteGrey', lawnAt(x, z) - 0.6, { ext: 0.3 }));
  drapePoly(k, rectangle(-20, -13.5, -15.4, 11.4), lawnAt, LAWN_LIFT + 0.04, 'graniteGrey', { cell: 60 });
  drapePoly(k, rectangle(-28.4, 12.8, -13.2, 14.4), lawnAt, LAWN_LIFT + 0.05, 0xe2d6b4, { cell: 60, mat: MAT.smooth });
  drapePoly(k, rectangle(-29.6, 12.8, -28, 26), lawnAt, LAWN_LIFT + 0.05, 0xe2d6b4, { cell: 60, mat: MAT.smooth });
}

function theatreWalls(k) {
  const ground = (x, z) => lawnAt(x, z) + LAWN_LIFT;
  for (const { line, h } of THEATRE_WALLS) line.slice(1).forEach((to, i) => brokenWall(k, [line[i], to], h, ground));
  for (const [x, z, ry] of [[28.5, -13.6, 0.6], [23, -20.5, 0.9], [14.5, -20.4, 1]]) k.box(0.9, 1.5, 0.7, 'graniteGrey', x, ground(x, z) - 0.2, z, { ry, mat: MAT.render });
  for (let i = 0; i < 14; i++) {
    const [x, z] = [10 + k.rnd() * 26, -14 - k.rnd() * 13];
    k.box(0.5 + k.rnd() * 0.6, 0.35 + k.rnd() * 0.3, 0.5 + k.rnd() * 0.3, OLD_STONE, x, ground(x, z) - 0.1, z, { ry: k.rnd() * 3, mat: MAT.smooth });
  }
}

function hangingWall(k, { from, to, lower, gaps = [] }) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const panels = Math.round(length / 1.35);
  const at = (share) => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
  const open = (share) => gaps.find(({ a, b }) => share * length > a && share * length < b);
  let start = 0;
  const flush = (end) => {
    if (end <= start) return;
    const [p, q] = [at(start / panels), at(end / panels)];
    const bottom = open((start + 0.5) / panels)?.top ?? lower;
    k.wallLine(p, q, ROOF - bottom, 0.14, RED, bottom, SMOOTH);
    start = end;
  };
  for (let i = 1; i <= panels; i++) {
    const p = at(i / panels);
    if (open((i - 0.5) / panels) !== open((i + 0.5) / panels) || i === panels) flush(i);
    const bottom = open((i - 0.2) / panels)?.top ?? lower;
    k.box(0.07, ROOF - bottom, 0.26, 0x5a3035, p[0], bottom, p[1], { ry: Math.abs(to[0] - from[0]) > 1 ? 0 : Math.PI / 2, mat: MAT.smooth });
  }
}

function steelHall(k) {
  const { south, north, west, east } = HALL;
  const portalFrom = PORTAL.x - PORTAL.half - south;
  hangingWall(k, { from: [south, west], to: [north, west], lower: 3.5, gaps: [{ a: portalFrom, b: portalFrom + PORTAL.half * 2, top: DECK.west + PORTAL.h }] });
  hangingWall(k, { from: [south, east], to: [north, east], lower: 3.9, gaps: [{ a: 19, b: 23.4, top: 8.2 }] });
  hangingWall(k, { from: [south, west], to: [south, east], lower: 3.6 });
  hangingWall(k, { from: [north, west], to: [north, east], lower: 4.3 });
  for (let slat = 0; slat < 15; slat++) k.box(0.1, 4.4, 0.12, RED, south + 19.1 + slat * 0.3, 3.9, east, SMOOTH);

  for (const x of COLUMNS_X) {
    for (const z of [west, -8.6, 8, east]) {
      if (z === west && Math.abs(x - PORTAL.x) < PORTAL.half) continue;
      const foot = z > PIT.z1 ? lawnAt(x, z) : 0;
      k.box(0.7, 0.8, 0.7, 0x5d3a35, x, foot - 0.1, z, SMOOTH);
      k.box(0.34, ROOF - foot - 0.6, 0.34, RED, x, foot + 0.6, z, SMOOTH);
    }
  }

}

function hallRoof(k) {
  const { south, north, west, east } = HALL;
  k.piece('roof-termas-romanas', { shutter: { from: south - 0.3 } });
  const roofPiece = (z0, z1, color, holes = []) => {
    k.prism(rectangle(south - 0.3, z0, north + 0.3, z1), ROOF, 0.22, color, { holes, mat: MAT.smooth });
    k.prism(rectangle(south, z0, north, z1), ROOF - 0.05, 0.04, CEILING, { holes, mat: MAT.smooth });
  };
  const skylights = [-11.4, -5.7, 0, 5.7, 11.4].flatMap((x, row) => [-5, 0.3, 5.6].map((z) => [x, z + (row % 2 ? 1.1 : 0)])).filter(([, z]) => z + 1 < 7.6);
  roofPiece(west - 0.3, -8.2, RED_ROOF);
  roofPiece(-7.6, 7.6, RED_ROOF, skylights.map(([x, z]) => rectangle(x - 0.42, z - 1, x + 0.42, z + 1)));
  roofPiece(8.2, east + 0.3, RUSTED_ROOF);
  for (const z of [-7.9, 7.9]) k.box(north - south + 0.4, 0.1, 0.66, 0x35292a, 0, ROOF - 0.32, z, SMOOTH);
  for (const x of [-11.4, -7.6, -3.7, 0.2, 4, 7.8, 11.6]) k.box(0.2, 0.42, east - west, 0x2a2223, x + 1.9, ROOF - 0.5, (east + west) / 2, SMOOTH);
  k.endPiece();
}

function portal(k) {
  const { x, half, z, h } = PORTAL;
  const depth = HALL.west - z + 0.4;
  const middle = z + depth / 2;
  for (const side of [-1, 1]) {
    k.box(0.55, h + 0.9, 0.55, PORTAL_RUST, x + side * half, 0.1, z + 0.2, SMOOTH);
    k.box(0.14, h - 2.2, depth, PORTAL_RUST, x + side * half, DECK.west + 2.2, middle, SMOOTH);
    k.box(0.45, h + 0.6, 0.45, PORTAL_RUST, x + side * half, 0.1, HALL.west + 2.6, SMOOTH);
  }
  k.box(half * 2 + 0.55, 0.5, depth + 0.4, PORTAL_RUST, x, DECK.west + h - 0.1, middle, SMOOTH);
}

function rail(k, a, b, y, color = BOARDS) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const posts = Math.max(1, Math.round(length / 1.9));
  for (let i = 0; i <= posts; i++) k.box(0.09, 1.05, 0.09, color, a[0] + ((b[0] - a[0]) * i) / posts, y, a[1] + ((b[1] - a[1]) * i) / posts, SMOOTH);
  for (const lift of [0.5, 1]) k.segment([a[0], y + lift, a[1]], [b[0], y + lift, b[1]], 0.07, 0.1, color, SMOOTH);
}

function deck(k, x0, z0, x1, z1, y, color = BOARDS) {
  k.box(x1 - x0, 0.12, z1 - z0, color, (x0 + x1) / 2, y - 0.12, (z0 + z1) / 2, SMOOTH);
  k.carving('planks', { x0, z0, x1, z1, y, color });
}

function walkways(k) {
  const { x, half } = PORTAL;
  deck(k, HALL.south, -12, 14.4, -10.2, DECK.west);
  rail(k, [HALL.south, -10.2], [14.4, -10.2], DECK.west);
  rail(k, [HALL.south, -12], [x - half, -12], DECK.west);
  rail(k, [x + half, -12], [14.4, -12], DECK.west);
  deck(k, x - 1.3, -24, x + 1.3, -12, DECK.west);
  for (const side of [-1, 1]) rail(k, [x + side * 1.3, -23.6], [x + side * 1.3, -12.2], DECK.west);
  for (let step = 0; step < 4; step++) k.box(2.6, 0.25 + step * 0.3, 0.4, BOARDS, x, step * 0.02 - 0.3, -25.4 + step * 0.4, SMOOTH);

  deck(k, HALL.south, 8.3, HALL.north, HALL.east, DECK.east, 0xa9977c);
  for (let board = 0; board < 4; board++) k.box(HALL.north - HALL.south, 0.26, 0.05, FRESH_TIMBER, 0, DECK.east - 0.55 + board * 0.29, 8.2, SMOOTH);
  rail(k, [HALL.south, 8.24], [HALL.north, 8.24], DECK.east + 0.4, FRESH_TIMBER);
  for (let i = 0; i < 11; i++) k.segment([HALL.south + 0.6 + i * 2.94, DECK.east - 0.1, 8.22], [HALL.south + 0.6 + i * 2.94, DECK.east - 1.1, 8.5], 0.1, 0.12, FRESH_TIMBER, SMOOTH);

  deck(k, 15.9, -12, 18.1, 9.4, DECK.north);
  rail(k, [15.9, -10], [15.9, 8.2], DECK.north);
  rail(k, [18.1, -12], [18.1, 9.4], DECK.north);
  for (const z of [-11.6, -6.6, -1.6, 3.4, 8]) for (const side of [15.95, 18.05]) k.box(0.14, DECK.north, 0.14, BOARDS, side, 0, z, SMOOTH);
  for (let step = 0; step < 5; step++) k.box(0.32, 0.2, 1.8, BOARDS, 14.4 + step * 0.32, DECK.west + step * 0.2, -11.1, SMOOTH);
  k.box(1.2, 0.12, 1.2, 0xa9977c, 15.3, DECK.east + 0.02, 8.9, SMOOTH);
}

function garden(k) {
  const ground = (x, z) => lawnAt(x, z) + LAWN_LIFT;
  for (const [x, z] of CYPRESSES) k.lathe([[0.02, 0], [0.5, 0.06], [0.74, 0.25], [0.7, 0.5], [0.45, 0.8], [0.02, 1]], 8, 'foliageDark', x, ground(x, z) - 0.1, z, { sh: 6 + k.rnd() * 1.4, smooth: true, mat: MAT.crown });
  for (let i = 0; i < 9; i++) k.box(0.28, 2.1, 0.22, 'graniteGrey', -17.6 + (i % 3) * -3, ground(-18, -9 + i * 2.4) - 0.1, -10 + i * 2.6, { ry: k.rnd() });
  for (const [x, z, h] of [[-26, -8, 5.2], [-27.6, 18.6, 5]]) k.tree(x, ground(x, z), z, h, { crown: 'round', lobes: 2, color: 0x6f7f5a });
  k.box(0.55, 0.75, 0.45, PORTAL_RUST, PORTAL.x - 2.2, ground(PORTAL.x, -17.5) + 0.35, -17.5, SMOOTH);
  k.box(0.1, 0.4, 0.1, 'iron', PORTAL.x - 2.2, ground(PORTAL.x, -17.5), -17.5);
}

function termas(k) {
  lawn(k);
  garden(k);
  k.begin('site');
  theatreWalls(k);
  palaestraPillars(k);
  pitFloor(k);
  pitSides(k);
  for (const { line, h } of ROMAN_WALLS) brokenWall(k, line, h, () => 0);
  hypocausts(k);
  furnace(k);
  walkways(k);
  k.begin('main');
  steelHall(k);
  portal(k);
  k.end('main');
  k.end('site');
  hallRoof(k);
}
termas.metric = true;
termas.rule = {
  view: Math.PI + 0.5,
  frame: { x0: -16, x1: 22, z0: -15, z1: 12, y0: 0 },
  extent: ['ruins'],
  pad: { box: { x0: -31, x1: 42, z0: -34, z1: 26 }, margin: 0, fall: 8, level: siteLevel },
  solidSides: [
    { points: [[HALL.south, -10.1], [15.8, -10.1]], widthM: 0.3 },
    { points: [[HALL.south, 8.15], [HALL.north, 8.15]], widthM: 0.3 },
    { points: [[15.8, -10], [15.8, 8.2]], widthM: 0.3 },
    { points: [[18.2, -12], [18.2, 9.4]], widthM: 0.3 },
    { points: [[HALL.south, -12.1], [PORTAL.x - PORTAL.half, -12.1]], widthM: 0.3 },
    { points: [[PORTAL.x + PORTAL.half, -12.1], [28.6, -12.1], [28.6, 8.7], [18.2, 8.7]], widthM: 0.3 },
    ...COLUMNS_X.map((x) => ({ points: [[x - 0.35, HALL.east], [x + 0.35, HALL.east]], widthM: 0.7 })),
    { points: [[HALL.south - 0.1, -12], [HALL.south - 0.1, 8.2]], widthM: 0.4 },
    ...[-1, 1].map((side) => ({ points: [[PORTAL.x + side * 1.4, -23.6], [PORTAL.x + side * 1.4, -12.2]], widthM: 0.2 })),
  ],
  note: 'baths under the steel hall on the OSM outline, in a pit under the lawn; rooms from the Phase IV plan of Martins 2005; theatre walls outside',
};

export default { 'termas-romanas': termas };
