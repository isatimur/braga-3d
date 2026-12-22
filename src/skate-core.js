import { backInside, inPlayArea, nearestOnPath, pointOnPath, RAILS, surfaceAt, swapAxes, toPark, toPlan } from './skate-park.js';

const GRAVITY = 9.8;
const STEP_S = 1 / 180;
const PUSH = 4.2;
const PUSH_TOP = 6.4;
const TOP_SPEED = 10.5;
const BRAKE = 6;
const DRAG = 0.1;
const TURN = 2.5;
const DOWNHILL_TURN = 1.6;
const JUMP = 3.7;
const LEAVE_SPEED = 1.2;
const WALL_M = 0.28;
const WALL_FALL_SPEED = 5;
const HARD_LANDING = 9;
const LIP_IN_SPEED = 0.4;
const LIP_KEEP = 0.94;
const LIP_MIN_RISE = 1.8;
const JUMP_KEPT_S = 0.12;
const SPIN = 6.2;
const SPIN_OFF = Math.PI / 3;
const TRICK_SLACK_S = 0.1;
const GRIND_REACH_M = 0.42;
const GRIND_MIN = 1.4;
const GRIND_PULL = 2.6;
const GRIND_AGAIN_S = 0.3;
const SLIDE_TURN = Math.PI / 4;
const FALL_S = 1.25;
export const BANK_S = 1.3;
export const SESSION_S = 90;
export const LINE_TO_WIN = 1500;
const TRAIL_EVERY_S = 0.08;
const TRAIL_MAX = 420;
const COMBO_MAX = 10;
const SMALL_AIR_M = 0.35;

export const TRICKS = {
  kickflip: { seconds: 0.44, points: 150 },
  heelflip: { seconds: 0.46, points: 170 },
  shove: { seconds: 0.38, points: 120 },
  grab: { seconds: 0.5, points: 220 },
};
const BASE = { ollie: 40, air: 80, spin: 110, grind: 100, slide: 140 };
const PER = { air: 120, grind: 110, slide: 130 };

export const [START_X, START_Z] = toPark(61, 4.2);
export const START_HEADING = Math.atan2(...swapAxes(-1, 0).map((v, i) => (i ? -v : v)));

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const headingTo = (dx, dz) => Math.atan2(dx, -dz);
const planDir = (heading) => swapAxes(Math.sin(heading), -Math.cos(heading));

export const trickPoints = ({ id, amount = 0 }) => Math.round(TRICKS[id]?.points ?? (id === 'spin' ? BASE.spin * amount : BASE[id] + (PER[id] ?? 0) * amount));

export function scoreLine(tricks) {
  const seen = new Map();
  let base = 0, combo = 0;
  for (const trick of tricks) {
    const before = seen.get(trick.id) ?? 0;
    seen.set(trick.id, before + 1);
    base += trickPoints(trick) / (1 + before);
    if (trick.id !== 'ollie') combo++;
  }
  const times = clamp(combo, 1, COMBO_MAX);
  return { base: Math.round(base), combo: times, total: Math.round(base) * times };
}

export function createSkater({ x = START_X, z = START_Z, heading = START_HEADING } = {}) {
  const [s0, t0] = toPlan(x, z);
  const body = {
    x, z, y: surfaceAt(s0, t0).height, heading, speed: 0, mode: 'roll', vx: 0, vy: 0, vz: 0,
    spin: 0, turned: 0, slope: [0, 0], trick: null, trickLeft: 0, air: 0, high: 0, vert: false, vertTurn: 0, rail: null, fall: 0,
  };
  let s = s0, t = t0, rest = 0, jumpAsked = Infinity, wasGrinding = Infinity, done = [], grindFor = 0, takeOff = 0;
  let events = [];
  const say = (id, more = {}) => events.push({ id, ...more });

  const moveTo = (ns, nt) => {
    s = ns;
    t = nt;
    [body.x, body.z] = toPark(s, t);
  };
  function fallOver(why) {
    body.mode = 'fall';
    body.fall = FALL_S;
    body.trick = null;
    body.rail = null;
    done = [];
    say('fall', { why });
  }
  function leaveGround(vs, vt, vy) {
    [body.vx, body.vz] = swapAxes(vs, vt);
    Object.assign(body, { vy, mode: 'air', air: 0, spin: 0, high: 0, trick: null, vertTurn: 0, vert: false });
    takeOff = body.y;
  }
  function overLip(ground, dir, along) {
    const steep = Math.hypot(...ground.slope);
    const up = ground.slope.map((v) => v / steep);
    const flat = along / Math.hypot(1, dir[0] * ground.slope[0] + dir[1] * ground.slope[1]);
    const climb = flat * (dir[0] * up[0] + dir[1] * up[1]);
    const side = flat * (dir[1] * up[0] - dir[0] * up[1]);
    const vy = Math.sqrt(Math.max(0, along * along - side * side)) * LIP_KEEP;
    if (climb <= 0 || vy < LIP_MIN_RISE) return false;
    leaveGround(-up[0] * LIP_IN_SPEED - up[1] * side, -up[1] * LIP_IN_SPEED + up[0] * side, vy);
    body.vert = true;
    body.vertTurn = (wrap(headingTo(body.vx, body.vz) - body.heading) || Math.PI) / ((2 * vy) / GRAVITY);
    return true;
  }

  function roll(dt, ix, iz) {
    const ground = surfaceAt(s, t);
    const dir = planDir(body.heading);
    const rise = dir[0] * ground.slope[0] + dir[1] * ground.slope[1];
    const sin = rise / Math.hypot(1, rise), cos = 1 / Math.hypot(1, rise);
    if (iz > 0.1 && body.speed < PUSH_TOP) body.speed += PUSH * iz * dt;
    if (iz < -0.1) body.speed = Math.max(0, body.speed + BRAKE * iz * dt);
    body.speed = Math.min(TOP_SPEED, body.speed - (GRAVITY * sin + DRAG * body.speed) * dt);
    if (body.speed < 0) {
      body.speed = -body.speed;
      body.heading = wrap(body.heading + Math.PI);
      body.turned = Math.PI - body.turned;
      return;
    }
    const steep = Math.hypot(...ground.slope);
    body.heading += ix * TURN * dt * clamp(0.35 + body.speed / 4, 0, 1);
    if (steep > 0.1) {
      const down = headingTo(...swapAxes(-ground.slope[0], -ground.slope[1]));
      body.heading += Math.sin(wrap(down - body.heading)) * Math.min(1, steep) * DOWNHILL_TURN * dt / Math.max(1, body.speed / 2);
    }
    body.heading = wrap(body.heading);
    if (jumpAsked < JUMP_KEPT_S) {
      jumpAsked = Infinity;
      const vs = dir[0] * body.speed * cos, vt = dir[1] * body.speed * cos;
      leaveGround(vs, vt, body.speed * sin + JUMP);
      say('jump');
      return;
    }
    const go = body.speed * cos * dt;
    const ns = s + dir[0] * go, nt = t + dir[1] * go;
    if (!inPlayArea(ns, nt)) {
      const edge = backInside(ns, nt);
      const side = Math.sign(dir[0] * edge.dir[0] + dir[1] * edge.dir[1]) || 1;
      const away = [edge.dir[0] * side + edge.inward[0] * 0.25, edge.dir[1] * side + edge.inward[1] * 0.25];
      body.heading = headingTo(...swapAxes(...away));
      body.speed *= 0.75;
      moveTo(edge.s, edge.t);
      body.y = surfaceAt(s, t).height;
      say('bump');
      return;
    }
    const next = surfaceAt(ns, nt);
    if (next.height - body.y > WALL_M + Math.max(0, rise) * go) {
      if (body.speed > WALL_FALL_SPEED) {
        fallOver('wall');
        return;
      }
      body.heading = wrap(body.heading + Math.PI);
      body.turned = Math.PI - body.turned;
      body.speed = Math.min(1, body.speed * 0.3);
      say('bump');
      return;
    }
    const nextRise = dir[0] * next.slope[0] + dir[1] * next.slope[1];
    const vy = body.speed * sin, nextVy = (body.speed * nextRise) / Math.hypot(1, nextRise);
    const drop = body.y - next.height > 0.1;
    if (drop || vy - nextVy > LEAVE_SPEED) {
      if (ground.vert && Math.hypot(...next.slope) < Math.hypot(...ground.slope) / 2 && overLip(ground, dir, body.speed)) return;
      if (drop || vy > LEAVE_SPEED) {
        leaveGround(dir[0] * body.speed * cos, dir[1] * body.speed * cos, vy);
        moveTo(ns, nt);
        return;
      }
    }
    moveTo(ns, nt);
    body.y = next.height;
    body.slope = next.slope;
  }

  function land(ground) {
    const halves = Math.round(body.spin / Math.PI);
    const twist = Math.abs(body.spin - halves * Math.PI);
    const unfinished = body.trick && body.trick !== 'grab' && body.trickLeft > TRICK_SLACK_S;
    let [vs, vt] = swapAxes(body.vx, body.vz);
    const flat = Math.hypot(vs, vt), steep = Math.hypot(...ground.slope);
    if (flat < 0.5 && steep > 0.1) [vs, vt] = ground.slope.map((v) => -v / steep);
    else if (flat < 0.05) [vs, vt] = planDir(body.heading);
    const long = Math.hypot(vs, vt);
    const dir = [vs / long, vt / long];
    const rise = dir[0] * ground.slope[0] + dir[1] * ground.slope[1];
    const speed = (flat + body.vy * rise) / Math.hypot(1, rise);
    const impact = Math.abs(body.vy - flat * rise) / Math.hypot(1, rise);
    body.y = ground.height;
    body.slope = ground.slope;
    if (unfinished || twist > SPIN_OFF || impact > HARD_LANDING) {
      fallOver(unfinished ? 'trick' : twist > SPIN_OFF ? 'spin' : 'hard');
      return;
    }
    if (body.trick) done.push({ id: body.trick });
    if (halves) done.push({ id: 'spin', amount: Math.abs(halves) });
    if (body.vert) done.push({ id: 'air', amount: +body.high.toFixed(1) });
    else if (!done.length && body.high > SMALL_AIR_M) done.push({ id: 'ollie' });
    body.heading = headingTo(...swapAxes(...dir));
    body.speed = Math.max(0, speed);
    if (halves % 2) body.turned = Math.PI - body.turned;
    Object.assign(body, { mode: 'roll', spin: 0, trick: null, vert: false });
    say('land', { tricks: done, impact });
    done = [];
  }

  function catchRail() {
    if (wasGrinding < GRIND_AGAIN_S || body.vy > 0.6) return false;
    const [vs, vt] = swapAxes(body.vx, body.vz);
    for (const rail of RAILS) {
      const over = body.y - rail.height;
      if (over < -0.18 || over > 0.3) continue;
      const near = nearestOnPath(rail.points, rail.closed, s, t);
      const along = vs * near.dir[0] + vt * near.dir[1];
      if (near.far > GRIND_REACH_M || Math.abs(along) < GRIND_MIN || Math.abs(along) < Math.hypot(vs, vt) * 0.5) continue;
      if (body.trick && body.trick !== 'grab' && body.trickLeft > TRICK_SLACK_S) continue;
      if (body.trick) done.push({ id: body.trick });
      const halves = Math.round(body.spin / Math.PI);
      const across = Math.abs(body.spin - halves * Math.PI) > SLIDE_TURN;
      if (halves && !across) done.push({ id: 'spin', amount: Math.abs(halves) });
      if (halves % 2 && !across) body.turned = Math.PI - body.turned;
      const way = Math.sign(along);
      body.rail = { rail, at: near.at, way, across };
      body.heading = headingTo(...swapAxes(near.dir[0] * way, near.dir[1] * way));
      Object.assign(body, { mode: 'grind', speed: Math.max(GRIND_PULL, Math.abs(along)), y: rail.height, trick: null, spin: 0, vert: false, slope: [0, 0], vy: 0 });
      moveTo(near.s, near.t);
      grindFor = 0;
      say('grind', { rail: rail.id });
      return true;
    }
    return false;
  }

  function fly(dt, ix) {
    body.air += dt;
    body.vy -= GRAVITY * dt;
    body.y += body.vy * dt;
    body.high = Math.max(body.high, body.y - takeOff);
    body.spin += ix * SPIN * dt;
    if (body.vert) body.heading = wrap(body.heading + body.vertTurn * dt);
    if (body.trick) body.trickLeft = Math.max(0, body.trickLeft - dt);
    const [vs, vt] = swapAxes(body.vx, body.vz);
    let ns = s + vs * dt, nt = t + vt * dt;
    if (!inPlayArea(ns, nt)) {
      const edge = backInside(ns, nt);
      const along = vs * edge.dir[0] + vt * edge.dir[1];
      [body.vx, body.vz] = swapAxes(edge.dir[0] * along + edge.inward[0] * 0.3, edge.dir[1] * along + edge.inward[1] * 0.3);
      ns = edge.s;
      nt = edge.t;
    }
    const ground = surfaceAt(ns, nt);
    if (ground.height - body.y > WALL_M) {
      if (Math.hypot(vs, vt) > WALL_FALL_SPEED) {
        body.y = Math.max(body.y, surfaceAt(s, t).height);
        fallOver('wall');
        return;
      }
      body.vx = body.vz = 0;
      const here = surfaceAt(s, t);
      if (body.y <= here.height) land(here);
      return;
    }
    moveTo(ns, nt);
    if (catchRail()) return;
    if (body.y <= ground.height && body.vy <= Math.max(0, body.speed)) land(ground);
  }

  function grind(dt) {
    const { rail, way, across } = body.rail;
    grindFor += dt;
    body.speed = Math.max(0, body.speed - 0.5 * dt);
    let at = body.rail.at + body.speed * way * dt;
    if (rail.closed) at = (at + rail.length) % rail.length;
    const spot = at < 0 || at > rail.length ? null : pointOnPath(rail.points, rail.closed, at);
    const hop = jumpAsked < JUMP_KEPT_S;
    if (hop) jumpAsked = Infinity;
    if (spot) {
      body.rail.at = at;
      body.heading = headingTo(...swapAxes(spot.dir[0] * way, spot.dir[1] * way));
      moveTo(spot.s, spot.t);
    }
    if (spot && !hop && body.speed > 1) return;
    const [vs, vt] = planDir(body.heading).map((v) => v * Math.max(1.5, body.speed));
    const finished = { id: across ? 'slide' : 'grind', amount: +grindFor.toFixed(1) };
    leaveGround(vs, vt, hop ? JUMP * 0.92 : 0.6);
    done.push(finished);
    body.rail = null;
    wasGrinding = 0;
    if (hop) say('jump');
  }

  return {
    body,
    jump() {
      jumpAsked = 0;
    },
    trick(id) {
      if (body.mode !== 'air' || body.trick || !TRICKS[id]) return false;
      body.trick = id;
      body.trickLeft = TRICKS[id].seconds;
      say('trick', { trick: id });
      return true;
    },
    airLeft() {
      if (body.mode !== 'air') return 0;
      const over = Math.max(0, body.y - surfaceAt(s, t).height);
      return (body.vy + Math.sqrt(Math.max(0, body.vy * body.vy + 2 * GRAVITY * over))) / GRAVITY;
    },
    step(dt, ix = 0, iz = 0) {
      events = [];
      rest = Math.min(0.1, rest + dt);
      while (rest >= STEP_S) {
        rest -= STEP_S;
        wasGrinding += STEP_S;
        if (body.trick && body.mode === 'air' && body.trickLeft === 0 && body.trick !== 'grab') {
          done.push({ id: body.trick });
          body.trick = null;
        }
        if (body.mode === 'roll') roll(STEP_S, ix, iz);
        else if (body.mode === 'air') fly(STEP_S, ix);
        else if (body.mode === 'grind') grind(STEP_S);
        else {
          body.fall -= STEP_S;
          body.speed = 0;
          const here = surfaceAt(s, t);
          body.y = here.height;
          body.slope = here.slope;
          if (body.fall <= 0) Object.assign(body, { mode: 'roll', spin: 0, turned: 0, vert: false });
        }
        jumpAsked += STEP_S;
      }
      return events;
    },
  };
}

export function pressButton(skater, ix, iz) {
  const left = skater.airLeft();
  if (skater.body.mode === 'air' && left > JUMP_KEPT_S) skater.trick(chooseTrick(ix, iz, left));
  else if (skater.body.mode !== 'fall') skater.jump();
}

export function chooseTrick(ix, iz, airLeft) {
  if (iz < -0.5) return 'shove';
  if (Math.abs(ix) > 0.5) return 'heelflip';
  return airLeft > 0.8 ? 'grab' : 'kickflip';
}

export function createSession(skater) {
  const state = { left: SESSION_S, tricks: [], since: 0, best: 0, bestTrail: [], total: 0, over: null };
  let trail = [], nextPoint = 0;
  const point = () => [skater.body.x, skater.body.y, skater.body.z].map((v) => +v.toFixed(2));
  const drop = () => {
    state.tricks = [];
    trail = [];
  };
  return {
    state,
    score: () => scoreLine(state.tricks),
    step(dt, ix, iz) {
      if (state.over) return [];
      state.left = Math.max(0, state.left - dt);
      state.since += dt;
      nextPoint -= dt;
      const { body } = skater;
      const out = skater.step(dt, ix, iz);
      if (nextPoint <= 0 && body.mode !== 'fall') {
        nextPoint = TRAIL_EVERY_S;
        trail.push(point());
        if (trail.length > TRAIL_MAX) trail.shift();
        if (!state.tricks.length && body.mode === 'roll' && trail.length > 12) trail.shift();
      }
      const extra = [];
      for (const e of out) {
        if (e.id === 'fall') {
          if (state.tricks.length) extra.push({ id: 'dropped', points: scoreLine(state.tricks).total });
          drop();
        }
        if (e.id !== 'land') continue;
        if (e.tricks.length) {
          state.tricks.push(...e.tricks);
          state.since = 0;
        }
      }
      if (body.mode !== 'roll') state.since = 0;
      if (state.tricks.length && body.mode === 'roll' && (state.since > BANK_S || state.left === 0)) {
        const { total } = scoreLine(state.tricks);
        state.total += total;
        const record = total > state.best;
        if (record) {
          state.best = total;
          state.bestTrail = trail.slice();
        }
        extra.push({ id: 'banked', points: total, record });
        drop();
      }
      if (state.left === 0 && (body.mode === 'roll' || body.mode === 'fall')) state.over = state.best >= LINE_TO_WIN ? 'win' : 'lose';
      return [...out, ...extra];
    },
  };
}
