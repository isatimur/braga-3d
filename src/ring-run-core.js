export const GAME = 'aneis';
export const GHOST_KEY = 'braga-aneis-ghost-v1';
export const RING_ROUTE = [
  [41.550941, -8.423253],
  [41.55083, -8.424022],
  [41.550719, -8.424771],
  [41.550651, -8.425402],
  [41.550577, -8.42609],
  [41.550515, -8.42661],
  [41.550473, -8.427076],
  [41.550408, -8.427666],
  [41.550314, -8.428598],
  [41.550261, -8.429169],
  [41.550206, -8.429667],
];
export const ROUTE_SIGN = RING_ROUTE.map(([lat, lon]) => `${lat.toFixed(5)},${lon.toFixed(5)}`).join(';');
export const PASS_M = 2.6;
export const LOST_M = 70;
export const SAMPLE_S = 0.1;
export const GHOST_SAMPLES_MAX = 6000;
const SECONDS_MAX = 3600;

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
export const roundTenth = (s) => Math.round(s * 10) / 10;

export function awayFromLeg(from, to, x, z) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const long = dx * dx + dz * dz;
  const along = long ? Math.max(0, Math.min(1, ((x - from.x) * dx + (z - from.z) * dz) / long)) : 0;
  return Math.hypot(from.x + dx * along - x, from.z + dz * along - z);
}

export function createTrial(rings, { ghost = null } = {}) {
  const state = { next: 0, time: 0, started: false, over: false, splits: [], trail: [] };
  let sampleAt = 0;

  function record(x, z) {
    if (state.trail.length >= GHOST_SAMPLES_MAX * 2) return;
    state.trail.push(+x.toFixed(3), +z.toFixed(3));
  }

  return {
    state,
    step(dt, x, z) {
      if (!state.started || state.over) return;
      state.time += dt;
      sampleAt += dt;
      while (sampleAt >= SAMPLE_S) {
        sampleAt -= SAMPLE_S;
        record(x, z);
      }
    },
    pass(x, z, reach) {
      if (state.over) return null;
      const ring = rings[state.next];
      if (Math.hypot(ring.x - x, ring.z - z) > reach) return null;
      if (!state.started) {
        state.started = true;
        record(x, z);
      }
      const index = state.next;
      state.splits.push(roundTenth(state.time));
      const against = ghost?.splits?.[index];
      state.next += 1;
      if (state.next === rings.length) state.over = 'finish';
      return { index, time: state.time, gap: isNumber(against) ? roundTenth(state.time - against) : null, last: state.over === 'finish' };
    },
    lost(x, z, far) {
      if (!state.started || state.over) return false;
      if (awayFromLeg(rings[state.next - 1], rings[state.next], x, z) <= far) return false;
      state.over = 'lost';
      return true;
    },
    result() {
      return state.over === 'finish' ? roundTenth(state.time) : null;
    },
  };
}

export function ghostAt(ghost, time) {
  const n = ghost.trail.length / 2;
  if (!n) return null;
  const at = Math.max(0, time / SAMPLE_S);
  const k = Math.min(n - 1, Math.floor(at));
  const j = Math.min(n - 1, k + 1);
  const f = Math.min(1, at - k);
  const x = ghost.trail[k * 2] + (ghost.trail[j * 2] - ghost.trail[k * 2]) * f;
  const z = ghost.trail[k * 2 + 1] + (ghost.trail[j * 2 + 1] - ghost.trail[k * 2 + 1]) * f;
  const yaw = Math.atan2(ghost.trail[j * 2] - ghost.trail[k * 2], ghost.trail[k * 2 + 1] - ghost.trail[j * 2 + 1]);
  return { x, z, yaw, done: at >= n - 1 };
}

export function readGhost(raw, rings) {
  let ghost;
  try {
    ghost = JSON.parse(raw ?? 'null');
  } catch {
    return null;
  }
  if (!ghost || typeof ghost !== 'object' || ghost.v !== 1 || ghost.route !== ROUTE_SIGN) return null;
  const { time, splits, trail } = ghost;
  if (!isNumber(time) || time <= 0 || time > SECONDS_MAX) return null;
  if (!Array.isArray(splits) || splits.length !== rings || !splits.every(isNumber)) return null;
  if (!Array.isArray(trail) || trail.length % 2 || trail.length < 4 || trail.length > GHOST_SAMPLES_MAX * 2 || !trail.every(isNumber)) return null;
  return { v: 1, route: ROUTE_SIGN, time, splits, trail };
}

export function keepFaster(old, trial) {
  const time = trial.result();
  if (time === null) return null;
  if (old && old.time <= time) return null;
  return { v: 1, route: ROUTE_SIGN, time, splits: [...trial.state.splits], trail: [...trial.state.trail] };
}

export function gapText(gap) {
  if (gap === null) return '';
  if (gap === 0) return '±0.0';
  return `${gap < 0 ? '−' : '+'}${Math.abs(gap).toFixed(1)}`;
}
