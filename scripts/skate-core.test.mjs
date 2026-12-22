import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSkateBot } from './skate-bot.mjs';
import { chooseTrick, createSession, createSkater, LINE_TO_WIN, pressButton, scoreLine, START_HEADING, START_X, START_Z } from '../src/skate-core.js';
import { inPlayArea, LIP, RAILS, surfaceAt, swapAxes, toPark, toPlan } from '../src/skate-park.js';

const layout = JSON.parse(readFileSync(new URL('../assets/rodovia/layout.json', import.meta.url)));
const bytes = readFileSync(new URL('../assets/rodovia/parts.bin', import.meta.url));

const towards = (s, t) => { const [dx, dz] = swapAxes(s, t); return Math.atan2(dx, -dz); };
const riderAt = (s, t, ds, dt, speed) => {
  const [x, z] = toPark(s, t);
  const skater = createSkater({ x, z, heading: towards(ds, dt) });
  skater.body.speed = speed;
  return skater;
};
function ride(skater, seconds, control = () => [0, 0]) {
  const events = [];
  for (let at = 0; at < seconds; at += 1 / 60) events.push(...skater.step(1 / 60, ...control(skater.body, at)));
  return events;
}
function modelHeights() {
  const part = layout.parts.skatepark;
  const point = (i) => [0, 1, 2].map((k) => bytes.readUInt16LE(part.offset + i * 12 + k * 2) * part.step[k] + part.low[k]);
  const triangles = [];
  for (let k = 0; k < part.indices; k += 3) triangles.push([0, 1, 2].map((n) => point(bytes.readUInt32LE(part.offset + part.vertices * 12 + (k + n) * 4))));
  return (x, z) => {
    let best = -Infinity;
    for (const [a, b, c] of triangles) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(d) < 1e-7) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) best = Math.max(best, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
    }
    return best;
  };
}

test('the board rolls on the shapes that are drawn', () => {
  const drawn = modelHeights();
  const spots = [[30, 8], [10, 10], [12, 20], [3.2, 8], [10, 5.4], [17.6, 15], [10, 25.7], [19.5, 10], [22.4, 6.2], [22.4, 14], [21.8, 14], [22.4, 22.4], [63.6, 2.8], [44.7, 21], [34.8, 14], [38, 14], [41, 14], [38, 17], [54, 4], [36, 24.5], [47.5, 8.5]];
  for (const [s, t] of spots) {
    const [x, z] = toPark(s, t);
    assert.ok(Math.abs(surfaceAt(s, t).height - drawn(x, z)) < 0.09, `at ${s}, ${t} the board is at ${surfaceAt(s, t).height.toFixed(2)} m and the model at ${drawn(x, z).toFixed(2)} m`);
  }
});

test('the start and every rail lie in the skate park', () => {
  assert.ok(inPlayArea(...toPlan(START_X, START_Z)));
  assert.ok(Math.abs(Math.sin(START_HEADING - towards(-1, 0))) < 1e-9);
  for (const rail of RAILS) for (const [s, t] of rail.points) assert.ok(inPlayArea(s, t), `${rail.id} at ${s}, ${t}`);
});

test('a push, a jump and a finished flip make a trick', () => {
  const skater = riderAt(30, 8, 0, 1, 4);
  skater.jump();
  ride(skater, 0.05);
  assert.equal(skater.body.mode, 'air');
  assert.ok(skater.trick('kickflip'));
  assert.equal(skater.trick('shove'), false);
  const land = ride(skater, 1).find((e) => e.id === 'land');
  assert.deepEqual(land.tricks.map((x) => x.id), ['kickflip']);
});

test('a flip that starts too late ends in a fall, and the rider gets up', () => {
  const skater = riderAt(30, 8, 0, 1, 4);
  skater.jump();
  ride(skater, 0.5);
  skater.trick('heelflip');
  const events = ride(skater, 0.6);
  assert.equal(events.find((e) => e.id === 'fall')?.why, 'trick');
  ride(skater, 2);
  assert.equal(skater.body.mode, 'roll');
});

test('half a turn is a trick, a quarter turn is a fall', () => {
  const turn = (seconds) => {
    const skater = riderAt(30, 8, 0, 1, 4);
    skater.jump();
    return ride(skater, 1.1, (body) => [body.mode === 'air' && body.air < seconds ? 1 : 0, 0]);
  };
  assert.deepEqual(turn(Math.PI / 6.2).find((e) => e.id === 'land').tricks, [{ id: 'spin', amount: 1 }]);
  assert.equal(turn(Math.PI / 12.4).find((e) => e.id === 'fall').why, 'spin');
});

test('the rider flies up from the quarter pipe and comes down on it', () => {
  const skater = riderAt(30, 14, -1, 0, 7.5);
  const events = ride(skater, 4);
  const land = events.find((e) => e.id === 'land');
  assert.equal(land.tricks[0].id, 'air');
  assert.ok(land.tricks[0].amount > 0.3 && land.tricks[0].amount < 3, `air ${land.tricks[0].amount} m`);
  assert.ok(toPlan(skater.body.x, skater.body.z)[0] > 23, 'the rider rolls back to the flat');
});

test('the bowl keeps a rider who only rolls, and a jump at the lip leads out', () => {
  const inside = riderAt(12, 12, 1, 0, 6.5);
  ride(inside, 12, () => [0, 1]);
  assert.ok(surfaceAt(...toPlan(inside.body.x, inside.body.z)).height < 1.9);
  const [s, t] = toPlan(inside.body.x, inside.body.z);
  assert.ok(s > 0.9 && s < 20.4 && t > 3 && t < 26.4, `the rider is at ${s.toFixed(1)}, ${t.toFixed(1)}`);
  const out = riderAt(14, 12, 1, 0, 7);
  ride(out, 2.2, (body) => {
    if (body.mode === 'roll' && body.y > 1.35) out.jump();
    return [0, 1];
  });
  assert.ok(toPlan(out.body.x, out.body.z)[0] > 18.6, `the rider is still at ${toPlan(out.body.x, out.body.z)[0].toFixed(1)}`);
});

test('a jump onto a rail is a grind, and the end of the rail gives the points', () => {
  const skater = riderAt(49.2, 4.5, -1, 0, 6);
  let asked = false;
  const events = ride(skater, 2.2, (body) => {
    if (!asked && toPlan(body.x, body.z)[0] < 48.6) { asked = true; skater.jump(); }
    return [0, 0];
  });
  assert.equal(events.find((e) => e.id === 'grind')?.rail, 'low');
  const land = events.findLast((e) => e.id === 'land');
  assert.equal(land.tricks[0].id, 'grind');
  assert.ok(land.tricks[0].amount > 0.3);
});

test('nobody leaves the skate park or sinks into it, whatever the hands do', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 24; run++) {
    const skater = createSkater();
    let ix = 0, iz = 1;
    for (let i = 0; i < 60 * 45; i++) {
      if (random() < 0.05) ix = random() * 2 - 1;
      if (random() < 0.03) iz = random() < 0.8 ? 1 : -1;
      if (random() < 0.04) skater.jump();
      if (random() < 0.05) skater.trick(['kickflip', 'heelflip', 'shove', 'grab'][Math.floor(random() * 4)]);
      skater.step(1 / 60, ix, iz);
      const { x, y, z, speed } = skater.body;
      const [s, t] = toPlan(x, z);
      assert.ok(Number.isFinite(x + y + z + speed), `run ${run}: not a number`);
      assert.ok(inPlayArea(s, t), `run ${run}: outside at ${s.toFixed(1)}, ${t.toFixed(1)}`);
      assert.ok(y > surfaceAt(s, t).height - 0.3 && y < 7, `run ${run}: height ${y.toFixed(2)} at ${s.toFixed(1)}, ${t.toFixed(1)}`);
    }
  }
});

test('different tricks multiply and a repeat pays less', () => {
  const one = scoreLine([{ id: 'kickflip' }]);
  const same = scoreLine([{ id: 'kickflip' }, { id: 'kickflip' }]);
  const mixed = scoreLine([{ id: 'kickflip' }, { id: 'heelflip' }]);
  assert.deepEqual(one, { base: 150, combo: 1, total: 150 });
  assert.deepEqual(same, { base: 225, combo: 2, total: 450 });
  assert.ok(mixed.total > same.total);
  assert.equal(scoreLine([{ id: 'ollie' }, { id: 'ollie' }]).combo, 1);
});

test('a calm roll banks the line, a fall drops it', () => {
  const play = (late) => {
    const skater = riderAt(30, 8, 0, 1, 4);
    const session = createSession(skater);
    const seen = [];
    const go = (seconds) => { for (let k = 0; k < seconds; k += 1 / 60) seen.push(...session.step(1 / 60, 0, 0)); };
    skater.jump();
    go(0.05);
    skater.trick('kickflip');
    go(0.85);
    skater.jump();
    go(late ? 0.5 : 0.05);
    skater.trick('shove');
    go(3);
    return { seen, session };
  };
  const good = play(false), bad = play(true);
  const banked = good.seen.find((e) => e.id === 'banked');
  assert.equal(banked.points, scoreLine([{ id: 'kickflip' }, { id: 'shove' }]).total);
  assert.equal(good.session.state.best, banked.points);
  assert.ok(good.session.state.bestTrail.length > 10);
  assert.ok(bad.seen.some((e) => e.id === 'dropped'));
  assert.equal(bad.session.state.best, 0);
});

test('one good line over the ledge, the rail and the quarter pipe wins the game', () => {
  const skater = createSkater();
  const session = createSession(skater);
  const bot = createSkateBot(toPlan);
  const seen = [];
  for (let i = 0; i < 60 * 25 && !session.state.best; i++) {
    const hands = bot.next(skater.body);
    if (hands.press) pressButton(skater, hands.x, hands.z);
    seen.push(...session.step(1 / 60, hands.x, hands.z));
  }
  const ids = seen.filter((e) => e.id === 'land').flatMap((e) => e.tricks.map((x) => x.id));
  for (const id of ['grind', 'kickflip', 'shove', 'air']) assert.ok(ids.includes(id), `no ${id} in ${ids.join(', ')}`);
  assert.ok(session.state.best >= LINE_TO_WIN, `the line gives ${session.state.best} points: ${ids.join(', ')}`);
});

test('the session ends after ninety seconds', () => {
  const session = createSession(createSkater());
  for (let i = 0; i < 60 * 95; i++) session.step(1 / 60, 0, 0);
  assert.equal(session.state.over, 'lose');
  assert.ok(LINE_TO_WIN > scoreLine([{ id: 'kickflip' }, { id: 'heelflip' }]).total);
});

test('the same hands give the same line', () => {
  const run = () => {
    const skater = createSkater();
    const session = createSession(skater);
    for (let i = 0; i < 60 * 30; i++) {
      if (i % 70 === 0) skater.jump();
      if (i % 70 === 4) skater.trick('kickflip');
      session.step(1 / 60, Math.sin(i / 90) * 0.4, 1);
    }
    return [skater.body.x, skater.body.z, session.state.total, session.state.best];
  };
  assert.deepEqual(run(), run());
});

test('the stick and the time in the air choose the trick', () => {
  assert.equal(chooseTrick(0, 1, 0.6), 'kickflip');
  assert.equal(chooseTrick(1, 0, 0.6), 'heelflip');
  assert.equal(chooseTrick(0, -1, 0.6), 'shove');
  assert.equal(chooseTrick(0, 1, 1.1), 'grab');
  assert.ok(LIP.length > 40);
});
