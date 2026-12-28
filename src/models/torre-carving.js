import * as THREE from 'three';
import { mulberry32 } from './kit.js';
import { DETAIL, SHIELD, addTriangles, leadPanes, pushStone, strokeInto } from './stonework.js';
import { FACES, WARM, WARM_STEP, stonesOf, weathering } from './torre-plan.js';
import { SIGNS, marksOf } from './torre-marks.js';
import { letterStrokes } from './idolo-rock.js';

const TINTS = [0xffffff, 0xf4ede2, 0xe9e4da, 0xfff6e6, 0xeadcd6, 0xe2e5e4];
const CUT = 0x47413a;
const PROUD = 0.07;
const ON_THE_STONE = PROUD + 0.022;

function courses(kit, { name, from, to }) {
  const byTone = new Map();
  for (const stone of stonesOf(name)) {
    if (stone.y < from || stone.y >= to) continue;
    const { shade, warm } = weathering(name, stone.u, stone.y);
    const tint = Math.floor(stone.tone * TINTS.length);
    const heat = Math.round(warm * 4);
    const key = `${tint},${heat}`;
    if (!byTone.has(key)) {
      const color = new THREE.Color(FACES[name].color).lerp(WARM, heat * WARM_STEP).multiply(new THREE.Color(TINTS[tint]));
      byTone.set(key, { color, positions: [], shades: [] });
    }
    const grain = 0.86 + ((stone.tone * 37) % 1) * 0.24;
    pushStone(byTone.get(key), stone, shade * grain, { proud: PROUD + ((stone.tone * 53) % 1) * 0.018 });
  }
  for (const { positions, color, shades } of byTone.values()) addTriangles(kit, positions, color, { shades });
}

const STAIR_COLORS = [0x8a867c, 0x7c7a74, 0x918b7e, 0x757269];
const STAIR_COURSE = 0.42;

function stairStones(kit, { left, right, top, slope: [[u0, y0], [u1, y1]] }) {
  const rnd = mulberry32(Math.round((right - left) * 100));
  const edgeAt = (y) => (y <= y0 ? left : u0 + ((u1 - u0) * (Math.min(y, y1) - y0)) / (y1 - y0));
  const tones = STAIR_COLORS.map(() => ({ positions: [], shades: [] }));
  for (let y = 0; y < top - 0.05; y += STAIR_COURSE) {
    const h = Math.min(STAIR_COURSE, top - y);
    for (let from = edgeAt(y + h); right - from > 0.05;) {
      const wide = 0.45 + rnd() * 0.5;
      const to = right - from - wide < 0.3 ? right : from + wide;
      const damp = 0.75 + 0.25 * Math.min(1, y / 2.5);
      pushStone(tones[Math.floor(rnd() * tones.length)], { u: (from + to) / 2, y, w: to - from, h }, damp * (0.85 + rnd() * 0.25), { proud: 0.03 });
      from = to;
    }
  }
  tones.forEach(({ positions, shades }, i) => addTriangles(kit, positions, STAIR_COLORS[i], { shades }));
}

function masonMarks(kit, { name }) {
  const positions = [];
  for (const { sign, size, turn, u, y } of marksOf(name)) {
    const [c, s] = [Math.cos(turn) * size, Math.sin(turn) * size];
    const at = ([a, b]) => [u + a * c - b * s, y + a * s + b * c];
    for (const line of SIGNS[sign]) line.slice(1).forEach((to, i) => strokeInto(positions, at(line[i]), at(to), 0.013, ON_THE_STONE));
  }
  addTriangles(kit, positions, CUT);
}

function vara(kit, { length }) {
  const positions = [];
  const half = length / 2;
  strokeInto(positions, [-half, 0], [half, 0], 0.022, ON_THE_STONE);
  for (const end of [-half, half]) strokeInto(positions, [end, -0.07], [end, 0.07], 0.022, ON_THE_STONE);
  addTriangles(kit, positions, CUT);
}

function romanWord(kit, { text, size }) {
  const positions = [];
  for (const [from, to] of letterStrokes({ text, u: 0, v: 0, lean: 0, size })) strokeInto(positions, from, to, 0.014, ON_THE_STONE);
  addTriangles(kit, positions, CUT);
}

const QUINAS = [[0, 0], [-0.15, 0], [0.15, 0], [0, 0.17], [0, -0.17]];
const COINS = [[0, 0], [-0.025, 0.025], [0.025, 0.025], [-0.02, -0.025], [0.02, -0.025]];
const CASTLES = [[-0.27, 0.27], [-0.135, 0.28], [0, 0.28], [0.135, 0.28], [0.27, 0.27], [-0.27, 0.14], [0.27, 0.14], [-0.27, 0], [0.27, 0], [-0.265, -0.12], [0.265, -0.12], [-0.2, -0.22], [0.2, -0.22], [-0.1, -0.29], [0.1, -0.29]];

function royalArms(kit, { w, h }) {
  const stone = 0xa8a08f;
  const plate = (size, x, y, z) => kit.extrude(SHIELD, 0.03, stone, x, y, z, { ...DETAIL, sx: size, sy: size * 1.1 });
  plate(w * 0.92, 0, h / 2, 0.05);
  for (const [x, y] of QUINAS) {
    plate(0.115, x, h / 2 + y, 0.085);
    for (const [a, b] of COINS) kit.add(new THREE.SphereGeometry(0.01, 5, 4), CUT, { ...DETAIL, x: x + a, y: h / 2 + y + b, z: 0.105 });
  }
  for (const [x, y] of CASTLES) {
    kit.box(0.05, 0.035, 0.03, stone, x, h / 2 + y, 0.08, DETAIL);
    for (const side of [-1, 0, 1]) kit.box(0.012, 0.018, 0.03, stone, x + side * 0.018, h / 2 + y + 0.035, 0.08, DETAIL);
  }
}

export const carvers = { courses, stairStones, masonMarks, vara, romanWord, leadPanes, royalArms };
