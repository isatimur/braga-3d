export function rankOf(others, ms) {
  return { place: 1 + others.filter((o) => o.over === 'top' && o.ms < ms).length, total: others.length + 1 };
}

const SHOULDER_M = 0.85;

export function besideOthers({ x, y, z, right }, others) {
  const crowd = (step) => Math.max(0, ...others.map((o) => 1 - Math.hypot(x + right[0] * step - o.x, y - o.y, z + right[1] * step - o.z) / SHOULDER_M));
  const step = [0, 1, -1, 2, -2, 3, -3].map((n) => n * SHOULDER_M).find((s) => crowd(s) < 0.05) ?? 0;
  return { x: right[0] * step, z: right[1] * step };
}

const PARK_KEYS = ['rodovia', 'play3', 'unreviewed'];

export function meetingParams(params, inPark) {
  if (!inPark) return {};
  const kept = PARK_KEYS.filter((key) => params.get(key) === '1').map((key) => [key, '1']);
  return { ...Object.fromEntries(kept), meet: 'parque' };
}
