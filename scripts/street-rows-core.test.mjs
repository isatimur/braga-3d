import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toXY } from './geo-lib.mjs';
import { ROWS, areaOf, backBuildings, backPlots, centreOf, clipToBox, frontLots, inRows, inside, isConvex, isShade, overlapShare, seeded, shapeIndex } from './street-rows-core.mjs';

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const street = { xy: [[0, 0], [60, 0]], half: 3 };
const inRect = ([x0, y0, x1, y1]) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const sideLength = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('a missing row becomes house-wide lots that share their walls', () => {
  const lots = frontLots(street, inRect([0, 5, 60, 17]));
  assert.ok(lots.length >= 6 && lots.length <= 11, `${lots.length} lots`);
  for (const lot of lots) {
    const width = sideLength(lot[0], lot[1]);
    assert.ok(width > 4 && width < 12, `width ${width}`);
    assert.ok(lot.every(([, y]) => y >= 4.9 && y <= 17.1));
    assert.ok(isConvex(lot));
  }
  const sorted = [...lots].sort((a, b) => centreOf(a)[0] - centreOf(b)[0]);
  for (let i = 1; i < sorted.length; i++) {
    const gap = Math.min(...sorted[i].map((p) => p[0])) - Math.max(...sorted[i - 1].map((p) => p[0]));
    assert.ok(Math.abs(gap) < 0.01, `gap ${gap}`);
  }
});

test('the same street gives the same lots again', () => {
  const free = inRect([0, 5, 60, 17]);
  assert.deepEqual(frontLots(street, free), frontLots(street, free));
});

test('both sides of a street get houses, and a drawn house stays clear', () => {
  const free = (x, y) => (inRect([0, 5, 60, 17])(x, y) || inRect([0, -17, 60, -5])(x, y)) && !inRect([20, 4, 34, 18])(x, y);
  const lots = frontLots(street, free);
  assert.ok(lots.some((lot) => centreOf(lot)[1] > 0) && lots.some((lot) => centreOf(lot)[1] < 0));
  for (const lot of lots) assert.ok(overlapShare(lot, inRect([20, 4, 34, 18])) < 0.1);
});

test('a deep block keeps the row at house depth, a shallow strip gives none', () => {
  const deep = frontLots(street, inRect([0, 5, 60, 80]));
  assert.ok(deep.length > 0);
  for (const lot of deep) assert.ok(sideLength(lot[1], lot[2]) <= ROWS.depthM + 0.1);
  assert.equal(frontLots(street, inRect([0, 5, 60, 8])).length, 0);
  assert.equal(frontLots(street, inRect([0, 30, 60, 50])).length, 0);
});

const turn = (angle) => ([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];

test('a slanted street gives the same row, turned with it', () => {
  const there = turn(0.7);
  const back = turn(-0.7);
  const flat = inRect([0, 5, 60, 17]);
  const lots = frontLots({ xy: street.xy.map(there), half: 3 }, (x, y) => flat(...back([x, y])));
  assert.ok(lots.length >= 6);
  for (const lot of lots) for (const [x, y] of lot.map(back)) assert.ok(x >= -0.6 && x <= 60.6 && y >= 4.4 && y <= 17.6, `corner ${x},${y}`);
});

test('a sharp bend gives no crossed or wedge-shaped lot', () => {
  const lots = frontLots({ xy: [[0, 0], [30, 0], [30, 30]], half: 3 }, (x, y) => !inRect([-1, -4, 34, 4])(x, y) && !inRect([26, -1, 34, 31])(x, y));
  assert.ok(lots.length > 3);
  for (const lot of lots) {
    assert.ok(isConvex(lot));
    const [front, back] = [sideLength(lot[0], lot[1]), sideLength(lot[2], lot[3])];
    assert.ok(Math.min(front, back) >= ROWS.wedge * Math.max(front, back), `front ${front} back ${back}`);
  }
});

test('a step in the building line starts a new row, so no lot spans it', () => {
  const lots = frontLots(street, (x, y) => inRect([0, 4, 30, 18])(x, y) || inRect([30, 9, 60, 23])(x, y));
  for (const lot of lots.filter((l) => centreOf(l)[1] > 0)) {
    const xs = lot.map(([x]) => x);
    assert.ok(Math.max(...xs) <= 30.6 || Math.min(...xs) >= 29.4, `spans the step: ${xs}`);
  }
  assert.ok(lots.some((l) => centreOf(l)[0] < 30) && lots.some((l) => centreOf(l)[0] > 30));
});

test('a gap narrower than a house stays a gap', () => {
  assert.equal(frontLots(street, inRect([20, 5, 24, 17])).length, 0);
  assert.equal(frontLots(street, inRect([20, 5, 26, 17])).length, 1);
});

test('a hall keeps clear of what stands in its outline', () => {
  const blocker = rect(0, 0, 20, 40);
  const [hall, ...rest] = backBuildings(rect(0, 0, 60, 40), [blocker], 0);
  assert.equal(rest.length, 0);
  assert.equal(overlapShare(hall, (x, y) => inside(x, y, blocker)), 0);
  assert.ok(Math.abs(areaOf(hall)) > 1400);
});

test('a lone lot is no row', () => {
  const row = [rect(0, 0, 7, 12), rect(7, 0, 14, 12), rect(14, 0, 21, 12)];
  assert.equal(inRows([...row, rect(200, 0, 207, 12)]).length, 3);
  assert.equal(inRows([rect(0, 0, 7, 12), rect(7, 0, 14, 12)]).length, 0);
});

test('plots behind the row stay in the outline and off its houses', () => {
  const outline = rect(0, 0, 60, 60);
  const house = rect(0, 0, 60, 15);
  const plots = backPlots(outline, [house], 0.4, [30, 30], 45);
  assert.ok(plots.length > 5);
  for (const plot of plots) {
    assert.ok(Math.abs(areaOf(plot)) <= ROWS.plotW * ROWS.plotD + 20);
    assert.ok(overlapShare(plot, (x, y) => inside(x, y, house)) < 0.12);
    assert.ok(overlapShare(plot, (x, y) => inside(x, y, outline)) > 0.9);
  }
});

test('clipping keeps the part inside the box', () => {
  assert.equal(Math.abs(areaOf(clipToBox(rect(0, 0, 10, 10), { x0: 5, y0: 5, x1: 20, y1: 20 }))), 25);
  assert.equal(clipToBox(rect(0, 0, 10, 10), { x0: 50, y0: 50, x1: 60, y1: 60 }).length, 0);
});

test('leaves and shade are no roof, tiles and light concrete are', () => {
  assert.ok(isShade([45, 62, 58]));
  assert.ok(isShade([40, 48, 66]));
  assert.ok(!isShade([170, 105, 85]));
  assert.ok(!isShade([190, 195, 200]));
});

test('the index finds shapes and forgets them', () => {
  const index = shapeIndex();
  index.add(rect(-50, -50, 50, 50));
  assert.ok(index.covers(45, 45) && !index.covers(60, 0));
  assert.equal(index.within({ x0: 40, y0: 40, x1: 90, y1: 90 }).length, 1);
  index.clear();
  assert.ok(!index.covers(0, 0));
});

test('a seed repeats its numbers', () => {
  const [a, b] = [seeded(12.3, -4), seeded(12.3, -4)];
  for (let i = 0; i < 5; i++) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
});

test('every cut house reaches the traced file with a sane height', () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
  const { items } = read('traced/street-rows.json');
  const merged = read('buildings-traced.json').buildings.filter(({ file }) => file === 'street-rows.json');
  assert.ok(items.length > 1500);
  assert.equal(merged.length, items.length);
  for (const { ll, h } of items) assert.ok(ll.length >= 3 && h >= 3.5 && h <= 14);
  const rings = items.map(({ ll }) => ll.map(toXY));
  const mapped = shapeIndex();
  for (const { p } of read('buildings.json').buildings) mapped.add(p.map(toXY));
  const others = shapeIndex();
  let crowded = 0;
  for (const ring of rings) {
    assert.ok(overlapShare(ring, mapped.covers) <= 0.2);
    if (overlapShare(ring, others.covers) > 0.15) crowded++;
    others.add(ring);
  }
  assert.equal(crowded, 0);
});
