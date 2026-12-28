import * as THREE from 'three';
import { edges } from './geom.js';
import { MAT } from './kit.js';

const G = 'granite';
const GL = 'graniteLight';
const UP = [0, 1, 0];
const LANDING = { half: 7.4, back: 46.1, front: 50.9, drop: 1, steps: 8.6 };
const STAIR = { width: 2.8, step: 0.24, wall: 0.35, chunks: 6, path: [[13.6, 59.8], [13.5, 56], [12.2, 52.6], [10, 50.3], [7.4, 49.4]] };
const BED = { x0: 16.6, x1: 32, back: 47, front: 60, top: -1.2 };

class Faces {
  constructor() {
    this.positions = [];
  }

  add(corners, towards) {
    const [a, b, c, d] = corners.map((p) => new THREE.Vector3(...p));
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    const order = normal.dot(new THREE.Vector3(...towards)) > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of order) this.positions.push(p.x, p.y, p.z);
  }

  draw(k, color, o = {}) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    k.add(geometry, color, { flat: true, ...o });
  }
}

export function panel(k, w, h, color, x, y, z, o = {}) {
  k.add(new THREE.PlaneGeometry(w, h), color, { x, y: y + h / 2, z, ...o });
}

function stationsAlong(path, count) {
  const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  return Array.from({ length: count + 1 }, (_, i) => {
    const p = curve.getPointAt(i / count);
    const t = curve.getTangentAt(i / count);
    const beside = (away) => [p.x - t.z * away, p.z + t.x * away];
    return { beside, back: [-t.x, 0, -t.z] };
  });
}

function curvedStair(k, side, low, high, bottom) {
  const count = Math.round((high - low) / STAIR.step);
  const rise = (high - low) / count;
  const stations = stationsAlong(STAIR.path.map(([x, z]) => [x * side, z]), count);
  const half = STAIR.width / 2;
  const at = ([x, z], y) => [x, y, z];
  const steps = new Faces();
  for (let i = 0; i < count; i++) {
    const here = stations[i];
    const next = stations[i + 1];
    const y = low + i * rise;
    steps.add([at(here.beside(-half), y), at(here.beside(half), y), at(here.beside(half), y + rise), at(here.beside(-half), y + rise)], here.back);
    steps.add([at(here.beside(-half), y + rise), at(here.beside(half), y + rise), at(next.beside(half), y + rise), at(next.beside(-half), y + rise)], UP);
  }
  steps.draw(k, GL);
  const walls = new Faces();
  const topAt = (i) => low + i * rise + 1.1;
  for (const flank of [-1, 1]) {
    const inner = flank * half;
    const outer = flank * (half + STAIR.wall);
    const stops = Array.from({ length: STAIR.chunks + 1 }, (_, c) => Math.round((c * count) / STAIR.chunks));
    for (let c = 0; c < STAIR.chunks; c++) {
      const [i, j] = [stops[c], stops[c + 1]];
      const outward = [stations[i].beside(outer), stations[i].beside(inner)];
      const away = [outward[0][0] - outward[1][0], 0, outward[0][1] - outward[1][1]];
      const face = (reach, towards) => walls.add([at(stations[i].beside(reach), bottom), at(stations[j].beside(reach), bottom), at(stations[j].beside(reach), topAt(j)), at(stations[i].beside(reach), topAt(i))], towards);
      face(inner, away.map((v) => -v));
      face(outer, away);
      const middle = (inner + outer) / 2;
      k.segment(at(stations[i].beside(middle), topAt(i) + 0.1), at(stations[j].beside(middle), topAt(j) + 0.1), STAIR.wall + 0.25, 0.22, G, { ext: 0.12 });
    }
    const [x, z] = stations[0].beside((inner + outer) / 2);
    k.box(0.75, 1.75, 0.75, G, x, low, z);
  }
  walls.draw(k, 'plaster');
}

export function adroParapet(k, outline, onPier) {
  for (const e of edges(outline).filter((edge) => edge.nz > 0.8 && edge.len > 20)) {
    const from = LANDING.steps / 2 + 0.75;
    const length = e.len / 2 - from;
    k.push({ x: e.mx, y: 0, z: e.mz - e.nz * 0.3, ry: e.ry });
    for (const side of [-1, 1]) {
      const middle = side * (from + length / 2);
      k.box(length, 1, 0.4, 'plaster', middle, 0, 0);
      k.box(length, 0.2, 0.65, G, middle, 1, 0);
      k.box(1.5, 1.15, 1.2, G, side * from, 0, 0);
      onPier(side, from, e.len);
    }
    k.pop();
  }
}

export function fountainLanding(k, terrace) {
  const { half, back, front, drop, steps } = LANDING;
  const depth = front - back;
  k.box(half * 2, 9 - drop, depth, 'plaster', 0, -9, (back + front) / 2);
  k.box(half * 2, 0.08, depth, GL, 0, -drop, (back + front) / 2, { mat: MAT.smooth });
  k.stairs(steps, 2, drop, 5, GL, 0, -drop, back + 1);
  k.box(half * 2, 1, 0.4, 'plaster', 0, -drop, front - 0.2);
  k.box(half * 2 + 0.2, 0.22, 0.7, G, 0, 1 - drop, front - 0.2);
  for (const side of [-1, 1]) {
    panel(k, 0.8, -drop - terrace, G, side * 4.4, terrace, front + 0.03);
    panel(k, 0.8, -drop - terrace, G, side * (half - 0.4), terrace, front + 0.03);
    k.box(0.4, 1, 1.9, 'plaster', side * (half - 0.2), -drop, back + 0.95);
    k.box(0.65, 0.22, 1.9, G, side * (half - 0.2), 1 - drop, back + 0.95);
    curvedStair(k, side, terrace, -drop, -9);
  }
}

export function slopeGarden(k, side, terrace) {
  const { x0, x1, back, front, top } = BED;
  const low = terrace + 0.7;
  const middle = (side * (x0 + x1)) / 2;
  const width = x1 - x0;
  const edge = (x) => side * x;
  const lawn = new Faces();
  lawn.add([[edge(x0), top, back], [edge(x1), top, back], [edge(x1), low, front], [edge(x0), low, front]], UP);
  lawn.draw(k, 'grass');
  const walls = new Faces();
  walls.add([[edge(x0), -9, front], [edge(x1), -9, front], [edge(x1), low, front], [edge(x0), low, front]], [0, 0, 1]);
  for (const [x, away] of [[x0, -side], [x1, side]]) walls.add([[edge(x), -9, back], [edge(x), -9, front], [edge(x), low, front], [edge(x), top, back]], [away, 0, 0]);
  walls.draw(k, 'plaster');
  k.box(width + 0.5, 0.25, 0.6, G, middle, low, front - 0.1);
  for (const x of [x0, x1]) k.segment([edge(x), top + 0.1, back], [edge(x), low + 0.1, front], 0.5, 0.25, G);
  k.push({ x: middle, y: (top + low) / 2, z: (back + front) / 2, rx: Math.atan2(top - low, front - back) });
  k.carving('parterre', { width, depth: Math.hypot(front - back, top - low), side });
  k.pop();
}
