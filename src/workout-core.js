export const WORKOUTS = ['pull', 'push', 'legs'];
export const SET_S = 40;
export const FIRST_BEAT_S = 2.4;
export const CLEAN_S = 0.13;
export const ROUGH_S = 0.3;
export const STAR_REPS = [8, 16, 24];
export const REPS_TO_WIN = STAR_REPS[0];
const SLOW_BEAT_S = 1.5;
const FAST_BEAT_S = 1.05;
const FASTER_S = 0.02;
const HANG_COST = 0.005;
const COST = { clean: 0.018, rough: 0.05, early: 0.06, missed: 0.05 };
const MOST_REPS = 60;

export const beatLength = (beat) => Math.max(FAST_BEAT_S, SLOW_BEAT_S - beat * FASTER_S);
export const starsFor = (reps) => STAR_REPS.filter((wanted) => reps >= wanted).length;

export const STATIONS = [
  { bar: [-244.83, 2.28, 214.51], ahead: [0.42, -0.907] },
  { bar: [-240.06, 0.73, 211.49], ahead: [-0.57, -0.822] },
  { bar: [-236.24, 2.05, 204.63], ahead: [-0.32, -0.947] },
].map((station, i) => {
  const back = i === 1 ? 1.5 : 1.1;
  const { bar: [x, , z], ahead: [ax, az] } = station;
  return { ...station, foot: [x - ax * back, z - az * back], look: [x + ax * 4, z + az * 4] };
});

export function createSet() {
  const state = { time: 0, strength: 1, reps: 0, chain: 0, beat: 0, nextBeat: FIRST_BEAT_S, repAt: null, judged: null, judgedAt: 0, over: false };
  let done = false;
  const spend = (kind) => {
    state.strength = Math.max(0, state.strength - COST[kind]);
    state.judged = kind;
    state.judgedAt = state.time;
    if (kind !== 'clean') state.chain = 0;
  };
  const checkEnd = () => {
    if (state.strength <= 0 || state.time >= SET_S) state.over = true;
  };
  return {
    state,
    step(dt) {
      if (state.over) return;
      state.time += dt;
      state.strength = Math.max(0, state.strength - HANG_COST * dt);
      while (state.time > state.nextBeat + ROUGH_S) {
        if (!done) spend('missed');
        done = false;
        state.nextBeat += beatLength(state.beat);
        state.beat++;
      }
      checkEnd();
    },
    press() {
      if (state.over || done) return null;
      const off = Math.abs(state.time - state.nextBeat);
      const kind = off <= CLEAN_S ? 'clean' : off <= ROUGH_S ? 'rough' : 'early';
      spend(kind);
      if (kind !== 'early') {
        done = true;
        state.reps++;
        state.repAt = state.time;
        if (kind === 'clean') state.chain++;
      }
      checkEnd();
      return kind;
    },
    toBeat() {
      const target = done ? state.nextBeat + beatLength(state.beat) : state.nextBeat;
      return target - state.time;
    },
    effort() {
      if (state.repAt === null) return 0;
      const k = (state.time - state.repAt) / (beatLength(state.beat) * 0.8);
      return k >= 1 ? 0 : Math.sin(k * Math.PI);
    },
  };
}

export const readWorkoutSave = (old) => WORKOUTS.map((_, i) => {
  const reps = Array.isArray(old) ? old[i] : null;
  return Number.isInteger(reps) && reps >= 0 && reps <= MOST_REPS ? reps : null;
});
