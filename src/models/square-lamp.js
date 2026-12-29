import { LAMP_EMIT, MAT } from './kit.js';

const SQUARE_LAMP_H = 5.4;

export function squareLamp(k, x, y, z) {
  const steel = { mat: MAT.metal };
  for (const side of [-0.17, 0.17]) k.box(0.1, SQUARE_LAMP_H, 0.1, 'steel', x + side, y, z, steel);
  k.box(0.6, 0.12, 0.34, 'steel', x, y, z, steel);
  k.box(0.22, 0.62, 0.3, 0xffcf85, x, y + SQUARE_LAMP_H - 0.95, z, { emit: LAMP_EMIT });
  k.box(0.56, 0.08, 0.4, 'steel', x, y + SQUARE_LAMP_H, z, steel);
}
