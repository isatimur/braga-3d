import * as THREE from 'three';
import { MAT, PROFILES } from './kit.js';
import { GRILLE, PALE, TRIM, archCurve, archRise } from './se-parts.js';

const TAU = Math.PI * 2;
const STONE = { mat: MAT.smooth, jit: 0.05 };
const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

const blob = (kit, color, x, y, z, [rx, ry, rz], seg = 7) =>
  kit.add(new THREE.SphereGeometry(1, seg, Math.max(5, seg - 2)).scale(rx, ry, rz), color, { ...STONE, x, y, z });

function tube(kit, points, radius, color, { steps = 16, sides = 5, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
  kit.add(new THREE.TubeGeometry(curve, steps, radius, sides, closed), color, STONE);
}

function curl(kit, x, y, z, size, turn, color, { start = -Math.PI / 2, thick = 0.18, turns = 1.3 } = {}) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = start + turn * (i / 9) * TAU * turns;
    const r = size * (1 - i / 11.5);
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r, z];
  });
  tube(kit, points, size * thick, color, { steps: 16, sides: 4 });
}

function ring(kit, x, y, z, r, thick, color, seg = 12) {
  kit.add(new THREE.TorusGeometry(r, thick, 4, seg), color, { ...STONE, x, y, z });
}

function balusters(kit, { length, h, count }) {
  for (let i = 0; i < count; i++) {
    kit.lathe(PROFILES.baluster, 9, TRIM, -length / 2 + ((i + 0.5) * length) / count, 0, 0, { sr: Math.min(0.5, length / count) * 0.85, sh: h, smooth: true, mat: MAT.smooth });
  }
}

function lace(kit, { x = 0, w, h, pointed }) {
  const spring = h - archRise(w, pointed);
  const cusps = Math.round((w + 2 * archRise(w, pointed)) / 0.36);
  const outer = archCurve(x, spring, w, { pointed, steps: cusps * 2 });
  const middle = archCurve(x, spring, w, { pointed, grow: -0.2, steps: cusps * 2 });
  const inner = archCurve(x, spring, w, { pointed, grow: -0.38, steps: cusps * 2 });
  for (let i = 0; i + 2 < outer.length; i += 2) {
    const tip = [...inner[i + 1], 0];
    for (const from of [outer[i], outer[i + 2]]) kit.segment([...from, 0], [...middle[i + 1], 0], 0.08, 0.07, PALE, STONE);
    kit.segment([...outer[i + 1], 0], tip, 0.08, 0.05, PALE, STONE);
    blob(kit, PALE, ...tip, [0.075, 0.075, 0.06], 6);
  }
}

function ironCrest(kit, { w, h }) {
  const count = Math.max(2, Math.round(w / 0.5));
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * w;
    const tall = h * (i === (count - 1) / 2 ? 1 : 0.8);
    kit.box(0.035, tall, 0.035, GRILLE, x, 0, 0);
    for (const side of [-1, 1]) {
      curl(kit, x + side * 0.12, tall * 0.35, 0, 0.11, side, GRILLE, { thick: 0.16 });
      curl(kit, x + side * 0.09, tall * 0.66, 0, 0.08, -side, GRILLE, { thick: 0.18 });
    }
    blob(kit, GRILLE, x, tall, 0, [0.05, 0.08, 0.05], 6);
  }
  for (let i = 0; i <= w / 0.16; i++) kit.cone(0.035, 0.09, 4, GRILLE, -w / 2 + i * 0.16, 0, 0);
}

function gateCrest(kit, { w, h }) {
  for (const side of [-1, 1]) {
    tube(kit, [[side * 0.95, 0, 0], [side * 0.85, 0.42, 0], [side * 0.42, 0.55, 0], [side * 0.16, 0.85, 0], [0, h * 0.86, 0]], 0.065, GRILLE, { steps: 18 });
    tube(kit, [[side * 0.55, 0, 0], [side * 0.45, 0.3, 0], [0, 0.5, 0]], 0.045, GRILLE, { steps: 10 });
    ring(kit, side * w * 0.46, 0.38, 0, 0.21, 0.03, GRILLE);
    kit.box(0.04, 0.8, 0.04, GRILLE, side * w * 0.46, 0, 0);
    for (const [x, y] of [[0.98, 0.3], [0.72, 0.58], [0.34, 0.72]]) blob(kit, GRILLE, side * x, y, 0, [0.07, 0.07, 0.04], 6);
    curl(kit, side * 0.44, 1.08, 0, 0.13, side, GRILLE);
  }
  kit.box(0.05, 0.42, 0.05, GRILLE, 0, h * 0.8, 0);
  kit.box(0.26, 0.05, 0.05, GRILLE, 0, h * 0.94, 0);
  for (let i = 0; i < 16; i++) curl(kit, (i / 15 - 0.5) * (w - 0.3), -0.18, 0.05, 0.07, i % 2 ? 1 : -1, GRILLE, { thick: 0.2, turns: 0.8 });
}

function gothicPinnacle(kit, { h, w }) {
  kit.box(w * 1.25, 0.12, w * 1.25, TRIM, 0, h * 0.7, 0);
  for (let turn = 0; turn < 4; turn++) {
    kit.push({ ry: (turn * Math.PI) / 2 });
    kit.box(w * 0.3, h * 0.6, 0.06, TRIM, 0, h * 0.06, w / 2);
    kit.cone(w * 0.35, h * 0.14, 3, TRIM, 0, h * 0.62, w / 2, { sz: 0.4 });
    for (let leaf = 0; leaf < 3; leaf++) blob(kit, TRIM, 0, h * (0.76 + leaf * 0.07), w * (0.44 - leaf * 0.1), [0.09, 0.06, 0.09], 5);
    kit.pop();
  }
  blob(kit, TRIM, 0, h * 0.985, 0, [0.1, 0.12, 0.1], 6);
}

function canopy(kit, { r, h }) {
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TAU;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    kit.box(0.07, h * 0.5, 0.07, PALE, c * r, -h * 0.06, s * r);
    kit.cone(0.06, h * 0.2, 4, PALE, c * r, h * 0.44, s * r);
    blob(kit, PALE, c * r, -h * 0.08, s * r, [0.06, 0.07, 0.06], 5);
    const next = ((i + 0.5) / 6) * TAU;
    kit.push({ x: Math.cos(next) * r * 0.9, y: h * 0.2, z: Math.sin(next) * r * 0.9, ry: Math.PI / 2 - next });
    ring(kit, 0, 0, 0.03, r * 0.2, 0.025, PALE, 8);
    kit.cone(r * 0.26, h * 0.22, 3, PALE, 0, h * 0.18, 0, { sz: 0.3 });
    kit.pop();
    for (let leaf = 0; leaf < 2; leaf++) blob(kit, PALE, c * r * (0.42 - leaf * 0.16), h * (0.58 + leaf * 0.18), s * r * (0.42 - leaf * 0.16), [0.055, 0.05, 0.055], 5);
  }
}

function bars(kit, { w, h }) {
  const [across, up] = [Math.max(3, Math.round(w / 0.24)), Math.round(h / 0.26)];
  for (let i = 1; i < across; i++) kit.box(0.035, h, 0.035, 'iron', (i / across - 0.5) * w, 0, 0);
  for (let i = 1; i < up; i++) kit.box(w, 0.035, 0.035, 'iron', 0, (i / up) * h, 0.02);
}

function doorPanels(kit, { w, h }) {
  kit.box(0.05, h * 1.1, 0.1, 'dark', 0, 0, 0);
  const rows = 5;
  for (const leaf of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const size = Math.min(w * 0.17, h / rows * 0.42);
      const [x, y] = [leaf * w * 0.25, ((row + 0.5) * h) / rows + 0.1];
      kit.box(w * 0.41, (h / rows) * 0.9, 0.06, 0x5c4335, x, y - (h / rows) * 0.45, 0);
      kit.cone(size, 0.12, 4, 0x6b4e3d, x, y, 0.03, { rx: Math.PI / 2, mat: MAT.smooth });
    }
  }
}

function bellYoke(kit, { size }) {
  kit.lathe([[0.51, 0], [0.54, 0.05], [0.49, 0.1]], 16, 0x5f756e, 0, 0, 0, { sr: size, sh: size, smooth: true, mat: MAT.metal });
  kit.lathe([[0.36, 0.42], [0.385, 0.45], [0.35, 0.48]], 16, 0x5f756e, 0, 0, 0, { sr: size, sh: size, smooth: true, mat: MAT.metal });
  for (const x of [-0.18, -0.06, 0.06, 0.18]) kit.box(size * 0.035, size * 0.95, size * 0.26, 0x5a3a30, x * size, size * 1.1, 0);
  for (const side of [-1, 1]) curl(kit, side * size * 0.33, size * 1.45, size * 0.12, size * 0.14, side, 0x8d5a48);
  blob(kit, 'iron', 0, size * 0.02, 0, [size * 0.07, size * 0.11, size * 0.07], 7);
}

function dialFrame(kit, { r }) {
  ring(kit, 0, 0, 0.01, r * 0.97, 0.035, TRIM, 24);
  for (const side of [-1, 1]) {
    curl(kit, side * r * 0.95, r * 0.75, 0, 0.18, side, TRIM);
    curl(kit, side * r * 1.05, -r * 0.45, 0, 0.16, -side, TRIM);
  }
  for (let rib = -3; rib <= 3; rib++) kit.segment([rib * 0.04, r * 1.25, 0], [rib * 0.115, r * 2.05 - Math.abs(rib) * 0.05, 0.02], 0.1, 0.09, TRIM, STONE);
}

function sundial(kit, { r }) {
  const slope = -0.73;
  for (const [offset, from, to] of [[0.02, -0.68, 0.42], [0.36, -0.12, 0.52], [0.46, -0.06, 0.62], [0.56, 0, 0.66], [0.66, 0.06, 0.7]]) {
    const at = (x) => [x * r, (offset + (x - 0.1) * slope) * r, 0.01];
    const [a, b] = [at(from), at(to)];
    kit.box(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.016, 0.02, 'graniteDark', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.01, { rz: Math.atan(slope) });
  }
}

function stoneDial(kit, { r }) {
  ring(kit, 0, 0, 0.01, r * 0.62, 0.02, 'graniteDark', 24);
  numerals.forEach((text, hour) => {
    const angle = (hour / 12) * TAU;
    kit.push({ rz: -angle });
    const pitch = 0.055;
    [...text].forEach((letter, i) => {
      const x = (i - (text.length - 1) / 2) * pitch * 1.3;
      const { leans, apart } = { I: { leans: [0], apart: 0 }, V: { leans: [-0.28, 0.28], apart: r * 0.12 }, X: { leans: [-0.45, 0.45], apart: 0 } }[letter];
      for (const lean of leans) kit.box(0.018, r * 0.24, 0.02, 'graniteDark', x + Math.sin(lean) * apart, r * 0.68, 0.01, { rz: -lean });
    });
    kit.box(0.016, r * 0.4, 0.02, 'graniteDark', 0, r * 0.16, 0.01);
    kit.pop();
  });
  blob(kit, TRIM, 0, 0, 0, [0.07, 0.07, 0.04], 8);
}

function ribScroll(kit, { r }) {
  for (const z of [-0.24, 0.24]) curl(kit, 0, 0, z, r, -1, TRIM, { start: 0.4, turns: 1.2 });
}

function armillary(kit, { r }) {
  for (let i = 0; i < 4; i++) kit.add(new THREE.TorusGeometry(r, 0.035, 5, 18).rotateY((i * Math.PI) / 4), TRIM, STONE);
  for (const tilt of [0, 0.5, -0.5]) kit.add(new THREE.TorusGeometry(r * Math.cos(tilt), 0.035, 5, 18).rotateX(Math.PI / 2), TRIM, { ...STONE, y: Math.sin(tilt) * r });
}

function bishopArms(kit, { w, h }) {
  for (const side of [-1, 1]) {
    curl(kit, side * w * 0.62, h * 0.2, 0.08, 0.32, side, PALE);
    curl(kit, side * w * 0.72, h * 0.52, 0.08, 0.3, -side, PALE);
    curl(kit, side * w * 0.5, h * 0.86, 0.08, 0.28, side, PALE);
    curl(kit, side * w * 0.2, h * 1.08, 0.08, 0.2, -side, PALE);
    curl(kit, side * w * 0.26, -h * 0.08, 0.08, 0.24, side, PALE);
    for (let leaf = 0; leaf < 6; leaf++) blob(kit, PALE, side * (w * 0.64 + Math.sin(leaf) * 0.12), h * (0.08 + leaf * 0.15), 0.08, [0.1, 0.17, 0.07], 6);
  }
  for (const [x, y] of [[0, 0.36], [-0.2, 0.36], [0.2, 0.36], [0, 0.5], [0, 0.22]]) blob(kit, TRIM, x, h * y, 0.26, [0.08, 0.1, 0.05], 6);
  for (let i = 0; i < 7; i++) blob(kit, TRIM, (i - 3) * w * 0.12, h * (0.98 - Math.abs(i - 3) * 0.015), 0.12, [0.09, 0.09, 0.09], 6);
  blob(kit, PALE, 0, h * 1.28, 0.08, [0.18, 0.26, 0.1], 8);
}

function corbels(kit, { length }) {
  const count = Math.round(length / 0.85);
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * length;
    kit.segment([x, -0.42, 0.05], [x, -0.04, 0.3], 0.26, 0.24, TRIM, STONE);
    if (i % 3 === 0) blob(kit, TRIM, x, -0.18, 0.3, [0.12, 0.13, 0.11], 7);
    if (i % 3 === 1) kit.cyl(0.09, 0.09, 0.28, 8, TRIM, x, -0.3, 0.28, { rz: Math.PI / 2, mat: MAT.smooth });
  }
}

function flame(kit, { h }) {
  kit.lathe(PROFILES.urn, 10, TRIM, 0, 0, 0, { sr: h * 0.6, sh: h * 0.62, smooth: true, mat: MAT.smooth });
  for (let turn = 0; turn < 5; turn++) kit.cyl(h * (0.07 - turn * 0.012), h * (0.115 - turn * 0.014), h * 0.09, 8, TRIM, 0, h * (0.55 + turn * 0.085), 0, { rz: turn % 2 ? 0.12 : -0.12, mat: MAT.smooth });
}

function roundGrid(kit, { r }) {
  for (let i = -3; i <= 3; i++) {
    const half = Math.sqrt(r * r - (i * r * 0.27) ** 2);
    kit.box(0.03, half * 2, 0.03, 'iron', i * r * 0.27, -half, 0);
    kit.box(half * 2, 0.03, 0.03, 'iron', 0, i * r * 0.27, 0);
  }
}

function sunDoor(kit, { w, h }) {
  const spring = h - w / 2;
  for (const [reach, count, size, z] of [[w / 2 + 0.55, 18, 0.13, 0.32], [w / 2 + 1.05, 26, 0.12, 0.42], [w / 2 + 1.5, 34, 0.13, 0.52]]) {
    for (let i = 0; i <= count; i++) {
      const angle = (i / count) * Math.PI;
      const worn = 0.78 + 0.22 * Math.abs(Math.sin(i * 2.4 + count));
      blob(kit, TRIM, Math.cos(angle) * reach, spring + 0.25 + Math.sin(angle) * reach, z - 0.1, [size * worn, size, 0.1 * worn], 6);
    }
  }
  for (const side of [-1, 1]) {
    for (const [away, radius, z] of [[0.45, 0.14, 0.28], [0.85, 0.1, 0.42], [1.25, 0.17, 0.5]]) {
      const x = side * (w / 2 + away);
      kit.cyl(radius, radius, spring - 0.7, 10, TRIM, x, 0.3, z, { mat: MAT.smooth });
      kit.box(radius * 3, 0.3, radius * 3, TRIM, x, 0, z);
      kit.box(radius * 3.2, 0.12, radius * 3.2, TRIM, x, spring + 0.1, z);
      for (let leaf = 0; leaf < 5; leaf++) blob(kit, TRIM, x + Math.cos(leaf * 1.26) * radius, spring - 0.15, z + Math.sin(leaf * 1.26) * radius, [0.08, 0.2, 0.08], 5);
    }
  }
  for (const [x, y, wide, tall] of [[0, spring + 0.28, 0.1, 0.5], [0, spring + 0.48, 0.42, 0.1]]) kit.box(wide, tall, 0.05, 'dark', x, y, -0.02);
  for (const [x, y] of [[-0.42, 0.25], [0.42, 0.25], [-0.3, 0.62], [0.3, 0.62]]) blob(kit, TRIM, x, spring + y, 0, [0.15, 0.08, 0.06], 6);
  kit.push({ y: 0.2, z: 0.02 });
  doorPanels(kit, { w: 1.5, h: 3.3 });
  kit.pop();
}

function leadedGlass(kit, { w, h }) {
  const half = w / 2;
  for (const x of [-half / 3, half / 3]) kit.box(0.05, h * 0.86, 0.05, 'iron', x, 0, 0);
  for (let y = 0.6; y < h - w * 0.75; y += 0.62) kit.box(w, 0.04, 0.05, 'iron', 0, y, 0);
  for (const side of [-1, 1]) {
    kit.cyl(0.07, 0.07, h - w * 0.8, 7, PALE, side * (half + 0.12), 0, 0.2, { mat: MAT.smooth });
    kit.box(0.26, 0.18, 0.24, PALE, side * (half + 0.12), h - w * 0.8, 0.2);
  }
}

function stoneLace(kit, { w, h }) {
  const cell = 0.42;
  const [across, up] = [Math.round(w / cell), Math.max(2, Math.round(h / cell))];
  for (let i = 0; i < across; i++) {
    const x = ((i + 0.5) / across - 0.5) * w;
    for (let j = 0; j < up; j++) ring(kit, x, ((j + 0.5) * h) / up, 0, 0.17, 0.035, PALE, 8);
    kit.cone(0.1, 0.34, 4, PALE, x, h + 0.35, 0);
    for (const side of [-1, 1]) blob(kit, PALE, x + side * 0.1, h + 0.47, 0, [0.07, 0.06, 0.05], 5);
  }
}

function leafFrieze(kit, { w }) {
  const count = Math.round(w / 0.34);
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * w;
    blob(kit, PALE, x, 0.02 + (i % 2) * 0.06, 0.28, [0.14, 0.1, 0.08], 6);
    if (i % 2) blob(kit, TRIM, x, -0.45, 0.24, [0.08, 0.12, 0.07], 5);
  }
  blob(kit, TRIM, 0, 0.5, 0.95, [0.2, 0.2, 0.45], 8);
  blob(kit, TRIM, 0, 0.62, 1.35, [0.16, 0.17, 0.18], 8);
}

function leafPinnacle(kit, { h }) {
  tube(kit, Array.from({ length: 13 }, (_, i) => [Math.cos(i * 1.05) * 0.44, (i / 12) * h * 0.4, Math.sin(i * 1.05) * 0.44]), 0.09, PALE, { steps: 26 });
  for (let tier = 0; tier < 4; tier++) {
    const reach = 0.52 - tier * 0.1;
    const y = h * (0.46 + tier * 0.12);
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * TAU + tier;
      blob(kit, tier % 2 ? PALE : TRIM, Math.cos(angle) * reach, y, Math.sin(angle) * reach, [0.14, 0.17, 0.14], 5);
    }
  }
  kit.box(0.1, h * 0.12, 0.1, PALE, 0, h * 0.97, 0);
  kit.box(0.32, 0.1, 0.1, PALE, 0, h * 1.01, 0);
}

function shieldPlate(kit, w, h) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, h * 0.86);
  shape.lineTo(w / 2, h * 0.86);
  shape.lineTo(w / 2, h * 0.35);
  shape.quadraticCurveTo(w / 2, 0, 0, 0);
  shape.quadraticCurveTo(-w / 2, 0, -w / 2, h * 0.35);
  kit.extrude(shape, 0.2, 0x8c7a68, 0, 0, 0, { mat: MAT.smooth });
}

function quinas(kit, x, y, scale) {
  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, 1.15], [0, -1.15]]) kit.box(0.13 * scale, 0.16 * scale, 0.05, PALE, x + dx * 0.21 * scale, y + dy * 0.21 * scale, 0.12);
}

function royalArms(kit, { w, h }) {
  shieldPlate(kit, w, h);
  quinas(kit, 0, h * 0.42, 1.1);
  for (const [x, y] of [[-0.42, 0.78], [0, 0.78], [0.42, 0.78], [-0.42, 0.45], [0.42, 0.45]]) kit.box(0.15, 0.15, 0.06, PALE, x * w, y * h, 0.12);
  for (let i = -4; i <= 4; i++) ring(kit, i * w * 0.115, h * (0.98 - i * i * 0.002), 0.08, 0.075, 0.022, PALE, 8);
}

function sousaArms(kit, { w, h }) {
  shieldPlate(kit, w, h);
  kit.box(0.04, h * 0.84, 0.05, PALE, 0, 0.02, 0.12);
  kit.box(w, 0.04, 0.05, PALE, 0, h * 0.45, 0.12);
  for (const [x, y] of [[-1, 0.66], [1, 0.25]]) quinas(kit, x * w * 0.25, h * y, 0.58);
  for (const [x, y] of [[1, 0.66], [-1, 0.25]]) {
    for (const [dx, dy] of [[0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]]) ring(kit, x * w * 0.25 + dx, h * y + dy, 0.12, 0.075, 0.025, PALE, 8);
  }
  kit.box(0.08, 0.5, 0.08, PALE, 0, h * 0.88, 0.08);
  kit.box(0.4, 0.08, 0.08, PALE, 0, h * 1.02, 0.08);
}

function glazing(kit, { w, h }) {
  const straight = h - w / 2;
  for (let i = 0; i <= 4; i++) {
    const x = (i / 4 - 0.5) * (w - 0.08);
    kit.box(0.06, straight + Math.sqrt(Math.max(0, (w / 2) ** 2 - x * x)), 0.05, 'white', x, 0, 0);
  }
  for (let y = 0; y < straight; y += 0.7) kit.box(w, 0.06, 0.05, 'white', 0, y, 0);
}

function lancetTracery(kit, { w, h }) {
  for (const side of [-1, 1]) {
    tube(kit, [[side * w * 0.48, h * 0.6, 0], [side * w * 0.42, h * 0.72, 0], [side * w * 0.25, h * 0.78, 0], [side * w * 0.06, h * 0.7, 0], [0, h * 0.6, 0]], 0.05, TRIM, { steps: 8 });
  }
  kit.box(0.12, h * 0.66, 0.12, TRIM, 0, 0, 0);
  ring(kit, 0, h * 0.84, 0, w * 0.17, 0.045, TRIM);
}

export const carvers = {
  armillary, balusters, bars, bellYoke, bishopArms, canopy, corbels, dialFrame, doorPanels, flame, gateCrest, glazing, gothicPinnacle, ironCrest,
  lace, lancetTracery, leadedGlass, leafFrieze, leafPinnacle, ribScroll, roundGrid, royalArms, sousaArms, stoneDial, stoneLace, sunDoor, sundial,
};
