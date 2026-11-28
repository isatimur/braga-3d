// Social v1 room core (worker/src/room-core.js), docs/specs/social-v1.md 12b:
// fake connections, a fake clock and seeded random bytes. The filter cases
// live in text-filter.test.mjs, the keys.js and forward.js cases in
// social-keys.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoom, counter, R, V, INVITE_CAP, LIMITS } from '../worker/src/room-core.js';
import { CITIES, inBox } from '../worker/src/cities.js';
import { pickName, ANIMALS, COLOURS } from '../worker/src/names.js';
import { PHRASES, REACTIONS } from '../worker/src/phrases.js';
import { icePolicy } from '../src/social-ice.js';

const CITY = CITIES.braga;
const MPU = CITY.mpu;
const S = { x: -194.735, z: 1.659 }; // walk.probe.start of perf/budgets.json
const u = (m) => m / MPU; // metres -> world units
const SEC = 1000;
const MIN = 60 * SEC;
const FW_HASH = String.fromCharCode(0xff03);
const settle = () => new Promise((r) => setImmediate(r));

function seeded(seed) {
  let s = seed >>> 0;
  return (n) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      out[i] = s >>> 24;
    }
    return out;
  };
}

// A room with in-memory effects. h.advance(ms) moves the fake clock and runs
// flush() whenever the asked timeout comes due, as the glue does.
function makeRoom(o = {}) {
  const h = {
    t: Date.UTC(2026, 10, 28, 12, 0, 0),
    timerAt: null,
    sent: new Map(),
    log: [],
    closed: new Map(),
    atts: new Map(),
    bans: o.bans || new Map(),
    resumes: o.resumes || new Map(),
    stats: [],
    tg: [],
    tgResult: true,
    mintMode: 'auto',
    mints: [],
    mintCalls: 0,
    invites: 0,
  };
  if (o.t) h.t = o.t;
  h.fx = {
    send(k, m) {
      if (!h.sent.has(k)) h.sent.set(k, []);
      h.sent.get(k).push(m);
      h.log.push({ k, m, t: h.t });
    },
    close(k, code) {
      h.closed.set(k, code);
      h.atts.delete(k);
    },
    save: (k, a) => h.atts.set(k, JSON.parse(JSON.stringify(a))),
    timer(ms) {
      const at = h.t + ms;
      if (h.timerAt === null || at < h.timerAt) h.timerAt = at;
    },
    banGet: (net) => h.bans.get(net) || 0,
    banPut: (net, until) => h.bans.set(net, until),
    resumeGet(k) {
      const r = h.resumes.get(k);
      return r && r.until > h.t ? { ...r } : null;
    },
    resumePut: (k, rec) => h.resumes.set(k, { ...rec }),
    stat: (f, n) => h.stats.push([f, n]),
    mintIce() {
      h.mintCalls += 1;
      if (h.mintMode === 'auto') return Promise.resolve({ servers: [{ urls: ['turn:turn.example:3478'], username: 'u', credential: 'c' }], policy: 'relay' });
      if (h.mintMode === 'null') return Promise.resolve(null);
      return new Promise((res) => h.mints.push(res));
    },
    mintInvite() {
      h.invites += 1;
      return Promise.resolve({ code: 'abcdefghjkmnpqrstuvwx', exp: h.t + 24 * 60 * MIN });
    },
    telegram(text) {
      h.tg.push(text);
      return Promise.resolve(h.tgResult);
    },
    log() {},
  };
  const build = () =>
    createRoom({ city: CITY, kind: o.kind || 'open', cap: o.cap ?? 160, caps: o.caps || { text: true, voice: true }, exp: o.exp ?? null, now: () => h.t, random: seeded(o.seed || 7), fx: h.fx });
  h.room = build();
  h.advance = (ms) => {
    const end = h.t + ms;
    while (h.timerAt !== null && h.timerAt <= end) {
      h.t = Math.max(h.t, h.timerAt);
      h.timerAt = null;
      h.room.flush();
    }
    h.t = end;
  };
  // hibernation: a new core from the saved attachments, the sockets stay
  h.rebuild = () => {
    h.timerAt = null;
    h.room = build();
    h.room.restore([...h.atts].map(([key, att]) => ({ key, att })));
  };
  let n = 0;
  h.connect = (opt = {}) => {
    const key = opt.key || `k${++n}`;
    const net = opt.net || `net-${key}`;
    const a = h.room.admit({ net });
    if (!a.ok) return { refused: a.code };
    h.room.open(key, { net });
    const c = client(h, key, net);
    if (opt.hello !== false) c.send({ v: 1, t: 'hello', city: 'braga', room: null, lang: 'en', resume: null, view: 24, blocks: [], ack16: true, ...opt.hello });
    if (opt.at) c.pose(...opt.at);
    return c;
  };
  // connected, posed, then 5.5 s so settling is over (12c "started")
  h.started = (list) => {
    const cs = list.map((o) => h.connect(o));
    h.advance(5500);
    return cs;
  };
  h.keepAlive = (cs, ms) => {
    for (let t = 0; t < ms; t += MIN) {
      h.advance(MIN);
      for (const c of cs) if (!c.closed) c.repose();
    }
  };
  return h;
}

function client(h, key, net) {
  return {
    key,
    net,
    xm: 0,
    zm: 0,
    get msgs() {
      return h.sent.get(key) || [];
    },
    of(t) {
      return this.msgs.filter((m) => m.t === t);
    },
    clear() {
      h.sent.set(key, this.of('welcome')); // keep the welcome: it holds my id
    },
    raw(s) {
      h.room.message(key, s);
    },
    send(m) {
      h.room.message(key, JSON.stringify(m));
    },
    // a pose in metres from the probe start
    pose(xm, zm, yaw = 0, ride = 0) {
      this.xm = xm;
      this.zm = zm;
      this.send({ t: 'p', x: S.x + u(xm), z: S.z + u(zm), yaw, ride });
    },
    repose() {
      this.pose(this.xm, this.zm);
    },
    get welcome() {
      return this.of('welcome')[0];
    },
    get id() {
      return this.welcome?.id;
    },
    get closed() {
      return h.closed.get(key);
    },
    close() {
      h.room.closed(key);
      h.atts.delete(key);
    },
    // the ids of my view set, from join and leave in order
    get view() {
      const s = new Set();
      for (const m of this.msgs) {
        if (m.t === 'join') s.add(m.id);
        if (m.t === 'leave') s.delete(m.id);
      }
      return s;
    },
    saidFrom(id) {
      return this.of('said').filter((m) => m.from === id);
    },
    notices() {
      return this.of('notice').map((m) => m.code);
    },
  };
}

// Walk c to (xm, zm) in steps of 2 m every 250 ms (8 m/s): every pose is a step.
function walkTo(h, c, xm, zm) {
  const d = Math.hypot(xm - c.xm, zm - c.zm);
  const steps = Math.max(1, Math.ceil(d / 2));
  const x0 = c.xm;
  const z0 = c.zm;
  for (let i = 1; i <= steps; i++) {
    h.advance(250);
    c.pose(x0 + ((xm - x0) * i) / steps, z0 + ((zm - z0) * i) / steps);
  }
}

// ---- join, welcome, cap, resume, names, hello ------------------------------

test('welcome carries v, id, name, resume, caps, radii, mpu, exp and count', () => {
  const h = makeRoom({ caps: { text: false, voice: false } });
  const a = h.connect();
  const w = a.welcome;
  assert.equal(w.v, V);
  assert.match(w.id, /^[a-hj-km-np-z2-9]{6}$/);
  assert.match(w.name, new RegExp(`^(${ANIMALS.join('|')}) (${COLOURS.join('|')}) [1-9][0-9]$`));
  assert.match(w.resume, /^[A-Za-z0-9_-]{22}$/);
  assert.deepEqual(w.caps, { text: false, voice: false });
  assert.deepEqual(w.r, { view: 120, chat: 30, voice: 25, cut: 30 });
  assert.equal(w.mpu, 4);
  assert.equal(w.exp, null);
  assert.deepEqual(w.count, { n: 1, near: null });
  assert.deepEqual(h.stats.filter(([f]) => f === 'sessions'), [['sessions', 1]]);
});

test('cap: the walker over the cap gets 4003 and counts as full', () => {
  const h = makeRoom({ cap: 2 });
  h.connect();
  h.connect();
  assert.deepEqual(h.connect(), { refused: 4003 });
  assert.deepEqual(h.stats.filter(([f]) => f === 'full'), [['full', 1]]);
});

test('resume: a valid key keeps id and name; another room, a live id, an ended row give a new id', () => {
  const h = makeRoom();
  const a = h.connect();
  const { id, name, resume } = a.welcome;
  a.close();
  assert.equal(h.resumes.get(resume).until, h.t + 10 * MIN, 'a close writes the row');
  const b = h.connect({ hello: { resume } });
  assert.equal(b.id, id);
  assert.equal(b.welcome.name, name);
  assert.equal(b.welcome.resume, resume);
  // a duplicated tab: the id is live
  const c = h.connect({ hello: { resume } });
  assert.notEqual(c.id, id);
  // another room has its own rows
  const other = makeRoom({ seed: 99 });
  assert.notEqual(other.connect({ hello: { resume } }).id, id);
  // a row past its until reads as null
  b.close();
  h.advance(11 * MIN);
  assert.notEqual(h.connect({ hello: { resume } }).id, id);
});

test('resume write rule: 15 min of walking then a DO restart keeps the id; 11 min after a clean close it does not', () => {
  const resumes = new Map();
  const h = makeRoom({ resumes });
  const a = h.connect({ at: [0, 0] });
  const { id, resume } = a.welcome;
  h.keepAlive([a], 15 * MIN);
  // no closed(): a new DO with the same SQLite rows
  const h2 = makeRoom({ resumes, t: h.t });
  assert.equal(h2.connect({ hello: { resume } }).id, id);
  // clean close, then 11 minutes
  const h3 = makeRoom({ t: h.t });
  const b = h3.connect();
  b.close();
  h3.advance(11 * MIN);
  assert.notEqual(h3.connect({ hello: { resume: b.welcome.resume } }).id, b.id);
});

test('names in use are skipped', () => {
  const zero = (n) => new Uint8Array(n);
  assert.equal(pickName(zero, new Set()), 'Andorinha Azul 10');
  assert.equal(pickName(zero, new Set(['Andorinha Azul 10'])), 'Andorinha Azul 11');
  const h = makeRoom();
  const names = new Set();
  for (let i = 0; i < 60; i++) names.add(h.connect().welcome.name);
  assert.equal(names.size, 60);
});

test('a silent connection closes 4001 at 5 s with no other traffic; a first message that is not hello closes 4001', () => {
  const h = makeRoom();
  const a = h.connect({ hello: false });
  h.advance(4900);
  assert.equal(a.closed, undefined);
  h.advance(200);
  assert.equal(a.closed, 4001);
  const b = h.connect({ hello: false });
  b.send({ t: 'p', x: S.x, z: S.z, yaw: 0 });
  assert.equal(b.closed, 4001);
  const c = h.connect({ hello: { v: 2 } });
  assert.equal(c.closed, 4001);
});

// ---- grid, view sets, count -------------------------------------------------

test('grid: two walkers 10 m apart across a cell edge see each other; 130 m apart they do not', () => {
  const h = makeRoom();
  const cellW = R.cell / MPU;
  const edge = Math.ceil(S.x / cellW) * cellW; // a cell edge just east of the start
  const em = (edge - S.x) * MPU;
  const [a, b] = h.started([{ at: [em - 5, 0] }, { at: [em + 5, 0] }]);
  assert.ok(a.view.has(b.id) && b.view.has(a.id));
  const [c, d] = h.started([{ at: [0, 300] }, { at: [130, 300] }]);
  assert.ok(!c.view.has(d.id) && !d.view.has(c.id));
});

test('view cap: nearest 24, view 16, and a view 9 from hello sends at most 9', () => {
  for (const view of [24, 16, 9]) {
    const h = makeRoom();
    const a = h.connect({ hello: { view }, at: [0, 0] });
    for (let i = 0; i < 30; i++) h.connect({ at: [Math.cos(i) * (5 + i), Math.sin(i) * (5 + i)] });
    h.advance(6000);
    assert.equal(a.view.size, view, `view ${view}`);
    assert.ok(a.of('join').length <= view);
  }
});

test('join carries the pose of a still walker; leave with 10 m hysteresis on distance', () => {
  const h = makeRoom();
  const [a, b] = h.started([{ at: [0, 0] }, { at: [40, 0], hello: { view: 24 } }]);
  const c = h.connect({ at: [5, 0] });
  h.advance(300);
  const j = c.of('join');
  const ja = j.find((m) => m.id === a.id);
  assert.ok(ja && Math.abs(ja.x - S.x) < 0.01 && Math.abs(ja.z - S.z) < 0.01, 'join holds the pose');
  assert.ok(j.find((m) => m.id === b.id));
  assert.ok(!c.of('ps').some((m) => m.list.some((e) => e[0] === a.id) && !m.full), 'no ps for a still walker');
  // b walks to 125 m: still a member (hysteresis); to 135 m: leave
  walkTo(h, b, 125, 0);
  h.advance(300);
  assert.ok(a.view.has(b.id));
  walkTo(h, b, 135, 0);
  h.advance(300);
  assert.ok(!a.view.has(b.id));
  // back to 125 m: not a member, so no join (it needs 120 m)
  walkTo(h, b, 125, 0);
  h.advance(300);
  assert.ok(!a.view.has(b.id));
  walkTo(h, b, 115, 0);
  h.advance(300);
  assert.ok(a.view.has(b.id));
});

test('nearest-view edge: a 25th walker 1 m farther, or 1 m nearer, than the 24th does not churn', () => {
  const h = makeRoom();
  const a = h.connect({ at: [0, 0] });
  const ring = [];
  for (let i = 0; i < 24; i++) {
    const d = 20 + i;
    const ang = (i / 24) * 2 * Math.PI;
    ring.push(h.connect({ at: [Math.cos(ang) * d, Math.sin(ang) * d] }));
  }
  const ang = 0.13;
  const last = h.connect({ at: [Math.cos(ang) * 44, Math.sin(ang) * 44] });
  h.advance(6000);
  assert.equal(a.view.size, 24);
  assert.ok(!a.view.has(last.id));
  a.clear();
  walkTo(h, last, Math.cos(ang) * 42, Math.sin(ang) * 42); // 1 m nearer than the 24th (43 m)
  h.advance(300);
  assert.equal(a.of('join').length + a.of('leave').length, 0, 'no churn');
  walkTo(h, last, Math.cos(ang) * 30, Math.sin(ang) * 30); // more than 10 m nearer than the 43 m member
  h.advance(300);
  assert.ok(a.of('join').some((m) => m.id === last.id));
  assert.ok(a.of('leave').some((m) => m.id === ring[23].id));
});

test('mic goes to view-set members on voice on and off', () => {
  const h = makeRoom();
  const [a, b, far] = h.started([{ at: [0, 0] }, { at: [50, 0] }, { at: [0, 400] }]);
  a.send({ t: 'voice', on: true, ack16: true });
  a.send({ t: 'voice', on: false });
  assert.deepEqual(b.of('mic'), [
    { t: 'mic', id: a.id, on: true },
    { t: 'mic', id: a.id, on: false },
  ]);
  assert.equal(far.of('mic').length, 0);
});

test('full: the first ps after welcome and the first ps after my own accepted jump', () => {
  const h = makeRoom();
  const [a, b] = h.started([{ at: [0, 0] }, { at: [20, 0] }]);
  assert.equal(a.of('ps')[0].full, true);
  h.advance(11 * SEC);
  a.clear();
  a.pose(0, 500); // a jump, more than 10 s after the first pose
  h.advance(300);
  const ps = a.of('ps');
  assert.equal(ps[0].full, true);
  assert.deepEqual(ps[0].list, []);
  assert.ok(b.of('leave').some((m) => m.id === a.id));
});

function nearFor(angleDeg, distM, viewOne = false) {
  const h = makeRoom();
  const a = h.connect({ at: [0, 0], hello: viewOne ? { view: 1 } : {} });
  if (viewOne) h.connect({ at: [3, 0] });
  const r = (angleDeg * Math.PI) / 180;
  h.connect({ at: [Math.sin(r) * distM, -Math.cos(r) * distM] }); // north is -z
  h.advance(6000);
  return a.of('count').at(-1).near;
}

test('count.near: the 8 dir codes, the 337.5 and 22.5 degree edges, m rounding', () => {
  const dirs = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  dirs.forEach((d, i) => assert.equal(nearFor(i * 45, 300).dir, d, d));
  assert.equal(nearFor(22.4, 300).dir, 'n');
  assert.equal(nearFor(22.6, 300).dir, 'ne');
  assert.equal(nearFor(337.4, 300).dir, 'nw');
  assert.equal(nearFor(337.6, 300).dir, 'n');
  assert.equal(nearFor(90, 120, true).m, 100);
  assert.equal(nearFor(90, 260).m, 300);
});

test('count: at most once per 5 s per client', () => {
  const h = makeRoom();
  const a = h.connect({ at: [0, 0] });
  for (let i = 0; i < 12; i++) {
    h.advance(1000);
    h.connect({ at: [200 + i * 30, 0] });
  }
  h.advance(10 * SEC);
  const times = h.log.filter((e) => e.k === a.key && e.m.t === 'count').map((e) => e.t);
  assert.ok(times.length >= 2);
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= 5000, 'gap >= 5 s');
  assert.equal(a.of('count').at(-1).n, 13);
});

// ---- chat -------------------------------------------------------------------

test('chat: 29 m delivered, 31 m not', () => {
  const h = makeRoom();
  const [a, b, c] = h.started([{ at: [0, 0] }, { at: [29, 0] }, { at: [-31, 0] }]);
  a.send({ t: 'say', phrase: 'hello' });
  assert.deepEqual(b.saidFrom(a.id), [{ t: 'said', from: a.id, phrase: 'hello' }]);
  assert.equal(c.saidFrom(a.id).length, 0);
  h.advance(2100);
  a.send({ t: 'say', text: 'Onde é a Sé?' });
  assert.equal(b.saidFrom(a.id)[1].text, 'Onde é a Sé?');
  h.advance(2100);
  a.send({ t: 'say', react: 'wave' });
  assert.equal(b.saidFrom(a.id)[2].react, 'wave');
});

test('chat: blocked in either direction is not delivered', () => {
  const h = makeRoom();
  const [a, b, c] = h.started([{ at: [0, 0] }, { at: [5, 0] }, { at: [-5, 0] }]);
  a.send({ t: 'block', id: b.id });
  h.advance(300);
  assert.ok(b.of('leave').some((m) => m.id === a.id), 'the other walker gets leave');
  assert.equal(b.notices().length, 0, 'and no notice');
  a.send({ t: 'say', phrase: 'hello' });
  b.send({ t: 'say', phrase: 'hello' });
  assert.equal(b.saidFrom(a.id).length, 0);
  assert.equal(a.saidFrom(b.id).length, 0);
  assert.equal(c.saidFrom(a.id).length, 1);
});

test('block: the network part hides new connections from that hash for 30 minutes, not a valid resume key', () => {
  const h = makeRoom();
  const [a, b, old] = h.started([{ at: [0, 0] }, { at: [5, 0], net: 'N' }, { at: [6, 0], net: 'N' }]);
  const oldResume = old.welcome.resume;
  old.close();
  a.send({ t: 'block', id: b.id });
  const fresh = h.connect({ net: 'N', at: [4, 0] });
  const back = h.connect({ net: 'N', at: [3, 0], hello: { resume: oldResume } });
  h.advance(6000);
  a.send({ t: 'say', phrase: 'hello' });
  assert.equal(fresh.saidFrom(a.id).length, 0, 'a new connection from the hash is hidden');
  assert.equal(back.saidFrom(a.id).length, 1, 'a valid resume key is not');
  h.keepAlive([a, b, fresh, back], 31 * MIN);
  const later = h.connect({ net: 'N', at: [2, 0] });
  h.advance(6000);
  a.send({ t: 'say', phrase: 'yes' });
  assert.equal(later.saidFrom(a.id).length, 1, 'after 30 minutes the network part has ended');
  assert.equal(b.saidFrom(a.id).length, 0, 'the id part stays');
});

test('chat: a settling sender gets notice settling; a settling receiver gets nothing', () => {
  const h = makeRoom();
  const [a] = h.started([{ at: [0, 0] }]);
  const b = h.connect({ at: [5, 0] });
  h.advance(1000);
  a.send({ t: 'say', phrase: 'hello' });
  assert.equal(b.saidFrom(a.id).length, 0);
  b.send({ t: 'say', phrase: 'hello' });
  assert.deepEqual(b.notices(), ['settling']);
  assert.equal(a.saidFrom(b.id).length, 0);
  h.advance(5000);
  h.advance(2100);
  a.send({ t: 'say', phrase: 'yes' });
  assert.equal(b.saidFrom(a.id).length, 1);
});

test('say limits: 1 per 2 s and 8 a minute give notice slow', () => {
  const h = makeRoom();
  const [a, b] = h.started([{ at: [0, 0] }, { at: [5, 0] }]);
  a.send({ t: 'say', phrase: 'hello' });
  a.send({ t: 'say', phrase: 'yes' });
  assert.deepEqual(a.notices(), ['slow']);
  for (let i = 0; i < 10; i++) {
    h.advance(2000);
    a.send({ t: 'say', phrase: 'yes' });
  }
  assert.equal(b.saidFrom(a.id).length, 8);
  assert.ok(a.notices().filter((n) => n === 'slow').length >= 2);
});

// ---- speed and jumps (6c) ----------------------------------------------------

const lastSeen = (viewer, id) => {
  let p = null;
  for (const m of viewer.msgs) {
    if (m.t === 'join' && m.id === id) p = [m.x, m.z];
    if (m.t === 'ps') for (const e of m.list) if (e[0] === id) p = [e[1], e[2]];
  }
  return p;
};
const seenAtM = (viewer, id) => {
  const p = lastSeen(viewer, id);
  return p && [Math.round((p[0] - S.x) * MPU), Math.round((p[1] - S.z) * MPU)];
};

test('speed: 11 m/s for 10 s is a walk; two poses at 11 m/s 100 ms apart are steps', () => {
  const h = makeRoom();
  const [a, b] = h.started([{ at: [0, 0] }, { at: [0, 40] }]);
  for (let i = 1; i <= 40; i++) {
    h.advance(250);
    a.pose(i * 2.75, 0);
  }
  h.advance(300);
  assert.deepEqual(seenAtM(b, a.id), [110, 0]);
  assert.equal(a.closed, undefined);
  h.advance(100);
  a.pose(111.1, 0);
  h.advance(100);
  a.pose(112.2, 0);
  h.advance(300);
  assert.deepEqual(seenAtM(b, a.id), [112, 0]);
});

test('jumps: walk start then "Go there" 3 s later is one attempt, re-syncs at 10 s, does not close', () => {
  const h = makeRoom();
  const [b, c] = h.started([{ at: [0, 0] }, { at: [400, 5] }]); // b at the start, c at the target
  const a = h.connect({ at: [10, 0] }); // walk start (first pose)
  h.advance(3000);
  a.pose(400, 0); // "Go there": a jump within 10 s of the first pose, ignored
  for (let i = 1; i <= 8; i++) {
    h.advance(500);
    a.pose(400 + i * 0.5, 0); // it walks on at the new place: the same attempt
  }
  assert.deepEqual(seenAtM(b, a.id), [10, 0], 'the old place until 10 s');
  assert.equal(seenAtM(c, a.id), null);
  h.advance(3000); // now 10 s after the walk start; no new pose needed
  assert.deepEqual(seenAtM(c, a.id), [404, 0]);
  assert.ok(b.of('leave').some((m) => m.id === a.id));
  assert.equal(a.closed, undefined);
});

test('jumps: a jump in the first 10 s after hello is ignored; jump then stand still re-syncs within 11 s', () => {
  const h = makeRoom();
  const [b, c] = h.started([{ at: [0, 0] }, { at: [300, 5] }]);
  const a = h.connect({ at: [5, 0] });
  h.advance(6000);
  a.pose(300, 0); // ignored: 6 s after the first pose
  h.advance(300);
  assert.deepEqual(seenAtM(b, a.id), [5, 0]);
  assert.equal(seenAtM(c, a.id), null);
  h.advance(4700); // 11 s after the first pose
  assert.deepEqual(seenAtM(c, a.id), [300, 0], 're-synced by the due task');
});

test('scanner: jumps 200 m every 200 ms, gets no said and no pair, closes 4008 on its fifth attempt', () => {
  const h = makeRoom();
  const [a] = h.started([{ at: [0, 0] }]);
  a.send({ t: 'voice', on: true, ack16: true });
  const s = h.connect({ at: [3, 0] });
  s.send({ t: 'voice', on: true, ack16: true });
  let attempts = 0;
  for (let i = 1; i <= 6 && !s.closed; i++) {
    h.advance(200);
    s.pose(3 + i * 200, 0);
    attempts += 1;
    if (i === 3) a.send({ t: 'say', phrase: 'hello' });
  }
  assert.equal(s.closed, 4008);
  assert.equal(attempts, 5);
  assert.equal(s.of('said').length, 0);
  assert.equal(s.of('pair').length, 0);
});

test('p limit: 5 a second; 3 seconds over in 10 s close 4008', () => {
  const h = makeRoom();
  const [a] = h.started([{ at: [0, 0] }]);
  for (let s = 0; s < 3 && !a.closed; s++) {
    for (let i = 0; i < 7; i++) a.pose(0, 0);
    if (s < 2) assert.equal(a.closed, undefined);
    h.advance(1000);
  }
  assert.equal(a.closed, 4008);
});

test('a pose outside the city box, or not finite, is a violation', () => {
  const h = makeRoom();
  const [a, b] = h.started([{ at: [0, 0] }, { at: [5, 0] }]);
  b.clear();
  a.send({ t: 'p', x: 99999, z: 0, yaw: 0 });
  a.raw('{"t":"p","x":null,"z":0,"yaw":0}');
  h.advance(300);
  assert.equal(b.of('ps').length, 0);
  for (let i = 0; i < 8; i++) a.raw('{"t":"nope"}');
  assert.equal(a.closed, 4008, '10 violations close 4008');
});

// ---- voice (3c) -------------------------------------------------------------

const voiceOn = (...cs) => cs.forEach((c) => c.send({ t: 'voice', on: true, ack16: true }));

test('voice: pair at 25 m, keep at 29 m, unpair at 31 m; polite is the smaller id', async () => {
  const h = makeRoom();
  const [a, b] = h.started([{ at: [0, 0] }, { at: [26, 0] }]);
  voiceOn(a, b);
  h.advance(300);
  await settle();
  assert.equal(a.of('pair').length, 0, 'no pair at 26 m');
  walkTo(h, b, 25, 0);
  h.advance(300);
  await settle(); // the mints resolve
  const pa = a.of('pair')[0];
  assert.equal(pa.with, b.id);
  assert.equal(pa.polite, a.id < b.id);
  assert.equal(b.of('pair')[0].polite, b.id < a.id);
  walkTo(h, b, 29, 0);
  h.advance(300);
  assert.equal(a.of('unpair').length, 0);
  walkTo(h, b, 31, 0);
  h.advance(300);
  assert.deepEqual(a.of('unpair'), [{ t: 'unpair', with: b.id }]);
  assert.deepEqual(b.of('unpair'), [{ t: 'unpair', with: a.id }]);
});

test('voice: ice goes before the first pair, none on voice on', async () => {
  const h = makeRoom();
  const [a, b] = h.started([{ at: [0, 0] }, { at: [40, 0] }]);
  voiceOn(a);
  h.advance(300);
  await settle();
  assert.equal(a.of('ice').length, 0, 'no ice on voice on');
  voiceOn(b);
  walkTo(h, b, 10, 0);
  await settle();
  const types = a.msgs.map((m) => m.t).filter((t) => t === 'ice' || t === 'pair');
  assert.deepEqual(types, ['ice', 'pair']);
  assert.equal(a.of('ice')[0].policy, 'relay');
});

test('voice: 7 talkers in 10 m give each at most 6 pairs', async () => {
  const h = makeRoom();
  const cs = h.started(Array.from({ length: 7 }, (_, i) => ({ at: [Math.cos(i) * 4, Math.sin(i) * 4] })));
  voiceOn(...cs);
  h.advance(300);
  await settle();
  h.advance(300);
  await settle();
  for (const c of cs) {
    const live = c.of('pair').length - c.of('unpair').length;
    assert.ok(live <= 6 && live >= 5, `${live} pairs`);
  }
  assert.ok(h.room.stats().pairs <= 21);
});

test('voice: a pending pair holds slots and sends nothing until both mints resolve, then ice and pair', async () => {
  const h = makeRoom();
  h.mintMode = 'manual';
  const [a, b] = h.started([{ at: [0, 0] }, { at: [10, 0] }]);
  voiceOn(a, b);
  h.advance(300);
  assert.equal(h.mints.length, 2);
  assert.deepEqual(h.room.stats().pending, 1);
  assert.equal(a.of('pair').length + b.of('pair').length, 0);
  h.mints[0]({ servers: [], policy: 'relay' });
  await settle();
  assert.equal(a.of('ice').length + b.of('ice').length, 1);
  assert.equal(a.of('pair').length, 0, 'one side is still without a set');
  h.mints[1]({ servers: [], policy: 'relay' });
  await settle();
  assert.equal(a.of('pair').length, 1);
  assert.equal(b.of('pair').length, 1);
  assert.equal(h.room.stats().pairs, 1);
});

test('voice: a pair that ends while pending sends no pair; the resolved set still goes out as ice', async () => {
  const h = makeRoom();
  h.mintMode = 'manual';
  const [a, b] = h.started([{ at: [0, 0] }, { at: [10, 0] }]);
  voiceOn(a, b);
  h.advance(300);
  b.send({ t: 'voice', on: false });
  h.advance(300);
  assert.equal(h.room.stats().pending, 0);
  h.mints.forEach((r) => r({ servers: [], policy: 'relay' }));
  await settle();
  assert.equal(a.of('ice').length, 1);
  assert.equal(b.of('ice').length, 1);
  assert.equal(a.of('pair').length + b.of('pair').length, 0);
});

test('voice: a null mint frees both slots and sends voice-off to that side only; one mint in flight per connection', async () => {
  const h = makeRoom();
  h.mintMode = 'manual';
  const [a, b, c] = h.started([{ at: [0, 0] }, { at: [10, 0] }, { at: [-10, 0] }]);
  voiceOn(a, b, c);
  h.advance(300);
  assert.equal(h.mints.length, 3, 'one per connection, though a has two pending pairs');
  assert.equal(h.room.stats().pending, 3);
  h.mints[0](null); // a's mint
  await settle();
  assert.deepEqual(a.notices(), ['voice-off']);
  assert.deepEqual(b.notices(), []);
  assert.equal(h.room.stats().pending, 1, "a's pairs are gone; b-c stays");
});

test('voice: voice on while settling, both stand still: the pair forms when settling ends, with no new message', async () => {
  const h = makeRoom();
  const a = h.connect({ at: [0, 0] });
  const b = h.connect({ at: [8, 0] });
  voiceOn(a, b);
  h.advance(1000);
  await settle();
  assert.equal(a.of('pair').length, 0);
  h.advance(4500);
  await settle();
  assert.equal(a.of('pair').length, 1);
});

test('voice: a client ice request with a live pair gets a fresh set; without one it is ignored', async () => {
  const h = makeRoom();
  const [a, b, c] = h.started([{ at: [0, 0] }, { at: [10, 0] }, { at: [0, 200] }]);
  voiceOn(a, b, c);
  h.advance(300);
  await settle();
  const before = a.of('ice').length;
  a.send({ t: 'ice' });
  await settle();
  assert.equal(a.of('ice').length, before + 1);
  c.send({ t: 'ice' });
  await settle();
  assert.equal(c.of('ice').length, 0);
});

test('voice: the fifth mint in an hour from one connection, and the 65th from one network, give voice-off', async () => {
  const h = makeRoom();
  h.mintMode = 'null';
  const [a, b] = h.started([{ at: [0, 0] }, { at: [10, 0] }]);
  voiceOn(a, b);
  for (let i = 0; i < 12; i++) {
    walkTo(h, a, i % 2, 0);
    await settle();
  }
  assert.equal(h.mintCalls, 8, '4 per connection');
  assert.ok(a.notices().filter((n) => n === 'voice-off').length >= 5);

  const g = makeRoom();
  g.mintMode = 'null';
  const cs = g.started(Array.from({ length: 18 }, (_, i) => ({ net: 'N', at: [(i % 6) * 3, Math.floor(i / 6) * 3] })));
  voiceOn(...cs);
  for (let i = 0; i < 30; i++) {
    g.advance(250);
    cs[i % 18].pose(cs[i % 18].xm + 0.1, cs[i % 18].zm);
    await settle();
  }
  assert.equal(g.mintCalls, 64);
});

test('voice: sig only between the two sides of a live pair; anything else is dropped', async () => {
  const h = makeRoom();
  const [a, b, c] = h.started([{ at: [0, 0] }, { at: [10, 0] }, { at: [-10, 0] }]);
  voiceOn(a, b);
  h.advance(300);
  await settle();
  a.send({ t: 'sig', to: b.id, sdp: { type: 'offer', sdp: 'v=0' } });
  assert.deepEqual(b.of('sig'), [{ t: 'sig', from: a.id, sdp: { type: 'offer', sdp: 'v=0' } }]);
  a.send({ t: 'sig', to: c.id, cand: { candidate: 'x' } });
  assert.equal(c.of('sig').length, 0);
});

test('ack16: a text say or voice on without it gets notice ack16 and no delivery or pair; hello.ack16 allows both', async () => {
  const h = makeRoom();
  const [a, b] = h.started([{ at: [0, 0], hello: { ack16: false } }, { at: [5, 0] }]);
  a.send({ t: 'say', text: 'olá' });
  a.send({ t: 'voice', on: true });
  b.send({ t: 'voice', on: true });
  h.advance(300);
  await settle();
  assert.deepEqual(a.notices(), ['ack16', 'ack16']);
  assert.equal(b.of('said').length + b.of('pair').length, 0);
  const c = h.connect({ at: [3, 0], hello: { ack16: true } });
  h.advance(5500);
  c.send({ t: 'say', text: 'olá' });
  c.send({ t: 'voice', on: true });
  h.advance(300);
  await settle();
  assert.equal(b.saidFrom(c.id).length, 1);
  assert.equal(c.of('pair').length, 1);
});

test('caps: a text say where caps.text is false is dropped as a violation, with no notice', () => {
  const h = makeRoom({ caps: { text: false, voice: false } });
  const [a, b] = h.started([{ at: [0, 0] }, { at: [5, 0] }]);
  for (let i = 0; i < 10; i++) a.send({ t: 'say', text: 'olá' });
  assert.equal(b.of('said').length, 0);
  assert.equal(a.notices().length, 0);
  assert.equal(a.closed, 4008);
});

test('icePolicy: all only on a local page with policy all', () => {
  assert.equal(icePolicy('braga-3d.com', 'all'), 'relay');
  assert.equal(icePolicy('localhost', 'all'), 'all');
  assert.equal(icePolicy('127.0.0.1', 'all'), 'all');
  assert.equal(icePolicy('localhost', 'relay'), 'relay');
  assert.equal(icePolicy('braga-3d.com', 'relay'), 'relay');
});

// ---- report (6d) ------------------------------------------------------------

test('report: 3 networks in 10 minutes close 4004 and ban for 30 minutes; 2 do not', async () => {
  const h = makeRoom();
  const [t, r1, r2, r3] = h.started([{ at: [0, 0], net: 'T' }, { at: [5, 0] }, { at: [6, 0] }, { at: [7, 0] }]);
  r1.send({ t: 'report', id: t.id, reason: 'abuse' });
  r1.send({ t: 'report', id: t.id, reason: 'spam' }); // the same network again
  r2.send({ t: 'report', id: t.id, reason: 'abuse' });
  assert.equal(t.closed, undefined, '2 networks do not');
  r3.send({ t: 'report', id: t.id, reason: 'child' });
  assert.equal(t.closed, 4004);
  assert.deepEqual(h.connect({ net: 'T' }), { refused: 4004 });
  h.advance(31 * MIN);
  assert.ok(!h.connect({ net: 'T' }).refused);
  assert.ok(h.stats.some(([f]) => f === 'bans'));
  await settle();
  assert.equal(h.tg.length, 4);
});

test('report: the Telegram text has ＃ for #, no network hash, at most 5 lines, none older than 5 minutes', async () => {
  const h = makeRoom();
  const [t, r] = h.started([{ at: [0, 0], net: 'secret-net-hash' }, { at: [5, 0] }]);
  t.send({ t: 'say', text: 'old line' });
  h.advance(5 * MIN);
  for (let i = 0; i < 7; i++) {
    h.advance(2100);
    t.send({ t: 'say', text: `line ${i} #abc12345` });
  }
  r.send({ t: 'report', id: t.id, reason: 'other' });
  await settle();
  const text = h.tg[0];
  const lines = text.split('\n');
  assert.match(lines[0], /^\[social\] braga · open · other$/);
  assert.ok(lines[1].includes(`(id ${t.id})`));
  assert.match(lines[2], /^cell -?\d+,-?\d+ · \d{4}-\d\d-\d\d \d\d:\d\d UTC · version dev$/);
  const quoted = lines.filter((l) => l.startsWith('> '));
  assert.equal(quoted.length, 5);
  assert.ok(!text.includes('old line'));
  assert.ok(!text.includes('#') && text.includes(FW_HASH));
  assert.ok(!text.includes('secret-net-hash') && !text.includes('127.0.0.1'));
});

test('relayReport: the 21st message in an hour is not sent but counts; a failed telegram still counts', async () => {
  const h = makeRoom();
  for (let i = 0; i < 21; i++) await h.room.relayReport(`r${i}`);
  assert.equal(h.tg.length, 20);
  assert.equal(h.stats.filter(([f]) => f === 'reports').length, 21);
  assert.equal(h.stats.filter(([f]) => f === 'report_fail').length, 1);
  const g = makeRoom();
  g.tgResult = false;
  assert.equal(await g.room.relayReport('x'), false);
  assert.deepEqual(g.stats, [
    ['reports', 1],
    ['report_fail', 1],
  ]);
});

test('report: an invite-room report goes through fx.telegram (the POST to the open room), never relayReport', async () => {
  const h = makeRoom({ kind: 'invite', cap: INVITE_CAP, exp: Date.UTC(2026, 10, 29) });
  const [t, r] = h.started([{ at: [0, 0] }, { at: [5, 0] }]);
  assert.equal(await h.room.relayReport('x'), false, 'relayReport is open-room only');
  assert.equal(h.tg.length, 0);
  r.send({ t: 'report', id: t.id, reason: 'abuse' });
  await settle();
  assert.equal(h.tg.length, 1);
  assert.ok(h.tg[0].startsWith('[social] braga · invite · abuse'));
  assert.ok(!h.stats.some(([f]) => f === 'reports'), 'the open room counts it');
});

test('report: 3 reports a connection per 10 minutes, then notice slow', () => {
  const h = makeRoom();
  const [r, a, b, c, d] = h.started([{ at: [0, 0] }, { at: [1, 0] }, { at: [2, 0] }, { at: [3, 0] }, { at: [4, 0] }]);
  for (const x of [a, b, c, d]) r.send({ t: 'report', id: x.id, reason: 'spam' });
  assert.deepEqual(r.notices(), ['slow']);
});

// ---- invite rooms (core part; keys.js is in social-keys.test.mjs) -------------

test('invite room: admit at or after exp gives 4011; a message at or after exp closes 4011', () => {
  const t0 = Date.UTC(2026, 10, 28, 12, 0, 0);
  const h = makeRoom({ kind: 'invite', cap: INVITE_CAP, exp: t0 + 60 * SEC, t: t0 });
  const [a] = h.started([{ at: [0, 0] }]);
  assert.equal(a.welcome.exp, t0 + 60 * SEC);
  h.advance(60 * SEC);
  assert.deepEqual(h.connect(), { refused: 4011 });
  a.pose(0, 0);
  assert.equal(a.closed, 4011);
});

test('invite cap is 8', () => {
  const h = makeRoom({ kind: 'invite', cap: INVITE_CAP, exp: Date.UTC(2026, 10, 29) });
  for (let i = 0; i < 8; i++) assert.ok(!h.connect().refused);
  assert.deepEqual(h.connect(), { refused: 4003 });
});

test('invite: the 4th from one connection, the 7th from one network, the 21st in the city get notice slow', async () => {
  const h = makeRoom();
  const [a] = h.started([{ at: [0, 0] }]);
  for (let i = 0; i < 4; i++) a.send({ t: 'invite' });
  await settle();
  assert.equal(a.of('invite').length, 3);
  assert.deepEqual(a.notices(), ['slow']);
  assert.equal(h.stats.filter(([f]) => f === 'invites').length, 3);

  const g = makeRoom();
  const net = g.started([0, 1, 2].map((i) => ({ at: [i, 0], net: 'N' })));
  for (const c of net) for (let i = 0; i < 3; i++) c.send({ t: 'invite' });
  await settle();
  assert.equal(net.reduce((n, c) => n + c.of('invite').length, 0), 6);
  assert.equal(net[2].notices().filter((n) => n === 'slow').length, 3);

  const city = makeRoom();
  const cs = city.started(Array.from({ length: 8 }, (_, i) => ({ at: [i, 0] })));
  for (const c of cs) for (let i = 0; i < 3; i++) c.send({ t: 'invite' });
  await settle();
  assert.equal(cs.reduce((n, c) => n + c.of('invite').length, 0), 20);
});

test('invite: an invite message in an invite room is a violation', () => {
  const h = makeRoom({ kind: 'invite', cap: INVITE_CAP, exp: Date.UTC(2026, 10, 29) });
  const [a] = h.started([{ at: [0, 0] }]);
  for (let i = 0; i < 10; i++) a.send({ t: 'invite' });
  assert.equal(a.closed, 4008);
});

// ---- rate limits (6e) ---------------------------------------------------------

test('counters are O(1): 600,000 hits on one key in under 100 ms', () => {
  const c = counter(600_000, 3_600_000);
  const t0 = performance.now();
  let ok = 0;
  for (let i = 0; i < 600_000; i++) if (c.hit(i)) ok += 1;
  const ms = performance.now() - t0;
  assert.equal(ok, 600_000);
  assert.equal(c.hit(600_000), false);
  assert.ok(ms < 100, `${ms.toFixed(1)} ms`);
  const w = counter(2, 1000);
  assert.deepEqual([w.hit(0), w.hit(10), w.hit(20), w.hit(1000)], [true, true, false, true]);
});

test('shared network: 3 honest walkers for an hour stay open; 32 sending p at 4 Hz for an hour stay open', () => {
  const h = makeRoom();
  const three = h.started([0, 1, 2].map((i) => ({ at: [i * 3, 0], net: 'home' })));
  for (let s = 0; s < 3600 * 4; s++) {
    h.advance(250);
    for (const c of three) c.pose(c.xm + (s % 2 ? 0.5 : -0.5), 0);
  }
  assert.ok(three.every((c) => c.closed === undefined));

  const g = makeRoom();
  const cls = g.started(Array.from({ length: 32 }, (_, i) => ({ at: [(i % 8) * 200, Math.floor(i / 8) * 200], net: 'school' })));
  for (let s = 0; s < 3600 * 4; s++) {
    g.advance(250);
    for (const c of cls) c.pose(c.xm + (s % 2 ? 0.5 : -0.5), c.zm);
  }
  assert.ok(cls.every((c) => c.closed === undefined));
  assert.deepEqual(g.connect({ net: 'school' }), { refused: 4029 }, 'the 33rd open connection');
});

test('connects: 40 a minute per network hash, then 4029', () => {
  const h = makeRoom({ kind: 'invite', cap: 1000, exp: Date.UTC(2026, 10, 29) });
  for (let i = 0; i < 40; i++) {
    const c = h.connect({ net: 'N' });
    assert.ok(!c.refused, `connect ${i + 1}`);
    c.close();
  }
  assert.deepEqual(h.connect({ net: 'N' }), { refused: 4029 });
  h.advance(MIN);
  assert.ok(!h.connect({ net: 'N' }).refused);
});

test('the hourly message cap closes only the sender over it, then each later sender; admit refuses the hash', () => {
  const h = makeRoom();
  const [a, b, other] = h.started([{ at: [0, 0], net: 'N' }, { at: [300, 0], net: 'N' }, { at: [0, 300], net: 'M' }]);
  const used = 4; // the two hellos and the two first poses from N; a sends the rest
  for (let i = 0; i < 600_000 - used; i++) a.raw('{"t":"ice"}');
  assert.equal(a.closed, undefined);
  a.raw('{"t":"ice"}');
  a.raw('{"t":"ice"}');
  assert.equal(a.closed, 4029);
  assert.equal(b.closed, undefined, 'a silent socket stays');
  b.raw('{"t":"ice"}');
  assert.equal(b.closed, 4029);
  assert.deepEqual(h.connect({ net: 'N' }), { refused: 4029 });
  assert.equal(other.closed, undefined);
});

test('block: 20 per session, then ignored; a frame over 8 kB is a violation', () => {
  const h = makeRoom();
  const [a] = h.started([{ at: [0, 0] }]);
  for (let i = 0; i < 25; i++) a.send({ t: 'block', id: 'abcde' + 'abcdefghjkmnpqrstuvwxyz23456789'[i] });
  assert.equal(h.atts.get(a.key).blocks.length, 20);
  for (let i = 0; i < 9; i++) a.raw(JSON.stringify({ t: 'say', text: 'x'.repeat(9000) }));
  assert.equal(a.closed, undefined);
  a.raw('é'.repeat(5000));
  assert.equal(a.closed, 4008);
});

// ---- idle, peak, storage ---------------------------------------------------------

test('idle: no message for 15 minutes closes 4012 at the next admit or flush; a p every 60 s stays', () => {
  const h = makeRoom();
  const [idle, alive] = h.started([{ at: [0, 0] }, { at: [0, 300] }]);
  h.keepAlive([alive], 15 * MIN);
  h.connect({ at: [600, 0] });
  assert.equal(idle.closed, 4012);
  assert.equal(alive.closed, undefined);
});

test('peak: only walkers with an accepted pose in the last 2 minutes, without stats: false; stat only when it grows', () => {
  const h = makeRoom();
  const a = h.connect({ at: [0, 0] });
  h.connect({ at: [5, 0], hello: { stats: false } });
  h.connect(); // no pose
  h.advance(300);
  assert.deepEqual(h.stats.filter(([f]) => f === 'peak'), [['peak', 1]]);
  assert.deepEqual(h.stats.filter(([f]) => f === 'sessions').length, 2, 'stats: false is not a session');
  h.keepAlive([a], 5 * MIN);
  const b = h.connect({ at: [10, 0] });
  h.advance(300);
  assert.deepEqual(h.stats.filter(([f]) => f === 'peak'), [
    ['peak', 1],
    ['peak', 2],
  ]);
  b.close();
  h.connect({ at: [20, 0] });
  h.advance(300);
  assert.equal(h.stats.filter(([f]) => f === 'peak').length, 2, 'n did not grow');
});

test("the dev server's in-memory stat keeps the larger peak and adds the rest", async () => {
  const { memoryStats } = await import('./social-dev-server.mjs');
  let t = Date.UTC(2026, 10, 28, 10);
  const s = memoryStats(() => t);
  s.stat('peak', 3);
  s.stat('peak', 2);
  s.stat('sessions', 1);
  s.stat('sessions', 1);
  s.stat('full', 1);
  t += 86_400_000;
  s.stat('invites', 1);
  assert.deepEqual(s.rows(), [
    { day: '2026-11-29', peak: 0, sessions: 0, full: 0, reports: 0, report_fail: 0, bans: 0, invites: 1 },
    { day: '2026-11-28', peak: 3, sessions: 2, full: 1, reports: 0, report_fail: 0, bans: 0, invites: 0 },
  ]);
  t += 91 * 86_400_000;
  s.stat('sessions', 1);
  assert.equal(s.rows().length, 1, 'rows older than 90 days go');
});

// ---- hibernation (2d) ----------------------------------------------------------

test('hibernation: the rebuilt room has the same neighbours, view sets, lines and report counts, and sends no join or leave', async () => {
  const h = makeRoom();
  const [a, b, c] = h.started([{ at: [0, 0] }, { at: [10, 0] }, { at: [0, 100] }]);
  b.send({ t: 'say', text: 'bom dia' });
  a.send({ t: 'report', id: b.id, reason: 'spam' });
  c.send({ t: 'report', id: b.id, reason: 'spam' });
  h.advance(3000); // the pose save is due
  const beforeView = [a.view, b.view, c.view].map((s) => [...s].sort());
  h.rebuild();
  for (const x of [a, b, c]) x.clear();
  walkTo(h, c, 0, 101);
  h.advance(300);
  for (const x of [a, b, c]) assert.equal(x.of('join').length + x.of('leave').length, 0);
  a.send({ t: 'say', phrase: 'hello' });
  assert.equal(b.saidFrom(a.id).length, 1, 'the same neighbours');
  assert.deepEqual(h.atts.get(a.key).seen.sort(), beforeView[0]);
  assert.equal(h.atts.get(b.key).lines[0].s, 'bom dia');
  // a third network's report bans b: the two before the rebuild still count
  const d = h.connect({ at: [12, 0] });
  h.advance(5500);
  d.send({ t: 'report', id: b.id, reason: 'spam' });
  assert.equal(b.closed, 4004);
  await settle();
  assert.ok(h.tg.at(-1).includes('> bom dia'));
});

test('hibernation: pair, rebuild, then ice gets a fresh set and no second pair; an ICE-restart sig still relays; resumed survives', async () => {
  const h = makeRoom();
  const first = h.connect({ at: [50, 50] });
  const resume = first.welcome.resume;
  first.close();
  const [a, b] = h.started([{ at: [0, 0] }, { at: [10, 0], hello: { resume } }]);
  assert.equal(b.id, first.id);
  voiceOn(a, b);
  h.advance(300);
  await settle();
  assert.equal(a.of('pair').length, 1);
  h.rebuild();
  a.clear();
  b.clear();
  a.send({ t: 'ice' });
  await settle();
  assert.equal(a.of('ice').length, 1);
  assert.equal(a.of('pair').length, 0);
  a.send({ t: 'sig', to: b.id, sdp: { type: 'offer', sdp: 'restart' } });
  assert.equal(b.of('sig').length, 1);
  assert.equal(h.atts.get(b.key).resumed, true);
  // the network part of a block does not apply to b: it came back with a valid key
  assert.equal(h.room.stats().pairs, 1);
});

test('a worst-case attachment serializes under 16,384 bytes', () => {
  const h = makeRoom();
  const [a, ...others] = h.started(Array.from({ length: 25 }, (_, i) => ({ at: [Math.cos(i) * 8, Math.sin(i) * 8], net: `n${i}` })));
  const big = '𝄞'.repeat(140); // 4-byte code points
  const att = { ...h.atts.get(a.key) };
  att.lines = Array.from({ length: 5 }, () => ({ at: h.t, s: big }));
  att.blockedNets = Array.from({ length: 20 }, (_, i) => ({ net: 'f'.repeat(16), until: h.t + i }));
  att.blocks = others.slice(0, 20).map((o) => o.id);
  att.reports = [
    { net: 'a'.repeat(16), at: h.t },
    { net: 'b'.repeat(16), at: h.t },
  ];
  att.pairs = others.slice(0, 6).map((o) => o.id);
  att.seen = others.slice(0, 24).map((o) => o.id);
  att.held = { x: -1234.56, z: 1234.56, yaw: 3.14, ride: 1, t: h.t };
  const bytes = new TextEncoder().encode(JSON.stringify(att)).length;
  assert.ok(bytes < 16384, `${bytes} bytes`);
});

test('the pose of a walker that stops is saved within 2 s (no stale pose after hibernation)', () => {
  const h = makeRoom();
  const [a] = h.started([{ at: [0, 0] }]);
  walkTo(h, a, 20, 0);
  h.advance(2100);
  const att = h.atts.get(a.key);
  assert.equal(Math.round((att.x - S.x) * MPU), 20);
});

// ---- data --------------------------------------------------------------------

test('phrases and reactions match the spec ids', () => {
  assert.deepEqual(Object.keys(PHRASES), ['hello', 'morning', 'afternoon', 'evening', 'thanks-m', 'thanks-f', 'together', 'follow', 'wait', 'look', 'beautiful', 'sorry', 'yes', 'no', 'bye']);
  assert.equal(PHRASES['thanks-m'].said, 'Спасибо!');
  assert.deepEqual(Object.keys(REACTIONS), ['wave', 'ok', 'heart', 'laugh']);
});

test('the Braga box holds walk.probe.start of perf/budgets.json', () => {
  const probe = JSON.parse(readFileSync(new URL('../perf/budgets.json', import.meta.url), 'utf8')).walk.probe.start;
  assert.ok(inBox(CITY.box, probe.x, probe.z));
  assert.equal(LIMITS.openPerNet, 32);
});
