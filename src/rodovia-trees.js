import { createBuilder, randomFrom } from './rodovia-geometry.js';

export const SPECIES = ['poplar', 'broad', 'willow', 'bush'];

const TAU = Math.PI * 2;
const GOLDEN = 2.39996;
const BARK = [1, 1, 1];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const PLANS = {
  poplar: { top: 18.6, girth: 0.25, first: 0.12, boughs: 26, crown: [0, 10.4, 0], radii: [2, 9, 2] },
  broad: { top: 9.2, girth: 0.3, first: 0.27, boughs: 15, crown: [0, 7.4, 0], radii: [4.4, 4.2, 4.4] },
  willow: { top: 7.6, girth: 0.36, first: 0.3, boughs: 17, crown: [0, 5.4, 0], radii: [5, 3.8, 5] },
  bush: { top: 0.9, girth: 0.04, first: 0.05, boughs: 9, crown: [0, 0.8, 0], radii: [1.1, 0.9, 1.1] },
};

function boughEnd(kind, plan, start, k, angle, random) {
  const out = [Math.cos(angle), 0, Math.sin(angle)];
  if (kind === 'poplar') {
    const reach = 1.75 * Math.sin(Math.PI * Math.min(1, 0.16 + k * 0.92)) * random.between(0.75, 1.15) + 0.2;
    return add(add(start, out, reach), [0, 1, 0], random.between(2.2, 3.4));
  }
  if (kind === 'willow') return add(add(start, out, random.between(2.6, 4.6)), [0, 1, 0], random.between(0.6, 2.1));
  if (kind === 'bush') return add(add(start, out, random.between(0.45, 1)), [0, 1, 0], random.between(0.2, 0.9));
  const reach = random.between(2.4, 3.9) * (1.12 - 0.55 * k);
  return add(add(start, out, reach), [0, 1, 0], random.between(0.9, 2.4) + k * 0.9);
}

export function growTree(kind, seed) {
  const plan = PLANS[kind];
  const random = randomFrom(seed);
  const lean = [random.between(-0.4, 0.4), 0, random.between(-0.4, 0.4)];
  const spine = (k) => [lean[0] * k * k, plan.top * k, lean[2] * k * k];
  const limbs = [], twigs = [], strands = [];
  if (kind !== 'bush') {
    limbs.push([[0, -0.4, 0], spine(0.03), plan.girth * 1.6, plan.girth * 1.12, 8]);
    for (let i = 0; i < 6; i++) {
      const a = 0.03 + (i * 0.97) / 6, b = 0.03 + ((i + 1) * 0.97) / 6;
      limbs.push([spine(a), spine(b), plan.girth * (1.12 - a), plan.girth * (1.12 - b), 7]);
    }
  }
  for (let i = 0; i < plan.boughs; i++) {
    const k = plan.first + (0.97 - plan.first) * ((i + random.between(0.1, 0.9)) / plan.boughs);
    const start = spine(k);
    const angle = i * GOLDEN + random.between(-0.35, 0.35);
    const end = boughEnd(kind, plan, start, k, angle, random);
    const elbow = add(mix(start, end, 0.55), [0, 1, 0], kind === 'willow' ? 0.5 : -0.18);
    const thick = plan.girth * 0.42 * (1.15 - k);
    limbs.push([start, elbow, thick, thick * 0.6, 5], [elbow, end, thick * 0.6, 0.015, 4]);
    twigs.push([elbow, end]);
    const shoots = kind === 'poplar' ? 2 : kind === 'bush' ? 2 : 4;
    for (let j = 0; j < shoots; j++) {
      const from = mix(elbow, end, random.between(0.05, 0.8));
      const turn = angle + (j % 2 ? 1 : -1) * random.between(0.5, 1.25);
      const length = kind === 'poplar' ? random.between(0.5, 0.9) : kind === 'bush' ? 0.3 : random.between(0.8, 1.7);
      const tip = add(from, [Math.cos(turn) * length, length * (kind === 'poplar' ? 1.5 : random.between(0.05, 0.75)), Math.sin(turn) * length]);
      if (kind !== 'bush') limbs.push([from, tip, thick * 0.3, 0.01, 3]);
      twigs.push([from, tip]);
    }
  }
  if (kind === 'willow') {
    for (const [from, to] of twigs) {
      for (let j = 0; j < 2; j++) {
        const top = mix(from, to, random.between(0.25, 1));
        const rim = Math.hypot(top[0], top[2]) / 5;
        const length = Math.min(top[1] - 0.7, random.between(1.4, 3.2) + rim * 2.4);
        if (length > 0.8) strands.push([top, add(top, [random.between(-0.2, 0.2), -length, random.between(-0.2, 0.2)])]);
      }
    }
  }
  return { kind, plan, limbs, twigs, strands };
}

function wood(tree) {
  const b = createBuilder();
  for (const [from, to, r0, r1, sides] of tree.limbs) b.limb(from, to, r0, r1, sides, BARK);
  return b;
}

function leafCard(b, tree, centre, u, v, tone) {
  const { crown, radii } = tree.plan;
  const rel = [0, 1, 2].map((k) => (centre[k] - crown[k]) / radii[k]);
  const depth = Math.min(1, Math.hypot(...rel));
  const normal = unit([rel[0], rel[1] * 0.8 + 0.45, rel[2]]);
  const light = (0.45 + 0.5 * depth + 0.14 * rel[1]) * tone;
  const first = b.count;
  const corners = [add(add(centre, u, -1), v, -1), add(add(centre, u), v, -1), add(add(centre, u), v), add(add(centre, u, -1), v)];
  const [u0, u1] = tree.kind === 'willow' ? [0.55, 0.95] : [0.005, 0.495];
  corners.forEach((p, i) => b.vertex(p, normal, [light, first / 4, 1], [[u0, 1], [u1, 1], [u1, 0], [u0, 0]][i]));
  b.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

export function leafPlaces(tree, seed, share = 1) {
  const random = randomFrom(seed + 77);
  const places = [];
  const half = { poplar: 0.46, broad: 0.52, willow: 0.42, bush: 0.3 }[tree.kind] / share ** 0.42;
  const each = { poplar: 9, broad: 9, willow: 3, bush: 7 }[tree.kind];
  for (const [from, to] of tree.twigs) {
    for (let i = 0; i < each; i++) {
      if (random() > share) continue;
      const at = mix(from, to, 0.2 + (0.85 * (i + random())) / each);
      const centre = add(at, random.direction(), random.between(0.05, 0.42));
      const facing = random.direction();
      const side = unit(cross(facing, Math.abs(facing[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const up = cross(side, facing);
      const roll = random.between(0, TAU), size = half * random.between(0.72, 1.25);
      const u = add([0, 0, 0], add(side.map((n) => n * Math.cos(roll)), up, Math.sin(roll)), size);
      const v = add([0, 0, 0], add(side.map((n) => -n * Math.sin(roll)), up, Math.cos(roll)), size);
      places.push({ centre, u, v, tone: random.between(0.8, 1.18) });
    }
  }
  for (const [top, foot] of tree.strands) {
    const length = top[1] - foot[1], count = Math.max(1, Math.round(length / 0.85));
    for (let i = 0; i < count; i++) {
      if (random() > Math.sqrt(share)) continue;
      const angle = random.between(0, TAU), wide = random.between(0.2, 0.34) / Math.sqrt(share);
      places.push({
        centre: mix(top, foot, (i + 0.5) / count),
        u: [Math.cos(angle) * wide, 0, Math.sin(angle) * wide],
        v: [0, (length / count) * 0.62, 0],
        tone: random.between(0.82, 1.15),
      });
    }
  }
  return places;
}

function leaves(tree, seed, share) {
  const b = createBuilder();
  for (const { centre, u, v, tone } of leafPlaces(tree, seed, share)) leafCard(b, tree, centre, u, v, tone);
  return b;
}

export function treeModel(kind, seed, { lite = false } = {}) {
  const tree = growTree(kind, seed);
  return { wood: wood(tree), near: leaves(tree, seed, lite ? 0.55 : 1), far: leaves(tree, seed, lite ? 0.12 : 0.2) };
}
