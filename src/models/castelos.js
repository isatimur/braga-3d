import * as THREE from 'three';
import { MAT } from './kit.js';
import { TAU } from './geom.js';

const GREY = 'graniteGrey';
const WATER = { emit: 0.12, mat: MAT.water };
const ON_THE_PAVING = 0.43;

function castelosFountain(k, x, ground, z) {
  const ring = (radius, sides, lobe = 0) => Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * TAU;
    const r = radius + lobe * Math.abs(Math.cos(angle * 4));
    return [x + Math.cos(angle) * r, z + Math.sin(angle) * r];
  });
  const round = (radius, angle) => [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
  for (let step = 0; step < 3; step++) k.prism(ring(4.4 - step * 0.35, 12), ground - 0.5, 0.68 + step * 0.18, 'granite');
  const plinth = ground + 0.54;
  const rim = plinth + 0.6;
  const water = rim - 0.15;
  k.prism(ring(3.3, 48, 0.3), plinth - 0.05, 0.65, 'graniteLight', { holes: [ring(2.95, 48, 0.3)] });
  k.prism(ring(2.95, 48, 0.3), plinth - 0.05, 0.5, 'water', WATER);
  k.cyl(0.35, 0.5, 1.5, 8, GREY, x, water - 0.1, z, { mat: MAT.smooth });
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * TAU;
    const [px, pz] = round(0.52, angle);
    k.statue(0.8, GREY, px, water, pz, { ry: -angle + Math.PI / 2, pose: 'raise', seg: 5 });
  }
  const bowl = water + 1.4;
  k.prism(ring(1.25, 6), bowl, 0.3, GREY, { holes: [ring(1.05, 6)] });
  k.prism(ring(1.05, 6), bowl, 0.24, 'water', WATER);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TAU;
    const [cx, cz] = round(1.25, angle);
    k.box(0.36, 0.5, 0.36, GREY, cx, bowl + 0.3, cz);
    for (const [mx, mz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(0.1, 0.12, 0.1, GREY, cx + mx * 0.13, bowl + 0.8, cz + mz * 0.13);
    const falling = (t) => {
      const [fx, fz] = round(1.45 + 0.75 * t, angle);
      return [fx, bowl + 0.55 - (bowl + 0.55 - water) * t * t, fz];
    };
    for (let j = 0; j < 5; j++) k.segment(falling(j / 5), falling((j + 1) / 5), 0.035, 0.035, 0xe6f0f4, { emit: 0.5, mat: MAT.water });
  }
  k.prism(ring(1.25, 6), bowl + 0.3, 0.25, GREY, { holes: [ring(1.13, 6)] });
  let y = bowl;
  for (const [w, h] of [[0.9, 0.8], [0.68, 0.6], [0.48, 0.5]]) {
    k.box(w, h, w, GREY, x, y, z);
    for (let i = 0; i < 4; i++) k.box(w / 5, 0.12, w / 5, GREY, x + ((i % 2) * 2 - 1) * w * 0.4, y + h, z + ((i >> 1) * 2 - 1) * w * 0.4);
    y += h;
  }
  k.statue(1.1, GREY, x, y, z, { pose: 'hold', seg: 6 });
  y += 1.15;
  k.add(new THREE.TorusGeometry(0.22, 0.025, 4, 14), 'iron', { x, y: y + 0.25, z, rx: Math.PI / 2 + 0.4 });
  k.add(new THREE.TorusGeometry(0.22, 0.025, 4, 14), 'iron', { x, y: y + 0.25, z, ry: 0.5 });
  k.box(0.04, 0.75, 0.04, 'iron', x, y, z);
  for (const [bar, w] of [[y + 0.55, 0.22], [y + 0.66, 0.15]]) k.box(w, 0.035, 0.035, 'iron', x, bar, z);
  return { water, nozzle: bowl + 0.24 - water };
}

export function largoDoPaco(k, { footprint }) {
  const spot = footprint.part(/Castelos/);
  if (!spot) return;
  const [x, z] = spot.pts[0];
  const { water, nozzle } = castelosFountain(k, x, footprint.drawn(x, z) + ON_THE_PAVING, z);
  k.marker('fountain', x, water, z, { kind: 'castles', name: 'Fonte dos Castelos', r: 2.95, nozzle: Number(nozzle.toFixed(2)) });
}
