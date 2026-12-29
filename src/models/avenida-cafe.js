import { LAMP_EMIT, MAT } from './kit.js';
import { CAFE, PAVING_Y } from './avenida-plan.js';
import { offset } from './geom.js';

const PLASTER = { mat: MAT.render };
const PLAIN = { mat: MAT.smooth };
const PALE = 0xe9e6de;

function rounded(points, passes = 2) {
  if (!passes) return points;
  const cut = points.flatMap(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length];
    return [[ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]];
  });
  return rounded(cut, passes - 1);
}

function parasol(k, [x, z]) {
  k.cyl(0.03, 0.03, 2.5, 5, 'steel', x, PAVING_Y, z);
  k.cone(1.6, 0.55, 8, 0x2d6148, x, PAVING_Y + 2.2, z, PLAIN);
  k.cyl(0.42, 0.42, 0.05, 10, 'steel', x, PAVING_Y + 0.72, z);
  for (const [dx, dz] of [[0.8, 0], [-0.8, 0.1], [0.1, -0.8]]) {
    k.box(0.42, 0.05, 0.42, 0x3b4742, x + dx, PAVING_Y + 0.42, z + dz, PLAIN);
    k.box(dx > 0.5 || dx < -0.5 ? 0.05 : 0.42, 0.42, dx > 0.5 || dx < -0.5 ? 0.42 : 0.05, 0x3b4742, x + dx * 1.24, PAVING_Y + 0.44, z + dz * 1.24, PLAIN);
    k.box(0.06, 0.42, 0.06, 'steel', x + dx, PAVING_Y, z + dz);
  }
}

export function cafe(k) {
  const wall = rounded(CAFE.outline);
  const inner = offset(wall, -0.3);
  k.prism(wall, 0, PAVING_Y + 0.75, PALE, PLASTER);
  k.prism(inner, PAVING_Y + 0.7, 2.2, 0x33424a, { emit: LAMP_EMIT * 0.35 });
  k.prism(offset(wall, 0.12), PAVING_Y + 2.85, 1.35, PALE, { ...PLASTER, holes: [offset(wall, -0.18)] });
  k.prism(inner, PAVING_Y + 2.85, 0.75, 0x9b958a, PLAIN);
  wall.forEach(([x, z], i) => {
    if (i % 4) return;
    const [nx, nz] = wall[(i + 1) % wall.length];
    k.box(0.12, 2.2, 0.12, PALE, x, PAVING_Y + 0.7, z, { ry: Math.atan2(nx - x, nz - z), ...PLAIN });
  });
  const { at: [x, z], r } = CAFE.drum;
  k.cyl(r, r, 1.3, 20, 0x33424a, x, PAVING_Y + 3.5, z, PLAIN);
  k.cyl(r + 0.25, r + 0.25, 0.8, 20, PALE, x, PAVING_Y + 4.7, z, PLASTER);
  for (const [bx, bz, w, h, d] of CAFE.plant) k.box(w, h, d, 0xd6d4cc, bx, PAVING_Y + 3.6, bz, PLAIN);
  CAFE.parasols.forEach((at) => parasol(k, at));
}
