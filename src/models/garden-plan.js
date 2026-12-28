import { mulberry32 } from './kit.js';
import { centroid, inside, offset } from './geom.js';

export const FOUNTAIN = [-0.6, -2];
export const UPPER = 1.4;
export const LOWER = 0.1;
export const WALL_Z = -29.6;
export const STEPS = { x0: 19.8, x1: 22, run: 3.2, count: 8 };
export const ARCADE = { pier: 0.8, thick: 0.62, spring: 2.2, crown: 4.4 };

const SLAB_COVERS_FROM_Z = -25;
const UNDER_THE_PATHS = 0.56;
const EAST_EDGE = { fromZ: 4, dip: 1.1 };
const STREET = { fromZ: 29.5, toX: -20.5, level: 0.7 };
export const LEVELLED = { x0: -28, x1: 22.8, z0: -69, z1: 35 };
export function gardenLevel(x, z) {
  if (z > STREET.fromZ || (z > SLAB_COVERS_FROM_Z && x < STREET.toX)) return STREET.level;
  if (z > EAST_EDGE.fromZ) return UPPER - UNDER_THE_PATHS - EAST_EDGE.dip;
  return (z > SLAB_COVERS_FROM_Z ? UPPER : LOWER) - UNDER_THE_PATHS;
}

const PARTERRE = [[-19.6, -25.4], [18.9, -25.4], [18.3, 25.9], [-16.6, 21.4]];
const AXIS_PATH = 1.3;
const DIAGONAL_PATH = 1.05;
const PLAZA = 5.7;
export const ROUND = { r: 2.7, path: 1.7, centres: { ne: [11.7, 12.2], nw: [12, -15.6], sw: [-12.4, -15.6], se: [-11.2, 10.6] } };
const CROSS_PATH = { near: 15.2, far: 17.2 };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const unit = (a) => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length];
};

function keepBeyond(points, normal, least) {
  const out = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const [dp, dq] = [dot(p, normal) - least, dot(q, normal) - least];
    if (dp >= 0) out.push(p);
    if (dp * dq < 0) out.push([p[0] + ((q[0] - p[0]) * dp) / (dp - dq), p[1] + ((q[1] - p[1]) * dp) / (dp - dq)]);
  });
  return out;
}

const sideOf = (axis, towards) => {
  const along = dot(axis, towards);
  return unit([towards[0] - axis[0] * along, towards[1] - axis[1] * along]);
};

const AXES = { north: [1, 0], south: [-1, 0], east: [0, 1], west: [0, -1] };
const NEIGHBOURS = { ne: ['east', 'north'], nw: ['north', 'west'], sw: ['west', 'south'], se: ['south', 'east'] };

function clearOfRound(points, centre) {
  const away = unit(sub(centroid(points), centre));
  return keepBeyond(points, away, dot(centre, away) + ROUND.r + ROUND.path);
}

function parterreBeds() {
  const field = PARTERRE.map((p) => sub(p, FOUNTAIN));
  const beds = [];
  for (const [corner, names] of Object.entries(NEIGHBOURS)) {
    const centre = sub(ROUND.centres[corner], FOUNTAIN);
    const diagonal = unit(centre);
    beds.push({ kind: 'round', at: ROUND.centres[corner], r: ROUND.r });
    for (const name of names) {
      const axis = AXES[name];
      const besideAxis = keepBeyond(field, sideOf(axis, diagonal), AXIS_PATH);
      const bisector = unit([axis[0] + diagonal[0], axis[1] + diagonal[1]]);
      const wedge = keepBeyond(keepBeyond(besideAxis, sideOf(diagonal, axis), DIAGONAL_PATH), bisector, PLAZA);
      const long = name === 'east' || name === 'west';
      const inner = long ? keepBeyond(wedge, [-axis[0], -axis[1]], -CROSS_PATH.near) : wedge;
      beds.push({ kind: 'wedge', name, axis, points: clearOfRound(inner, centre) });
      if (long) beds.push({ kind: 'strip', name, axis, points: clearOfRound(keepBeyond(besideAxis, axis, CROSS_PATH.far), centre) });
    }
  }
  return beds.map((bed) => (bed.points ? { ...bed, points: bed.points.map(([x, z]) => [x + FOUNTAIN[0], z + FOUNTAIN[1]]) } : bed));
}

const COURT = { x: -10.8, z: -55, reach: 8.2, path: 0.9, notch: 2.1 };

function courtyardBeds() {
  const { x, z, reach, path, notch } = COURT;
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([sx, sz]) => ({
    kind: 'court',
    points: [[path, notch], [notch, path], [reach, path], [reach, reach], [path, reach]].map(([a, b]) => [x + sx * a, z + sz * b]),
  }));
}

export const COURT_BUSH = [COURT.x, COURT.z];

const BORDERS = [
  { kind: 'border', points: [[-21.9, -29.2], [18.9, -29.2], [18.9, -27.2], [-21.9, -27.2]] },
  { kind: 'border', points: [[1.7, 26.1], [19.4, 28.4], [19.2, 27.3], [1.7, 25]] },
  { kind: 'border', points: [[-17.9, 23.6], [-2.9, 25.6], [-2.9, 24.4], [-17.9, 22.4]] },
];

export const NORTH_LAWN = [[4.6, -50.6], [18.6, -50.6], [18.6, -42.4], [4.6, -42.4]];
export const ROSE_BAYS = { path: [-17.4, -9.8, -2.2, 5.4, 13], wall: [-13.6, -4.4, 4.8, 14], r: 1.55 };

const COURT_WAVE = 4;
const WAVE_M = 6;

export const BEDS = [
  ...parterreBeds().map((bed) => ({ ...bed, y: UPPER })),
  ...BORDERS.map((bed) => ({ ...bed, y: UPPER })),
  ...courtyardBeds().map((bed) => ({ ...bed, y: LOWER })),
].map((bed, index) => {
  const middle = bed.at ?? centroid(bed.points);
  const far = Math.hypot(...sub(middle, FOUNTAIN));
  const ring = Math.min(COURT_WAVE - 1, Math.max(0, Math.floor((far - 6) / WAVE_M)));
  return { ...bed, index, middle, wave: bed.kind === 'court' ? COURT_WAVE : ring };
});
export const WAVE_COUNT = COURT_WAVE + 1;

export const SOIL = 0x54402f;
const GREEN = 0x6f7f45;
export const PALETTES = {
  spring: { white: 0xe9e8dc, pink: 0xd1719c, gold: 0xc9b04a, lilac: 0x9088b4, ochre: 0xb98a5e, orange: 0xd98a34, green: GREEN },
  summer: { white: 0xe6e0cf, pink: 0xc4476c, gold: 0xe0ae35, lilac: 0x7a3440, ochre: 0xd9862f, orange: 0xc83a2c, green: GREEN },
  autumn: { white: 0xddd5c0, pink: 0xb0506a, gold: 0xc99f3e, lilac: 0x6c4350, ochre: 0xa97b4f, orange: 0xbd6430, green: 0x7d7a45 },
  winter: { white: 0xe4e2d6, pink: 0x8d6f9e, gold: 0xd8c77a, lilac: 0x77729b, ochre: 0x6d5a45, orange: 0xd2b45e, green: 0x66744a },
};
const MIXES = [
  ['white', 'pink', 'gold'], ['lilac', 'ochre', 'white'], ['gold', 'pink', 'white'], ['green', 'gold', 'green'],
  ['white', 'ochre', 'lilac'], ['orange', 'gold', 'lilac'], ['lilac', 'white', 'gold'], ['green', 'lilac', 'gold'],
];
const KIND_MIX = { court: ['orange', 'green', 'orange'], border: ['gold', 'green', 'white'] };

export const mixOf = (bed) => KIND_MIX[bed.kind] ?? (bed.kind === 'round' ? [bed.index % 2 ? 'white' : 'pink', bed.index % 2 ? 'pink' : 'white'] : MIXES[bed.index % MIXES.length]);

const HEDGE_ROOM = 0.42;
const PATCH_SLICES = 12;

function crossing(points, across, u, along) {
  const hits = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const [up, uq] = [dot(p, across), dot(q, across)];
    if ((up - u) * (uq - u) > 0 || up === uq) return;
    const t = (u - up) / (uq - up);
    hits.push(dot([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], along));
  });
  return [Math.min(...hits), Math.max(...hits)];
}

function shares(bed, n) {
  const phase = bed.index * 1.9;
  return [0, 0.36 + 0.15 * Math.sin(n * 3.6 + phase), 0.72 + 0.13 * Math.sin(n * 4.4 + phase * 1.7 + 1), 1];
}

function patchFrame(bed) {
  const across = bed.axis ?? [1, 0];
  const along = [-across[1], across[0]];
  const soil = offset(bed.points, -HEDGE_ROOM);
  const us = soil.map((p) => dot(p, across));
  return { across, along, soil, u0: Math.min(...us), u1: Math.max(...us) };
}

export function patchesOf(bed) {
  if (bed.kind === 'round') return [{ disc: [bed.r - 0.35, 1.35] }, { disc: [1.35, 0] }];
  const { across, along, soil, u0, u1 } = patchFrame(bed);
  const point = (u, t) => [across[0] * u + along[0] * t, across[1] * u + along[1] * t];
  const cuts = Array.from({ length: PATCH_SLICES + 1 }, (_, i) => {
    const n = Math.min(0.999, Math.max(0.001, i / PATCH_SLICES));
    const u = u0 + (u1 - u0) * n;
    const [t0, t1] = crossing(soil, across, u, along);
    return shares(bed, n).map((share) => point(u, t0 + (t1 - t0) * share));
  });
  return [0, 1, 2].map((band) => ({ quads: cuts.slice(1).map((next, i) => [cuts[i][band], next[band], next[band + 1], cuts[i][band + 1]]) }));
}

const FEWEST_IN_A_ROW = 4;

export function plantsOf(bed, spacing) {
  const rnd = mulberry32(bed.index * 71 + 5);
  const plants = [];
  if (bed.kind === 'round') {
    for (let r = 0.35; r < bed.r - 0.3; r += spacing) {
      const count = Math.max(3, Math.round((r * Math.PI * 2) / spacing));
      for (let i = 0; i < count; i++) {
        const angle = ((i + rnd() * 0.5) / count) * Math.PI * 2;
        plants.push({ x: bed.at[0] + Math.cos(angle) * r, z: bed.at[1] + Math.sin(angle) * r, band: r > 1.35 ? 0 : 1 });
      }
    }
    return plants;
  }
  const { across, along, soil, u0, u1 } = patchFrame(bed);
  for (let u = u0 + spacing / 2; u < u1; u += spacing) {
    const [t0, t1] = crossing(soil, across, u, along);
    const [, first, second] = shares(bed, (u - u0) / (u1 - u0));
    const row = (t1 - t0) / Math.max(FEWEST_IN_A_ROW, Math.round((t1 - t0) / spacing));
    for (let t = t0 + row / 2; t < t1; t += row) {
      const [pu, pt] = [u + (rnd() - 0.5) * spacing * 0.6, t + (rnd() - 0.5) * row * 0.6];
      const [x, z] = [across[0] * pu + along[0] * pt, across[1] * pu + along[1] * pt];
      const share = (t - t0) / (t1 - t0);
      if (inside(soil, x, z)) plants.push({ x, z, band: share < first ? 0 : share < second ? 1 : 2 });
    }
  }
  return plants;
}

const BENCH_AT = 10.4;
const CUBE_FROM_BENCH = 1.9;

export const BENCHES = BEDS.filter(({ kind, name }) => kind === 'wedge' && name !== 'west').map(({ axis, middle }) => {
  const side = sideOf(axis, sub(middle, FOUNTAIN));
  const at = (along, out) => [FOUNTAIN[0] + axis[0] * along + side[0] * out, FOUNTAIN[1] + axis[1] * along + side[1] * out];
  return {
    at: at(BENCH_AT, AXIS_PATH + 0.18),
    along: axis,
    cubes: [-1, 1].map((end) => at(BENCH_AT + end * CUBE_FROM_BENCH, AXIS_PATH + 0.75)),
  };
});

function pulledIn([x, z], [mx, mz], metres) {
  const [dx, dz] = unit([mx - x, mz - z]);
  return [x + dx * metres, z + dz * metres];
}

export const TOPIARY = BEDS.filter(({ kind }) => kind === 'wedge' || kind === 'strip').flatMap(({ points, middle, kind }) => {
  const byDistance = [...points].sort((a, b) => Math.hypot(...sub(a, FOUNTAIN)) - Math.hypot(...sub(b, FOUNTAIN)));
  const near = { at: pulledIn(byDistance[0], middle, 1.1), shape: 'stack' };
  const second = { at: pulledIn(byDistance[1], middle, 1.1), shape: 'ball' };
  const last = { at: pulledIn(byDistance.at(-1), middle, 1.2), shape: 'drum' };
  return kind === 'wedge' ? [near, second, last] : [near, last];
});
