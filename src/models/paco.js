import { corniceProfile, MAT } from './kit.js';
import { edges, offset } from './geom.js';
import { onEdge, polyCornice, polyWindows } from './metric.js';
import { archBand, archPane } from './se-parts.js';
import { merlon } from './stonework.js';

const STONE = 0xb3a48e;
const TRIM = 0xbdb29c;
const CROWN = 0x8f887a;
const RED = 0x8e2a2a;
const ASHLAR = { mat: MAT.ashlar };
const SMOOTH = { mat: MAT.smooth };
const BELOW = -1.6;
const MERLON = { w: 0.74, h: 1.6, d: 0.5, pitch: 1.5 };

const RANGE = {
  walls: 9.7,
  points: [[-22.9, -68.5], [0.2, -70.2], [1, -79.4], [-23, -79.2]],
};
const TOWER = {
  walls: 11.5,
  points: [[0.2, -70.2], [2.2, -52.2], [7.4, -52.5], [7.1, -56.5], [15.3, -57.3], [12.1, -78.2], [8.2, -77.2], [1, -79.4]],
};

const TWIN = { y: 6, w: 0.62, h: 1.75, post: 0.2 };
const twin = (u) => ({ kind: 'twin', u, ...TWIN });
const slot = (u, y = 2.5, h = 2) => ({ kind: 'slot', u, y, w: 0.5, h });

export const PACO_FACES = [
  { of: RANGE, edge: 0, openings: [twin(-8.6), twin(-3.3), twin(1.9), twin(7), slot(-6), slot(-0.6), slot(4.6), { kind: 'door', u: 10.1, y: 0.1, w: 1.15, h: 2.1 }], spouts: [-9.9, 0.4], string: 8.4 },
  { of: TOWER, edge: 0, openings: [slot(-3.5, 7.2, 0.8)], spouts: [-6, 3.4] },
  { of: TOWER, edge: 1, openings: [], spouts: [1.4] },
  { of: TOWER, edge: 2, openings: [], spouts: [] },
  { of: TOWER, edge: 3, openings: [{ kind: 'red', u: -0.6, y: 7.3, w: 1.05, h: 1.95 }, { kind: 'slot', u: -2, y: 4.7, w: 0.55, h: 1.2 }, { kind: 'slot', u: -0.3, y: 3.3, w: 0.2, h: 0.5 }], spouts: [2.8] },
  { of: TOWER, edge: 4, openings: [{ kind: 'red', u: -4, y: 7.3, w: 1, h: 1.9 }, { kind: 'red', u: 3.6, y: 7.3, w: 1, h: 1.9 }], spouts: [-7, 7] },
].map((face, index) => {
  const edge = edges(face.of.points)[face.edge];
  return { ...face, index, edge, half: edge.len / 2, top: face.of.walls };
});

const halfOf = ({ kind, w, post = 0 }) => (kind === 'twin' ? w + post / 2 : w / 2);
export const holesOf = ({ openings }) => openings.map((opening) => ({ u: opening.u, half: halfOf(opening) + 0.24, y0: opening.y - 0.24, y1: opening.y + opening.h + 0.24 }));

const OPENINGS = {
  twin(k, { u, y, w, h, post }) {
    k.box(2 * w + post + 0.44, h + 0.44, 0.1, TRIM, u, y - 0.22, 0.02, SMOOTH);
    for (const side of [-1, 1]) {
      const light = { x: u + (side * (w + post)) / 2, y, w, h, pointed: 0.75 };
      archPane(k, light, RED, 0.08, SMOOTH);
      const pane = { ...light, y: y + 0.07, w: w - 0.14, h: h - 0.24 };
      archPane(k, pane, 'glass', 0.1);
      k.push({ x: pane.x, y: pane.y, z: 0.12 });
      k.carving('leadPanes', { w: pane.w, h: pane.h * 0.85 });
      k.pop();
      for (const part of [0.33, 0.66]) k.box(w - 0.1, 0.05, 0.03, RED, light.x, y + h * part * 0.85, 0.12, SMOOTH);
    }
    k.cyl(0.13, 0.13, 0.03, 10, 'dark', u, y + h - 0.1, 0.07, { rx: Math.PI / 2, mat: MAT.flat });
  },
  slot(k, { u, y, w, h }) {
    const opening = { x: u, y, w, h };
    archBand(k, opening, 0.18, 0.12, TRIM, 0.04);
    archPane(k, opening, 'dark', 0.05);
  },
  door(k, { u, y, w, h }) {
    const opening = { x: u, y, w, h, pointed: 0.8 };
    archBand(k, opening, 0.24, 0.16, TRIM, 0.05);
    archPane(k, opening, RED, 0.06, SMOOTH);
  },
  red(k, { u, y, w, h }) {
    const opening = { x: u, y, w, h, pointed: 0.8 };
    archBand(k, opening, 0.24, 0.16, TRIM, 0.05);
    archPane(k, opening, RED, 0.06, SMOOTH);
    archPane(k, { ...opening, y: y + 0.1, w: w - 0.24, h: h - 0.26 }, 'glass', 0.09);
    k.box(0.06, h * 0.82, 0.04, RED, u, y + 0.08, 0.1, SMOOTH);
  },
};

function battlements(k, { points, walls }) {
  for (const edge of edges(points)) {
    onEdge(k, edge, walls, -0.28);
    const count = Math.max(1, Math.round(edge.len / MERLON.pitch));
    for (let i = 0; i < count; i++) merlon(k, ((i + 0.5) / count - 0.5) * edge.len, 0, 0, { ...MERLON, color: CROWN });
    k.pop();
  }
}

function medievalBody(k, body) {
  const { points, walls } = body;
  k.prism(points, BELOW, walls - 0.9 - BELOW, STONE, ASHLAR);
  k.prism(points, walls - 0.9, 0.9, CROWN, { ...ASHLAR, holes: [offset(points, -0.55)] });
  k.prism(offset(points, -0.5), walls - 0.95, 0.12, 'graniteDark');
  battlements(k, body);
}

function medievalPalace(k) {
  medievalBody(k, RANGE);
  medievalBody(k, TOWER);
  for (const face of PACO_FACES) {
    onEdge(k, face.edge);
    k.carving('pacoStones', { face: face.index });
    k.carving('cushionStones', { face: face.index, onPhones: true });
    for (const opening of face.openings) OPENINGS[opening.kind](k, opening);
    for (const u of face.spouts) k.box(0.24, 0.16, 0.75, TRIM, u, face.top - 1.25, 0.3, SMOOTH);
    if (face.string) {
      k.cornice(face.edge.len, [[0.12, 0], [0.18, 0.1], [0.18, 0.2]], CROWN, 0, face.string, 0, SMOOTH);
      k.carving('stringBalls', { half: face.half, y: face.string - 0.08 });
    }
    k.pop();
  }
  for (const [x, z] of [[-1.4, -74], [-2.9, -74.4]]) k.cyl(0.42, 0.42, 3.4, 10, STONE, x, RANGE.walls - 0.8, z, { smooth: true, ...ASHLAR });
}

const EAVES = 9.6;
const RED_ROOFS = [
  { x0: -80, x1: -22.4, z0: -36.2, z1: -22.9 },
  { x0: -44.4, x1: -22.8, z0: -79, z1: -24 },
  { x0: -76, x1: -30, z0: -80.6, z1: -72.4 },
  { x0: -41.2, x1: -23.4, z0: -114.4, z1: -79.5 },
  { x0: -30, x1: -5.8, z0: -109.8, z1: -95 },
  { x0: -6.9, x1: 10.8, z0: -113.9, z1: -98.5 },
];
const SOUTH_WING = [[-23, -79.2], [-22.9, -68.5], [-22.3, -23.9], [-57, -22.6], [-81, -22.2], [-79.4, -37], [-43.3, -34.9], [-45.1, -71.4], [-76.3, -74.1], [-75.4, -81.2], [-66.6, -80.1], [-35.9, -79.1]];
const COVERS_CITY_COPY = 0.3;

function laterRange(k, points) {
  k.prism(points, BELOW, EAVES - BELOW, 0xaaa294, ASHLAR);
  k.prism(offset(points, 0.12), BELOW, 0.75 - BELOW, 'graniteDark');
  polyCornice(k, points, EAVES - 0.4, corniceProfile('eave', 0.45), TRIM);
  polyWindows(k, points, { storeys: [1.7, 5.9], bay: 4.6, w: 1.15, h: 2, minLen: 6, margin: 2, win: { trim: 'graniteLight', pane: 'glass', bw: 0.2, depth: 0.16 } });
}

function tiledRoofs(k) {
  for (const { x0, x1, z0, z1 } of RED_ROOFS) {
    const [w, d] = [x1 - x0, z1 - z0];
    k.hipRoof(w, d, Math.min(w, d) * 0.21, 'terracotta', (x0 + x1) / 2, EAVES, (z0 + z1) / 2, { over: 0.55 });
  }
}

export function paco(k, { footprint }) {
  medievalPalace(k);
  laterRange(k, SOUTH_WING);
  const west = footprint.partsOf(/Antigo Paço/)[1];
  if (west) laterRange(k, offset(west.pts, COVERS_CITY_COPY));
  tiledRoofs(k);
}
