import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createCrux, cruxLayout, goldCount, readCruxSave, starCount, START, STAR_TIME_S, steer, TOP_ROW } from '../src/crux-core.js';

const LEVELS = [0, 1, 2];
const FRAME = 1 / 30;

function ride(level, wait, pick = (crux) => crux.hint()) {
  const crux = createCrux(level);
  let next = 0, clock = 0;
  while (crux.state.phase !== 'won' && crux.state.phase !== 'lost' && clock < 400) {
    if (crux.state.phase === 'caught') crux.hangOn();
    if (clock >= next) {
      const go = pick(crux);
      if (go) crux.move(go.limb, go.hold);
      next = clock + wait;
    }
    crux.step(FRAME);
    clock += FRAME;
  }
  return crux;
}

const seekGold = (crux) => {
  const { gold } = crux.state;
  return crux.moves().find((m) => m.limb < 2 && m.hold.type === 'gold' && !gold.has(m.hold.id)) ?? crux.hint();
};

test('a calm player reaches the top of every route on the hints alone', () => {
  for (const level of LEVELS) {
    const crux = ride(level, 0.7);
    assert.equal(crux.state.phase, 'won', `route ${level}`);
    assert.equal(crux.state.falls, 0, `route ${level} falls`);
  }
});

test('a slow player falls on the overhang and never on the easy route', () => {
  const easy = ride(0, 2.5);
  assert.deepEqual([easy.state.phase, easy.state.falls], ['won', 0]);
  assert.ok(ride(2, 2.5).state.falls > 0);
});

test('three stars are possible on every route, and the hints alone do not give them', () => {
  for (const level of LEVELS) {
    const best = ride(level, 0.6, seekGold);
    assert.equal(starCount(best.stars()), 3, `route ${level}: ${best.state.gold.size} of ${goldCount(best.holds)} gold, ${best.state.time.toFixed(0)} s, ${best.state.falls} falls`);
    assert.ok(best.state.time < STAR_TIME_S[level]);
  }
  for (const level of LEVELS) assert.equal(ride(level, 0.6).stars().gold, false, `route ${level}`);
});

test('a fall goes back to the last clip, and the third one ends the climb', () => {
  const crux = createCrux(2);
  while (crux.state.clips < 1) {
    const go = crux.hint();
    crux.move(go.limb, go.hold);
  }
  const { rows, points } = structuredClone({ rows: crux.state.rows, points: crux.state.points });
  crux.move(crux.hint().limb, crux.hint().hold);
  crux.step(1000);
  assert.equal(crux.state.phase, 'caught');
  assert.equal(crux.move(0, crux.holds[20]), null);
  crux.hangOn();
  assert.deepEqual([crux.state.rows, crux.state.points, crux.state.energy], [rows, points, 100]);
  crux.step(1000);
  crux.hangOn();
  crux.step(1000);
  assert.equal(crux.state.phase, 'lost');
  crux.hangOn();
  assert.equal(crux.state.phase, 'lost');
});

test('a limb moves one or two rows on its own side, and feet stay under the hands', () => {
  const crux = createCrux(0);
  assert.deepEqual(crux.state.rows, START);
  assert.equal(crux.move(0, crux.holds[4 * 2 + 1]), null);
  assert.equal(crux.move(0, crux.holds[6 * 2]), null);
  assert.equal(crux.move(2, crux.holds[3 * 2]), null);
  assert.ok(crux.moves().length > 1);
  for (const { limb, hold } of crux.moves()) assert.equal(hold.side, limb % 2);
  assert.ok(crux.move(2, crux.holds[2 * 2]));
  assert.ok(crux.move(3, crux.holds[2 * 2 + 1]));
  assert.equal(crux.move(2, crux.holds[3 * 2]), null);
  assert.ok(crux.move(0, crux.holds[4 * 2]));
  assert.equal(crux.move(2, crux.holds[3 * 2]), null);
  assert.ok(crux.move(1, crux.holds[4 * 2 + 1]));
  assert.ok(crux.move(2, crux.holds[3 * 2]));
});

test('the stick walks over the open moves and stays inside them', () => {
  const crux = createCrux(1);
  const open = (m) => crux.moves().some((o) => o.limb === m.limb && o.hold.id === m.hold.id);
  let at = null;
  for (const way of ['up', 'left', 'down', 'down', 'right', 'up', 'up', 'up']) {
    at = steer(crux, at, way);
    assert.ok(open(at), way);
  }
  assert.equal(steer(crux, at, 'left').hold.side, 0);
  assert.equal(steer(crux, at, 'right').hold.side, 1);
});

test('the first push of the stick picks a hand for up, a foot for down, and the side for left and right', () => {
  const crux = createCrux(1);
  assert.ok(steer(crux, null, 'up').limb < 2);
  assert.ok(steer(crux, null, 'down').limb >= 2);
  assert.equal(steer(crux, null, 'left').hold.side, 0);
  assert.equal(steer(crux, null, 'right').hold.side, 1);
});

test('a push where no limb can go picks the lowest open move instead of nothing', () => {
  const crux = createCrux(1);
  crux.move(0, crux.holds[4 * 2]);
  crux.move(1, crux.holds[4 * 2 + 1]);
  assert.ok(crux.moves().every((m) => m.limb >= 2));
  const up = steer(crux, null, 'up');
  assert.deepEqual([up.limb >= 2, up.hold.row], [true, 1]);
  crux.state.rows = [4, 3, 2, 0];
  assert.ok(crux.moves().every((m) => m.hold.side === 1));
  assert.equal(steer(crux, null, 'left').hold.side, 1);
});

test('a fall before the first clip goes back to the start', () => {
  const crux = createCrux(2);
  crux.move(0, crux.holds[4 * 2]);
  crux.step(1000);
  crux.hangOn();
  assert.deepEqual([crux.state.rows, crux.state.points, crux.state.energy], [START, 0, 100]);
});

test('a hand on the last hold wins even with no strength left', () => {
  const crux = createCrux(2);
  crux.state.rows = [TOP_ROW - 1, TOP_ROW - 1, TOP_ROW - 3, TOP_ROW - 3];
  crux.state.clips = 2;
  crux.state.energy = 0.5;
  assert.ok(crux.move(0, crux.holds[TOP_ROW * 2]));
  assert.deepEqual([crux.state.phase, crux.state.energy, crux.state.falls], ['won', 0, 0]);
});

test('two short steps pay about the same as one long step', () => {
  const points = (rows) => {
    const crux = createCrux(0);
    crux.move(2, crux.holds[2]);
    crux.move(3, crux.holds[3]);
    const before = crux.state.points;
    for (const row of rows) assert.ok(crux.move(0, crux.holds[row * 2]));
    return crux.state.points - before;
  };
  assert.equal(points([5]), 26);
  assert.equal(points([4, 5]), 27);
});

test('the wall file fits the tower and the rules', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('make-crux.mjs', import.meta.url)), '--check']);
  const routes = JSON.parse(readFileSync(new URL('../assets/rodovia/crux.json', import.meta.url)));
  assert.equal(routes.length, LEVELS.length);
  for (const level of LEVELS) assert.equal(routes[level].holds.length, cruxLayout(level).length);
  assert.equal(cruxLayout(0).at(-1).row, TOP_ROW);
});

test('a broken save gives an empty one', () => {
  assert.deepEqual(readCruxSave('x'), [null, null, null]);
  assert.deepEqual(readCruxSave([{ points: 900, stars: 2 }, { points: -1, stars: 1 }, { points: 5, stars: 9 }]), [{ points: 900, stars: 2 }, null, null]);
});
