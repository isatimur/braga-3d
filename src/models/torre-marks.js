import { mulberry32 } from './kit.js';
import { FACES, stonesOf } from './torre-plan.js';

const arc = (cx, cy, r, from, to, steps = 8) => Array.from({ length: steps + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
});

export const SIGNS = {
  roundA: [[[-0.45, -0.5], [-0.3, -0.42], [-0.28, 0.1], ...arc(0, 0.12, 0.28, 180, 0), [0.28, -0.42], [0.45, -0.5]], [[-0.28, -0.05], [0.28, -0.05]]],
  gothicA: [[[-0.45, -0.4], [0.05, 0.45], [0.4, -0.45]], [[-0.4, 0], [0.45, -0.1]]],
  p: [[[-0.2, -0.5], [-0.2, 0.5], ...arc(-0.1, 0.25, 0.25, 90, -90), [-0.2, 0]]],
  s: [[[0.3, 0.35], [0.05, 0.5], [-0.25, 0.3], [0, 0.02], [0.27, -0.25], [0, -0.5], [-0.3, -0.35]]],
  j: [[[-0.35, 0.45], [0.35, 0.45]], [[0.1, 0.45], [0.1, -0.3], [-0.1, -0.48], [-0.35, -0.35]]],
  crossbow: [[...arc(0, -0.05, 0.42, 0, 180), [0.42, -0.05]], [[0, -0.5], [0, 0.5]]],
  crossbowTurned: [[...arc(-0.05, 0, 0.42, -90, 90), [-0.05, -0.42]], [[-0.5, 0], [0.5, 0]]],
  key: [arc(-0.38, 0, 0.13, 0, 360), [[-0.25, 0], [0.5, 0]], [[0.3, 0], [0.3, 0.16]], [[0.44, 0], [0.44, 0.16]]],
  lily: [[[0, -0.5], [0, 0.1], [-0.12, 0.28], [0, 0.5], [0.12, 0.28], [0, 0.1]], [[0, 0], [-0.25, 0.22], [-0.42, 0.1], [-0.32, -0.04]], [[0, 0], [0.25, 0.22], [0.42, 0.1], [0.32, -0.04]]],
  figure: [arc(0, 0.34, 0.15, 0, 360), [[0, 0.18], [-0.32, -0.45], [0.32, -0.45], [0, 0.18]], [[0, -0.02], [0, -0.28]]],
  knot: [[...arc(-0.25, 0, 0.2, 45, 315), ...arc(0.25, 0, 0.2, -135, 135), [-0.11, -0.14]]],
  star: Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return [[Math.cos(a) * 0.18, Math.sin(a) * 0.18], [Math.cos(a) * 0.5, Math.sin(a) * 0.5]];
  }),
  fork: [[[0, 0.5], [0, 0]], [[-0.3, -0.45], [-0.25, 0], [0.25, 0], [0.3, -0.45]], [[0, 0], [0, -0.4]]],
  cross: [[[-0.45, 0], [0.45, 0]], [[0, -0.5], [0, 0.5]]],
  angle: [[[-0.35, 0.4], [-0.3, -0.35], [0.4, -0.3]]],
  bar: [[[0, -0.45], [0, 0.45]], [[-0.25, -0.45], [0.25, -0.45]]],
  crank: [[[-0.4, -0.4], [0, -0.4], [0, 0.35], [0.4, 0.35]]],
  arrow: [[[-0.45, -0.3], [0, 0.2], [0.45, 0]], [[0, 0.2], [0, -0.3]]],
  five: [[[0.3, 0.45], [-0.15, 0.45], [-0.2, 0.08], [0.2, 0.05], [0.22, -0.35], [-0.25, -0.42]]],
  circle: [arc(0, 0, 0.42, 0, 360, 12)],
};

const COUNTED = [
  { sign: 'roundA', size: 0.13, low: 0.2, high: 10.6, south: 13, east: 7, north: 5, west: 13 },
  { sign: 'gothicA', size: 0.13, low: 3, high: 9, south: 0, east: 0, north: 1, west: 0 },
  { sign: 'p', size: 0.13, low: 1.23, high: 11.81, south: 3, east: 5, north: 5, west: 10 },
  { sign: 's', size: 0.12, low: 1.4, high: 12, south: 3, east: 5, north: 3, west: 10 },
  { sign: 'j', size: 0.11, low: 1.4, high: 14, south: 4, east: 2, north: 1, west: 2 },
  { sign: 'crossbow', size: 0.16, low: 2.35, high: 10.86, south: 6, east: 3, north: 3, west: 3 },
  { sign: 'crossbowTurned', size: 0.16, low: 2.35, high: 10.86, south: 5, east: 3, north: 2, west: 2 },
  { sign: 'key', size: 0.16, low: 4.48, high: 11.64, south: 7, east: 4, north: 2, west: 5 },
  { sign: 'lily', size: 0.17, low: 1.48, high: 13.29, south: 3, east: 1, north: 3, west: 7 },
  { sign: 'figure', size: 0.14, low: 2.8, high: 15.97, south: 5, east: 4, north: 0, west: 6 },
  { sign: 'star', size: 0.12, low: 5, high: 12, south: 1, east: 0, north: 1, west: 1 },
  { sign: 'fork', size: 0.1, low: 6, high: 14, south: 5, east: 0, north: 1, west: 2 },
  { sign: 'circle', size: 0.12, low: 2, high: 12, south: 1, east: 0, north: 0, west: 3 },
  { sign: 'five', size: 0.11, low: 1.4, high: 12, south: 1, east: 6, north: 0, west: 2 },
  { sign: 'arrow', size: 0.13, low: 1.4, high: 10, south: 1, east: 1, north: 0, west: 2 },
];
const COMMON = [
  { sign: 'knot', size: 0.16, low: 1.4, high: 12 },
  { sign: 'cross', size: 0.11, low: 1.4, high: 13 },
  { sign: 'crank', size: 0.13, low: 1.4, high: 12 },
  { sign: 'bar', size: 0.1, low: 1.4, high: 14 },
  { sign: 'angle', size: 0.13, low: 1.4, high: 12 },
];

function wanted(name) {
  const known = COUNTED.flatMap((kind) => Array.from({ length: kind[name] }, () => kind));
  const rest = Math.max(0, FACES[name].marks - known.length);
  const common = name === 'west' ? COMMON.slice(0, 4) : COMMON;
  return [...known, ...Array.from({ length: rest }, (_, i) => common[i % common.length])];
}

const LOW_SHARE = 1.5;
const CANDIDATES = 24;
const TURNS = [0, 0, Math.PI / 2, -Math.PI / 2, 0.3, Math.PI];
const UPRIGHT = new Set(['figure', 'knot']);

export function marksOf(name) {
  const rnd = mulberry32(name.charCodeAt(1) * 131);
  const free = stonesOf(name).filter(({ w }) => w > 0.36);
  return wanted(name).map(({ sign, size, low, high }) => {
    const target = low + (high - low) * rnd() ** LOW_SHARE;
    const closest = free
      .map((stone, i) => ({ stone, i, off: Math.abs(stone.y + stone.h / 2 - target) }))
      .sort((a, b) => a.off - b.off)
      .slice(0, CANDIDATES);
    const { stone, i } = closest[Math.floor(rnd() * closest.length)];
    free.splice(i, 1);
    const turn = UPRIGHT.has(sign) ? 0 : TURNS[Math.floor(rnd() * TURNS.length)];
    return { sign, size: size * (0.95 + rnd() * 0.3), turn, u: stone.u + (rnd() - 0.5) * (stone.w - 0.3), y: stone.y + stone.h / 2 };
  });
}
