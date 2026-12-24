import { S } from './geo.js';

export const WATER_LIFT = 0.28 * 0.7;
const RIM_ABOVE_WATER_M = 0.14;
const RIM_WIDTH_M = 0.45;

function openRing(ring) {
  const first = ring[0], last = ring.at(-1);
  return first.x === last.x && first.z === last.z ? ring.slice(0, -1) : ring;
}

export function basinRims(areas, { project, heightAt, ids = [] }) {
  return (areas || []).filter((area) => area.k === 'water' && ids.includes(area.id)).map((area) => {
    const ring = openRing(area.r[0].map(([lat, lon]) => project(lat, lon)));
    const low = Math.min(...ring.map((p) => heightAt(p.x, p.z)));
    return { id: area.id, ring, top: low + WATER_LIFT + RIM_ABOVE_WATER_M * S, widthM: RIM_WIDTH_M };
  });
}
