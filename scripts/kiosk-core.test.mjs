import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseKiosk, createIdle, createKioskController, isLeavingLink, pickOrder,
  DEFAULT_IDLE_SEC, HOME_FLY_SEC, homeDelayMs,
} from '../src/kiosk-core.js';

// ---- parseKiosk
test('parseKiosk: on and off by the kiosk parameter', () => {
  const off = ['', '?lang=pt', '?kiosk=0', '?kiosk=false', '?kiosk=off', '?kiosk=no', '?kiosk=NO'];
  for (const s of off) assert.equal(parseKiosk(s, []), null, s);
  const on = ['?kiosk=1', '?kiosk', '?kiosk=', '?kiosk=true', '?kiosk=yes', '?lang=pt&kiosk'];
  for (const s of on) assert.ok(parseKiosk(s, []), s);
});

test('parseKiosk: defaults', () => {
  assert.deepEqual(parseKiosk('?kiosk=1', ['a']), { places: [], idleSec: DEFAULT_IDLE_SEC });
});

test('parseKiosk: idle table', () => {
  const rows = [
    ['30', 30], ['abc', DEFAULT_IDLE_SEC], ['-4', DEFAULT_IDLE_SEC], ['0', DEFAULT_IDLE_SEC],
    ['', DEFAULT_IDLE_SEC], ['%20', DEFAULT_IDLE_SEC], ['Infinity', 3600], ['-Infinity', DEFAULT_IDLE_SEC],
    ['NaN', DEFAULT_IDLE_SEC], ['1', 5], ['4.9', 5], ['5', 5], ['3600', 3600], ['3601', 3600],
    ['999999', 3600], ['7.5', 7.5],
  ];
  for (const [v, want] of rows) assert.equal(parseKiosk(`?kiosk=1&idle=${v}`, []).idleSec, want, `idle=${v}`);
  assert.equal(parseKiosk('?kiosk=1', []).idleSec, DEFAULT_IDLE_SEC);
});

test('parseKiosk: places table', () => {
  const known = ['a', 'b', 'c'];
  const rows = [
    ['c, a,zzz,c,b', known, ['c', 'a', 'b']], // order kept, unknown and repeat dropped
    ['', known, []],
    [',,', known, []],
    ['%20%20', known, []],
    [' a , b ', known, ['a', 'b']],
    ['zzz', known, []],
    ['a,b', [], []], // known = [] knows nothing
  ];
  for (const [v, k, want] of rows) assert.deepEqual(parseKiosk(`?kiosk=1&places=${v}`, k).places, want, `places=${v}`);
  assert.deepEqual(parseKiosk('?kiosk=1&places=x,y').places, ['x', 'y']); // no known list: as written
});

// ---- the idle state machine
test('idle: first input leaves the loop; later input only refreshes the timer', () => {
  const m = createIdle(10, 0);
  assert.equal(m.state, 'loop');
  assert.equal(m.tick(50_000), null); // the loop never resets itself
  assert.equal(m.input(1000), 'explore');
  assert.equal(m.input(2000), null);
});

test('idle: reset after idleSec without input, then the loop runs again', () => {
  const m = createIdle(10, 0);
  m.input(1000);
  assert.equal(m.tick(10_999), null);
  assert.equal(m.tick(11_000), 'reset');
  assert.equal(m.state, 'loop');
  assert.equal(m.tick(60_000), null);
  assert.equal(m.input(61_000), 'explore');
});

test('idle: input moves the reset deadline', () => {
  const m = createIdle(10, 0);
  m.input(0);
  m.input(8000);
  assert.equal(m.tick(15_000), null);
  assert.equal(m.tick(18_000), 'reset');
});

test('idle: loop() puts the machine in the loop state', () => {
  const m = createIdle(10, 0);
  m.input(0);
  m.loop(5000);
  assert.equal(m.state, 'loop');
  assert.equal(m.input(6000), 'explore');
});

test('idle: resume() restarts the count from that moment', () => {
  const m = createIdle(10, 0);
  m.input(0);
  m.resume(100_000);
  assert.equal(m.tick(109_999), null);
  assert.equal(m.tick(110_000), 'reset');
});

// ---- the controller, with a fake clock and fake timers
function rig(idleSec = 10, homeMs = 700) {
  let clock = 0;
  const timers = new Map();
  let nextId = 1;
  const log = [];
  const modes = [];
  const ctl = createKioskController({
    idleSec,
    now: () => clock,
    setTimer: (fn, ms) => { timers.set(nextId, { fn, at: clock + ms }); return nextId++; },
    clearTimer: (id) => timers.delete(id),
    startLoop: () => log.push('start'),
    stopFilm: () => log.push('stop'),
    goHome: () => { log.push('home'); return homeMs; },
    onMode: (m) => modes.push(m),
  });
  // move the clock; due timers fire in time order
  function advance(ms) {
    const to = clock + ms;
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= to).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      clock = due[1].at;
      due[1].fn();
    }
    clock = to;
  }
  return { ctl, log, modes, advance };
}

test('controller: input before the start delay means startLoop never runs', () => {
  const r = rig();
  r.ctl.enterLoop(500);
  r.advance(200);
  r.ctl.onInput();
  r.advance(5000);
  assert.deepEqual(r.log, ['stop']);
  assert.equal(r.ctl.idle.state, 'explore');
  assert.equal(r.modes.at(-1), 'explore');
});

test('controller: the loop starts after its delay when nobody touches', () => {
  const r = rig();
  r.ctl.enterLoop(500);
  r.advance(499);
  assert.deepEqual(r.log, []);
  r.advance(1);
  assert.deepEqual(r.log, ['start']);
});

test('controller: idle then tick runs goHome, then startLoop after the delay goHome returned', () => {
  const r = rig(10, 700);
  r.ctl.enterLoop();
  r.advance(0);
  r.log.length = 0;
  r.ctl.onInput();
  r.advance(10_000);
  r.ctl.tick();
  assert.deepEqual(r.log, ['stop', 'home']);
  r.advance(699);
  assert.deepEqual(r.log, ['stop', 'home']);
  r.advance(1);
  assert.deepEqual(r.log, ['stop', 'home', 'start']);
  assert.equal(r.modes.at(-1), 'loop');
});

test('controller: tick before the idle time does nothing', () => {
  const r = rig(10);
  r.ctl.onInput();
  r.advance(9999);
  r.ctl.tick();
  assert.deepEqual(r.log, ['stop']);
});

test('controller: a visitor input during the fly-home cancels the film restart', () => {
  const r = rig(10, 700);
  r.ctl.onInput();
  r.advance(10_000);
  r.ctl.tick();
  r.advance(300);
  r.ctl.onInput();
  r.advance(5000);
  assert.deepEqual(r.log, ['stop', 'home', 'stop']);
});

test('controller: filmEnded while exploring does nothing', () => {
  const r = rig();
  r.ctl.onInput();
  r.log.length = 0;
  r.ctl.filmEnded();
  r.advance(5000);
  assert.deepEqual(r.log, []);
  assert.equal(r.ctl.idle.state, 'explore');
});

test('controller: filmEnded in the loop restarts the film', () => {
  const r = rig();
  r.ctl.enterLoop();
  r.advance(0);
  r.log.length = 0;
  r.ctl.filmEnded();
  r.advance(49);
  assert.deepEqual(r.log, []);
  r.advance(1);
  assert.deepEqual(r.log, ['start']);
});

test('controller: a hidden tab does not count; waking up does not reset at once', () => {
  const r = rig(10);
  r.ctl.onInput();
  r.advance(5000);
  r.ctl.setHidden(true);
  r.advance(600_000);
  r.ctl.tick();
  assert.deepEqual(r.log, ['stop']); // hidden: no reset
  r.ctl.setHidden(false); // wake: the count starts now
  r.ctl.tick();
  assert.deepEqual(r.log, ['stop']);
  r.advance(9999);
  r.ctl.tick();
  assert.deepEqual(r.log, ['stop']);
  r.advance(1);
  r.ctl.tick();
  assert.deepEqual(r.log, ['stop', 'home']);
});

test('fly-home delay is the fly duration plus a small margin', () => {
  assert.ok(homeDelayMs() > HOME_FLY_SEC * 1000);
  assert.ok(homeDelayMs() < HOME_FLY_SEC * 1000 + 500);
});

// ---- the link lock
test('isLeavingLink: what stays and what leaves', () => {
  const loc = { href: 'https://braga.test/app/?kiosk=1&lang=en#place=x' };
  const rows = [
    ['#other', false], ['#', false], ['', false], [null, false],
    ['?kiosk=1&lang=en#z', false], ['/app/?kiosk=1&lang=en', false],
    ['/app/route/', true], ['route/', true], ['/other', true], ['?kiosk=1&lang=pt', true],
    ['https://braga.test/app/?kiosk=1&lang=en#a', false],
    ['https://braga.test/elsewhere', true], ['https://other.test/app/?kiosk=1&lang=en', true],
    ['http://braga.test/app/?kiosk=1&lang=en', true], ['//other.test/', true],
    ['mailto:a@b.c', true], ['tel:+351000', true], ['javascript:void(0)', true], ['data:text/html,x', true],
    ['http://', true],
  ];
  for (const [href, want] of rows) assert.equal(isLeavingLink(href, loc), want, String(href));
});

// ---- the film order
test('pickOrder: order kept, unknown and repeats dropped, authored shots reused', () => {
  const film = [{ id: 'a', shot: 'crane' }, { id: 'b', shot: 'orbit' }, { id: 'c', shot: 'pan' }];
  const known = new Set(['a', 'b', 'c', 'd']);
  const got = pickOrder(['c', 'zzz', 'a', 'c', 'd'], known, film);
  assert.deepEqual(got.map((o) => o.id), ['c', 'a', 'd']);
  assert.equal(got[0], film[2]); // the authored entry itself
  assert.deepEqual(got[2], { id: 'd', shot: 'orbit', dur: 10, time: 'day' }); // no authored shot
});

test('pickOrder: no places, empty or all unknown gives the whole film that exists', () => {
  const film = [{ id: 'a' }, { id: 'b' }, { id: 'gone' }];
  const known = new Set(['a', 'b']);
  for (const p of [undefined, null, [], ['x', 'y']]) assert.deepEqual(pickOrder(p, known, film), [film[0], film[1]]);
});
