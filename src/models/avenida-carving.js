import * as THREE from 'three';
import { MAT, mulberry32 } from './kit.js';
import { SPECIES, crownShape } from './park-trees.js';
import { DETAIL, addTriangles, strokeInto } from './stonework.js';
import { letterStrokes } from './idolo-rock.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const ZINC = 0xb9bcbc;
const CUT = 0x4b423c;

const TUFTS = 52;

function roundNormals(geometry) {
  const { position, normal } = geometry.attributes;
  const out = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    out.fromBufferAttribute(position, i).normalize();
    normal.setXYZ(i, out.x, out.y, out.z);
  }
}

function crown(kit, { tree, y }) {
  const { greens, evergreen } = SPECIES[tree.kind];
  const { centre: [cx, cy, cz], reach } = crownShape(tree);
  const rnd = mulberry32(Math.abs(Math.round(tree.x * 31 + tree.z * 17)) + 1);
  const size = Math.min(tree.r, tree.h * 0.4) * 0.27;
  for (let i = 0; i < TUFTS; i++) {
    const up = 1 - ((i + 0.5) / TUFTS) * 1.7;
    const flat = Math.sqrt(Math.max(0, 1 - up * up));
    const turn = i * GOLDEN + rnd() * 0.5;
    const [px, py, pz] = reach([Math.cos(turn) * flat, up, Math.sin(turn) * flat]);
    const r = size * (0.7 + rnd() * 0.6);
    const geometry = new THREE.IcosahedronGeometry(r, 0);
    roundNormals(geometry);
    const shades = Array.from(geometry.attributes.position.array).filter((_, n) => n % 3 === 1).map((h) => (0.78 + 0.16 * (up + 1)) * (0.9 + (h / r) * 0.16));
    kit.add(geometry, greens[i % greens.length], {
      x: cx + px * 0.93, y: y + cy + py * 0.93, z: cz + pz * 0.93, rx: rnd() * TAU, ry: rnd() * TAU, sy: 0.72, shades, jit: 0.05, mat: evergreen ? MAT.smooth : MAT.crown,
    });
  }
}

function eaveLace(kit, { width, y, z }) {
  const teeth = 14;
  const hanging = [];
  const standing = [];
  for (let i = 0; i < teeth; i++) {
    const from = (i / teeth - 0.5) * width;
    const step = width / teeth;
    const mid = from + step / 2;
    for (const [heap, base, way] of [[hanging, y + 0.02, -1], [standing, y + 0.18, 1]]) {
      const curl = [[from, 0], [from + step * 0.22, 0.13], [mid, 0.24], [from + step * 0.78, 0.13], [from + step, 0]];
      curl.slice(1).forEach(([x, rise], n) => strokeInto(heap, [curl[n][0], base + way * curl[n][1]], [x, base + way * rise], 0.026, z + 0.012));
      strokeInto(heap, [mid, base], [mid, base + way * 0.3], 0.022, z + 0.012);
    }
  }
  for (const heap of [hanging, standing]) {
    addTriangles(kit, heap, ZINC);
    addTriangles(kit, backOf(heap), ZINC);
  }
}

function backOf(positions) {
  const turned = [];
  for (let i = 0; i < positions.length; i += 9) turned.push(...positions.slice(i, i + 3), ...positions.slice(i + 6, i + 9), ...positions.slice(i + 3, i + 6));
  return turned;
}

const DISC_TEXT = 'A SS JOAO PAULO II NA SUA VISITA A ESTA CIDADE MAIO 82 ';
const DISC_LETTER = 0.066;
const DISC_CROSS = [[[0, -0.24], [0, 0.2]], [[-0.2, 0.06], [0.2, 0.06]]];
const DISC_SHIELD = [[-0.2, 0.2], [0.2, 0.2], [0.2, -0.08], [0, -0.25], [-0.2, -0.08], [-0.2, 0.2]];

function papalDisc(kit, { r }) {
  const positions = [];
  const line = r - 0.13;
  [...DISC_TEXT].forEach((text, i) => {
    const angle = Math.PI * 1.25 - (i / DISC_TEXT.length) * TAU;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const around = ([u, v]) => [c * (line + v) + s * (u - DISC_LETTER * 0.4), s * (line + v) - c * (u - DISC_LETTER * 0.4)];
    for (const [from, to] of letterStrokes({ text, u: 0, v: 0, lean: 0, size: DISC_LETTER })) strokeInto(positions, around(from), around(to), 0.012, 0.004);
  });
  for (const [from, to] of DISC_CROSS) strokeInto(positions, from, to, 0.03, 0.004);
  DISC_SHIELD.slice(1).forEach((to, i) => strokeInto(positions, DISC_SHIELD[i], to, 0.022, 0.004));
  for (const [from, to] of letterStrokes({ text: 'M', u: 0.045, v: -0.11, lean: 0, size: 0.12 })) strokeInto(positions, from, to, 0.02, 0.005);
  kit.push({ rx: -Math.PI / 2 });
  addTriangles(kit, positions, CUT);
  kit.pop();
}

function lawnFlowers(kit, { at: [x, z], r, y, color }) {
  const rnd = mulberry32(Math.abs(Math.round(x * 13 + z * 7)));
  for (let i = 0; i < 90; i++) {
    const [turn, reach] = [i * GOLDEN, Math.sqrt((i + 0.5) / 90) * r];
    kit.cone(0.1 + rnd() * 0.05, 0.16, 5, new THREE.Color(color).multiplyScalar(0.8 + rnd() * 0.6).getHex(), x + Math.cos(turn) * reach, y + rnd() * 0.06, z + Math.sin(turn) * reach, { ...DETAIL, rx: (rnd() - 0.5) * 0.9 });
  }
}

export const carvers = { crown, eaveLace, papalDisc, lawnFlowers };
