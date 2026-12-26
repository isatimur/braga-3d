import * as THREE from 'three';
import { morton } from './cell-runs.js';

const BLOCK = 32;

export function blockIndex({ xs, zs, low, high, levels, out }) {
  const nx = xs.length;
  const cells = [];
  let o = 0;
  let inner = null;
  for (const { rect, step } of levels) {
    const [i0, i1, j0, j1] = rect;
    const size = BLOCK * step;
    const blocks = [];
    for (let bj = 0; j0 + bj * size < j1; bj++) {
      for (let bi = 0; i0 + bi * size < i1; bi++) blocks.push([bi, bj]);
    }
    blocks.sort((a, b) => morton(...a) - morton(...b));
    for (const [bi, bj] of blocks) {
      const left = i0 + bi * size;
      const top = j0 + bj * size;
      const right = Math.min(left + size, i1);
      const bottom = Math.min(top + size, j1);
      const start = o;
      for (let j = top; j < bottom; j += step) {
        const below = Math.min(j + step, bottom) * nx;
        const row = j * nx;
        const passesInner = inner && j >= inner[2] && j < inner[3];
        for (let i = left; i < right; i += step) {
          if (passesInner && i >= inner[0] && i < inner[1]) continue;
          if (o + 6 > out.length) break;
          const next = Math.min(i + step, right);
          out[o++] = row + i;
          out[o++] = below + i;
          out[o++] = row + next;
          out[o++] = row + next;
          out[o++] = below + i;
          out[o++] = below + next;
        }
      }
      if (o > start) {
        const box = new THREE.Box3(new THREE.Vector3(xs[left], low, zs[top]), new THREE.Vector3(xs[right], high, zs[bottom]));
        cells.push({ start, count: o - start, box });
      }
    }
    inner = rect;
  }
  return { count: o, cells };
}
