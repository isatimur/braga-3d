export const STREET = 0.6;

const FRONT = -80.5;
const SOUTH_END = 23.9;
const NORTH_END = 80.4;
const LAPA_WIDTH = 10.2;
const BAYS = 8;

export const CENTRE = (SOUTH_END + NORTH_END) / 2;
const WING = (NORTH_END - SOUTH_END - LAPA_WIDTH) / 2;

export const ARCADA = {
  front: FRONT,
  wing: WING,
  bays: BAYS,
  pitch: WING / BAYS,
  gallery: 4.4,
  arch: { w: 2.34, h: 4.6 },
  balcony: 5.45,
  cornice: 9.85,
  parapet: 10.6,
  centres: { south: SOUTH_END + WING / 2, north: NORTH_END - WING / 2 },
};

export const LAPA = {
  width: LAPA_WIDTH,
  eaves: 10.7,
  gable: 4.6,
  doors: [{ x: -3.3, w: 1.75, h: 4.5 }, { x: 0, w: 2.3, h: 4.9 }, { x: 3.3, w: 1.75, h: 4.5 }],
  windows: [{ x: -3.3, y: 7, w: 1.3, h: 2.9 }, { x: 0, y: 7, w: 1.6, h: 3.35 }, { x: 3.3, y: 7, w: 1.3, h: 2.9 }],
};

export const BELFRY = { x: CENTRE + 6.4, z: FRONT - 10.5, w: 4.8, top: 25.9 };

export const ATTIC = { from: SOUTH_END + 1.4, to: SOUTH_END + 17.4, depth: 9.5, back: 3.2, windows: 5, eaves: 13.4, ridge: 16 };

export const WHALE = { at: [17.9, -61], turn: -0.25 };
export const NOZZLE_RINGS = [{ r: 5.2, n: 40 }, { r: 3.9, n: 30 }, { r: 2.4, n: 18 }];

export const PARASOLS = {
  south: { xs: [28.4, 33.4, 38.4, 43.4], color: 0xb9a98c, r: 2.3 },
  north: { xs: [60, 63.6, 67.2, 70.8, 74.4], color: 0xe9e6dd, r: 1.7 },
};
export const TERRACE_Z = FRONT + 4.6;
export const TERRACE = [[SOUTH_END, FRONT + 0.2], [NORTH_END, FRONT + 0.2], [NORTH_END, TERRACE_Z + 3], [SOUTH_END, TERRACE_Z + 3]];

const GABLE_CURVE = [[0, 1], [0.1, 0.93], [0.22, 0.79], [0.36, 0.6], [0.5, 0.42], [0.64, 0.27], [0.78, 0.14], [0.9, 0.05], [1, 0]];

export const gableOutline = (half, rise) => {
  const right = GABLE_CURVE.map(([share, up]) => [share * half, up * rise]);
  return [...right.slice(1).reverse().map(([x, y]) => [-x, y]), ...right];
};
