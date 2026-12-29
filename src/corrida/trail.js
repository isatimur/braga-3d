const WORST_ACCURACY_M = 80;
const MOST_KEPT = 720;
const FASTEST = 45;
const METRES_PER_DEGREE = 111_195;
const SIX_PLACES = 1e6;
const round = (degrees) => Math.round(degrees * SIX_PLACES) / SIX_PLACES;

export function metresBetween([, latA, lonA], [, latB, lonB]) {
  const narrow = Math.cos((latA * Math.PI) / 180);
  return Math.hypot((latB - latA) * METRES_PER_DEGREE, (lonB - lonA) * METRES_PER_DEGREE * narrow);
}

export function createTrail({ saved = null } = {}) {
  const state = saved ?? { points: [] };

  function accept({ t, lat, lon, acc = 0 }) {
    if (![t, lat, lon].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return 'broken';
    const last = state.points.at(-1);
    if (last && t <= last[0]) return 'old';
    if (acc > WORST_ACCURACY_M) return 'vague';
    const point = [Math.round(t), round(lat), round(lon)];
    if (last && point[0] === last[0]) return 'old';
    if (last && metresBetween(last, point) > FASTEST * (point[0] - last[0]) + WORST_ACCURACY_M) return 'jump';
    state.points.push(point);
    if (state.points.length > MOST_KEPT) state.points.splice(0, state.points.length - MOST_KEPT);
    return 'kept';
  }

  return { accept, state };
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
