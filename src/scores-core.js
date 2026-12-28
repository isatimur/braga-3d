import { ANIMALS, COLOURS, pickName } from '../worker/src/names.js';
import { STAR_REPS } from './workout-core.js';

export const SCORES_KEY = 'braga-scores-v1';
export const MEDALS = ['bronze', 'silver', 'gold'];
export const ROWS = 5;
const MEDAL_POINTS = [40, 70, 100];
const RUNS_KEPT = 5;
const RIVALS_KEPT = 20;
const NAME_NUMBER = /^[1-9]\d{1,3}$/;

export const LEAGUE = {
  climb: { levels: [25, 15, 10], lowWins: true, daily: true, unit: 's', from: 2, to: 3600 },
  'crux-easy': { levels: [1500, 2200, 2600], to: 3400 },
  'crux-middle': { levels: [1200, 2000, 2400], to: 3400 },
  'crux-hard': { levels: [900, 1700, 2200], to: 3400 },
  'workout-pull': { levels: STAR_REPS, to: 60 },
  'workout-push': { levels: STAR_REPS, to: 60 },
  'workout-legs': { levels: STAR_REPS, to: 60 },
  skate: { levels: [1500, 3000, 6000], to: 1000000 },
  penalty: { levels: [3, 4, 5], to: 5 },
  claps: { levels: [5, 7, 8], to: 8 },
  keepups: { levels: [5, 12, 25], to: 1000 },
  castanhas: { levels: [120, 260, 380], to: 500 },
  passas: { levels: [420, 780, 1040], to: 1200 },
  aneis: { levels: [165, 145, 134], lowWins: true, unit: 's', from: 60, to: 3600 },
};

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isDay = (v) => Number.isInteger(v) && v > 20000000 && v < 21000000;
const beats = (id, a, b) => (LEAGUE[id].lowWins ? a < b : a > b);
const bestFirst = (id) => (a, b) => (a.n === b.n ? 0 : beats(id, a.n, b.n) ? -1 : 1);

export function isScore(id, n) {
  if (!Object.hasOwn(LEAGUE, id) || !Number.isFinite(n)) return false;
  const { from = 1, to, unit } = LEAGUE[id];
  return n >= from && n <= to && (unit === 's' || Number.isInteger(n));
}

export function isName(name) {
  const [animal, colour, number, ...rest] = String(name).split(' ');
  return !rest.length && ANIMALS.includes(animal) && COLOURS.includes(colour)
    && NAME_NUMBER.test(number);
}

export function ratingOf(id, n) {
  if (n === null) return 0;
  const { levels, lowWins } = LEAGUE[id];
  const reached = levels.filter((level) => n === level || beats(id, n, level)).length;
  if (reached === levels.length) return MEDAL_POINTS.at(-1);
  if (reached === 0) return Math.min(MEDAL_POINTS[0] - 1, Math.floor(MEDAL_POINTS[0] * (lowWins ? levels[0] / n : n / levels[0])));
  const share = (n - levels[reached - 1]) / (levels[reached] - levels[reached - 1]);
  return Math.floor(MEDAL_POINTS[reached - 1] + share * (MEDAL_POINTS[reached] - MEDAL_POINTS[reached - 1]));
}

export function medalOf(id, n) {
  if (n === null) return null;
  const reached = LEAGUE[id].levels.filter((level) => n === level || beats(id, n, level)).length;
  return MEDALS[reached - 1] ?? null;
}

export const emptyScores = () => ({ v: 1, name: null, runs: {}, rivals: {} });

export function readScores(raw) {
  const save = emptyScores();
  let old;
  try {
    old = JSON.parse(raw ?? 'null');
  } catch {
    return save;
  }
  if (!isObject(old) || old.v !== 1) return save;
  if (isName(old.name)) save.name = old.name;
  const good = (id) => (run) => isObject(run) && isScore(id, run.n) && isDay(run.ymd);
  for (const id of Object.keys(LEAGUE)) {
    const runs = Array.isArray(old.runs?.[id]) ? old.runs[id].filter(good(id)) : [];
    const rivals = Array.isArray(old.rivals?.[id]) ? old.rivals[id].filter((run) => good(id)(run) && isName(run.name)) : [];
    if (runs.length) save.runs[id] = runs.slice(0, RUNS_KEPT).map(({ n, ymd }) => ({ n, ymd }));
    if (rivals.length) save.rivals[id] = rivals.slice(0, RIVALS_KEPT).map(({ n, ymd, name }) => ({ n, ymd, name }));
  }
  return save;
}

const comparable = (id, runs = [], today) => (LEAGUE[id].daily ? runs.filter((run) => run.ymd === today) : runs);

export function boardOf(id, save, { today, older = null }) {
  const own = comparable(id, save.runs[id], today).map((run) => ({ ...run, name: null }));
  const best = [...(save.runs[id] ?? []).map((run) => run.n), ...(older === null ? [] : [older])].sort((a, b) => (beats(id, a, b) ? -1 : 1))[0] ?? null;
  if (!LEAGUE[id].daily && older !== null && !own.some((run) => run.n === older || beats(id, run.n, older))) own.push({ n: older, ymd: null, name: null });
  own.sort(bestFirst(id));
  const rivals = comparable(id, save.rivals[id], today);
  const all = [...(rivals.length ? own.slice(0, 1) : own), ...rivals].sort(bestFirst(id));
  const placed = all.map((run) => ({ ...run, place: 1 + all.filter((other) => beats(id, other.n, run.n)).length }));
  const mine = placed.find((run) => run.name === null) ?? null;
  const rows = placed.slice(0, ROWS);
  if (mine && !rows.includes(mine)) rows[ROWS - 1] = mine;
  return { rows, mine, best, rating: ratingOf(id, best), medal: medalOf(id, best) };
}

export function openScores({ storage = () => globalThis.localStorage, today, older = () => ({}), random = (n) => crypto.getRandomValues(new Uint8Array(n)) }) {
  let memory = null;
  function read() {
    try {
      return readScores(memory ?? storage().getItem(SCORES_KEY));
    } catch {
      return readScores(memory);
    }
  }
  function write(save) {
    const raw = JSON.stringify(save);
    try {
      storage().setItem(SCORES_KEY, raw);
      memory = null;
    } catch {
      memory = raw;
    }
  }
  const board = (id, save = read()) => boardOf(id, save, { today: today(), older: older()[id] ?? null });
  return {
    board,
    today,
    add(id, n, ymd = today()) {
      if (!isScore(id, n) || (LEAGUE[id].daily && ymd !== today())) return null;
      const save = read();
      const run = { n, ymd };
      save.runs[id] = [...comparable(id, save.runs[id], today()), run].sort(bestFirst(id)).slice(0, RUNS_KEPT);
      write(save);
      return board(id, save);
    },
    meet({ id, n, ymd, name }) {
      const save = read();
      if (name === save.name) return 'own';
      if (LEAGUE[id].daily && ymd !== today()) return 'late';
      const known = comparable(id, save.rivals[id], today());
      const before = known.find((run) => run.name === name);
      const kept = before && !beats(id, n, before.n) ? before : { n, ymd, name };
      save.rivals[id] = [kept, ...known.filter((run) => run.name !== name)].slice(0, RIVALS_KEPT);
      write(save);
      return 'new';
    },
    rename(name) {
      const save = read();
      if (!isName(name) || save.name === name) return;
      save.name = name;
      write(save);
    },
    name() {
      const save = read();
      if (!save.name) {
        save.name = pickName(random, new Set(Object.values(save.rivals).flat().map((run) => run.name)));
        write(save);
      }
      return save.name;
    },
  };
}

export function writeDuel({ id, n, ymd, name }) {
  const [animal, colour, number] = name.split(' ');
  return [id, n, ymd, ANIMALS.indexOf(animal), COLOURS.indexOf(colour), number].join('_');
}

export function readDuel(raw) {
  const [id, n, ymd, animal, colour, number, ...rest] = String(raw ?? '').split('_');
  const duel = { id, n: n ? Number(n) : NaN, ymd: Number(ymd), name: `${ANIMALS[animal]} ${COLOURS[colour]} ${number}` };
  return !rest.length && isScore(duel.id, duel.n) && isDay(duel.ymd) && isName(duel.name) ? duel : null;
}
