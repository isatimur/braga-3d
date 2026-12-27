const FASTEST = 7;
const USUAL = 3;
const SLOWEST_USUAL = 1.2;
const QUICKEST_USUAL = 5;
const RECENT_S = 60;
const FURTHEST_OFF_M = 70;
const WORST_ACCURACY_M = 80;
const BACK_M = 40;
const SPARE_M = 60;
const PULL = 0.12;
const FINISH_ZONE_M = 40;
const SOONEST_FINISH_S = 25 * 60;
const CONFIRMED_AT_FINISH_S = 5;
const CONFIRMED_AWAY_S = 20;
const CONFIRMED_BY_SILENCE_S = 180;
const METRES_PER_DEGREE = 111_195;

export function createTracker({ points, stepM, startsAt, saved = null }) {
  const length = (points.length - 1) * stepM;
  const narrow = Math.cos((points[0][0] * Math.PI) / 180);
  const state = saved ?? { t: startsAt, d: 0, finished: false, samples: [] };

  function offset(index, lat, lon) {
    const [a, b] = points[index];
    return Math.hypot((a - lat) * METRES_PER_DEGREE, (b - lon) * METRES_PER_DEGREE * narrow);
  }

  function accept({ t, lat, lon, acc = 0 }) {
    if (state.finished) return 'finished';
    if (![t, lat, lon].every(Number.isFinite)) return 'broken';
    if (t < startsAt) return 'early';
    if (t <= state.t) return 'old';
    if (acc > WORST_ACCURACY_M) return 'vague';
    const passed = t - state.t;
    const expected = state.d + recentSpeed() * passed;
    const canFinish = t - startsAt > SOONEST_FINISH_S;
    const furthest = canFinish ? length : length - FINISH_ZONE_M - stepM;
    const first = Math.max(0, Math.floor((state.d - BACK_M) / stepM));
    const last = Math.min(Math.floor(furthest / stepM), Math.ceil((state.d + FASTEST * passed + SPARE_M) / stepM));
    let best = null;
    for (let i = first; i <= last; i++) {
      const off = offset(i, lat, lon);
      if (off > FURTHEST_OFF_M) continue;
      const score = off + PULL * Math.abs(i * stepM - expected);
      if (!best || score < best.score) best = { score, d: i * stepM };
    }
    const isAtFinish = best?.d >= length - FINISH_ZONE_M;
    if (state.arrived && (isAtFinish || !best)) {
      const waited = t - state.arrived.t;
      return waited >= (isAtFinish ? CONFIRMED_AT_FINISH_S : CONFIRMED_AWAY_S) ? finish(t) : 'arrived';
    }
    if (isAtFinish) {
      state.arrived = { t, d: best.d };
      return 'arrived';
    }
    if (!best) return 'away';
    state.arrived = null;
    state.t = t;
    state.d = Math.max(state.d, best.d);
    state.samples.push([Math.round(t), state.d]);
    return 'kept';
  }

  function recentSpeed() {
    const [backT, backD] = state.samples.findLast(([at]) => at <= state.t - RECENT_S) ?? [startsAt, 0];
    if (state.t - backT < RECENT_S) return USUAL;
    return Math.min(QUICKEST_USUAL, Math.max(SLOWEST_USUAL, (state.d - backD) / (state.t - backT)));
  }

  function finish(latest) {
    const { t, d } = state.arrived;
    state.t = Math.min(latest, t + (length - d) / recentSpeed());
    state.d = length;
    state.finished = true;
    state.samples.push([Math.max(Math.round(state.t), (state.samples.at(-1)?.[0] ?? 0) + 1), length]);
    return 'finished';
  }

  function settle(now) {
    if (state.finished || !state.arrived || now - state.arrived.t < CONFIRMED_BY_SILENCE_S) return false;
    finish(now);
    return true;
  }

  function stop() {
    if (state.finished) return;
    if (state.arrived) finish(Infinity);
    state.finished = true;
  }

  return { accept, settle, stop, state, length };
}

const LONGEST_GUESS_S = 40;

export function placeAt(samples, startsAt, t) {
  if (!samples.length || t <= startsAt) return 0;
  const all = [[startsAt, 0], ...samples];
  const next = all.findIndex(([at]) => at > t);
  if (next > 0) {
    const [t0, d0] = all[next - 1];
    const [t1, d1] = all[next];
    return d0 + ((d1 - d0) * (t - t0)) / (t1 - t0);
  }
  const [lastT, lastD] = all.at(-1);
  const [backT, backD] = all.findLast(([at]) => at <= lastT - 30) ?? all[0];
  const speed = lastT > backT ? Math.min(FASTEST, (lastD - backD) / (lastT - backT)) : 0;
  return lastD + speed * Math.min(LONGEST_GUESS_S, t - lastT);
}
