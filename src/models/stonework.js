import * as THREE from 'three';
import { MAT } from './kit.js';

export const DETAIL = { mat: MAT.smooth, jit: 0 };
const MASONRY = { mat: MAT.ashlar };
const JOINT = 0.007;
const CHAMFER = 0.022;
const NARROWEST_PIECE = 0.08;
const NARROWEST_STONE = 0.35;

export function addTriangles(kit, positions, color, { shades, ...options } = {}) {
  if (!positions.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  kit.add(geometry, color, { ...DETAIL, flat: true, shades, ...options });
}

export function pushStone({ positions, shades }, { u, y, w, h }, shade, { proud, chamfer = CHAMFER }) {
  const [x0, x1, y0, y1] = [u - w / 2 + JOINT, u + w / 2 - JOINT, y + JOINT, y + h - JOINT];
  const cut = Math.min(chamfer, (x1 - x0) * 0.3);
  const back = [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]];
  const front = [[x0 + cut, y0 + cut], [x1 - cut, y0 + cut], [x1 - cut, y1 - cut], [x0 + cut, y1 - cut]].map(([a, b]) => [a, b, proud]);
  const quad = (a, b, c, d, light) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) shades.push(shade * light);
  };
  quad(...front, 1);
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    quad(back[i], back[next], front[next], front[i], 0.82);
  }
}

function clippedBy(holes, stone) {
  let pieces = [stone];
  for (const { u, half, y0, y1 } of holes) {
    if (stone.y >= y1 || stone.y + stone.h <= y0) continue;
    pieces = pieces.flatMap((piece) => {
      const [left, right] = [piece.u - piece.w / 2, piece.u + piece.w / 2];
      if (left >= u + half || right <= u - half) return [piece];
      return [[left, u - half], [u + half, right]]
        .filter(([from, to]) => to - from > NARROWEST_PIECE)
        .map(([from, to]) => ({ ...piece, u: (from + to) / 2, w: to - from }));
    });
  }
  return pieces;
}

export function courseStones({ from: left, to: right, y0, y1, courses, holes = [], rnd, wide = [0.42, 0.88] }) {
  const stones = [];
  const h = (y1 - y0) / courses;
  for (let course = 0; course < courses; course++) {
    const y = y0 + course * h;
    for (let from = left; from < right - 0.01;) {
      const width = wide[0] + rnd() * (wide[1] - wide[0]);
      const to = right - from - width < NARROWEST_STONE ? right : from + width;
      stones.push(...clippedBy(holes, { u: (from + to) / 2, y, w: to - from, h, tone: rnd() }));
      from = to;
    }
  }
  return stones;
}

export function strokeInto(positions, [ax, ay], [bx, by], width, z) {
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const [nx, ny] = [(-(by - ay) / length) * (width / 2), ((bx - ax) / length) * (width / 2)];
  positions.push(ax + nx, ay + ny, z, ax - nx, ay - ny, z, bx - nx, by - ny, z, ax + nx, ay + ny, z, bx - nx, by - ny, z, bx + nx, by + ny, z);
}

export function merlon(kit, u, y, z, { w, h, d, color }) {
  kit.push({ x: u, y, z });
  kit.box(w, h * 0.6, d, color, 0, -0.05, 0, MASONRY);
  kit.frustum(w, d, 0.04, d * 0.5, h * 0.4 + 0.05, color, 0, h * 0.6 - 0.05, 0, { noBottom: true });
  kit.pop();
}

const LEAD = 0x6f7a74;
const LEAD_STEP = 0.17;
const LEAD_RISE = 1.5;

export function leadPanes(kit, { w, h }) {
  for (let shift = -w / 2 - h / LEAD_RISE; shift < w / 2 + h / LEAD_RISE; shift += LEAD_STEP) {
    for (const lean of [1, -1]) {
      const at = (y) => shift + (lean * y) / LEAD_RISE;
      const within = (y) => Math.max(0, Math.min(h, y));
      const enter = within((lean > 0 ? -w / 2 - shift : shift - w / 2) * LEAD_RISE);
      const leave = within((lean > 0 ? w / 2 - shift : shift + w / 2) * LEAD_RISE);
      if (leave - enter > 0.05) kit.segment([at(enter), enter, 0], [at(leave), leave, 0], 0.012, 0.012, LEAD, DETAIL);
    }
  }
}

export const SHIELD = new THREE.Shape([[-0.5, 0.5], [0.5, 0.5], [0.5, -0.1], [0.28, -0.42], [0, -0.55], [-0.28, -0.42], [-0.5, -0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
