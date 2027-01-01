import { createHash } from 'node:crypto';

const KEY_LENGTH = 12;
const corner = ([lat, lon]) => `${Math.round(lat * 1e5)},${Math.round(lon * 1e5)}`;

export const heightKey = (ring) => createHash('sha256').update(ring.map(corner).join(';')).digest('hex').slice(0, KEY_LENGTH);

export function applyHeights(buildings, heights) {
  const unused = new Set(Object.keys(heights));
  let changed = 0;
  for (const building of buildings) {
    if (building.k === 'tower') continue;
    const key = heightKey(building.p);
    if (!Object.hasOwn(heights, key)) continue;
    unused.delete(key);
    if (building.h !== heights[key]) changed++;
    building.h = heights[key];
  }
  return { changed, used: Object.keys(heights).length - unused.size, unused: [...unused] };
}
