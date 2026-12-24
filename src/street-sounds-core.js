export const SOUNDS = {
  fountain: { file: 'assets/sounds/fountain.mp3', reachM: 32, level: 0.55 },
  cafe: { file: 'assets/sounds/cafe.mp3', reachM: 26, level: 0.5 },
  market: { file: 'assets/sounds/market.mp3', reachM: 60, level: 0.6 },
  traffic: { file: 'assets/sounds/traffic.mp3', reachM: 48, level: 0.5 },
};

const TERRACES = new Set(['cafe', 'bar', 'pub', 'restaurant', 'pastry', 'ice_cream']);
const BUSY_ROADS = new Set(['primary', 'secondary']);
const ROAD_STEP_M = 12;
const STALLS = 'banca';

export function howBusy(sound, hour) {
  if (sound === 'fountain') return 1;
  if (sound === 'traffic') return hour < 6 ? 0.25 : hour < 7 || hour >= 22 ? 0.6 : 1;
  if (sound === 'market') return hour >= 10 && hour < 23 ? 1 : 0;
  if (hour < 7) return 0;
  return hour < 9 || hour >= 23 ? 0.5 : 1;
}

export function createSpots(cell) {
  const cells = new Map();
  const key = (i, j) => `${i},${j}`;
  return {
    add(x, z) {
      const k = key(Math.floor(x / cell), Math.floor(z / cell));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(x, z);
    },
    nearest(x, z) {
      const i = Math.floor(x / cell), j = Math.floor(z / cell);
      let best = null, bestD = cell;
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          const spots = cells.get(key(i + di, j + dj)) ?? [];
          for (let n = 0; n < spots.length; n += 2) {
            const d = Math.hypot(spots[n] - x, spots[n + 1] - z);
            if (d < bestD) {
              bestD = d;
              best = { x: spots[n], z: spots[n + 1], d, reach: cell };
            }
          }
        }
      }
      return best;
    },
  };
}

export function fountainSpots(fountains, covers, project, metre) {
  const spots = createSpots(SOUNDS.fountain.reachM * metre);
  for (const { lat, lon } of fountains) {
    const { x, z } = project(lat, lon);
    if (!covers.some((cover) => Math.hypot(cover.x - x, cover.z - z) < cover.r)) spots.add(x, z);
  }
  return spots;
}

export function streetSpots({ pois, roads, project, metre }) {
  const spots = { cafe: createSpots(SOUNDS.cafe.reachM * metre), traffic: createSpots(SOUNDS.traffic.reachM * metre) };
  for (const { kind, lat, lon } of pois) {
    if (!TERRACES.has(kind)) continue;
    const { x, z } = project(lat, lon);
    spots.cafe.add(x, z);
  }
  for (const { kind, pts, t } of roads) {
    if (!BUSY_ROADS.has(kind) || t?.tu) continue;
    let from = null;
    for (const [lat, lon] of pts) {
      const to = project(lat, lon);
      if (from) {
        const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / (ROAD_STEP_M * metre)));
        for (let n = 0; n < steps; n++) spots.traffic.add(from.x + ((to.x - from.x) * n) / steps, from.z + ((to.z - from.z) * n) / steps);
      }
      from = to;
    }
    if (from) spots.traffic.add(from.x, from.z);
  }
  return spots;
}

export function stallSpots(props, metre) {
  const spots = createSpots(SOUNDS.market.reachM * metre);
  for (const { kind, x, z } of props) if (kind === STALLS) spots.add(x, z);
  return spots;
}

export function heard(spots, { x, z, yaw }, hour) {
  const levels = {};
  for (const [id, { level }] of Object.entries(SOUNDS)) {
    const near = spots[id]?.nearest(x, z);
    if (!near) {
      levels[id] = { level: 0, pan: 0 };
      continue;
    }
    const close = 1 - near.d / near.reach;
    const side = near.d > 0 ? ((near.x - x) * Math.cos(yaw) + (near.z - z) * Math.sin(yaw)) / near.d : 0;
    levels[id] = { level: level * close ** 2 * howBusy(id, hour), pan: side * 0.7 * Math.min(1, (near.d / near.reach) * 4) };
  }
  return levels;
}

export function seamless(samples, fade) {
  const n = Math.min(fade, Math.floor(samples.length / 2));
  const out = samples.slice(0, samples.length - n);
  for (let i = 0; i < n; i++) {
    const turn = ((i / n) * Math.PI) / 2;
    out[i] = samples[i] * Math.sin(turn) + samples[samples.length - n + i] * Math.cos(turn);
  }
  return out;
}
