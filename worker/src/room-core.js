// The room logic of social v1 (docs/specs/social-v1.md 11a): who is near
// whom, chat delivery, voice pairs, the signalling relay, rate limits, bans.
//
// Pure: no Cloudflare API, no Node API, no await. The DO (worker/src/room.js),
// scripts/social-dev-server.mjs and the unit tests are its three users; each
// supplies the effects (`fx`) and the clock. Positions are world units (as the
// client sends them); every distance rule is in metres (world units x mpu).
//
// One flush (fanout) builds one `ps` per client from the grid, so outgoing
// messages grow with n, not n squared (9a). There is no periodic timer: the
// core keeps due times and asks the glue for one timeout for the soonest
// (fx.timer, 2d); every due time is at most 10 s away.

import { filterText } from './text-filter.js';
import { pickName } from './names.js';
import { PHRASES, REACTIONS } from './phrases.js';
import { ALPHABET } from './keys.js';
import { safeText } from '../../api/_report-core.js';

export const V = 1;
export const R = { view: 120, chat: 30, voice: 25, cut: 30, cell: 60 }; // metres
export const INVITE_CAP = 8;

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

// Every number of 6c, 6d and 6e, in one place.
export const LIMITS = {
  helloMs: 5 * SEC, // hello within 5 s of open, else 4001
  idleMs: 15 * MIN, // no message at all: 4012
  flushMs: 250, // pose flush (9a)
  countMs: 5 * SEC, // count at most once per 5 s per client (4c)
  settleMs: 5 * SEC, // settling after an accepted jump (6c)
  jumpMs: 10 * SEC, // one accepted jump per 10 s (6c)
  speed: 15, // m/s: scooter boost 11 m/s plus slack
  slack: 3, // m
  speedWindowMs: 2 * SEC,
  minDtS: 0.25,
  attempts: [4, MIN], // the 5th ignored-jump attempt in 60 s closes 4008
  pose: [5, SEC], // 5 p a second
  poseOver: [2, 10 * SEC], // the 3rd second over the limit in 10 s closes 4008
  sayGap: [1, 2 * SEC],
  sayMin: [8, MIN],
  sig: [60, 10 * SEC], // per pair, per side
  blocks: 20, // per session
  report: [3, 10 * MIN],
  invite: [3, HOUR],
  inviteNet: [6, HOUR],
  inviteCity: [20, HOUR],
  ice: [1, 20 * MIN], // client re-mint requests
  mint: [4, HOUR], // TURN mints per connection
  mintNet: [64, HOUR],
  telegram: [20, HOUR], // report messages per city (relayReport)
  connects: [40, MIN], // per network hash
  openPerNet: 32, // open room only
  netMessages: [600_000, HOUR],
  frameBytes: 8192,
  violations: 10,
  blockMs: 30 * MIN, // the network part of a block
  banMs: 30 * MIN,
  reportMs: 10 * MIN,
  reportNets: 3,
  lineMs: 5 * MIN,
  lines: 5,
  iceFreshMs: 25 * MIN,
  pairs: 6,
  resumeMs: 10 * MIN,
  resumeEveryMs: 5 * MIN,
  poseSaveMs: 2 * SEC,
  peakMs: 2 * MIN,
  viewMax: 24,
  climbs: [12, MIN],
  climbStartM: 30,
  climbCrowdM: 45,
  climbCountdownMs: 8 * SEC,
  climbJoinMs: 1.5 * SEC,
  climbLateMs: 1.5 * SEC,
  climbEarlyMs: 250,
  climbers: 4,
  hysteresis: 10, // m, on distance and on the nearest-view edge (4c)
};

const L = LIMITS;
const REASONS = ['abuse', 'sexual', 'spam', 'child', 'other'];
const DIRS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
const ID_RE = /^[a-hj-km-np-z2-9]{6}$/;
const CLOSE_NO_RESUME = new Set([4004, 4008]);

// A fixed-window counter (6e): O(1) in time and memory whatever the limit.
// hit(t): count one and say whether it is within the limit. ok(t): would the
// next hit be within it. over(t): this window already went over the limit.
export function counter(limit, windowMs) {
  let start = -Infinity;
  let n = 0;
  return {
    hit(t) {
      if (t - start >= windowMs) {
        start = t;
        n = 1;
      } else n += 1;
      return n <= limit;
    },
    ok(t) {
      return t - start >= windowMs || n < limit;
    },
    over(t) {
      return t - start < windowMs && n > limit;
    },
    start: () => start,
  };
}

const win = ([limit, ms]) => counter(limit, ms);
const r2 = (v) => Math.round(v * 100) / 100;

function utf8Len(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

function b64url(bytes) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += A[v >> 18] + A[(v >> 12) & 63] + A[(v >> 6) & 63] + A[v & 63];
  }
  if (i < bytes.length) {
    const v = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8);
    out += A[v >> 18] + A[(v >> 12) & 63];
    if (i + 1 < bytes.length) out += A[(v >> 6) & 63];
  }
  return out;
}

export function createRoom({ city, kind, cap, caps, exp = null, now, random, fx, version = 'dev', judge = null }) {
  const mpu = city.mpu;
  const box = city.box;
  const cellW = R.cell / mpu; // world units
  const invite = kind === 'invite';

  const conns = new Map(); // key -> connection
  const byId = new Map(); // id -> connection (after hello)
  const names = new Set();
  const grid = new Map(); // cell key -> Set of connections with a pose
  const nets = new Map(); // network hash -> per-network counters
  const cityInvites = win(L.inviteCity);
  const telegramBudget = win(L.telegram);

  let helloCount = 0;
  let lastFlush = -Infinity;
  let dirty = false; // something for the next fanout
  let nChanged = false; // the walker total changed since the last fanout
  let timerAt = Infinity;
  let inFanout = false;
  let peakDay = '';
  let peakToday = 0;
  let livePairs = 0;

  // ---- effects with guards -------------------------------------------------

  const send = (c, msg) => {
    if (!c.dead) fx.send(c.key, msg);
  };
  const log = (k, code, n = conns.size) => fx.log?.({ kind: k, code, n });

  function want(at) {
    if (at < timerAt) {
      timerAt = at;
      fx.timer(Math.max(0, at - now()));
    }
  }

  function netOf(net) {
    let s = nets.get(net);
    if (!s) {
      s = { open: 0, connects: win(L.connects), msgs: win(L.netMessages), mints: win(L.mintNet), invites: win(L.inviteNet), seenAt: 0 };
      nets.set(net, s);
    }
    return s;
  }

  // ---- connections ---------------------------------------------------------

  function newConn(key, net, t) {
    return {
      key,
      net,
      dead: false,
      hello: false,
      openedAt: t,
      id: null,
      name: null,
      resume: null,
      resumed: false,
      stats: true,
      x: null,
      z: null,
      yaw: 0,
      ride: 0,
      voice: false,
      ack16: false,
      view: L.viewMax,
      seen: new Set(), // ids of my view set
      links: new Map(), // other id -> pair (live or pending)
      iceAt: 0,
      blocks: [],
      blockedNets: [],
      lines: [],
      reports: [],
      jumpAt: 0,
      settleUntil: 0,
      held: null,
      climb: null,
      lastPoseAt: 0,
      lastMsgAt: t,
      joinedAt: 0,
      savedAt: 0,
      // memory only (reset by hibernation, 2d)
      cell: null,
      hist: [],
      moved: false,
      fullOwed: false,
      settlePending: false,
      poseUnsaved: false,
      checkAt: t, // the last count check
      countDue: 0,
      lastCount: null,
      resumeAt: t,
      minting: false,
      violations: 0,
      blockN: 0,
      w: {
        pose: win(L.pose),
        poseOver: win(L.poseOver),
        poseOverMark: -Infinity,
        attempts: win(L.attempts),
        sayGap: win(L.sayGap),
        sayMin: win(L.sayMin),
        report: win(L.report),
        invite: win(L.invite),
        ice: win(L.ice),
        climb: win(L.climbs),
        mint: win(L.mint),
      },
    };
  }

  function prune(c, t) {
    c.blockedNets = c.blockedNets.filter((e) => e.until > t);
    c.lines = c.lines.filter((l) => t - l.at < L.lineMs).slice(-L.lines);
    c.reports = c.reports.filter((r) => t - r.at < L.reportMs);
  }

  function attOf(c) {
    return {
      key: c.key,
      id: c.id,
      name: c.name,
      net: c.net,
      resume: c.resume,
      resumed: c.resumed,
      stats: c.stats,
      x: c.x,
      z: c.z,
      yaw: c.yaw,
      ride: c.ride,
      voice: c.voice,
      ack16: c.ack16,
      view: c.view,
      seen: [...c.seen],
      pairs: [...c.links.entries()].filter(([, p]) => p.live).map(([id]) => id),
      iceAt: c.iceAt,
      blocks: c.blocks,
      blockedNets: c.blockedNets,
      lines: c.lines,
      reports: c.reports,
      jumpAt: c.jumpAt,
      settleUntil: c.settleUntil,
      held: c.held,
      climb: c.climb,
      lastPoseAt: c.lastPoseAt,
      lastMsgAt: c.lastMsgAt,
      joinedAt: c.joinedAt,
      savedAt: c.savedAt,
    };
  }

  function save(c, t) {
    if (c.dead) return;
    prune(c, t);
    c.savedAt = t;
    c.poseUnsaved = false;
    fx.save(c.key, attOf(c));
  }

  const settling = (c, t) => t < c.settleUntil;
  const hasPose = (c) => c.hello && c.x !== null;
  const metres = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) * mpu;

  // The network part of a block hides only connections that arrived after the
  // block without a valid resume key (6d).
  function netBlocked(a, b, t) {
    if (b.resumed) return false;
    for (const e of a.blockedNets) if (e.net === b.net && e.until > t && b.joinedAt >= e.until - L.blockMs) return true;
    return false;
  }
  const blocked = (a, b, t) => a.blocks.includes(b.id) || b.blocks.includes(a.id) || netBlocked(a, b, t) || netBlocked(b, a, t);

  // ---- grid ----------------------------------------------------------------

  const cellOf = (x, z) => (Math.floor(x / cellW) + 4096) * 8192 + (Math.floor(z / cellW) + 4096);

  function placeCell(c) {
    const k = cellOf(c.x, c.z);
    if (k === c.cell) return;
    unplaceCell(c);
    let s = grid.get(k);
    if (!s) grid.set(k, (s = new Set()));
    s.add(c);
    c.cell = k;
  }

  function unplaceCell(c) {
    if (c.cell === null) return;
    const s = grid.get(c.cell);
    if (s) {
      s.delete(c);
      if (!s.size) grid.delete(c.cell);
    }
    c.cell = null;
  }

  // Others with a pose within radius metres: [{ o, d }]. Reads the cells a
  // circle of that radius touches, so a query crosses cell edges (4b).
  function near(c, radius) {
    const out = [];
    const r = Math.ceil(radius / R.cell);
    const ix = Math.floor(c.x / cellW);
    const iz = Math.floor(c.z / cellW);
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const s = grid.get((ix + dx + 4096) * 8192 + (iz + dz + 4096));
        if (!s) continue;
        for (const o of s) {
          if (o === c) continue;
          const d = metres(c, o);
          if (d <= radius) out.push({ o, d });
        }
      }
    }
    return out;
  }

  // ---- closing -------------------------------------------------------------

  function kill(c, code) {
    if (c.dead) return;
    fx.close(c.key, code);
    drop(c, code);
  }

  function drop(c, code) {
    if (c.dead) return;
    const t = now();
    for (const p of [...c.links.values()]) endPair(p, t);
    c.dead = true;
    conns.delete(c.key);
    unplaceCell(c);
    const s = nets.get(c.net);
    if (s) {
      s.open = Math.max(0, s.open - 1);
      s.seenAt = t;
    }
    if (c.hello) {
      byId.delete(c.id);
      names.delete(c.name);
      helloCount -= 1;
      nChanged = true;
      if (!CLOSE_NO_RESUME.has(code)) fx.resumePut(c.resume, { id: c.id, name: c.name, until: t + L.resumeMs });
    }
    log('close', code);
    dirty = true;
    want(Math.max(t, lastFlush + L.flushMs));
  }

  function violation(c) {
    c.violations += 1;
    if (c.violations >= L.violations) kill(c, 4008);
  }

  function notice(c, code) {
    send(c, { t: 'notice', code });
  }

  // Idle sockets (4012) and late hellos (4001); network entries that ended.
  function sweep(t) {
    for (const c of conns.values()) {
      if (t - c.lastMsgAt >= L.idleMs) kill(c, 4012);
      else if (!c.hello && t - c.openedAt >= L.helloMs) kill(c, 4001);
    }
    if (nets.size > conns.size + 64) {
      for (const [net, s] of nets) if (s.open === 0 && t - s.seenAt >= HOUR) nets.delete(net);
    }
  }

  // ---- ids -----------------------------------------------------------------

  function newId() {
    for (;;) {
      const id = Array.from(random(6), (b) => ALPHABET[b % 31]).join('');
      if (!byId.has(id)) return id;
    }
  }

  // ---- poses (6c) ----------------------------------------------------------

  function acceptPose(c, pose, t, jump) {
    if (jump) {
      c.jumpAt = t;
      c.settleUntil = t + L.settleMs;
      c.settlePending = true;
      c.hist = [];
      c.fullOwed = true;
      want(c.settleUntil);
    }
    c.held = null;
    c.x = pose.x;
    c.z = pose.z;
    c.yaw = pose.yaw;
    c.ride = pose.ride;
    placeCell(c);
    c.hist.push({ t, x: pose.x, z: pose.z });
    c.lastPoseAt = t;
    c.moved = true;
    c.poseUnsaved = true;
    dirty = true;
    if (t - c.savedAt >= L.poseSaveMs) save(c, t);
    else want(c.savedAt + L.poseSaveMs); // the last pose of a burst is saved within 2 s
  }

  const budget = (fromT, t) => L.speed * Math.max((t - fromT) / SEC, L.minDtS) + L.slack;

  function onPose(c, m, t) {
    if (!c.w.pose.hit(t)) {
      // one mark per 1 s window in which the pose counter refused
      const ws = c.w.pose.start();
      if (c.w.poseOverMark !== ws) {
        c.w.poseOverMark = ws;
        if (!c.w.poseOver.hit(t)) return kill(c, 4008);
      }
      return;
    }
    const { x, z, yaw } = m;
    if (![x, z, yaw].every((v) => typeof v === 'number' && Number.isFinite(v)) || !(x >= box.x0 && x <= box.x1 && z >= box.zN && z <= box.zS)) {
      return violation(c);
    }
    const pose = { x, z, yaw, ride: m.ride ? 1 : 0 };

    if (c.x === null) {
      // the first pose after hello: never a jump, but it starts settling and
      // counts as an accepted jump for the 10 s window
      acceptPose(c, pose, t, true);
      return afterPose(c, t);
    }
    while (c.hist.length > 1 && c.hist[0].t < t - L.speedWindowMs) c.hist.shift();
    const ref = c.hist[0] || { t: c.lastPoseAt, x: c.x, z: c.z };
    const d = Math.hypot(pose.x - ref.x, pose.z - ref.z) * mpu;
    if (d <= budget(ref.t, t)) {
      acceptPose(c, pose, t, false);
    } else if (t - c.jumpAt >= L.jumpMs) {
      acceptPose(c, pose, t, true);
    } else {
      // an ignored jump: keep the old position, hold the newest pose
      const h = c.held;
      const same = h && Math.hypot(pose.x - h.x, pose.z - h.z) * mpu <= budget(h.t, t);
      if (!same && !c.w.attempts.hit(t)) return kill(c, 4008);
      c.held = { ...pose, t };
      want(c.jumpAt + L.jumpMs);
      return;
    }
    afterPose(c, t);
  }

  function afterPose(c, t) {
    if (c.dead) return;
    if (t - lastFlush >= L.flushMs) fanout(t);
    else want(lastFlush + L.flushMs);
  }

  // ---- view sets, ps, count (4c) -------------------------------------------

  function viewOf(c, t) {
    const list = [];
    for (const { o, d } of near(c, R.view + L.hysteresis)) {
      if (!o.hello || blocked(c, o, t)) continue;
      if (c.seen.has(o.id)) list.push({ o, e: d - L.hysteresis });
      else if (d <= R.view) list.push({ o, e: d });
    }
    if (list.length > c.view) {
      list.sort((a, b) => a.e - b.e);
      list.length = c.view;
    }
    return list.map((v) => v.o);
  }

  const joinMsg = (o) => ({ t: 'join', id: o.id, name: o.name, voice: o.voice, x: r2(o.x), z: r2(o.z), yaw: r2(o.yaw), ride: o.ride });
  const psEntry = (o) => [o.id, r2(o.x), r2(o.z), r2(o.yaw), o.ride];

  function countFor(c, t) {
    let best = null;
    let bd = Infinity;
    if (c.x !== null) {
      for (const o of byId.values()) {
        if (o === c || o.x === null || c.seen.has(o.id) || blocked(c, o, t)) continue;
        const d = metres(c, o);
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
    }
    if (!best) return { n: helloCount, near: null };
    const a = ((Math.atan2(best.x - c.x, -(best.z - c.z)) * 180) / Math.PI + 360) % 360;
    return { n: helloCount, near: { dir: DIRS[Math.round(a / 45) % 8], m: Math.max(100, Math.round(bd / 100) * 100) } };
  }

  const sameCount = (a, b) => b && a.n === b.n && (a.near === b.near || (a.near && b.near && a.near.dir === b.near.dir && a.near.m === b.near.m));

  function fanout(t) {
    if (inFanout) return;
    inFanout = true;
    lastFlush = t;
    dirty = false;
    sweep(t);
    let movedAny = nChanged;
    // view sets first: every client against the poses of this flush
    for (const c of conns.values()) {
      if (c.dead || !hasPose(c)) continue;
      const next = viewOf(c, t);
      const nextIds = new Set();
      let changed = false;
      for (const o of next) nextIds.add(o.id);
      for (const id of c.seen) {
        if (!nextIds.has(id)) {
          send(c, { t: 'leave', id });
          changed = true;
        }
      }
      const list = [];
      for (const o of next) {
        if (!c.seen.has(o.id)) {
          send(c, joinMsg(o));
          if (o.climb && !o.climb.over) send(c, climbMsg(o, t));
          changed = true;
          if (c.fullOwed) list.push(psEntry(o));
        } else if (c.fullOwed || o.moved) list.push(psEntry(o));
      }
      c.seen = nextIds;
      if (list.length || c.fullOwed) {
        const ps = { t: 'ps', at: t, list };
        if (c.fullOwed) ps.full = true;
        send(c, ps);
      }
      c.fullOwed = false;
      if (changed) save(c, t);
    }
    for (const c of conns.values()) {
      if (c.moved) movedAny = true;
      c.moved = false;
    }
    pairing(t);
    // counts: at most one check per 5 s per client
    for (const c of conns.values()) {
      if (c.dead || !c.hello) continue;
      if (t - c.checkAt >= L.countMs) {
        c.checkAt = t;
        c.countDue = 0;
        const cnt = countFor(c, t);
        if (!sameCount(cnt, c.lastCount)) {
          c.lastCount = cnt;
          send(c, { t: 'count', ...cnt });
        }
      } else if (movedAny && !c.countDue) {
        c.countDue = c.checkAt + L.countMs;
        want(c.countDue);
      }
    }
    nChanged = false;
    peak(t);
    inFanout = false;
  }

  function peak(t) {
    const day = new Date(t).toISOString().slice(0, 10);
    if (day !== peakDay) {
      peakDay = day;
      peakToday = 0;
    }
    let n = 0;
    for (const c of byId.values()) if (c.stats && c.lastPoseAt && t - c.lastPoseAt <= L.peakMs) n += 1;
    if (n > peakToday) {
      peakToday = n;
      fx.stat('peak', n);
    }
  }

  // ---- voice pairs (3c) ----------------------------------------------------

  const fresh = (c, t) => c.iceAt > 0 && t - c.iceAt < L.iceFreshMs;
  const canVoice = (c, t) => !c.dead && c.voice && hasPose(c) && !settling(c, t);
  const other = (p, c) => (p.a === c ? p.b : p.a);

  function goLive(p, t) {
    p.live = true;
    livePairs += 1;
    send(p.a, { t: 'pair', with: p.b.id, polite: p.a.id < p.b.id });
    send(p.b, { t: 'pair', with: p.a.id, polite: p.b.id < p.a.id });
    save(p.a, t);
    save(p.b, t);
  }

  function endPair(p, t) {
    if (p.ended) return;
    p.ended = true;
    p.a.links.delete(p.b.id);
    p.b.links.delete(p.a.id);
    if (p.live) {
      livePairs -= 1;
      send(p.a, { t: 'unpair', with: p.b.id });
      send(p.b, { t: 'unpair', with: p.a.id });
      save(p.a, t);
      save(p.b, t);
    }
  }

  // A mint failed or a mint limit refused it: drop this side's pending pairs,
  // free their slots on both sides, tell this side only.
  function failSide(c, t) {
    for (const p of [...c.links.values()]) if (!p.live) endPair(p, t);
    notice(c, 'voice-off');
  }

  function promote(c, t) {
    for (const p of [...c.links.values()]) if (!p.live && fresh(p.a, t) && fresh(p.b, t)) goLive(p, t);
  }

  // -> true when a mint is in flight for c (new or already running)
  function requestMint(c, t) {
    if (c.minting) return true;
    const s = netOf(c.net);
    if (!c.w.mint.ok(t) || !s.mints.ok(t)) return false;
    c.w.mint.hit(t);
    s.mints.hit(t);
    c.minting = true;
    let p;
    try {
      p = Promise.resolve(fx.mintIce());
    } catch {
      p = Promise.resolve(null);
    }
    p.then(
      (set) => onMint(c, set),
      () => onMint(c, null),
    );
    return true;
  }

  function onMint(c, set) {
    c.minting = false;
    if (c.dead) return;
    const t = now();
    if (set && Array.isArray(set.servers)) {
      send(c, { t: 'ice', servers: set.servers, policy: set.policy === 'all' ? 'all' : 'relay' });
      c.iceAt = t;
      save(c, t);
      promote(c, t);
    } else failSide(c, t);
  }

  function form(a, b, t) {
    const p = { a, b, live: false, ended: false, sigA: win(L.sig), sigB: win(L.sig) };
    a.links.set(b.id, p);
    b.links.set(a.id, p);
    if (fresh(a, t) && fresh(b, t)) return goLive(p, t);
    for (const s of [a, b]) {
      if (p.ended) return;
      if (!fresh(s, t) && !requestMint(s, t)) failSide(s, t);
    }
  }

  function pairing(t) {
    // ends: distance over the cut (5 m hysteresis), voice off, block, settling
    for (const c of conns.values()) {
      for (const p of [...c.links.values()]) {
        if (p.a !== c) continue;
        const o = p.b;
        if (!canVoice(c, t) || !canVoice(o, t) || blocked(c, o, t) || metres(c, o) > R.cut) endPair(p, t);
      }
    }
    // new pairs, nearest first, while both sides have a free slot
    for (const c of conns.values()) {
      if (!canVoice(c, t) || !c.ack16 || c.links.size >= L.pairs) continue;
      const cand = near(c, R.voice).filter(({ o }) => canVoice(o, t) && o.ack16 && !c.links.has(o.id) && !blocked(c, o, t));
      cand.sort((a, b) => a.d - b.d);
      for (const { o } of cand) {
        if (c.links.size >= L.pairs) break;
        if (o.links.size >= L.pairs || c.links.has(o.id)) continue;
        form(c, o, t);
        if (c.dead || !c.voice) break;
      }
    }
  }

  // ---- messages ------------------------------------------------------------

  function onHello(c, m, t) {
    if (m.v !== V || m.city !== city.id) return kill(c, 4001);
    let rec = typeof m.resume === 'string' && m.resume.length <= 64 ? fx.resumeGet(m.resume) : null;
    if (rec && (!(rec.until > t) || byId.has(rec.id) || !ID_RE.test(rec.id))) rec = null;
    if (rec) {
      c.id = rec.id;
      c.name = names.has(rec.name) ? pickName(random, names) : rec.name;
      c.resume = m.resume;
      c.resumed = true;
    } else {
      c.id = newId();
      c.name = pickName(random, names);
      c.resume = b64url(random(16));
    }
    const view = Number.isInteger(m.view) ? m.view : L.viewMax;
    c.view = Math.min(L.viewMax, Math.max(1, view));
    c.blocks = Array.isArray(m.blocks) ? m.blocks.filter((id) => typeof id === 'string' && ID_RE.test(id)).slice(0, L.blocks) : [];
    c.ack16 = m.ack16 === true;
    c.stats = m.stats !== false;
    c.hello = true;
    c.joinedAt = t;
    byId.set(c.id, c);
    names.add(c.name);
    helloCount += 1;
    nChanged = true;
    c.resumeAt = t;
    fx.resumePut(c.resume, { id: c.id, name: c.name, until: t + L.resumeMs });
    if (c.stats) fx.stat('sessions', 1);
    const count = countFor(c, t);
    c.lastCount = count;
    c.checkAt = t;
    send(c, {
      t: 'welcome',
      v: V,
      id: c.id,
      name: c.name,
      resume: c.resume,
      caps: { text: !!caps.text, voice: !!caps.voice },
      r: { view: R.view, chat: R.chat, voice: R.voice, cut: R.cut },
      mpu,
      exp: invite ? exp : null,
      count,
      ...(judge && { climb: 1 }),
    });
    save(c, t);
    log('welcome', 0, helloCount);
    peak(t);
    dirty = true;
    want(Math.max(t, lastFlush + L.flushMs));
  }

  function onSay(c, m, t) {
    let kind = null;
    if (typeof m.phrase === 'string' && Object.hasOwn(PHRASES, m.phrase)) kind = 'phrase';
    else if (typeof m.react === 'string' && Object.hasOwn(REACTIONS, m.react)) kind = 'react';
    else if (typeof m.text === 'string') kind = 'text';
    if (!kind) return violation(c);
    if (kind === 'text' && !caps.text) return violation(c);
    if (m.ack16 === true) c.ack16 = true;
    if (c.x === null || settling(c, t)) return notice(c, 'settling');
    if (!c.w.sayGap.ok(t) || !c.w.sayMin.ok(t)) return notice(c, 'slow');
    c.w.sayGap.hit(t);
    c.w.sayMin.hit(t);
    let value = m[kind];
    let line;
    if (kind === 'text') {
      if (!c.ack16) return notice(c, 'ack16');
      const f = filterText(m.text);
      if (!f.ok) return f.reason === 'empty' || f.reason === 'long' ? violation(c) : notice(c, 'filtered');
      value = f.text;
      line = f.text;
    } else line = kind === 'phrase' ? PHRASES[value].en : REACTIONS[value];
    const msg = { t: 'said', from: c.id, [kind]: value };
    for (const { o } of near(c, R.chat)) {
      if (o.hello && !settling(o, t) && !blocked(c, o, t)) send(o, msg);
    }
    c.lines.push({ at: t, s: line });
    save(c, t);
  }

  function onVoice(c, m, t) {
    if (typeof m.on !== 'boolean') return violation(c);
    if (m.ack16 === true) c.ack16 = true;
    if (m.on) {
      if (!caps.voice) return violation(c);
      if (!c.ack16) return notice(c, 'ack16');
      if (c.voice) return;
    } else if (!c.voice) return;
    c.voice = m.on;
    for (const o of byId.values()) if (o.seen.has(c.id)) send(o, { t: 'mic', id: c.id, on: c.voice });
    save(c, t);
    dirty = true;
    want(Math.max(t, lastFlush + L.flushMs));
  }

  function onIce(c, t) {
    let live = false;
    for (const p of c.links.values()) if (p.live) live = true;
    if (!live || c.minting || !c.w.ice.ok(t)) return;
    c.w.ice.hit(t);
    if (!requestMint(c, t)) notice(c, 'voice-off');
  }

  function onSig(c, m, t) {
    const p = typeof m.to === 'string' ? c.links.get(m.to) : null;
    const body = m.sdp !== undefined ? { sdp: m.sdp } : m.cand !== undefined ? { cand: m.cand } : null;
    if (!p || !p.live || !body) return violation(c);
    if (!(p.a === c ? p.sigA : p.sigB).hit(t)) return violation(c);
    send(other(p, c), { t: 'sig', from: c.id, ...body });
  }

  function onBlock(c, m, t) {
    if (typeof m.id !== 'string' || !ID_RE.test(m.id)) return violation(c);
    if (c.blockN >= L.blocks) return;
    c.blockN += 1;
    if (m.id === c.id) return;
    if (!c.blocks.includes(m.id)) {
      c.blocks.push(m.id);
      if (c.blocks.length > L.blocks) c.blocks.shift();
    }
    const o = byId.get(m.id);
    if (o) {
      c.blockedNets = c.blockedNets.filter((e) => e.until > t && e.net !== o.net);
      c.blockedNets.push({ net: o.net, until: t + L.blockMs });
      if (c.blockedNets.length > L.blocks) c.blockedNets.shift();
    }
    save(c, t);
    dirty = true;
    want(Math.max(t, lastFlush + L.flushMs));
  }

  function reportText(o, by, reason, t) {
    const iso = new Date(t).toISOString();
    const cell = o.x === null ? '?' : `${Math.floor(o.x / cellW)},${Math.floor(o.z / cellW)}`;
    const lines = o.lines.filter((l) => t - l.at < L.lineMs).slice(-L.lines);
    return [
      `[social] ${city.id} · ${kind} · ${reason}`,
      `reported: ${safeText(o.name)} (id ${o.id})  by: ${safeText(by.name)}`,
      `cell ${cell} · ${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC · version ${safeText(version || 'dev')}`,
      'last lines of the reported walker (at most 5, at most 5 min old):',
      ...(lines.length ? lines.map((l) => `> ${safeText(l.s)}`) : ['> (none)']),
    ].join('\n');
  }

  function onReport(c, m, t) {
    if (typeof m.id !== 'string' || !REASONS.includes(m.reason)) return violation(c);
    const o = byId.get(m.id);
    if (!o || o === c) return;
    if (!c.w.report.hit(t)) return notice(c, 'slow');
    o.reports = o.reports.filter((r) => t - r.at < L.reportMs && r.net !== c.net);
    o.reports.push({ net: c.net, at: t });
    const text = reportText(o, c, m.reason, t);
    const sent = invite ? Promise.resolve().then(() => fx.telegram(text)) : relayReport(text);
    sent.catch(() => false);
    if (o.reports.length >= L.reportNets) {
      fx.banPut(o.net, t + L.banMs);
      fx.stat('bans', 1);
      kill(o, 4004);
    } else save(o, t);
  }

  function relayReport(text) {
    if (invite) return Promise.resolve(false);
    const t = now();
    fx.stat('reports', 1);
    if (!telegramBudget.hit(t)) {
      fx.stat('report_fail', 1);
      return Promise.resolve(false);
    }
    return Promise.resolve()
      .then(() => fx.telegram(text))
      .then(
        (ok) => {
          if (!ok) fx.stat('report_fail', 1);
          return !!ok;
        },
        () => {
          fx.stat('report_fail', 1);
          return false;
        },
      );
  }

  function onInvite(c, t) {
    if (invite) return violation(c);
    const s = netOf(c.net);
    if (!c.w.invite.ok(t) || !s.invites.ok(t) || !cityInvites.ok(t)) return notice(c, 'slow');
    c.w.invite.hit(t);
    s.invites.hit(t);
    cityInvites.hit(t);
    Promise.resolve()
      .then(() => fx.mintInvite())
      .then(
        (r) => {
          if (!r) return;
          fx.stat('invites', 1);
          if (!c.dead) send(c, { t: 'invite', code: r.code, exp: r.exp });
        },
        () => {},
      );
  }

  const climbMsg = (o, t) => ({ t: 'climb', id: o.id, race: o.climb.race, in: o.climb.at - t, hold: o.climb.hold, ms: o.climb.ms });

  function tellClimb(c, msg) {
    send(c, msg);
    for (const o of byId.values()) if (o.seen.has(c.id) && !blocked(c, o, now())) send(o, msg);
  }

  function endClimb(c, over, t) {
    c.climb.over = over;
    tellClimb(c, { t: 'climb', id: c.id, race: c.climb.race, over, ms: c.climb.ms });
    save(c, t);
  }

  const towerM = (c) => Math.hypot(c.x - city.tower.x, c.z - city.tower.z) * mpu;

  function openRace(c, ymd, t) {
    const runners = new Map();
    for (const o of byId.values()) {
      if (o === c || !o.climb || o.climb.at < t + L.climbJoinMs || o.climb.ymd !== ymd) continue;
      runners.set(o.climb.race, [...(runners.get(o.climb.race) || []), o]);
    }
    for (const [race, list] of runners) {
      if (list.length < L.climbers && !list.some((o) => blocked(c, o, t))) return { race, at: list[0].climb.at };
    }
    return null;
  }

  function startClimb(c, ymd, t) {
    const refuse = () => send(c, { t: 'climb', id: c.id, over: 'off' });
    if (c.climb && !c.climb.over) endClimb(c, 'fall', t);
    if (!c.w.climb.hit(t) || c.x === null || towerM(c) > L.climbStartM || !judge.isToday(ymd, t)) return refuse();
    const climb = judge.start(ymd);
    if (!climb) return refuse();
    const crowd = [...byId.values()].some((o) => o !== c && o.x !== null && towerM(o) <= L.climbCrowdM && !(o.climb && !o.climb.over && o.climb.at <= t) && !blocked(c, o, t));
    const race = openRace(c, ymd, t) || { race: `${c.id}-${t}`, at: crowd ? t + L.climbCountdownMs : t };
    c.climb = { ...climb, ...race };
    tellClimb(c, climbMsg(c, t));
    save(c, t);
  }

  function onClimb(c, m, t) {
    if (!judge) return violation(c);
    if (Number.isInteger(m.day)) return startClimb(c, m.day, t);
    const climb = c.climb;
    if (m.end === true) {
      if (climb && !climb.over) endClimb(c, 'fall', t);
      return;
    }
    if (!Number.isInteger(m.hold) || !Number.isInteger(m.ms)) return violation(c);
    if (!climb || climb.over) return;
    const since = t - climb.at;
    const onTime = m.ms <= since + L.climbEarlyMs && m.ms >= since - L.climbLateMs;
    if (!onTime || !judge.move(climb, m.hold, m.ms)) return endClimb(c, 'off', t);
    tellClimb(c, { t: 'climb', id: c.id, race: climb.race, hold: m.hold, ms: m.ms });
    if (climb.over) endClimb(c, climb.over, t);
    else save(c, t);
  }

  // ---- the contract (11a) --------------------------------------------------

  return {
    admit({ net }) {
      const t = now();
      sweep(t);
      const no = (code) => {
        log('refuse', code);
        return { ok: false, code };
      };
      if (invite && t >= exp) return no(4011);
      if (fx.banGet(net) > t) return no(4004);
      const s = netOf(net);
      s.seenAt = t;
      if (!invite && s.open >= L.openPerNet) return no(4029);
      if (!s.connects.hit(t)) return no(4029);
      if (s.msgs.over(t)) return no(4029);
      if (conns.size >= cap) {
        fx.stat('full', 1);
        return no(4003);
      }
      return { ok: true };
    },

    open(key, { net }) {
      const t = now();
      const c = newConn(key, net, t);
      conns.set(key, c);
      const s = netOf(net);
      s.open += 1;
      s.seenAt = t;
      fx.save(key, attOf(c));
      want(t + L.helloMs);
    },

    message(key, frame) {
      const c = conns.get(key);
      if (!c) return;
      const t = now();
      if (invite && t >= exp) return kill(c, 4011);
      c.lastMsgAt = t;
      if (!netOf(c.net).msgs.hit(t)) return kill(c, 4029);
      if (typeof frame !== 'string' || frame.length > L.frameBytes || (frame.length > L.frameBytes / 3 && utf8Len(frame) > L.frameBytes)) return violation(c);
      let m;
      try {
        m = JSON.parse(frame);
      } catch {
        return violation(c);
      }
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return violation(c);
      if (!c.hello) return m.t === 'hello' ? onHello(c, m, t) : kill(c, 4001);
      if (t - c.resumeAt >= L.resumeEveryMs) {
        c.resumeAt = t;
        fx.resumePut(c.resume, { id: c.id, name: c.name, until: t + L.resumeMs });
        save(c, t);
      }
      switch (m.t) {
        case 'p':
          return onPose(c, m, t);
        case 'say':
          return onSay(c, m, t);
        case 'voice':
          return onVoice(c, m, t);
        case 'ice':
          return onIce(c, t);
        case 'sig':
          return onSig(c, m, t);
        case 'block':
          return onBlock(c, m, t);
        case 'report':
          return onReport(c, m, t);
        case 'invite':
          return onInvite(c, t);
        case 'climb':
          return onClimb(c, m, t);
        default:
          return violation(c); // a second hello, or an unknown t
      }
    },

    closed(key) {
      const c = conns.get(key);
      if (c) drop(c, 1000);
    },

    // [{ key, att }] after hibernation: grid, view sets from seen (no join),
    // live pairs (no pair message), iceAt, reports, lines. Sends nothing.
    restore(list) {
      const t = now();
      for (const { key, att } of list) {
        if (!att || conns.has(key)) continue;
        const c = newConn(key, att.net, t);
        for (const f of ['id', 'name', 'resume', 'resumed', 'stats', 'x', 'z', 'yaw', 'ride', 'voice', 'ack16', 'view', 'iceAt', 'blocks', 'blockedNets', 'lines', 'reports', 'jumpAt', 'settleUntil', 'held', 'climb', 'lastPoseAt', 'lastMsgAt', 'joinedAt', 'savedAt']) {
          if (att[f] !== undefined) c[f] = att[f];
        }
        c.blocks = [...(c.blocks || [])];
        c.blockedNets = [...(c.blockedNets || [])];
        c.lines = [...(c.lines || [])];
        c.reports = [...(c.reports || [])];
        c.seen = new Set(att.seen || []);
        c.hello = !!att.id;
        c.restoredPairs = att.pairs || [];
        conns.set(key, c);
        netOf(c.net).open += 1;
        if (c.hello) {
          byId.set(c.id, c);
          names.add(c.name);
          helloCount += 1;
          if (c.x !== null) {
            placeCell(c);
            c.hist = [{ t: c.lastPoseAt, x: c.x, z: c.z }];
          }
          if (c.settleUntil > t) {
            c.settlePending = true;
            want(c.settleUntil);
          }
          if (c.held) want(c.jumpAt + L.jumpMs);
        } else want(t + L.helloMs);
      }
      for (const c of conns.values()) {
        for (const id of c.restoredPairs || []) {
          const o = byId.get(id);
          if (!o || c.links.has(id) || !(o.restoredPairs || []).includes(c.id)) continue;
          const p = { a: c, b: o, live: true, ended: false, sigA: win(L.sig), sigB: win(L.sig) };
          c.links.set(o.id, p);
          o.links.set(c.id, p);
          livePairs += 1;
        }
      }
      for (const c of conns.values()) delete c.restoredPairs;
    },

    // The timeout asked for with fx.timer fired: every due task of 2d, then
    // the next timeout.
    flush() {
      const t = now();
      timerAt = Infinity;
      sweep(t);
      let next = Infinity;
      let need = dirty;
      for (const c of conns.values()) {
        if (!c.hello) {
          next = Math.min(next, c.openedAt + L.helloMs);
          continue;
        }
        if (c.held) {
          if (t - c.jumpAt >= L.jumpMs) {
            const h = c.held;
            acceptPose(c, h, t, true); // re-sync at 10 s (6c)
            need = true;
          } else next = Math.min(next, c.jumpAt + L.jumpMs);
        }
        if (c.settlePending) {
          if (t >= c.settleUntil) {
            c.settlePending = false;
            need = true;
          } else next = Math.min(next, c.settleUntil);
        }
        if (c.countDue) {
          if (t >= c.countDue) need = true;
          else next = Math.min(next, c.countDue);
        }
        if (c.poseUnsaved) {
          if (t - c.savedAt >= L.poseSaveMs) save(c, t);
          else next = Math.min(next, c.savedAt + L.poseSaveMs);
        }
      }
      if (need) {
        if (t - lastFlush >= L.flushMs) fanout(t);
        else next = Math.min(next, lastFlush + L.flushMs);
      }
      if (dirty) next = Math.min(next, Math.max(t, lastFlush + L.flushMs));
      for (const c of conns.values()) if (c.countDue) next = Math.min(next, Math.max(c.countDue, lastFlush + L.flushMs));
      if (next < Infinity) want(next);
    },

    relayReport,

    stats() {
      let pending = 0;
      let voice = 0;
      for (const c of conns.values()) {
        if (c.voice) voice += 1;
        for (const p of c.links.values()) if (!p.live && p.a === c) pending += 1;
      }
      return { n: helloCount, cells: grid.size, pairs: livePairs, pending, voice };
    },
  };
}
