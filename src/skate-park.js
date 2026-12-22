import { insidePolygon } from './rodovia-core.js';

const CORNER = [-267.2, 233.6];
const ALONG = 0.223;
const ACROSS = 0.975;
export const FLOOR_M = 0.06;
const DECK_M = 1.77;
const BOWL_FLOOR_M = 0.13;
const BOWL_SLOPE_M = 2.1;
const BOWL_RISE_M = 1.63;
const RAMP_BASE_M = 0.05;
const QUARTER_TURN = 1.25;
const QUARTER_DECK_M = 0.9;
const BANK_DECK_M = 0.8;
const SLOPE_STEP_M = 0.003;

export const swapAxes = (a, b) => [ALONG * a + ACROSS * b, ACROSS * a - ALONG * b];
const AXIS_SCALE = ALONG * ALONG + ACROSS * ACROSS;
export const toPlan = (x, z) => swapAxes((x - CORNER[0]) / AXIS_SCALE, (z - CORNER[1]) / AXIS_SCALE);
export const toPark = (s, t) => {
  const [dx, dz] = swapAxes(s, t);
  return [CORNER[0] + dx, CORNER[1] + dz];
};

function roundedBowl() {
  const corners = [[2.2, 4.6, 1], [18.6, 4.6, 1], [18.6, 25, 1], [6.8, 25, 1], [6.8, 14.8, -1], [2.2, 14.8, 1]];
  return corners.flatMap(([s, t, turn], i) => {
    const [ps, pt] = corners[(i + 5) % 6], [ns, nt] = corners[(i + 1) % 6];
    const a = [Math.sign(ps - s), Math.sign(pt - t)], b = [Math.sign(ns - s), Math.sign(nt - t)];
    const r = turn > 0 ? 2.9 : 0.6;
    const middle = [s + (a[0] + b[0]) * r, t + (a[1] + b[1]) * r];
    return Array.from({ length: 8 }, (_, k) => {
      const angle = (k / 7) * (Math.PI / 2);
      return [0, 1].map((axis) => middle[axis] - b[axis] * r * Math.cos(angle) - a[axis] * r * Math.sin(angle));
    });
  });
}

export const LIP = roundedBowl();
const DECK_EDGE = [[0.6, 3], [20.35, 3], [20.35, 26.4], [5.2, 26.4], [5.2, 16.4], [0.6, 16.4]];
export const PLAY_AREA = [
  [0.9, 0.9], [66.3, 0.9], [66.3, 4.9], [62.2, 4.9], [60.5, 5.4], [58.4, 6.7], [57.2, 6.5], [56.3, 5.8], [54.8, 6], [53.2, 6.6], [51.7, 7.5],
  [50.4, 8.8], [49.5, 10.3], [49, 12], [48.8, 15.1], [47.5, 16.4], [46.8, 18.4], [46.8, 20.6], [47.2, 21.8], [45.3, 22.7], [43.9, 24.2], [43.1, 26],
  [43, 28.2], [41.4, 28.4], [39.4, 28.3], [37.2, 29], [35.4, 30.3], [33.8, 31.6], [32.4, 33.3], [30.9, 36.3], [29.5, 35.8], [27.6, 35.5], [23.8, 35.8],
  [20.2, 37.1], [17.8, 38.9], [17, 36.3], [16.2, 33.8], [16.1, 26.1], [5.5, 26.1], [5.5, 16.5], [0.9, 16.5],
];

export function nearestOnPath(points, closed, s, t) {
  let best = null, start = 0;
  const last = closed ? points.length : points.length - 1;
  for (let i = 0; i < last; i++) {
    const [as, at] = points[i], [bs, bt] = points[(i + 1) % points.length];
    const ds = bs - as, dt = bt - at, long = Math.hypot(ds, dt);
    if (long < 1e-6) continue;
    const k = Math.min(1, Math.max(0, ((s - as) * ds + (t - at) * dt) / (long * long)));
    const far = Math.hypot(s - as - ds * k, t - at - dt * k);
    if (!best || far < best.far) best = { far, s: as + ds * k, t: at + dt * k, dir: [ds / long, dt / long], at: start + long * k };
    start += long;
  }
  return best;
}

export function pointOnPath(points, closed, at) {
  let left = at;
  const last = closed ? points.length : points.length - 1;
  for (let i = 0; i < last; i++) {
    const [as, a] = points[i], [bs, b] = points[(i + 1) % points.length];
    const long = Math.hypot(bs - as, b - a);
    if (long < 1e-6) continue;
    if (left <= long) return { s: as + ((bs - as) * left) / long, t: a + ((b - a) * left) / long, dir: [(bs - as) / long, (b - a) / long] };
    left -= long;
  }
  return null;
}

const pathLength = (points, closed) => points.reduce((sum, [s, t], i) => {
  if (!closed && i === points.length - 1) return sum;
  const [ns, nt] = points[(i + 1) % points.length];
  return sum + Math.hypot(ns - s, nt - t);
}, 0);

function bowlHeight(s, t) {
  if (!insidePolygon(LIP, s, t)) return null;
  const down = nearestOnPath(LIP, true, s, t).far;
  return down >= BOWL_SLOPE_M ? BOWL_FLOOR_M : Math.max(BOWL_FLOOR_M, 0.12 + BOWL_RISE_M * (1 - down / BOWL_SLOPE_M) ** 0.9);
}
const deckHeight = (s, t) => (insidePolygon(DECK_EDGE, s, t) && !insidePolygon(LIP, s, t) ? DECK_M : null);

const quarterRise = (run, rise) => (u) => (u >= run ? rise : rise * ((1 - Math.sqrt(1 - ((u / run) * Math.sin(QUARTER_TURN)) ** 2)) / (1 - Math.cos(QUARTER_TURN))));
const bankRise = (run, rise) => (u) => Math.min(rise, (rise * u) / run);
function ramp({ s: s0, t: t0, width, run, rise, way, quarter = false }) {
  const long = run + (quarter ? QUARTER_DECK_M : BANK_DECK_M);
  const profile = (quarter ? quarterRise : bankRise)(run, rise);
  return {
    vert: quarter,
    height(s, t) {
      const u = (s - s0) * way;
      return u < 0 || u > long || Math.abs(t - t0) > width / 2 ? null : RAMP_BASE_M + profile(u);
    },
  };
}
const block = (s0, t0, long, wide, top) => ({ height: (s, t) => (Math.abs(s - s0) <= long / 2 && Math.abs(t - t0) <= wide / 2 ? RAMP_BASE_M + top : null) });

const FLOOR = { height: () => FLOOR_M };
const PIECES = [
  FLOOR,
  { height: bowlHeight, vert: true, pit: true },
  { height: deckHeight },
  ramp({ s: 23.6, t: 6.2, width: 5.6, run: 2.5, rise: 1.45, way: -1 }),
  ramp({ s: 23.6, t: 14, width: 9, run: 2.4, rise: 1.75, way: -1, quarter: true }),
  ramp({ s: 23.8, t: 22.4, width: 7, run: 2.7, rise: 1.75, way: -1 }),
  ramp({ s: 62, t: 2.8, width: 4.2, run: 2.3, rise: 1.5, way: 1, quarter: true }),
  ramp({ s: 43.5, t: 21, width: 4, run: 2.4, rise: 1, way: 1 }),
  ramp({ s: 33.4, t: 14, width: 5.2, run: 2.9, rise: 0.85, way: 1 }),
  ramp({ s: 42.6, t: 14, width: 5.2, run: 2.9, rise: 0.85, way: -1 }),
  block(38, 14, 3.4, 5.3, 0.86),
  block(38, 17, 3.4, 0.9, 1.25),
  block(54, 4, 5, 0.6, 0.42),
  block(36, 24.5, 4, 1.6, 0.3),
  block(47.5, 8.5, 4.6, 2.4, 0.22),
];

const rail = (id, points, height, closed = false) => ({ id, points, height, closed, length: pathLength(points, closed) });
export const RAILS = [
  rail('low', [[41, 4.5], [46, 4.5]], 0.45),
  rail('short', [[29, 21], [33, 21]], 0.41),
  rail('ledge', [[51.5, 4], [56.5, 4]], 0.47),
  rail('box', [[36.3, 16.75], [39.7, 16.75]], 1.3),
  rail('step', [[34, 23.75], [38, 23.75]], 0.35),
  rail('coping', LIP, 1.78, true),
  rail('quarter', [[21.2, 9.6], [21.2, 18.4]], 1.8),
  rail('end', [[64.3, 0.95], [64.3, 4.8]], 1.55),
];

export function surfaceAt(s, t) {
  let piece = FLOOR, height = FLOOR_M;
  for (const p of PIECES) {
    const h = p.height(s, t);
    if (h === null || (h <= height && !p.pit)) continue;
    piece = p;
    height = h;
  }
  const slope = (ds, dt) => {
    const ahead = piece.height(s + ds, t + dt), behind = piece.height(s - ds, t - dt);
    if (ahead === null && behind === null) return 0;
    if (ahead === null) return (height - behind) / SLOPE_STEP_M;
    if (behind === null) return (ahead - height) / SLOPE_STEP_M;
    return (ahead - behind) / (2 * SLOPE_STEP_M);
  };
  return { height, slope: [slope(SLOPE_STEP_M, 0), slope(0, SLOPE_STEP_M)], vert: !!piece.vert };
}

export const inPlayArea = (s, t) => insidePolygon(PLAY_AREA, s, t);

export function backInside(s, t) {
  const edge = nearestOnPath(PLAY_AREA, true, s, t);
  const inward = [-edge.dir[1], edge.dir[0]];
  return { s: edge.s + inward[0] * 0.05, t: edge.t + inward[1] * 0.05, dir: edge.dir, inward };
}
