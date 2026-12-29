const WORST_ACCURACY_M = 80;
const MOST_KEPT = 720;
const FASTEST = 45;
const NEW_TRAIL_AFTER_S = 900;
const SHORTEST_STEP_S = 5;
const EARLY_BY_AT_MOST_S = 60;
const BEFORE_START_BY_AT_MOST_S = 15;
const OLDEST_S = 86_400;
const QUIET_S = 90;
const PACE_OVER_S = 60;
const SLOWEST_PACED = 0.5;
const METRES_PER_DEGREE = 111_195;
const SIX_PLACES = 1e6;
const round = (degrees) => Math.round(degrees * SIX_PLACES) / SIX_PLACES;

export function metresBetween([, latA, lonA], [, latB, lonB]) {
  const narrow = Math.cos((latA * Math.PI) / 180);
  return Math.hypot((latB - latA) * METRES_PER_DEGREE, (lonB - lonA) * METRES_PER_DEGREE * narrow);
}

const isReachable = (from, to) => metresBetween(from, to) <= FASTEST * (to[0] - from[0]) + WORST_ACCURACY_M;

export function freshPoints(points, now, startedAt = 0) {
  return points
    .filter((point) => Number.isFinite(point?.t) && point.t <= now + EARLY_BY_AT_MOST_S && point.t > now - OLDEST_S && point.t >= startedAt - BEFORE_START_BY_AT_MOST_S)
    .sort((a, b) => a.t - b.t);
}

export function createTrail({ saved = null } = {}) {
  const state = saved ?? { points: [], doubt: null };

  function accept({ t, lat, lon, acc = 0 }) {
    if (![t, lat, lon].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return 'broken';
    if (acc > WORST_ACCURACY_M) return 'vague';
    const point = [Math.round(t), round(lat), round(lon)];
    const last = state.points.at(-1);
    if (last && point[0] <= last[0]) return 'old';
    if (last && point[0] - last[0] < SHORTEST_STEP_S) return 'soon';
    if (last && point[0] - last[0] > NEW_TRAIL_AFTER_S) state.points = [];
    else if (last && !isReachable(last, point)) {
      const confirmed = state.doubt && point[0] > state.doubt[0] && isReachable(state.doubt, point);
      if (!confirmed) {
        state.doubt = point;
        return 'jump';
      }
      const before = state.points.at(-2);
      state.points = before && isReachable(before, state.doubt) ? [...state.points.slice(0, -1), state.doubt] : [state.doubt];
    }
    state.doubt = null;
    state.points.push(point);
    if (state.points.length > MOST_KEPT) state.points.splice(0, state.points.length - MOST_KEPT);
    return 'kept';
  }

  function clear() {
    state.points = [];
    state.doubt = null;
  }

  return { accept, clear, state };
}

export function whereAt(points, t) {
  if (!points.length) return null;
  const next = points.findIndex(([at]) => at > t);
  if (next === 0) return { lat: points[0][1], lon: points[0][2] };
  if (next < 0) return { lat: points.at(-1)[1], lon: points.at(-1)[2] };
  const [t0, lat0, lon0] = points[next - 1];
  const [t1, lat1, lon1] = points[next];
  const part = (t - t0) / (t1 - t0);
  return { lat: lat0 + (lat1 - lat0) * part, lon: lon0 + (lon1 - lon0) * part };
}

export function walked(points) {
  let metres = 0;
  for (let i = 1; i < points.length; i++) metres += metresBetween(points[i - 1], points[i]);
  return metres;
}

export function secondsPerKm(points, t) {
  const recent = points.filter(([at]) => at > t - PACE_OVER_S && at <= t);
  if (recent.length < 2) return null;
  const speed = walked(recent) / (recent.at(-1)[0] - recent[0][0]);
  return speed < SLOWEST_PACED ? null : 1000 / speed;
}

export function statusOf({ hasReply, isMissing, hasFailed, hasPoints, isInside, heardAgo }) {
  if (!hasReply) return isMissing ? 'missing' : hasFailed ? 'offline' : 'loading';
  if (hasFailed) return 'offline';
  if (!hasPoints) return 'waiting';
  if (!isInside) return 'freeOutside';
  return heardAgo > QUIET_S ? 'freeQuiet' : 'freeMoving';
}
