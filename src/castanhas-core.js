export const GAME = 'castanhas';
export const SELLER = 'castanhas';
export const CUSTOMERS = ['avo', 'musica', 'estudante', 'vizinha', 'bola'];
export const HOT_S = 90;
export const SPILL = 6;
export const MOST_POINTS = CUSTOMERS.length * 100;
export const DELIVER_M = 6;
export const EMBER = 5;
export const EMBER_APART_M = 22;
export const EMBER_REACH_M = 2.6;
const STEP_M = 4;
const JOIN_M = 5;
const AHEAD_M = 14;
const AHEAD_LEAST_M = 4;
const KEEP = 0.7;
const REACH_M = 30;
const SPILL_AGAIN_S = 1;
const CRASH_FROM_KMH = 8;

export function createRun() {
  const state = { time: 0, heat: 100, points: 0, left: [...CUSTOMERS], spills: 0, embers: 0, over: false };
  let spilledAt = -Infinity;
  return {
    state,
    step(dt) {
      if (state.over) return;
      state.time += dt;
      state.heat = Math.max(0, state.heat - (100 / HOT_S) * dt);
      if (state.heat === 0) state.over = true;
    },
    spill() {
      if (state.over || state.time - spilledAt < SPILL_AGAIN_S) return false;
      spilledAt = state.time;
      state.spills++;
      state.heat = Math.max(1, state.heat - SPILL);
      return true;
    },
    warm() {
      if (state.over) return false;
      state.embers++;
      state.heat = Math.min(100, state.heat + EMBER);
      return true;
    },
    deliver(id) {
      if (state.over || !state.left.includes(id)) return 0;
      const given = Math.ceil(state.heat);
      state.left = state.left.filter((one) => one !== id);
      state.points += given;
      if (!state.left.length) state.over = true;
      return given;
    },
  };
}

export const crashed = (beforeKmh, nowKmh) => beforeKmh > CRASH_FROM_KMH && nowKmh < 0;

export function nearestOf(places, from) {
  let best = null;
  for (const place of places) {
    const away = Math.hypot(place.x - from.x, place.z - from.z);
    if (!best || away < best.away) best = { place, away };
  }
  return best;
}

const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function sampled(way, step) {
  const spots = [{ x: way[0][0], z: way[0][1] }];
  for (let i = 1; i < way.length; i++) {
    const [ax, az] = way[i - 1], [bx, bz] = way[i];
    const parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let n = 1; n <= parts; n++) spots.push({ x: ax + ((bx - ax) * n) / parts, z: az + ((bz - az) * n) / parts });
  }
  return spots;
}

export function createStreets(ways, unitsPerMetre) {
  const nodes = [], links = [], fields = new Map(), doors = new Map();
  const link = (a, b) => {
    const long = apart(nodes[a], nodes[b]);
    links[a].push([b, long]);
    links[b].push([a, long]);
  };
  const joinDoor = (name, node) => {
    if (doors.has(name)) link(doors.get(name), node);
    else doors.set(name, node);
  };
  for (const [id, way] of Object.entries(ways)) {
    const [from, to] = id.split('-'), first = nodes.length;
    for (const spot of sampled(way, STEP_M * unitsPerMetre)) {
      nodes.push(spot);
      links.push([]);
      if (nodes.length - 1 > first) link(nodes.length - 2, nodes.length - 1);
    }
    for (let a = first; a < nodes.length; a++) for (let b = 0; b < first; b++) {
      if (apart(nodes[a], nodes[b]) < JOIN_M * unitsPerMetre) link(a, b);
    }
    joinDoor(from, first);
    joinDoor(to, nodes.length - 1);
  }
  const nearestNode = (from) => nodes.reduce((best, node, i) => (apart(node, from) < apart(nodes[best], from) ? i : best), 0);

  function nodeInReach(from, clear) {
    const near = nodes.map((node, i) => [apart(node, from), i]).filter(([away]) => away < REACH_M * unitsPerMetre).sort((a, b) => a[0] - b[0]);
    return near.find(([, i]) => clear(from, nodes[i]))?.[1] ?? nearestNode(from);
  }

  function fieldTo(goal) {
    const root = nearestNode(goal), long = nodes.map(() => Infinity), next = nodes.map(() => -1), open = new Set([root]);
    long[root] = 0;
    while (open.size) {
      let at = -1;
      for (const one of open) if (at < 0 || long[one] < long[at]) at = one;
      open.delete(at);
      for (const [to, step] of links[at]) {
        if (long[at] + step >= long[to]) continue;
        long[to] = long[at] + step;
        next[to] = at;
        open.add(to);
      }
    }
    return { long, next };
  }
  const fieldOf = (place) => {
    if (!fields.has(place.id)) fields.set(place.id, fieldTo(place));
    return fields.get(place.id);
  };

  return {
    guide(from, places, clear = () => true, kept = null) {
      if (!places.length) return null;
      const start = nodeInReach(from, clear), off = apart(nodes[start], from);
      const far = (one) => fieldOf(one).long[start] * (one.id === kept ? KEEP : 1);
      const place = places.reduce((best, one) => (far(one) < far(best) ? one : best));
      const { long, next } = fieldOf(place);
      const goalOf = (node) => (next[node] < 0 ? place : nodes[node]);
      let at = start, left = AHEAD_M * unitsPerMetre, aim = goalOf(start);
      while (left > 0 && next[at] >= 0) {
        left -= apart(nodes[at], nodes[next[at]]);
        at = next[at];
        if (clear(from, goalOf(at), apart(from, aim) < AHEAD_LEAST_M * unitsPerMetre)) aim = goalOf(at);
      }
      const { x, z } = aim;
      return { place, away: long[start] + off, ahead: { x, z } };
    },
    embers(people) {
      const clear = EMBER_APART_M * unitsPerMetre, laid = [];
      for (const node of nodes) {
        if (people.every((one) => apart(one, node) >= clear / 2) && laid.every((one) => apart(one, node) >= clear)) laid.push(node);
      }
      return laid;
    },
  };
}

export const heatBar = (heat, cells = 8) => '▮'.repeat(Math.ceil((heat / 100) * cells)).padEnd(cells, '▯');
