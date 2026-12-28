import { S } from './geo.js';

const OPEN_M = 240;
const CLOSE_M = 280;
const SECONDS = 2.2;
const ROLLED = 0.015;

const eased = (t) => t * t * (3 - 2 * t);

export function rolledRoofMatrix(out, { ex }, from, share) {
  const k = share - 1;
  const { x, z } = ex;
  const back = -k * from * S;
  return out.set(
    1 + k * x * x, 0, k * x * z, back * x,
    0, 1, 0, 0,
    k * x * z, 0, 1 + k * z * z, back * z,
    0, 0, 0, 1,
  );
}

export function createRoofShutters({ items, reducedMotion = false }) {
  const roofs = new Map();

  function roofOf(item) {
    if (!item.ready) return null;
    if (!roofs.has(item)) {
      const mesh = item.movers.find(({ userData }) => userData.shutter);
      if (mesh) mesh.matrixAutoUpdate = false;
      roofs.set(item, mesh ? { mesh, open: 0, wanted: false } : null);
    }
    return roofs.get(item);
  }

  function roll(item, roof, dt) {
    const target = roof.wanted ? 1 : 0;
    if (roof.open === target) return;
    const step = reducedMotion ? 1 : dt / SECONDS;
    roof.open = target ? Math.min(1, roof.open + step) : Math.max(0, roof.open - step);
    const { mesh } = roof;
    rolledRoofMatrix(mesh.matrix, item.fit.frame, mesh.userData.shutter.from, 1 - eased(roof.open) * (1 - ROLLED));
    mesh.matrixWorldNeedsUpdate = true;
  }

  return {
    update(eye, dt, walking) {
      for (const item of items) {
        const roof = roofOf(item);
        if (!roof) continue;
        const metres = item.fit.box.distanceToPoint(eye) / S;
        roof.wanted = !walking && metres < (roof.wanted ? CLOSE_M : OPEN_M);
        roll(item, roof, dt);
      }
    },
  };
}
