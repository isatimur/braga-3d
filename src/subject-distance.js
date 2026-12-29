import { S } from './geo.js';
import { inside } from './models/geom.js';

const IN_ENCLAVE = -1;

export const metresToBox = ({ fit: { box } }, eye) => box.distanceToPoint(eye) / S;

function metresToEdge([ax, az], [bx, bz], x, z) {
  const [dx, dz] = [bx - ax, bz - az];
  const share = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * share - x, az + dz * share - z);
}

export function metresToOutline(item, focus) {
  const { frame, rule } = item.fit;
  if (!frame?.outline) return metresToBox(item, focus);
  const { outline, O, ex, ez } = frame;
  const [dx, dz] = [focus.x / S - O.x, focus.z / S - O.z];
  const [x, z] = [dx * ex.x + dz * ex.z, dx * ez.x + dz * ez.z];
  if (rule?.enclave && inside(rule.enclave, x, z)) return IN_ENCLAVE;
  if (inside(outline, x, z)) return 0;
  let nearest = Infinity;
  for (let i = 0, last = outline.length - 1; i < outline.length; last = i++) nearest = Math.min(nearest, metresToEdge(outline[last], outline[i], x, z));
  return nearest;
}
