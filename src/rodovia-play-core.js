import { hash01 } from './mochila-rules.js';

export const SAVE_KEY = 'braga-parque-v1';

export const REACH_M = 1.15;
export const MOVE_S = 0.42;
const TOP_M = 8;
const START_LOW_M = 1.3;
const START_HIGH_M = 2.1;
const WALL_TURN = 0.7;
const REST_SHARE = 0.16;
const HOLD_SMALL_M = 0.09;
const HOLD_BIG_M = 0.23;
const DRAIN_SMALL = 0.085;
const DRAIN_BIG = 0.035;
const REST_GAIN = 0.2;
export const MOVE_COST = 0.045;
const SIDE_M = 0.22;
const PLAYER_WAIT_S = 1.1;
const ROUTE_TRIES = 60;

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
export const atTop = (hold) => hold.y >= TOP_M;
const turnBetween = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export const readHolds = (rows) => rows.map(([x, y, z, size, angle], id) => ({ id, x, y, z, size, angle }));

export function holdLinks(holds) {
  return holds.map((from) => holds.filter((to) => to !== from
    && Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) <= REACH_M
    && turnBetween(from.angle, to.angle) <= WALL_TURN).map((to) => to.id));
}

const sideOf = (from, to) => (to.x - from.x) * Math.sin(from.angle) - (to.z - from.z) * Math.cos(from.angle);

export function climbOptions(holds, links, at) {
  const from = holds[at];
  const best = { left: null, up: null, right: null };
  const score = { left: -Infinity, up: -Infinity, right: -Infinity };
  const offer = (way, id, value) => {
    if (value <= score[way]) return;
    score[way] = value;
    best[way] = id;
  };
  for (const id of links[at]) {
    const rise = holds[id].y - from.y;
    const side = sideOf(from, holds[id]);
    if (rise > 0.2 && rise >= Math.abs(side) * 0.8) offer('up', id, rise - Math.abs(side) * 0.3);
  }
  for (const id of links[at]) {
    if (id === best.up) continue;
    const rise = holds[id].y - from.y;
    const side = sideOf(from, holds[id]);
    if (Math.abs(side) >= SIDE_M) offer(side < 0 ? 'left' : 'right', id, rise + Math.abs(side) * 0.4);
  }
  return best;
}

export function drainOf(hold) {
  const big = clamp((hold.size - HOLD_SMALL_M) / (HOLD_BIG_M - HOLD_SMALL_M), 0, 1);
  return DRAIN_SMALL + (DRAIN_BIG - DRAIN_SMALL) * big;
}

export const gripAfter = (grip, hold, rests, seconds) => clamp(grip + (rests.has(hold.id) ? REST_GAIN : -drainOf(hold)) * seconds, 0, 1);

function bestPath(holds, links, rests, start) {
  const grips = new Map([[start, 1]]);
  const before = new Map();
  const queue = [start];
  for (let q = 0; q < queue.length && q < 4000; q++) {
    const at = queue[q];
    if (holds[at].y >= TOP_M) continue;
    const held = gripAfter(grips.get(at), holds[at], rests, PLAYER_WAIT_S);
    for (const next of Object.values(climbOptions(holds, links, at))) {
      if (next === null) continue;
      const grip = held - MOVE_COST;
      if (grip <= 0.1 || grip <= (grips.get(next) ?? 0) + 0.01) continue;
      grips.set(next, grip);
      before.set(next, at);
      queue.push(next);
    }
  }
  const tops = [...grips.keys()].filter((id) => holds[id].y >= TOP_M).sort((a, b) => grips.get(b) - grips.get(a));
  if (!tops.length) return null;
  const path = [tops[0]];
  while (path[0] !== start && path.length < 60) path.unshift(before.get(path[0]));
  return path[0] === start ? path : null;
}

export function dailyRoute(holds, links, ymd) {
  const starts = holds.filter((h) => h.y >= START_LOW_M && h.y <= START_HIGH_M);
  for (let k = 0; k < ROUTE_TRIES; k++) {
    const seed = ymd * 100 + k;
    const rests = new Set(holds.filter((h) => hash01(h.id, seed) < REST_SHARE).map((h) => h.id));
    const start = starts[Math.floor(hash01(7000 + k, ymd) * starts.length)].id;
    const path = bestPath(holds, links, rests, start);
    if (path) return { start, rests, path };
  }
  return null;
}

export function createClimb(holds, links, route) {
  const state = { at: route.start, from: route.start, grip: 1, time: 0, moving: 0, over: null, trail: [[0, route.start]] };
  return {
    state,
    options: () => climbOptions(holds, links, state.at),
    move(id) {
      if (state.over || state.moving > 0 || !Object.values(climbOptions(holds, links, state.at)).includes(id) || id === null) return false;
      state.from = state.at;
      state.at = id;
      state.moving = MOVE_S;
      state.grip = Math.max(0, state.grip - MOVE_COST);
      state.trail.push([+state.time.toFixed(2), id]);
      return true;
    },
    letGo() {
      state.over ||= 'fall';
    },
    step(dt) {
      if (state.over) return;
      state.time += dt;
      if (state.moving > 0) {
        state.moving = Math.max(0, state.moving - dt);
        if (state.moving === 0 && holds[state.at].y >= TOP_M) state.over = 'top';
        return;
      }
      state.grip = gripAfter(state.grip, holds[state.at], route.rests, dt);
      if (state.grip <= 0) state.over = 'fall';
    },
  };
}

export function ghostAt(trail, time) {
  let i = 0;
  while (i + 1 < trail.length && trail[i + 1][0] <= time) i++;
  const from = trail[Math.max(0, i - 1)][1];
  const k = i === 0 ? 1 : clamp((time - trail[i][0]) / MOVE_S, 0, 1);
  return { from, to: trail[i][1], k };
}

export const LINE_RINGS = [
  [-236, 280.5], [-242, 283], [-248, 278], [-253, 269], [-252.5, 260], [-244, 257.5], [-234, 259], [-229, 265], [-231, 273], [-234, 279],
];
export const LINE_START = [-233, 288];
export const LINE_S = 60;
export const RING_R_M = 1.5;
export const RING_HIGH_M = 0.25;
const COMBO_S = 4.5;
const COMBO_MAX = 5;
const HIGH_SHARE = 3;

export function dailyLine(ymd) {
  const rings = LINE_RINGS.map(([x, z]) => ({ x, z, high: false }));
  if (hash01(1, ymd) < 0.5) rings.reverse();
  rings.slice(1, -1).map((ring, i) => ({ ring, roll: hash01(i + 20, ymd) })).sort((a, b) => a.roll - b.roll).slice(0, HIGH_SHARE).forEach(({ ring }) => { ring.high = true; });
  return rings;
}

export function createLine(rings) {
  const state = { next: 0, points: 0, combo: 1, left: LINE_S, since: 0, over: null };
  return {
    state,
    step(dt, x, z, liftM) {
      if (state.over) return null;
      state.left = Math.max(0, state.left - dt);
      state.since += dt;
      const ring = rings[state.next];
      const inside = Math.hypot(x - ring.x, z - ring.z) <= RING_R_M;
      if (inside && (!ring.high || liftM >= RING_HIGH_M)) {
        state.combo = state.next > 0 && state.since <= COMBO_S ? Math.min(COMBO_MAX, state.combo + 1) : 1;
        const gain = (ring.high ? 200 : 100) * state.combo;
        state.points += gain;
        state.next++;
        state.since = 0;
        if (state.next === rings.length) {
          state.points += Math.round(state.left) * 10;
          state.over = 'win';
        }
        return { gain, high: ring.high };
      }
      if (state.left === 0) state.over = 'lose';
      return null;
    },
  };
}

export const PENALTY_GOAL = { x: 5.135, z: 9.84, yaw: 2.0774 };
export const PENALTY_SPOT = [13.8, 5.1];
export const GOAL_HALF_M = 3.06;
export const GOAL_TOP_M = 2.26;
export const SHOTS = 5;
export const GOALS_TO_WIN = 3;
const SWEEP_S = 1.9;
const AIM_WIDE = 1.14;
const DIVE_M = 1.95;
const KEEPER_WIDE_M = 1.05;
const KEEPER_TALL_M = 1.95;

export const sweepSide = (time) => Math.sin((time / SWEEP_S) * Math.PI * 2) * AIM_WIDE;
export const sweepHeight = (time) => (0.5 - 0.5 * Math.cos((time / SWEEP_S) * Math.PI * 2)) * AIM_WIDE;

export function keeperDive(sides, roll) {
  const lean = sides.length ? sides.reduce((a, b) => a + clamp(b, -1, 1), 0) / sides.length : 0;
  const left = clamp(0.38 - lean * 0.2, 0.15, 0.65);
  const right = clamp(0.38 + lean * 0.2, 0.15, 0.65);
  if (roll < left) return -1;
  return roll < left + right ? 1 : 0;
}

export function shotResult({ side, height, dive }) {
  const x = side * GOAL_HALF_M, y = height * GOAL_TOP_M;
  if (Math.abs(x) > GOAL_HALF_M - 0.11 || y > GOAL_TOP_M - 0.11) return 'out';
  const reach = dive === 0 ? KEEPER_WIDE_M * 0.8 : KEEPER_WIDE_M;
  return Math.abs(x - dive * DIVE_M) <= reach && y <= KEEPER_TALL_M ? 'saved' : 'goal';
}

export function createPenalty(random) {
  const state = { phase: 'side', time: 0, side: 0, height: 0, dive: 0, result: null, shot: 0, goals: 0, over: null };
  const sides = [];
  return {
    state,
    aim: () => ({ side: state.phase === 'side' ? sweepSide(state.time) : state.side, height: state.phase === 'height' ? sweepHeight(state.time) : state.height }),
    step(dt) {
      state.time += dt;
    },
    press() {
      if (state.phase === 'side') {
        state.side = sweepSide(state.time);
        state.phase = 'height';
        state.time = 0;
        return 'side';
      }
      if (state.phase !== 'height') return null;
      state.height = sweepHeight(state.time);
      state.dive = keeperDive(sides, random());
      state.result = shotResult(state);
      sides.push(state.side);
      state.shot++;
      if (state.result === 'goal') state.goals++;
      state.phase = 'fly';
      state.time = 0;
      return 'shot';
    },
    again() {
      if (state.phase !== 'fly') return;
      if (state.shot >= SHOTS) {
        state.over = state.goals >= GOALS_TO_WIN ? 'win' : 'lose';
        return;
      }
      Object.assign(state, { phase: 'side', time: 0, side: 0, height: 0, dive: 0, result: null });
    },
  };
}

export const TOWER = [-218.6, 196.4];
export const ARRIVAL = [-207, 208];

export function walkIntoPark(walk, zone) {
  if (walk.riding) walk.dismount();
  if (walk.seated) walk.standUp();
  const w = zone.toWorld(...ARRIVAL);
  const free = walk.freeNear(w.x, w.z, 6);
  if (!free || !walk.teleport(free.x, free.z)) return false;
  walk.turn(Math.atan2(TOWER[0] - ARRIVAL[0], ARRIVAL[1] - TOWER[1]), 0);
  return true;
}

const BRIDGE_NEAR_M = 1.8;
export function bridgeAt(crossings, x, z) {
  return crossings.findIndex(([ax, az, bx, bz]) => Math.hypot(x - (ax + bx) / 2, z - (az + bz) / 2) <= BRIDGE_NEAR_M);
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v, high) => (Number.isFinite(v) && v >= 0 && v <= high ? v : null);

export const emptySave = () => ({ v: 1, best: { climb: null, line: null, penalty: null }, ghost: null, words: [], bridges: [], gifts: {} });

export function readSave(raw, doc) {
  const save = emptySave();
  let old;
  try {
    old = JSON.parse(raw ?? 'null');
  } catch {
    return save;
  }
  if (!isObject(old) || old.v !== 1) return save;
  if (isObject(old.best)) {
    save.best.climb = count(old.best.climb, 3600);
    save.best.line = count(old.best.line, 100000);
    save.best.penalty = count(old.best.penalty, SHOTS);
  }
  const g = old.ghost;
  if (isObject(g) && Number.isInteger(g.ymd) && Array.isArray(g.trail) && g.trail.length <= 400 && g.trail.every((t) => Array.isArray(t) && count(t[0], 3600) !== null && Number.isInteger(t[1]) && t[1] >= 0)) save.ghost = { ymd: g.ymd, time: count(g.time, 3600) ?? 0, trail: g.trail.map(([t, id]) => [t, id]) };
  const words = new Set(doc.words.map((w) => w.id));
  if (Array.isArray(old.words)) save.words = [...new Set(old.words)].filter((id) => words.has(id));
  if (Array.isArray(old.bridges)) save.bridges = [...new Set(old.bridges)].filter((i) => Number.isInteger(i) && i >= 0 && i < 4);
  if (isObject(old.gifts)) for (const { id } of doc.gifts) if (Number.isInteger(old.gifts[id])) save.gifts[id] = old.gifts[id];
  return save;
}

export function openStore(doc, storage = () => globalThis.localStorage) {
  let memory = null;
  return {
    read() {
      try {
        return readSave(memory ?? storage().getItem(SAVE_KEY), doc);
      } catch {
        return readSave(memory, doc);
      }
    },
    write(save) {
      const raw = JSON.stringify(save);
      try {
        storage().setItem(SAVE_KEY, raw);
        memory = null;
      } catch {
        memory = raw;
      }
    },
  };
}

export function newGifts(save, doc, won, ymd) {
  const earned = {
    climb: won === 'climb',
    line: won === 'line',
    penalty: won === 'penalty',
    words: save.words.length >= doc.words.length,
    bridges: save.bridges.length >= 4,
  };
  const fresh = [];
  const give = (gift) => {
    save.gifts[gift.id] = ymd;
    fresh.push(gift.id);
  };
  for (const gift of doc.gifts) if (gift.rule !== 'all' && earned[gift.rule] && !save.gifts[gift.id]) give(gift);
  const others = doc.gifts.filter((g) => g.rule !== 'all');
  for (const gift of doc.gifts) if (gift.rule === 'all' && !save.gifts[gift.id] && others.every((g) => save.gifts[g.id])) give(gift);
  return fresh;
}

export function parkWords(save, doc) {
  return [
    ...doc.words.filter((w) => save.words.includes(w.id)).map((w) => ({ key: `r:${w.id}`, line: w.word })),
    ...doc.gifts.filter((g) => save.gifts[g.id]).map((g) => ({ key: `r:${g.id}`, line: g.word })),
  ];
}
