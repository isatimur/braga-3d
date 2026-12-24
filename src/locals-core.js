export const SAVE_KEY = 'braga-locals-v1';
export const BEAT_S = 0.56;
export const COUNT_IN = 4;
export const CLAPS = 8;
export const CLAP_WINDOW_S = 0.16;
export const CLAPS_TO_WIN = 5;
export const TOUCH_WINDOW_S = 0.17;
const FIRST_FLIGHT_S = 1.2;
const SHORTEST_FLIGHT_S = 0.68;
const FASTER_EACH_TOUCH_S = 0.045;

export const TUNE = [
  [0, 74], [0.5, 78], [1, 81], [1.5, 78], [2, 79], [2.5, 76], [3, 74],
  [4, 73], [4.5, 76], [5, 79], [5.5, 76], [6, 78], [6.5, 74], [7, 69],
  [8, 71], [8.5, 74], [9, 78], [9.5, 74], [10, 76], [10.5, 73], [11, 74],
];
export const BASS = [50, 57, 50, 57, 45, 52, 50, 57, 55, 50, 45, 50];
export const pitchOf = (midi) => 440 * 2 ** ((midi - 69) / 12);

const isDay = (value) => Number.isInteger(value) && value > 20000000 && value < 21000000;
const wholeOf = (value) => (Number.isInteger(value) && value > 0 ? value : 0);

export function cleanSave(raw, ids, songOf = null) {
  let found = null;
  try {
    found = JSON.parse(raw);
  } catch {
    found = null;
  }
  const good = found && typeof found === 'object' && found.v === 1 ? found : {};
  const met = {};
  for (const id of ids) if (isDay(good.met?.[id])) met[id] = good.met[id];
  return { v: 1, met, keepups: wholeOf(good.keepups), asked: wholeOf(good.asked), told: wholeOf(good.told), party: good.party === true, ...(songOf ? { song: songOf(good.song) } : {}) };
}

export function createStore(ids, storage, songOf = null) {
  let memory = null;
  const blocked = (error) => {
    if (!memory) console.info(`[braga] locals: the save stays in memory (${error?.name ?? error})`);
  };
  function read() {
    if (memory) return structuredClone(memory);
    try {
      return cleanSave(storage().getItem(SAVE_KEY), ids, songOf);
    } catch (error) {
      blocked(error);
      memory = cleanSave(null, ids, songOf);
      return structuredClone(memory);
    }
  }
  function update(change) {
    const save = read();
    change(save);
    if (!memory) {
      try {
        storage().setItem(SAVE_KEY, JSON.stringify(save));
        return save;
      } catch (error) {
        blocked(error);
      }
    }
    memory = structuredClone(save);
    return save;
  }
  return { read, update };
}

export const metCount = (save) => Object.keys(save.met).length;

export function wayTo(from, to, unitsPerMetre) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const turn = Math.atan2(dx, -dz) - from.yaw;
  const quarter = Math.round(Math.atan2(Math.sin(turn), Math.cos(turn)) / (Math.PI / 2));
  const side = { 0: 'ahead', 1: 'right', '-1': 'left' }[quarter] ?? 'behind';
  return { metres: Math.max(10, Math.round(Math.hypot(dx, dz) / unitsPerMetre / 10) * 10), side };
}

export function clapsOnBeat(taps, lateS = 0) {
  const scored = taps.filter((tap) => tap >= COUNT_IN * BEAT_S + lateS - CLAP_WINDOW_S);
  const free = [...scored];
  let good = 0;
  for (let k = 0; k < CLAPS; k++) {
    const beat = (COUNT_IN + k) * BEAT_S + lateS;
    const at = free.findIndex((tap) => Math.abs(tap - beat) <= CLAP_WINDOW_S);
    if (at < 0) continue;
    free.splice(at, 1);
    good++;
  }
  const stray = Math.max(0, scored.length - CLAPS);
  return Math.max(0, good - stray);
}

export function flightS(count, steady) {
  return steady ? FIRST_FLIGHT_S : Math.max(SHORTEST_FLIGHT_S, FIRST_FLIGHT_S - FASTER_EACH_TOUCH_S * count);
}

export function createKeepUps({ steady = false } = {}) {
  let left = 0, touch = flightS(0, steady), now = 0, count = 0, over = false;
  return {
    get count() { return count; },
    get over() { return over; },
    get height() {
      const along = Math.min(1, Math.max(0, (now - left) / (touch - left)));
      return 4 * along * (1 - along);
    },
    get ready() { return !over && Math.abs(now - touch) <= TOUCH_WINDOW_S; },
    update(dt) {
      if (over) return;
      now += dt;
      if (now > touch + TOUCH_WINDOW_S) over = true;
    },
    tap() {
      if (over) return false;
      if (Math.abs(now - touch) > TOUCH_WINDOW_S) {
        over = true;
        return false;
      }
      count++;
      left = touch;
      touch += flightS(count, steady);
      return true;
    },
  };
}

export const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
