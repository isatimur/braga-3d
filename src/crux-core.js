export const TOP_ROW = 19;
export const ROW_M = 0.42;
export const LOW_M = 0.55;
export const LIMBS = ['leftHand', 'rightHand', 'leftFoot', 'rightFoot'];
export const START = [3, 3, 0, 0];
export const FALLS = 3;
export const STAR_TIME_S = [60, 50, 40];
const CLIP_ROWS = [7, 13];
const GOLD_ROWS = [6, 10, 16];
const STRETCH_ROWS = 4;
const CHAIN_S = 2.65;
const DRAIN = [0.45, 0.9, 1.5];
const STRETCH_DRAIN = [0.5, 0.9, 1.7];
const FOOT_GAIN = 1.73;
const GOLD_GAIN = 7;
const CLIP_GAIN = 10;
const RED_COST = 8;
const GOLD_POINTS = 125;

const isFoot = (limb) => limb >= 2;

function typeOf(level, row, side) {
  if (row === TOP_ROW) return 'finish';
  if (CLIP_ROWS.includes(row)) return 'clip';
  if (GOLD_ROWS.indexOf(row) % 2 === side) return 'gold';
  if (level > 0 && row > 3 && row % 3 === side && (level === 2 || (row + level) % 4)) return 'red';
  return 'regular';
}

export function cruxLayout(level) {
  let seed = 381 + level * 37;
  const roll = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const holds = [];
  for (let row = 0; row <= TOP_ROW; row++) {
    const middle = (0.12 + 0.08 * level) * Math.sin(row * (0.43 + 0.06 * level));
    const half = 0.27 + 0.1 * roll();
    for (const side of [0, 1]) {
      const across = middle + (side ? 1 : -1) * half + (roll() - 0.5) * 0.1;
      holds.push({ id: row * 2 + side, row, side, across, height: LOW_M + row * ROW_M + (roll() - 0.5) * 0.07, type: typeOf(level, row, side) });
    }
  }
  return holds;
}

export const goldCount = (holds) => holds.filter((h) => h.type === 'gold').length;

export function createCrux(level) {
  const holds = cruxLayout(level);
  const state = { level, rows: [...START], energy: 100, time: 0, phase: 'ready', falls: 0, points: 0, chain: 0, gold: new Set(), clips: 0 };
  let lastMove = -10;
  let kept = { rows: [...START], points: 0, gold: [] };

  const holdOf = (limb) => holds[state.rows[limb] * 2 + (limb % 2)];
  const stretch = () => Math.max(state.rows[0], state.rows[1]) - Math.min(state.rows[2], state.rows[3]);
  const canMove = (limb, hold) => {
    if (!hold || hold.side !== limb % 2 || (state.phase !== 'ready' && state.phase !== 'go')) return false;
    const [lh, rh, lf, rf] = state.rows;
    const rise = hold.row - state.rows[limb];
    if (rise < 1 || rise > 2 || hold.row > state.rows[limb ^ 1] + 2) return false;
    if (isFoot(limb)) return hold.row < Math.min(lh, rh);
    return hold.row <= Math.min(lf, rf) + STRETCH_ROWS;
  };
  const moves = () => LIMBS.flatMap((_, limb) => holds.filter((hold) => canMove(limb, hold)).map((hold) => ({ limb, hold })));
  const worth = ({ limb, hold }) => {
    const rise = hold.row - state.rows[limb];
    const slips = hold.type === 'red' && !isFoot(limb) ? 5 : 0;
    const legs = isFoot(limb) ? (stretch() >= STRETCH_ROWS ? 8 : -3) : 0;
    return rise * 3 - slips + legs + (state.rows[limb] < state.rows[limb ^ 1] ? 2 : 0);
  };
  const hint = () => moves().sort((a, b) => worth(b) - worth(a))[0] ?? null;

  function fall() {
    state.energy = 0;
    state.falls++;
    state.chain = 0;
    state.phase = state.falls >= FALLS ? 'lost' : 'caught';
  }

  return {
    state,
    holds,
    holdOf,
    moves,
    hint,
    move(limb, hold) {
      if (!canMove(limb, hold)) return null;
      const rise = hold.row - state.rows[limb];
      state.phase = 'go';
      state.rows[limb] = hold.row;
      state.chain = state.time - lastMove <= CHAIN_S ? state.chain + 1 : 1;
      lastMove = state.time;
      const gold = hold.type === 'gold' && !isFoot(limb) && !state.gold.has(hold.id);
      const slip = hold.type === 'red' && !isFoot(limb);
      if (gold) state.gold.add(hold.id);
      let change = isFoot(limb) ? rise * FOOT_GAIN : -(rise * (2 + 0.1 * level) + (rise === 2 ? 0.6 : 0) + (slip ? RED_COST : 0));
      if (gold) change += GOLD_GAIN;
      const clip = state.clips < CLIP_ROWS.length && Math.min(state.rows[0], state.rows[1]) >= CLIP_ROWS[state.clips];
      if (clip) {
        state.clips++;
        change += CLIP_GAIN;
      }
      state.energy = Math.min(100, state.energy + change);
      state.points += rise * (10 + Math.min(10, state.chain)) + (gold ? GOLD_POINTS : 0);
      if (clip) kept = { rows: [...state.rows], points: state.points, gold: [...state.gold] };
      if (hold.type !== 'finish' && state.energy <= 0) fall();
      else if (hold.type === 'finish') {
        state.phase = 'won';
        state.energy = Math.max(0, state.energy);
        state.points = Math.max(0, state.points + Math.round(state.energy * 5) + Math.max(0, 1000 - Math.floor(state.time * 12)) - state.falls * 350);
      }
      return { gold, slip, clip };
    },
    step(dt) {
      if (state.phase !== 'go') return;
      state.time += dt;
      state.energy -= dt * (DRAIN[level] + (stretch() >= STRETCH_ROWS ? STRETCH_DRAIN[level] : 0));
      if (state.time - lastMove > CHAIN_S) state.chain = 0;
      if (state.energy <= 0) fall();
    },
    hangOn() {
      if (state.phase !== 'caught') return;
      Object.assign(state, { rows: [...kept.rows], points: kept.points, gold: new Set(kept.gold), energy: 100, phase: 'go' });
      lastMove = -10;
    },
    stars() {
      const won = state.phase === 'won';
      return { clean: won && state.falls === 0, gold: won && state.gold.size === goldCount(holds), fast: won && state.time <= STAR_TIME_S[level] };
    },
  };
}

export const starCount = (stars) => Object.values(stars).filter(Boolean).length;

function firstPick(all, way) {
  const fits = {
    up: (m) => !isFoot(m.limb), down: (m) => isFoot(m.limb), left: (m) => m.hold.side === 0, right: (m) => m.hold.side === 1,
  }[way];
  const handsThenLowest = (a, b) => isFoot(a.limb) - isFoot(b.limb) || a.hold.row - b.hold.row;
  const lowest = (a, b) => a.hold.row - b.hold.row;
  return all.filter(fits).sort(handsThenLowest)[0] ?? all.sort(lowest)[0] ?? null;
}

export function steer(crux, from, way) {
  const all = crux.moves();
  if (!from) return firstPick(all, way);
  if (way === 'left' || way === 'right') {
    const side = way === 'right' ? 1 : 0;
    const cost = (m) => Math.abs(m.hold.row - from.hold.row) + (isFoot(m.limb) === isFoot(from.limb) ? 0 : 0.5);
    return all.filter((m) => m.hold.side === side).sort((a, b) => cost(a) - cost(b))[0] ?? from;
  }
  const column = all.filter((m) => m.hold.side === from.hold.side).sort((a, b) => a.hold.row - b.hold.row);
  const at = column.findIndex((m) => m.hold.id === from.hold.id && m.limb === from.limb);
  return column[Math.min(column.length - 1, Math.max(0, at + (way === 'up' ? 1 : -1)))] ?? from;
}

export const readCruxSave = (old) => [0, 1, 2].map((level) => {
  const one = Array.isArray(old) ? old[level] : null;
  const fine = one && Number.isFinite(one.points) && one.points >= 0 && one.points < 100000 && Number.isInteger(one.stars) && one.stars >= 0 && one.stars <= 3;
  return fine ? { points: one.points, stars: one.stars } : null;
});
