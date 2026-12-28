import { MAT } from './kit.js';
import { farArms, farUrn } from './far-shapes.js';

const G = 'granite';
const GL = 'graniteLight';
const BLOCK = { width: 5.8, cornice: 5.9, depth: 1.8, arch: 3.7, crown: 5.3 };
const FAN = { radius: 6.7, inner: 3.5, steps: 6, drop: 1.9 };
const PILLARS = { apart: 29, height: 8.5 };

function fanStair(k) {
  for (let i = 0; i < FAN.steps; i++) {
    const r = FAN.radius - (i * (FAN.radius - FAN.inner)) / (FAN.steps - 1);
    const half = Array.from({ length: 9 }, (_, a) => [Math.cos((a / 8) * Math.PI) * r, Math.sin((a / 8) * Math.PI) * r * 0.8]);
    k.prism([...half, [-r, -1.4], [r, -1.4]], -FAN.drop - 1.5, 1.5 + ((i + 1) * FAN.drop) / FAN.steps, GL);
  }
}

function doubleCross(k, from, top) {
  k.box(0.18, top - from, 0.18, G, 0, from, 0);
  k.box(1, 0.16, 0.16, G, 0, from + (top - from) * 0.5, 0);
  k.box(0.62, 0.16, 0.16, G, 0, from + (top - from) * 0.75, 0);
}

export function portico(k, spread) {
  const { width, cornice, depth, arch, crown } = BLOCK;
  fanStair(k);
  k.gate(width, cornice - 0.35, depth, [{ x: 0, w: arch, h: crown }], G, 0, 0, 0);
  k.box(width + 0.7, 0.4, depth + 0.6, G, 0, cornice - 0.35, 0);
  k.box(width - 1, 0.35, depth, G, 0, cornice + 0.05, 0);
  farArms(k, 1.1, 1.3, 0.3, G, 0, crown - 0.45, depth / 2 + 0.12);
  doubleCross(k, cornice + 0.4, 7.5);
  for (const side of [-1, 1]) {
    k.box(0.75, cornice - 0.35, depth + 0.24, GL, side * (width / 2 - 0.35), 0, 0);
    k.ico(0.34, 1, G, side * 1.3, cornice + 0.75, 0, { mat: MAT.smooth });
    farUrn(k, { r: 1, h: 1 }, G, side * (width / 2 - 0.2), cornice + 0.05, 0);
    if (!spread) continue;
    const x = (side * PILLARS.apart) / 2;
    const y = spread(side);
    k.box(1.7, 2.6, 1.7, G, x, y - 0.6, 3.5);
    k.frustum(1.05, 1.05, 0.35, 0.35, PILLARS.height - 2.6, G, x, y + 2, 3.5, { noBottom: true });
    k.cone(0.22, 0.6, 4, G, x, y + PILLARS.height - 0.6, 3.5);
  }
}
