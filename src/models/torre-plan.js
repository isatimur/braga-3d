import * as THREE from 'three';
import { mulberry32 } from './kit.js';
import { courseStones } from './stonework.js';

export const WARM = new THREE.Color(0xa38a68);
export const WARM_STEP = 0.15;

export const BODY = { half: 4.79, y0: 1.35, y1: 24.55 };
export const CROWN = { corbelFoot: 22.5, corbelTop: 23.5, top: 24.55, out: 0.52, corner: 2.3 };
export const STAIR = { out: 1.25, foot: 0.85, bend: 4.3, landing: 3.1, turn: -4.7, high: -1.9, door: 5.45, end: 0 };
export const COURSES = [
  { size: 10.37, y: -0.6, h: 0.95 },
  { size: 10.06, y: 0.35, h: 0.48 },
  { size: 9.9, y: 0.83, h: 0.52 },
];

export const FACES = {
  south: {
    turn: -Math.PI / 2, color: 0xa3a097, warmth: 0.3, marks: 163, merlons: [-2.85, -1.5, 0, 1.6, 3.05],
    openings: [{ kind: 'slit', u: -0.35, y: 16.1, w: 0.18, h: 1.59 }, { kind: 'slit', u: -0.05, y: 11.6, w: 0.17, h: 1.58 }, { kind: 'pair', u: -0.33, y: 20, w: 0.5, h: 1.41, post: 0.33 }],
  },
  east: {
    turn: 0, color: 0xa1998b, warmth: 1, marks: 104, merlons: [-2.75, -1.35, 0.05, 1.3, 2.85],
    openings: [{ kind: 'pair', u: -0.08, y: 20.5, w: 0.52, h: 1.51, post: 0.33 }, { kind: 'door', u: -1.08, y: 5.45, w: 0.86, h: 1.55 }, { kind: 'arms', u: -1.08, y: 7.75, w: 0.7, h: 0.88 }],
  },
  north: {
    turn: Math.PI / 2, color: 0xa0a09b, warmth: 0.1, marks: 95, merlons: [-2.8, -1.4, 0.05, 1.5, 2.85],
    openings: [{ kind: 'wide', u: -0.53, y: 20.1, w: 1.4, h: 1.63 }],
  },
  west: {
    turn: Math.PI, color: 0xa19d92, warmth: 0.25, marks: 171, merlons: [-3.1, -1.9, -0.6, 0.7, 2, 3.1],
    openings: [{ kind: 'slit', u: 0.13, y: 6.4, w: 0.17, h: 1.14 }, { kind: 'wide', u: 0.2, y: 20.2, w: 1.3, h: 1.5 }],
  },
};

export const VARA = { u: 2.3, y: 4.98, length: 1.1 };

const ease = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const bell = (x, centre, width) => Math.exp(-(((x - centre) / width) ** 2));

export function weathering(name, u, y) {
  const seed = name.length * 1.7 + name.charCodeAt(0);
  const drip = ease(0.15, 0.85, 0.5 * Math.sin(u * 2.1 + seed) + 0.35 * Math.sin(u * 5.3 + seed * 2) + 0.25 * Math.sin(u * 11.7 + seed * 3));
  const underCrown = 0.58 * ease(8, 22, y) * drip;
  const damp = 0.2 * (1 - ease(1, 4, y));
  const blackStain = name === 'east' ? 0.42 * bell(u, 0, 0.32) * ease(7.5, 9.5, y) * (1 - ease(17, 18.6, y)) : 0;
  const washed = name === 'south' ? 0.2 * bell(u, -0.12, 0.28) * ease(4, 7, y) * (1 - ease(18, 20, y)) : 0;
  const warm = FACES[name].warmth * ease(8, 15, y) * (0.65 + 0.35 * Math.sin(u * 1.3 + y * 0.4));
  return { shade: 1 - underCrown - damp - blackStain + washed, warm };
}

const MARGIN = { slit: 0.1, pair: 0.34, wide: 0.42, door: 0.28, arms: 0.04 };

export function holeOf({ kind, u, y, w, h, post = 0 }) {
  const margin = MARGIN[kind];
  return { u, half: (kind === 'pair' ? w + post / 2 : w / 2) + margin, y0: y - margin, y1: y + h + margin };
}

export function stonesOf(name) {
  return courseStones({
    from: -BODY.half,
    to: BODY.half,
    y0: BODY.y0,
    y1: BODY.y1,
    courses: 54,
    holes: FACES[name].openings.map(holeOf),
    rnd: mulberry32(name.charCodeAt(0) * 97),
  });
}
