import * as THREE from 'three';
import { MAT, PROFILES } from './kit.js';
import { lowerStation, stationBell } from './bomjesus-stations.js';
import { cartouche, segPediment } from './parts.js';

const STONE = 'graniteGrey';
const PALE = 'graniteLight';
const TAU = Math.PI * 2;
const SMOOTH = { mat: MAT.smooth, jit: 0.05 };
const WET = 0x7d766a;

const oval = (kit, color, x, y, z, [rx, ry, rz], seg = 10) =>
  kit.add(new THREE.SphereGeometry(1, seg, Math.max(6, seg - 3)).scale(rx, ry, rz), color, { ...SMOOTH, x, y, z });

function tube(kit, points, radius, color, { steps = 24, sides = 6, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
  kit.add(new THREE.TubeGeometry(curve, steps, radius, sides, closed), color, SMOOTH);
}

function scroll(kit, x, y, z, size, turn) {
  const points = Array.from({ length: 13 }, (_, i) => {
    const angle = (i / 12) * TAU * 1.4;
    const r = size * (1 - i / 15);
    return [x + turn * Math.cos(angle) * r, y + Math.sin(angle) * r, z + i * 0.006];
  });
  tube(kit, points, size * 0.2, STONE, { steps: 26, sides: 5 });
}

function garland(kit, side) {
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    oval(kit, STONE, side * (0.72 + Math.sin(t * Math.PI) * 0.12), 0.62 - t * 1.15, 0.05, [0.075, 0.06, 0.06], 6);
  }
}

const eagle = (kit, side) => {
  oval(kit, STONE, 0, 0, 0.06, [0.09, 0.15, 0.09]);
  oval(kit, STONE, -side * 0.05, 0.17, 0.09, [0.05, 0.055, 0.06], 7);
  kit.cone(0.025, 0.07, 5, STONE, -side * 0.12, 0.14, 0.1, { ...SMOOTH, rz: side * 1.7 });
  for (const wing of [-1, 1]) oval(kit, STONE, wing * 0.13, 0.03, 0.02, [0.09, 0.17, 0.035], 7);
};

const bull = (kit) => {
  oval(kit, STONE, 0, 0, 0.07, [0.1, 0.15, 0.1]);
  oval(kit, STONE, 0, -0.12, 0.13, [0.07, 0.06, 0.06], 7);
  for (const side of [-1, 1]) tube(kit, [[side * 0.07, 0.1, 0.07], [side * 0.17, 0.13, 0.08], [side * 0.19, 0.24, 0.1]], 0.022, STONE, { steps: 6, sides: 5 });
};

const dog = (kit) => {
  oval(kit, STONE, 0, 0, 0.07, [0.09, 0.11, 0.1]);
  oval(kit, STONE, 0, -0.05, 0.17, [0.05, 0.045, 0.08], 7);
  for (const side of [-1, 1]) oval(kit, STONE, side * 0.1, 0, 0.05, [0.03, 0.1, 0.05], 6);
};

const monkey = (kit, side) => {
  oval(kit, STONE, 0, -0.08, 0.05, [0.09, 0.14, 0.08]);
  oval(kit, STONE, 0, 0.12, 0.08, [0.075, 0.08, 0.07], 8);
  oval(kit, STONE, -side * 0.1, 0.06, 0.13, [0.05, 0.05, 0.05], 7);
  for (const ear of [-1, 1]) oval(kit, STONE, ear * 0.08, 0.13, 0.05, [0.025, 0.035, 0.015], 6);
};

const spider = (kit) => {
  oval(kit, STONE, 0, -0.05, 0.06, [0.07, 0.1, 0.06], 8);
  oval(kit, STONE, 0, 0.07, 0.07, [0.045, 0.045, 0.045], 7);
  for (const side of [-1, 1]) {
    for (let leg = 0; leg < 4; leg++) {
      const reach = 0.1 - leg * 0.07;
      tube(kit, [[side * 0.03, 0.04, 0.06], [side * 0.13, reach + 0.05, 0.11], [side * 0.19, reach - 0.06, 0.03]], 0.011, STONE, { steps: 5, sides: 4 });
    }
  }
};

const BEASTS = { sight: eagle, hearing: bull, smell: dog, taste: monkey, touch: spider };

function face(kit) {
  oval(kit, WET, 0, 0, 0.06, [0.2, 0.27, 0.17], 16);
  oval(kit, STONE, 0, 0.12, 0, [0.27, 0.23, 0.17], 14);
  for (const side of [-1, 1]) {
    tube(kit, [[side * 0.05, 0.27, 0.13], [side * 0.2, 0.16, 0.13], [side * 0.24, -0.05, 0.08], [side * 0.2, -0.26, 0.05]], 0.055, STONE, { steps: 12, sides: 6 });
    oval(kit, WET, side * 0.085, 0.085, 0.2, [0.07, 0.018, 0.035], 7);
    oval(kit, 'dark', side * 0.085, 0.045, 0.21, [0.032, 0.022, 0.02], 7);
    oval(kit, WET, side * 0.11, -0.06, 0.18, [0.055, 0.05, 0.035], 7);
  }
  oval(kit, WET, 0, -0.01, 0.23, [0.03, 0.075, 0.05], 8);
  oval(kit, 'dark', 0, -0.125, 0.205, [0.05, 0.013, 0.025], 7);
  oval(kit, WET, 0, -0.16, 0.2, [0.045, 0.018, 0.03], 7);
  oval(kit, STONE, 0, -0.42, 0, [0.33, 0.18, 0.13], 12);
  oval(kit, STONE, 0, -0.27, 0.03, [0.1, 0.1, 0.09], 8);
}

function jarBearer(kit) {
  kit.lathe(PROFILES.urn, 10, WET, 0.02, -0.72, 0.3, { sr: 0.42, sh: 0.4, smooth: true });
  for (const side of [-1, 1]) tube(kit, [[side * 0.27, -0.36, 0.06], [side * 0.3, -0.55, 0.2], [side * 0.12, -0.55, 0.36]], 0.05, STONE, { steps: 9, sides: 6 });
}

function rocailleFrame(kit) {
  const ring = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * TAU) * 0.5, Math.sin((i / 16) * TAU) * 0.66 - 0.08, 0.02]);
  tube(kit, ring, 0.055, STONE, { steps: 40, sides: 6, closed: true });
  for (const side of [-1, 1]) {
    scroll(kit, side * 0.72, -0.78, 0.06, 0.2, side);
    scroll(kit, side * 0.66, 0.78, 0.06, 0.16, -side);
    tube(kit, [[side * 0.66, 0.92, 0.05], [side * 0.36, 0.98, 0.09], [0, 0.82, 0.12]], 0.05, STONE, { steps: 10, sides: 6 });
    garland(kit, side);
  }
  for (let ray = -3; ray <= 3; ray++) {
    const angle = ray * 0.32;
    kit.segment([Math.sin(angle) * 0.06, 0.9 + Math.cos(angle) * 0.06, 0.1], [Math.sin(angle) * 0.27, 0.9 + Math.cos(angle) * 0.27, 0.13], 0.07, 0.05, STONE, SMOOTH);
  }
}

function senseFountain(kit, { sense, maskAt }) {
  kit.push({ x: maskAt[0], y: maskAt[1], z: maskAt[2] });
  rocailleFrame(kit);
  face(kit);
  if (sense === 'touch') jarBearer(kit);
  for (const side of [-1, 1]) {
    kit.push({ x: side * 0.98, y: 0.42, z: 0.12, s: 1.25 });
    BEASTS[sense](kit, side);
    kit.pop();
  }
  kit.pop();
}

function serpent(kit, { height, radius }) {
  const turns = 9;
  const points = Array.from({ length: turns * 10 + 1 }, (_, i) => {
    const t = i / (turns * 10);
    const angle = t * turns * TAU;
    const r = radius * (1.18 - t * 0.28);
    return [Math.cos(angle) * r, 0.55 + t * (height - 1.35), Math.sin(angle) * r];
  });
  tube(kit, points, radius * 0.3, STONE, { steps: turns * 14, sides: 6 });
  kit.push({ y: height - 0.55 });
  oval(kit, STONE, 0, 0.12, radius * 0.95, [0.13, 0.15, 0.22], 10);
  for (const side of [-1, 1]) oval(kit, 'dark', side * 0.09, 0.19, radius * 1.15, [0.025, 0.025, 0.025], 6);
  kit.pop();
  for (let i = 0; i < 4; i++) {
    kit.push({ ry: (i / 4) * TAU + Math.PI / 4 });
    oval(kit, STONE, 0, 0.42, radius * 1.35, [0.15, 0.13, 0.24], 10);
    oval(kit, STONE, 0, 0.35, radius * 2, [0.1, 0.06, 0.22], 9);
    for (const side of [-1, 1]) oval(kit, STONE, side * 0.08, 0.54, radius * 1.5, [0.045, 0.045, 0.045], 6);
    kit.pop();
  }
}

function rockery(kit, { width, y, z }) {
  const count = Math.round(width / 0.16);
  for (let i = 0; i <= count; i++) {
    const angle = (i / count) * Math.PI;
    const r = width / 2;
    const size = 0.11 + 0.04 * Math.sin(i * 12.9);
    kit.ico(size, 0, i % 4 ? STONE : 'hedge', -Math.cos(angle) * r, y + 0.02 * Math.sin(i * 7), z + Math.sin(angle) * r * 0.6, { ...SMOOTH, jitter: 0.2 });
  }
}

function pelican(kit, { at, scale }) {
  kit.push({ x: at[0], y: at[1], z: at[2], s: scale });
  oval(kit, PALE, 0, 0.32, 0, [0.17, 0.28, 0.17], 12);
  tube(kit, [[0, 0.5, 0.02], [0, 0.72, 0.04], [0, 0.78, 0.16]], 0.065, PALE, { steps: 10, sides: 7 });
  oval(kit, PALE, 0, 0.78, 0.17, [0.075, 0.075, 0.09], 9);
  tube(kit, [[0, 0.76, 0.22], [0, 0.62, 0.27], [0, 0.48, 0.2]], 0.028, PALE, { steps: 7, sides: 5 });
  for (const side of [-1, 1]) {
    for (let feather = 0; feather < 6; feather++) {
      const lift = feather * 0.17;
      kit.push({ x: side * 0.14, y: 0.45, z: -0.05, rz: -side * (0.35 + lift) });
      oval(kit, PALE, side * 0.12, 0.2 - feather * 0.02, 0, [0.055, 0.27 - feather * 0.018, 0.03], 6);
      kit.pop();
    }
    oval(kit, PALE, side * 0.13, 0.12, 0.2, [0.06, 0.1, 0.06], 7);
  }
  oval(kit, PALE, 0, 0.12, 0.24, [0.06, 0.1, 0.06], 7);
  kit.pop();
}

function turned(kit, { profile, r, h, seg, squash, color }) {
  kit.lathe(PROFILES[profile], seg, color, 0, 0, 0, { sr: r, sh: h, sz: squash, smooth: true, mat: MAT.smooth });
}

const archedWindow = (kit, { w, h, color }) => kit.surround({ x: 0, y: 0, w, h, arch: 'round' }, 0.25, 0.2, color, 0);

const arms = (kit, { w, h, depth, color }) => cartouche(kit, w, h, depth, color, 0, 0, 0);

function portal(kit, { w, h }) {
  kit.surround({ x: 0, y: 0, w, h }, 0.3, 0.32, STONE, 0.02);
  segPediment(kit, w + 0.9, 0.38, 0.47, STONE, 0, h + 0.35, 0.2);
  kit.box(0.04, h, 0.05, 'dark', 0, 0, 0.08);
  for (let bar = -3; bar <= 3; bar++) kit.box(0.025, 1.1, 0.03, 'iron', bar * 0.15, 1.3, 0.12);
  for (const side of [-1, 1]) kit.box(w * 0.38, 0.8, 0.04, 0x26402f, side * w * 0.24, 0.25, 0.08);
}

function printsHouse(kit) {
  kit.box(11.4, 8.4, 0.12, 'plaster', 0, 0, 0.1);
  kit.box(11.6, 0.4, 0.5, STONE, 0, 4, 0.25);
  for (const side of [-1, 1]) kit.box(0.7, 8.4, 0.3, STONE, side * 5.4, 0, 0.2);
  for (const across of [-3.4, 0, 3.4]) {
    for (const [sill, h, pane] of [[0, 3.3, 'dark'], [4.6, 2.9, 'glass']]) {
      const opening = { x: across, y: sill, w: 2.2, h, arch: 'round' };
      kit.wall(2.2, h, 0.05, pane, [], across, sill, 0.14);
      kit.surround(opening, 0.4, 0.3, STONE, 0.16);
    }
  }
  kit.balustrade(10, 0.9, STONE, 0, 4.4, 0.5, { cheap: true, d: 0.2, sp: 0.45 });
}

function parterre(kit, { width, depth, side }) {
  const curl = (x, z, r, turn, color) => {
    for (const [reach, tube, hue] of [[r, 0.3, 'hedge'], [r - 0.55, 0.26, color]]) {
      kit.add(new THREE.TorusGeometry(reach, tube, 5, 18, Math.PI * 1.5).rotateX(-Math.PI / 2).rotateY(turn), hue, { x, y: 0.12, z, mat: MAT.leaf });
    }
    kit.ico(0.42, 1, color, x, 0.2, z, { mat: MAT.leaf });
  };
  const colors = ['flowerYellow', 'flowerRed', 'flowerPink'];
  const spots = [[-0.34, -0.2], [-0.34, 0.24], [-0.06, 0.26], [0.1, -0.24], [0.3, 0.2], [0.34, -0.22]];
  spots.forEach(([u, v], i) => curl(u * width * side, v * depth, 1.55, i * 1.25 * side, colors[i % 3]));
  for (const wave of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const at = (t) => [(t - 0.5) * width * 0.86 * side, 0.12, Math.sin(t * Math.PI * 2) * depth * 0.1 * wave];
      kit.segment(at(i / 12), at((i + 1) / 12), 0.4, 0.3, 'flowerYellow', { mat: MAT.leaf, ext: 0.1 });
    }
  }
  for (const [u, v] of [[-0.45, -0.4], [0.45, -0.4], [-0.45, 0.4], [0.45, 0.4]]) kit.ico(0.95, 2, 'hedge', u * width, 0.75, v * depth, { mat: MAT.leaf });
}

function glazing(kit, { w, h, arch, columns = 3 }) {
  const rows = Math.round((h / w) * columns);
  const straight = arch ? h - w / 2 : h;
  for (let i = 0; i <= columns; i++) {
    const x = (i / columns - 0.5) * (w - 0.06);
    const tall = arch ? straight + Math.sqrt(Math.max(0, (w / 2) ** 2 - x * x)) : h;
    kit.box(i % columns ? 0.07 : 0.11, tall, 0.04, 'white', x, 0, 0);
  }
  for (let i = 0; i <= rows; i++) {
    const y = (i / rows) * (h - 0.05);
    const above = y - straight;
    const wide = arch && above > 0 ? 2 * Math.sqrt(Math.max(0, (w / 2) ** 2 - above * above)) : w;
    if (wide > 0.1) kit.box(wide, 0.07, 0.04, 'white', 0, y, 0);
  }
}

function tympanum(kit, { w, h }) {
  kit.box(0.22, h * 0.72, 0.16, PALE, 0, 0.1, 0.08);
  kit.box(0.9, 0.2, 0.16, PALE, 0, h * 0.5, 0.08);
  for (const side of [-1, 1]) {
    kit.segment([side * 0.4, 0.25, 0.08], [side * w * 0.2, h * 0.52, 0.08], 0.14, 0.1, PALE, SMOOTH);
    kit.segment([side * w * 0.12, 0.2, 0.08], [side * w * 0.3, h * 0.3, 0.08], 0.12, 0.09, PALE, SMOOTH);
    for (let leaf = 0; leaf < 5; leaf++) oval(kit, PALE, side * (w * 0.24 + leaf * 0.34), 0.3 + (leaf % 2) * 0.12, 0.07, [0.2, 0.09, 0.07], 7);
    oval(kit, PALE, side * w * 0.1, h * 0.34, 0.08, [0.26, 0.26, 0.08], 9);
  }
}

function capital(kit, { w, tall, color }) {
  kit.box(w * 1.1, tall * 0.18, w * 0.7, color, 0, tall * 0.82, 0);
  for (const side of [-1, 1]) kit.cyl(tall * 0.2, tall * 0.2, w * 0.6, 9, color, side * w * 0.42, tall * 0.6, 0, { rx: Math.PI / 2, smooth: true });
  for (const x of [-0.3, 0, 0.3]) oval(kit, color, x * w, tall * 0.28, w * 0.24, [w * 0.15, tall * 0.28, w * 0.12], 7);
}

export const carvers = { lowerStation, stationBell, glazing,tympanum, capital, printsHouse, parterre, senseFountain, serpent, rockery, pelican, turned, archedWindow, arms, portal };
