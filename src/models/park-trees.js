import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAT } from './kit.js';

const TAU = Math.PI * 2;
const BARK = 0x5d554d;
const EVERGREEN = { mat: MAT.smooth };

export const SPECIES = {
  lime: { greens: [0x456f33, 0x3d652e, 0x4c7737], bole: 0.24, belly: 1.02, lumps: 0.17, detail: 3 },
  globe: { greens: [0x5b8a34, 0x558332], bole: 0.2, belly: 1, lumps: 0.09, detail: 3 },
  chestnut: { greens: [0x35582c, 0x3a5f2f], bole: 0.2, belly: 1.05, lumps: 0.2, detail: 3 },
  magnolia: { greens: [0x35543a, 0x3a5a3a], bole: 0.16, belly: 1.05, lumps: 0.15, detail: 3, evergreen: true },
  plum: { greens: [0x5a2b35, 0x642f35], bole: 0.26, belly: 0.95, lumps: 0.18, detail: 2, evergreen: true },
  young: { greens: [0x4f7a36], bole: 0.38, belly: 1.1, lumps: 0.14, detail: 2 },
};

const HEADROOM = 2.7;
const crownFoot = ({ h, kind }) => Math.max(HEADROOM, h * SPECIES[kind].bole);

export function crownShape(tree) {
  const { x, z, h, r, kind } = tree;
  const { belly, lumps } = SPECIES[kind];
  const foot = crownFoot(tree);
  const seed = x * 12.9898 + z * 78.233;
  const height = (h - foot) / 2;
  return {
    centre: [x, foot + height * 0.98, z],
    reach([dx, dy, dz]) {
      const wave = Math.sin(dx * 5.1 + seed) * Math.sin(dy * 4.7 + seed * 1.3) * Math.sin(dz * 5.3 + seed * 0.7)
        + 0.5 * Math.sin(dx * 9.7 + seed * 2.1) * Math.sin(dz * 9.1 - seed + dy * 8.3);
      const swell = 1 + lumps * wave;
      const skirt = dy < 0 ? 1 - 0.28 * dy * dy : 1 - 0.06 * dy;
      return [dx * r * belly * swell * skirt, dy * height * swell, dz * r * belly * swell * skirt];
    },
  };
}

function crown(k, tree, y) {
  const { greens, detail, evergreen } = SPECIES[tree.kind];
  const { centre: [cx, cy, cz], reach } = crownShape(tree);
  const ball = new THREE.IcosahedronGeometry(1, detail - 1);
  ball.deleteAttribute('uv');
  ball.deleteAttribute('normal');
  const geometry = mergeVertices(ball, 1e-3);
  ball.dispose();
  const at = geometry.attributes.position;
  const lights = [];
  for (let i = 0; i < at.count; i++) {
    const direction = [at.getX(i), at.getY(i), at.getZ(i)];
    const point = reach(direction);
    at.setXYZ(i, ...point);
    const out = Math.hypot(...point) / Math.hypot(tree.r, 0.001);
    lights.push((0.66 + 0.2 * (direction[1] + 1)) * (0.7 + 0.3 * Math.min(1.25, out)));
  }
  geometry.computeVertexNormals();
  const shades = Array.from(geometry.index.array, (i) => lights[i]);
  const color = greens[Math.floor(k.rnd() * greens.length)];
  k.add(geometry, color, { x: cx, y: y + cy, z: cz, shades, jit: 0.06, ...(evergreen ? EVERGREEN : { mat: MAT.crown }) });
}

function trunk(k, tree, y) {
  const { x, z, h, r } = tree;
  const foot = crownFoot(tree);
  k.cyl(h * 0.014, h * 0.024, foot + 0.5, 6, BARK, x, y - 0.1, z, { mat: MAT.smooth, open: true });
  const turn = k.rnd() * TAU;
  for (const lean of [0, 2.2, 4.1]) {
    const [dx, dz] = [Math.cos(turn + lean) * r * 0.42, Math.sin(turn + lean) * r * 0.42];
    k.segment([x, y + foot * 0.9, z], [x + dx, y + foot + h * 0.16, z + dz], h * 0.012, h * 0.012, BARK, { mat: MAT.smooth });
  }
}

function cedar(k, { x, z, h, r }, y) {
  k.cyl(0.08, 0.26, h * 0.9, 6, BARK, x, y, z, { mat: MAT.smooth, open: true });
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const share = i / (tiers - 1);
    const reach = r * (1 - share * 0.86) * (0.9 + k.rnd() * 0.2);
    k.lathe([[reach * 0.3, -0.35], [reach, -0.1], [reach * 0.62, 0.28], [0, 0.95]], 9, 0x54706a, x + (k.rnd() - 0.5) * 0.3, y + h * (0.14 + share * 0.8), z + (k.rnd() - 0.5) * 0.3, { ry: k.rnd() * 3, jit: 0.09, flat: true, ...EVERGREEN });
  }
}

function palm(k, { x, z, h, r }, y) {
  k.cyl(0.15, 0.19, h, 6, 0x6b5a45, x, y, z, { mat: MAT.smooth, open: true });
  const fronds = 11;
  for (let i = 0; i < fronds; i++) {
    const angle = (i / fronds) * TAU + k.rnd() * 0.3;
    const lift = i % 2 ? 0.75 : 0.25;
    const point = (out, up) => [x + Math.cos(angle) * r * out, y + h + up, z + Math.sin(angle) * r * out];
    k.segment(point(0, 0), point(0.6, lift), 0.34, 0.05, 0x5c7a3c, EVERGREEN);
    k.segment(point(0.6, lift), point(1.05, lift - 0.7), 0.24, 0.05, 0x567337, EVERGREEN);
  }
}

export function plantTree(k, tree, y) {
  if (tree.kind === 'cedar') return cedar(k, tree, y);
  if (tree.kind === 'palm') return palm(k, tree, y);
  trunk(k, tree, y);
  return crown(k, tree, y);
}

export function plantShrub(k, [x, z, r], y, color = 0x466a34) {
  k.ico(r, 2, color, x, y + r * 0.42, z, { jitter: 0.07, sy: 0.72, soft: true, ...EVERGREEN });
}
